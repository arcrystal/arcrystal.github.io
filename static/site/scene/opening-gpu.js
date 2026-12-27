// A separate WebGPU queue keeps the opening moving while WebKit's WebGL
// queue compiles the other chapters. Both renderers use the same camera,
// shoreline, scroll clock and shader sources.
import { shaders } from './opening-wgsl.js';
import { crossing, cueTime } from './opening-plan.js';
import { facades, columns, segments, sheetStrips, foldPose, foldTime, ballRotation, ballTrace, rulesEnd, ballEnd } from './fold-plan.js';
import { ink, rgb } from './plot-palette.js';

const papers = [rgb(ink.day), rgb(ink.night)];
// The profile follows the 64 frame values. Both passes start on a
// 256-byte boundary, including the second view used by the shadow.
const frameWords = 64 * Math.ceil((64 + 8 * (segments + 1)) / 64);
const frameBytes = frameWords * Float32Array.BYTES_PER_ELEMENT;
const transparent = [0, 0, 0, 0];
const over = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' };
const grid = [{ arrayStride: 32, attributes: [
  { shaderLocation: 0, offset: 0, format: 'float32x4' },
  { shaderLocation: 1, offset: 16, format: 'float32x4' },
] }];

async function pipelines(device, format, uniformLayout, riverLayout) {
  const layout = device.createPipelineLayout({ bindGroupLayouts: [uniformLayout] });
  const river = device.createPipelineLayout({ bindGroupLayouts: [riverLayout] });
  const modules = new Map();
  function stage(code) {
    if (!modules.has(code)) modules.set(code, device.createShaderModule({ code }));
    return { module: modules.get(code), entryPoint: 'main' };
  }
  const jobs = shaders.map(({ name, vs, fs }) => {
    const wall = name === 'fold', water = name === 'charles';
    const depth = wall;
    const strip = wall || name === 'plot';
    const blend = name === 'plot' ? over : null;
    const target = { format };
    if (blend) target.blend = { color: blend, alpha: blend };
    return {
      label: name, layout: water ? river : layout,
      vertex: { ...stage(vs), buffers: wall ? grid : [] },
      fragment: { ...stage(fs), targets: [target] },
      primitive: { topology: strip ? 'triangle-strip' : 'triangle-list' },
      depthStencil: water ? undefined : {
        format: 'depth24plus', depthWriteEnabled: depth, depthCompare: strip ? 'less' : 'always',
      },
    };
  });
  // Project the skyline onto the river, preserving the already lit RGB.
  const fold = jobs.find(job => job.label === 'fold');
  jobs.push({ ...fold, label: 'shadow', fragment: {
    ...fold.fragment, targets: [{ format, writeMask: GPUColorWrite.ALPHA }],
  } });
  // The waterfront shader can finish compiling while the ball rolls.
  const programs = {};
  const build = async job => { programs[job.label] = await device.createRenderPipelineAsync(job); };
  const first = jobs.filter(job => job.label !== 'charles' && job.label !== 'shadow');
  const sheet = Promise.all(first.map(build));
  // Observe both batches immediately, including a city failure before
  // the sheet finishes. A failure in either one selects the WebGL path.
  const city = Promise.all(jobs.filter(job => !first.includes(job)).map(build))
    .then(() => null, error => error);
  await sheet;
  return { programs, city };
}

// Start on the homepage's first module fetch, before mounting the
// chapters. The first scroll can use the very same device and shaders.
let prepared;
export function primeOpening(adapter) {
  prepared ??= prepare(adapter).catch(() => null);
}

async function prepare(request) {
  const gpu = navigator.gpu;
  const adapter = await (request ?? gpu?.requestAdapter());
  if (!adapter) return null;
  const format = gpu.getPreferredCanvasFormat();
  const device = await adapter.requestDevice();
  try {
    const params = { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { minBindingSize: frameBytes } };
    const layout = device.createBindGroupLayout({ entries: [params] });
    const riverLayout = device.createBindGroupLayout({ entries: [
      params,
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: {} },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
    ] });
    const { programs, city } = await pipelines(device, format, layout, riverLayout);
    return { device, format, layout, riverLayout, programs, city };
  } catch (error) {
    device.destroy();
    throw error;
  }
}

export async function createGPUOpening(canvas, onLost) {
  const pending = prepared ?? prepare();
  prepared = null;
  const ready = await pending;
  if (!ready) return null;
  const { device, format, layout, riverLayout, programs, city } = ready;
  const context = canvas.getContext('webgpu');
  if (!context) { device.destroy(); return null; }
  let dead = false;
  function dispose() {
    if (dead) return;
    dead = true;
    context.unconfigure();
    device.destroy();
  }
  function lost(error) {
    if (dead) return;
    dispose();
    onLost(error);
  }
  try {
    context.configure({ device, format, alphaMode: 'premultiplied' });
    const renderer = makeRenderer(canvas, context, device, format, layout, riverLayout, programs);
    let complete = false;
    city.then(error => { if (error) lost(error); else complete = true; });
    device.lost.then(lost);
    device.addEventListener('uncapturederror', event => lost(event.error));
    return {
      compiled: city, riverReady: () => complete,
      dispose, sweep: renderer.sweep, ready: () => !dead, unavailable: () => dead,
      draw(state, f) {
        if (dead) return false;
        try { renderer.draw(state.opening, f); return true; }
        catch (error) { lost(error); return false; }
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}

function makeRenderer(canvas, context, device, format, layout, riverLayout, programs) {
  const vertices = facades();
  const mesh = device.createBuffer({ size: vertices.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(mesh, 0, vertices);
  const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  // Use one aligned uniform block for the frame and a second for the
  // projection. Queue writes precede the entire render pass.
  const data = new Float32Array(2*frameWords), frame = data.subarray(0,frameWords);
  const buffer = device.createBuffer({ size: data.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const trace = frame.subarray(52,64);
  const binding = offset => ({ binding: 0, resource: { buffer, offset, size: frameBytes } });
  const uniforms = device.createBindGroup({ layout, entries: [binding(0)] });
  const shadow = device.createBindGroup({ layout, entries: [binding(frameBytes)] });
  let depth, color, river, lastUse = 0;
  function release() {
    depth?.destroy();
    color?.destroy();
    depth = color = river = null;
  }
  function layers(city) {
    const size = [canvas.width, canvas.height];
    if (depth && (depth.width !== size[0] || depth.height !== size[1])) release();
    depth ??= device.createTexture({ format: 'depth24plus', size, usage: GPUTextureUsage.RENDER_ATTACHMENT });
    if (city && !color) {
      color = device.createTexture({ format, size, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
      river = device.createBindGroup({ layout: riverLayout, entries: [
        binding(0), { binding: 1, resource: color.createView() }, { binding: 2, resource: sampler },
      ] });
    }
  }
  function draw({ phase,frame:rect,paper,box,beam,lines,aperture,trainShift=0 }, { vpW,vpH,night=0,now }) {
    const [x,y,w,h] = box || [0,0,vpW,vpH];
    // Before the river enters the shot this pass only adds bloom. The
    // sheet can already catch the light while the river compiles.
    const seconds = foldTime(cueTime(phase)), city = seconds >= 8.5 && !!programs.charles;
    lastUse = now;
    layers(city);
    const encoder = device.createCommandEncoder();
    const screen = context.getCurrentTexture().createView();
    function begin(view, clearValue, useDepth = true) {
      return encoder.beginRenderPass({
        colorAttachments: [{ view, clearValue, loadOp: 'clear', storeOp: 'store' }],
        depthStencilAttachment: useDepth ? {
          view: depth.createView(), depthLoadOp: 'clear', depthClearValue: 1, depthStoreOp: 'discard',
        } : undefined,
      });
    }
    const pose = foldPose(seconds, w/h);
    frame.set([w,h,seconds,night]);
    frame.set(rect,4);
    frame.set([pose.focal,pose.phone,pose.fan,pose.ridge,pose.bloom,pose.shore,pose.river,pose.rise,0,trainShift],8);
    frame.set(pose.bead,18);
    frame.set(pose.eye,20);
    frame.set(pose.forward,24);
    frame.set(pose.right,28);
    frame.set(pose.up,32);
    frame[35]=pose.load;
    frame.set(paper ?? papers[+!!night],36);
    frame.set([x,y,vpW,vpH],40);
    // The outer columns finish bending after the shadow pass starts.
    // Keep both views of the profile valid until the city settles.
    // Clear beam.w when reversing out of the writing pass.
    if (seconds<crossing) {
      frame.set(pose.bendAxis,44);
      frame.set(pose.profile,64);
      frame[47]=0;
      frame.set(ballRotation(seconds),48);
      ballTrace(seconds,trace);
    } else {
      frame.set(beam || transparent,44);
      if (lines) frame.set(lines,48);
    }
    const cast = pose.shore === 1;
    if (cast) { data.set(frame,frameWords); data[frameWords+16]=1; }
    device.queue.writeBuffer(buffer,0,cast ? data : frame);
    const pass = begin(city ? color.createView() : screen, transparent);
    if(aperture){
      const [left,top,width,height]=aperture;
      const sx=canvas.width/vpW, sy=canvas.height/vpH;
      const x=Math.max(0,Math.min(canvas.width,Math.round(sx*left)));
      const y=Math.max(0,Math.min(canvas.height,Math.round(sy*top)));
      const right=Math.min(canvas.width,Math.round(sx*(left+width)));
      const bottom=Math.min(canvas.height,Math.round(sy*(top+height)));
      pass.setScissorRect(x,y,Math.max(0,right-x),Math.max(0,bottom-y));
    }
    pass.setBindGroup(0,uniforms);
    pass.setPipeline(programs.dawn);
    pass.draw(3);
    pass.setPipeline(programs.fold);
    pass.setVertexBuffer(0,mesh);
    pass.draw(2*columns,sheetStrips(seconds));
    if (seconds<ballEnd) {
      pass.setPipeline(programs.plot);
      if(seconds<rulesEnd)pass.draw(74,40);
      else pass.draw(4,1,74);
    }
    if (cast) {
      pass.setBindGroup(0,shadow);
      pass.setPipeline(programs.shadow);
      pass.draw(2*columns);
    }
    pass.end();
    if (city) {
      const water=begin(screen,transparent,false);
      water.setPipeline(programs.charles);
      water.setBindGroup(0,river);
      water.draw(3);
      water.end();
    }
    device.queue.submit([encoder.finish()]);
  }
  return { draw, sweep(now) { if (depth && now - lastUse > 4500) release(); } };
}
