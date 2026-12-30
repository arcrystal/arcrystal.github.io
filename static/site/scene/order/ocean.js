import { inkSeconds, formationElapsed } from '../../lerp.js';
import { optics, resolveF } from './optics.js';
import { refractionV, refractionF, lightPool } from './shallows.js';
import { traceWake, WAKE_START, WAKE_STRIDE, wakeV, wakeF } from './wake.js';
import { EXTENT, VARIANTS } from './filaments.js';
import { role } from './condensation.js';
import { LIGHT_GRID, skylight } from './illumination.js';
import { TYPES } from '../staunton.js';
import { KNOTS } from './anatomy.js';
import { dims } from './deposition.js';
import { flowAt, inventory, supplied, bankPosition, featured, inletStudy, SUPPLY } from './pigment.js';
import { prepareFields } from './fields.js';
import { foldV, foldF } from './smoke.js';
import { BED, IMPACT, pose, tide, view, bedView, boardView, fromChannel, ease, clamp, compactView } from './passage.js';
import { waterline } from './prints.js';
import { currents, localPoint } from './currents.js';
import { skyV, skyF, airV, airF, washV, washF, sprayV, sprayF } from './light.js';
import { shadowV, shadowF, bodyV, bodyF, jetV, jetF } from './matter.js';

// Spend more vertices on the dense spine of the roll than on its
// transparent skirts. Identical labels must land at identical points
// in adjacent grids, so map the fraction, never the absolute index.
function samples(count, focus) {
  return Float64Array.from({ length: count + 1 }, (_, i) => {
    const x = i / count;
    return x + focus * 4 * x * (1 - x) * (0.5 - x);
  });
}

function grid(cols, rows, sheet = false) {
  const along = samples(cols, sheet ? 0.188 : 0);
  const across = samples(rows, sheet ? 0.295 : 0);
  const vertices = new Float32Array((cols + 1) * (rows + 1) * 6);
  const indices = new Uint16Array(cols * rows * 6);
  let at = 0,
    k = 0;
  for (let y = 0; y <= rows; y++)
    for (let x = 0; x <= cols; x++) {
      vertices[at] = along[x];
      vertices[at + 1] = across[y];
      if (sheet) {
        vertices[at + 3] = along[x] - along[x - (x % 2)];
        vertices[at + 4] = across[y] - across[y - (y % 2)];
      }
      at += 6;
    }
  // Traverse a few columns at a time. Adjacent rows can reuse the
  // expensive curl evaluation before it leaves the vertex cache.
  const stripe = 8;
  for (let left = 1; left <= cols; left += stripe) {
    const end = Math.min(cols, left + stripe - 1);
    for (let y = 1; y <= rows; y++)
      for (let x = left; x <= end; x++) {
        const j = y * (cols + 1) + x;
        indices[k++] = j - cols - 2;
        indices[k++] = j - 1;
        indices[k++] = j;
        indices[k++] = j;
        indices[k++] = j - cols - 1;
        indices[k++] = j - cols - 2;
      }
  }
  return { vertices, indices };
}

function tile(flat = false) {
  const vertices = [],
    indices = [];
  for (let axis = 0; axis < 3; axis++)
    for (const side of [-1, 1]) {
      const steps = flat ? 1 : axis === 1 ? 28 : 12;
      const { vertices: v, indices: ix } = grid(steps, steps);
      const base = vertices.length / 6;
      for (let i = 0; i < v.length; i += 6) {
        const p = [0, 0, 0],
          n = [0, 0, 0];
        p[axis] = 0.5 * side;
        n[axis] = side;
        p[(axis + 1) % 3] = v[i] - 0.5;
        p[(axis + 2) % 3] = v[i + 1] - 0.5;
        p[1] *= 0.128;
        vertices.push(...p, ...n);
      }
      // The grid winds towards its negative normal. Reverse the three
      // positive faces so each square has an outward facing surface.
      if (side > 0) ix.reverse();
      for (const i of ix) indices.push(i + base);
    }
  return { vertices, indices };
}

export async function loadWash() {
  const url = import.meta.resolve?.('./wash.webp') ?? new URL('./wash.webp', import.meta.url);
  // Decode directly into an uploadable bitmap. An HTMLImageElement
  // can decode a second time, synchronously, on its first GL upload.
  if (typeof createImageBitmap === 'function') {
    try {
      const response = await fetch(url);
      if (response.ok) return await createImageBitmap(await response.blob());
    } catch {
      // Some browsers can display WebP but cannot make a bitmap from it.
    }
  }
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

// Each instance record holds origin/size, rotation/progress, paint data
// and optional control point. The carving and its interior stay on the
// GPU. Only the instance records and current paths change between frames.
export async function ocean(gl, image, cancelled) {
  const cleanup = [];
  function dispose() {
    gl.useProgram(null);
    for (const release of cleanup.splice(0)) release();
  }
  function make(type) {
    const handle = gl['create' + type]();
    cleanup.push(() => gl['delete' + type](handle));
    return handle;
  }
  try {
    return await build(gl, image, cancelled, make, dispose);
  } catch (error) {
    dispose();
    throw error;
  } finally {
    image.close?.();
  }
}

async function build(gl, image, cancelled, make, dispose) {
  const stopped = () => cancelled() || gl.isContextLost();
  const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
  // Query the driver before submitting any programs. Synchronous
  // capability checks after a link or a mipmap can drain the GL queue.
  const film = optics(gl, make);
  const angle = gl.getExtension('EXT_texture_filter_anisotropic');
  const anisotropy = angle ? Math.min(2, gl.getParameter(angle.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 1;
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  function program(v, f) {
    const id = make('Program');
    for (const [kind, src] of [
      [gl.VERTEX_SHADER, v],
      [gl.FRAGMENT_SHADER, f],
    ]) {
      const sh = gl.createShader(kind);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      gl.attachShader(id, sh);
      gl.deleteShader(sh);
    }
    gl.linkProgram(id);
    return { id };
  }
  const sky = program(skyV, skyF),
    wash = program(washV, washF),
    solids = program(bodyV, bodyF);
  const folds = program(foldV, foldF),
    jets = program(jetV, jetF),
    air = program(airV, airF),
    dust = program(sprayV, sprayF);
  const wake = program(wakeV, wakeF);
  const refract = program(refractionV, refractionF);
  const caster = program(shadowV, shadowF);
  const resolve = program(skyV, resolveF);
  const programs = [sky, wash, solids, folds, jets, air, dust, resolve, caster, refract, wake];
  // Compile geometry and density while the driver links the shaders.
  if (parallel) gl.flush();
  const plan = await prepareFields(stopped, nextFrame);
  if (stopped() || !plan) return dispose();
  if (parallel) {
    while (!stopped() && programs.some(p => !gl.getProgramParameter(p.id, parallel.COMPLETION_STATUS_KHR))) {
      await nextFrame();
    }
    if (stopped()) return dispose();
  }
  // The settled position uses the same sun as the live Scotch game.
  const mapSize = 1024;
  const shadeMap = make('Framebuffer');
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadeMap);
  gl.activeTexture(gl.TEXTURE9);
  const depth = make('Texture');
  gl.bindTexture(gl.TEXTURE_2D, depth);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, mapSize, mapSize);
  for (const axis of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, axis, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  const shadows = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  // Give the driver the wash and the volume textures on separate
  // frames. The preceding chapter is still moving during these uploads.
  const { models, fields, atlas, rows, deposits, openings, noise, micro, all, banks, receivers } = plan;
  for (const i of [0, 1]) {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, make('Texture'));
    if (i) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 256, 0, gl.RED, gl.UNSIGNED_BYTE, noise);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  gl.flush();
  await nextFrame();
  if (stopped()) return dispose();

  const light = skylight(openings);
  gl.activeTexture(gl.TEXTURE10);
  gl.bindTexture(gl.TEXTURE_2D, make('Texture'));
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, LIGHT_GRID, LIGHT_GRID, 0, gl.RGBA, gl.UNSIGNED_BYTE, light.data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE);

  function field(unit, { data, width, height, depth }, format = gl.R8) {
    const id = make('Texture');
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_3D, id);
    gl.texImage3D(
      gl.TEXTURE_3D,
      0,
      format,
      width,
      height,
      depth,
      0,
      format === gl.R8 ? gl.RED : gl.RGBA,
      gl.UNSIGNED_BYTE,
      data,
    );
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R])
      gl.texParameteri(gl.TEXTURE_3D, axis, gl.CLAMP_TO_EDGE);
    return id;
  }
  function geometry({ vertices, indices }, stride = 16) {
    const vao = make('VertexArray');
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, make('Buffer'));
    gl.bufferData(
      gl.ARRAY_BUFFER,
      vertices instanceof Float32Array ? vertices : new Float32Array(vertices),
      gl.STATIC_DRAW,
    );
    for (let i = 0; i < 2; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
    }
    if (!indices) return { vao, count: vertices.length / 6 };
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, make('Buffer'));
    const short = vertices.length / 6 <= 65536;
    const element = short ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT;
    const typed = short && !(indices instanceof Uint16Array) ? new Uint16Array(indices) : indices;
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, typed, gl.STATIC_DRAW);
    const stream = make('Buffer');
    gl.bindBuffer(gl.ARRAY_BUFFER, stream);
    for (let i = 2; i < 2 + stride / 4; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, stride * 4, (i - 2) * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    return { vao, count: indices.length, stream, stride, element };
  }
  // Once a sheet has stopped rippling its six faces are exactly planar.
  const meshes = { flat: geometry(tile(true)), pawn: geometry(models.pawn) }, cages = {};
  for (const k of TYPES) {
    meshes[k] = geometry(models[k]);
    cages[k] = field(3, fields[k]);
  }
  meshes.S = geometry(tile());
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, make('Texture'));
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, KNOTS, rows, 0, gl.RGBA, gl.FLOAT, atlas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  const flow = currents();
  const inventoryAtMouth = new Float32Array(4);
  for (const b of banks) if (b.cap >= 0) inventoryAtMouth[b.cap] = b.initial;
  const occupants = new Map(all.filter(o => !o.tile).map(o => [o.id, o]));
  field(4, { data: deposits, width: dims[0], height: dims[1], depth: dims[2] }, gl.RGBA8);
  gl.activeTexture(gl.TEXTURE5);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, make('Texture'));
  gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.R8, EXTENT, EXTENT, VARIANTS, 0, gl.RED, gl.UNSIGNED_BYTE, micro);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, axis, gl.CLAMP_TO_EDGE);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  if (angle) gl.texParameterf(gl.TEXTURE_2D_ARRAY, angle.TEXTURE_MAX_ANISOTROPY_EXT, anisotropy);
  gl.flush();
  await nextFrame();
  if (stopped()) return dispose();
  const skins = geometry(grid(12, 12)),
    column = geometry(grid(224, 160));
  const curl = geometry(grid(56, 22), WAKE_STRIDE);
  const paths = [];
  const contacts = new Float32Array(32 * 4);
  const focusLight = lightPool(gl, make, geometry(grid(248, 248), 0), refract);
  const grit = geometry({ vertices: flow.grains });
  // Preserve a full turn across the broad part of each roll, as well
  // as the fine divisions along it. The finest grid still fits in u16.
  const sheet = i => geometry(grid(15 << i, 4 << i, true), 40);
  const sheets = Array.from({ length: 6 }, (_, i) => (i < 5 ? sheet(i) : null));
  for (const b of banks) {
    b.center = [...b.pos];
    // Both the loose layer and every sheet peeling off it must use
    // exactly the same surface. Positive codes select inlet caps.
    b.profile = b.reach ? -b.reach : b.cap + 1;
  }
  gl.bindVertexArray(null);

  for (const p of programs) {
    if (!gl.getProgramParameter(p.id, gl.LINK_STATUS)) {
      const reason =
        gl.getProgramInfoLog(p.id) +
        gl
          .getAttachedShaders(p.id)
          .map(s => gl.getShaderInfoLog(s))
          .join('');
      throw Error(reason);
    }
    p.uniform = {};
    const count = gl.getProgramParameter(p.id, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const { name } = gl.getActiveUniform(p.id, i);
      p.uniform[name] = gl.getUniformLocation(p.id, name);
    }
  }

  // Reuse staging storage across all instance uploads. bufferData
  // copies this range before the next grid reuses it.
  let staging = new Float32Array(4096);
  function batch(mesh, buffer, length = buffer.length) {
    if (!length) return;
    gl.bindVertexArray(mesh.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.stream);
    if (!(buffer instanceof Float32Array)) {
      if (staging.length < length) staging = new Float32Array(Math.max(length, 2 * staging.length));
      staging.set(buffer);
      buffer = staging;
    }
    gl.bufferData(gl.ARRAY_BUFFER, buffer, gl.STREAM_DRAW, 0, length);
    gl.drawElementsInstanced(gl.TRIANGLES, mesh.count, mesh.element, 0, length / mesh.stride);
  }

  const batches = Array.from({ length: 24 }, (_, i) => sheets.map((_, lod) => ({ lod, data: [], depth: i + 0.5 })));
  const layers = [];
  const streams = receivers.map(({ o }) => sheets.map((_, lod) => ({ lod, key: o.kind, data: [], depth: 0 })));
  // Extinction and weighted colour add. Submit all folds of each
  // carving and grid in one draw. Keep the sorted layers for hardware
  // limited to direct alpha compositing.
  const combined = {};
  for (const kind of [...TYPES, 'S']) {
    combined[kind] = sheets.map((_, lod) => ({ lod, key: kind, data: [] }));
  }
  const groups = { S: [], flat: [], pawn: [] };
  for (const k of TYPES) groups[k] = [];
  const states = new Array(all.length);
  const bound = new Set();

  function render(t, w, h, rect, cameraTime = t, night = false, study = null) {
    const room = study?.camera || view(cameraTime, w, h);
    const bed = study?.camera || bedView(w, h, rect);
    const camera = study?.camera || boardView(cameraTime, w, h, rect, room, bed);
    // Clear the water as the ranks move into the deeper part of the shot.
    // Keep the individual material and ink clocks independent of the light.
    const clarity = 1 - .71 * ease(9.46, 10.64, t) * ease(14.6, 13.08, t);
    // Once the inlets close, the wash contains only shoals on the sand.
    // Prepare and draw those in the stationary frame of the bed.
    const currentView = t > 9 ? bed : room;
    const chosen = study?.index;
    const isolate = chosen !== undefined;
    const subject = isolate && receivers[chosen];
    const accept = study?.accept;
    // Test exposure with identical geometry, lighting, LOD and timing.
    // This only scales the sample submitted to optical integration.
    const concentration = study?.concentration ?? 1;
    const W = gl.drawingBufferWidth,
      H = gl.drawingBufferHeight;
    // A bank can interleave the same program dozens of times. The
    // projection and lighting only need to be sent once per frame.
    bound.clear();
    const line = study?.camera ? 0 : waterline(t);
    // Keep small eddies and refracted light alive on the slow passes.
    // The large rolls stay registered with the turns and the waterline.
    const ripple = t + .75 * (formationElapsed(t) - inkSeconds(t));
    const casting = shadows && !isolate && t > IMPACT - 3.72;
    function use({ id, uniform: u }) {
      gl.useProgram(id);
      if (bound.has(id)) return;
      bound.add(id);
      gl.uniform1f(u.t, t);
      if (u.rippleTime) gl.uniform1f(u.rippleTime, ripple);
      if (u.attenuation) gl.uniform1f(u.attenuation, study?.attenuation ?? (study?.camera ? 1 : clarity));
      if (u.uNight) gl.uniform1f(u.uNight, +night);
      if (u.strike) gl.uniform1f(u.strike, IMPACT);
      if (u.bedEye) {
        gl.uniform3fv(u.bedEye, bed.eye);
        gl.uniform4fv(u.bedLens, bed.window);
        gl.uniform3fv(u.bedRight, bed.right);
        gl.uniform3fv(u.bedUp, bed.up);
        gl.uniform3fv(u.bedForward, bed.fwd);
      }
      const lens = id === sky.id ? room : id === wash.id ? currentView : camera;
      gl.uniform3fv(u.eye, lens.eye);
      gl.uniform3fv(u.right, lens.right);
      gl.uniform3fv(u.up, lens.up);
      gl.uniform3fv(u.fwd, lens.fwd);
      gl.uniform4fv(u.lens, lens.window);
      if (u.lightDirection) {
        const project = ([x, y, z]) => -0.445 * x + 0.781 * y + 0.439 * z;
        const x = project(camera.right),
          y = project(camera.up),
          z = -project(camera.fwd);
        gl.uniform4f(u.lightDirection, x, y, z, 1 / Math.hypot(x, y, z + 1));
      }
      gl.uniform2f(u.res, W, H);
      gl.uniform1i(u.grain, 0);
      if (u.wash) gl.uniform1i(u.wash, 1);
      if (u.guides) gl.uniform1i(u.guides, 2);
      if (u.deposits) gl.uniform1i(u.deposits, 4);
      if (u.plate) gl.uniform1i(u.plate, integrate ? 6 : 0);
      if (u.depthMap) gl.uniform1i(u.depthMap, integrate ? 7 : 0);
      if (u.integrate) gl.uniform1i(u.integrate, +integrate);
      if (u.fibres) gl.uniform1i(u.fibres, 5);
      if (u.sectionCut) {
        const intake = study?.received ? 1 : study?.upstream ? -1 : 0;
        const transit = study?.travelling ? 2 : study?.omitTravel ? -2 : 0;
        gl.uniform1i(u.sectionCut, transit || intake);
        gl.uniform1i(u.destination, study?.destination ?? -1);
      }
      if (u.liquidOnly) gl.uniform1i(u.liquidOnly, study?.liquid ? 1 : 0);
      if (u.surface) gl.uniform2f(u.surface, line, w / h);
      if (u.live) gl.uniform1i(u.live, study?.live ? 1 : 0);
      if (u.columns) gl.uniform1i(u.columns, 10);
      if (u.caustics) gl.uniform1i(u.caustics, 11);
      if (u.shadows) gl.uniform1i(u.shadows, 9);
      if (u.casting) gl.uniform1i(u.casting, +casting);
      if (u.cage) gl.uniform1i(u.cage, 3);
    }

    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    if (t > IMPACT - 4.54) focusLight(ripple);
    gl.viewport(0, 0, W, H);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const integrate = !!film && film.begin(W, H);
    if (integrate) gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.SCISSOR_TEST);
    // Allow the reflected crest to lift above the mean water level.
    gl.scissor(0, 0, W, Math.min(H, Math.ceil((1.024 - line) * H)));
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    use(sky);
    for (const r of receivers) {
      const state = states[r.o.index] = pose(r.o, t, camera);
      state.ink = flowAt(r, t);
    }
    const plunge = study?.camera ? view(t, w, h) : currentView;
    flow.prepare(t, plunge, w, h);
    if (t < 13.62) {
      gl.activeTexture(gl.TEXTURE10);
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        LIGHT_GRID,
        LIGHT_GRID,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        light.illuminate(t, banks, receivers, states, flow.caps),
      );
    }
    gl.uniform1f(sky.uniform.studio, isolate ? (subject.o.black ? 1 : 2) : 0);
    gl.uniform2f(sky.uniform.sheetSize, w, h);
    gl.uniform1f(sky.uniform.boardGap, tide(t));
    gl.uniform1f(sky.uniform.surfaceLevel, line);
    layers.length = 0;
    for (const key in groups) groups[key].length = 0;
    if (integrate) {
      for (const key in combined) for (const band of combined[key]) band.data.length = 0;
    } else for (const band of batches) for (const b of band) b.data.length = 0;
    const [fx, fy, ox, oy] = camera.window;
    function project(axis, p) {
      return (p[0] - camera.eye[0]) * axis[0] + (p[1] - camera.eye[1]) * axis[1] + (p[2] - camera.eye[2]) * axis[2];
    }
    // Signed distances to the four sides of the asymmetric frustum.
    // Keep a wide interval for the part still en route. A target can
    // be entirely behind the viewer while the stream crosses the shot.
    const left = 1 / Math.hypot(fx, 1 + ox),
      right = 1 / Math.hypot(fx, 1 - ox);
    const down = 1 / Math.hypot(fy, 1 + oy),
      up = 1 / Math.hypot(fy, 1 - oy);
    function margin(p, d) {
      const x = project(camera.right, p) * fx + d * ox,
        y = project(camera.up, p) * fy + d * oy;
      return Math.min((d + x) * left, (d - x) * right, (d + y) * down, (d - y) * up, d - 0.04, (isolate ? 55 : 30) - d);
    }
    // Start each finer grid with its new rows collapsed onto their
    // parents. Geometry and material coordinates subdivide together.
    const level = size => Math.min(5, Math.max(isolate ? 4 : 0, Math.ceil(Math.log2(size / 89))));
    const subdivide = (size, i) => (i > (isolate ? 4 : 0) ? ease(1, 1.415, size / (89 << (i - 1))) : 1);
    // The small, fast curvature at a fresh inlet is best sampled
    // before the rest of the board has started to occupy the view.
    const entry = isolate ? 0 : ease(5.78, 3.79, t);
    const compact = isolate ? 0 : compactView(w, h);
    const quality = 1 - 0.31 * compact;
    function pixels(r, d) {
      return (0.5 * quality * H * fy * r) / Math.max(0.5, d);
    }
    function loose(b, mass, phase) {
      const d = b.depth;
      if (!b.visible || mass <= 0 || study?.travelling) return;
      const size = b.footprint,
        lod = level(size);
      const group = integrate ? combined.P[lod] : batches[Math.max(0, Math.min(23, Math.floor(d)))][lod];
      group.data.push(
        0,
        0,
        0,
        1,
        0,
        0,
        0,
        0,
        +b.black,
        0,
        1,
        b.seed,
        -1,
        mass * concentration,
        1,
        phase,
        ...b.center,
        b.radius,
        b.bearing,
        b.tilt,
        b.seed,
        1,
        0,
        1,
        1,
        subdivide(size, lod),
        0,
        0,
        0,
        1,
        0,
        0,
        0,
        0,
        b.cap + 1,
        0,
        0,
        b.profile,
      );
    }
    for (const b of banks) {
      if (study?.surface || (accept && !accept(b))) {
        b.rest = 0;
        continue;
      }
      bankPosition(b, t, flow.caps, b.center);
      fromChannel(b.center, room, camera);
      b.depth = project(camera.fwd, b.center);
      // A long fold can lead the turn while its centre is still well
      // outside the frustum. Include the extra reach of its curled ends
      // in both the visibility test and the smooth detail falloff.
      const length = b.reach || b.radius;
      const edge = (margin(b.center, b.depth) + 1.5 * (length - b.radius)) / b.radius;
      b.visible = edge > -2.21;
      const stock = b.cap < 0 ? null : inventory(b, t);
      b.entry = stock ? stock.share : 1;
      b.rest = 0;
      const reach =
        pixels(
          length,
          Math.max(
            b.depth,
            b.radius * 0.65,
            Math.abs(project(camera.right, b.center)) * 0.83,
            Math.abs(project(camera.up, b.center)) * 0.78,
          ),
        ) *
        (1.23 + 0.18 * ease(9.2, 6, b.depth));
      if (isolate) b.footprint = b.travel = reach;
      else {
        const focus = 0.14 + 0.86 * ease(-1.38, 0.07, edge);
        const depth = 0.37 + 0.63 * ease(13.5, 5, b.depth);
        // Match resolution across the common skin and its departing
        // layers. Gradually release subdivisions as the source drains.
        let load = b.free;
        if (b.take > 0.1 * b.free) {
          for (const f of b.folds) {
            const ink = states[f.owner].ink;
            if (ink < f.depart + f.peel) load += f.mass * (1 - ease(f.depart, f.depart + f.peel, ink));
          }
        }
        // As in prepare(), keep the subdivision budget in sheet units.
        load *= 0.15 / SUPPLY;
        const density = load / (b.radius * b.radius);
        const strength = 0.54 + 0.46 * ease(0.022, 0.192, density);
        // Even a crest behind the lens can roll over the shoulder.
        // In reach of the camera, resolve the large tangent *edge*
        // independently of where the bank's centre projects.
        const x = project(camera.right, b.center),
          y = project(camera.up, b.center);
        const range = Math.hypot(x, y, b.depth) / b.radius;
        const near = ease(2.54, 1.54, range) * ease(-1.92, -0.89, edge);
        const hot = ease(0.02, 0.18, density);
        // Preserve the turn of a high-contrast curl even when only
        // its silhouette projects through a gap in the foreground.
        const contour = ease(-0.34, 0.33, edge) * ease(12.35, 9.7, b.depth);
        const bight = Math.min(552 * quality, 2.77 * reach) * contour * (0.47 + 0.53 * hot);
        b.travel = Math.max(
          bight,
          Math.min(1.68 * reach * focus * depth * strength, 352 + 329 * ease(0.097, 0.275, load)),
          near * (0.705 + 0.295 * hot) * Math.min(1328, H * fy * 1.39 * quality),
        );
        // Grazing turns of a nearby, dense sheet often span the
        // entire frame. Subdivide the whole roll until it peels away.
        const strong = ease(0.028, 0.154, density);
        const bright = ease(9.2, 4.5, b.depth) * ease(-1.32, -0.17, edge);
        const detail = reach * (1.55 + 1.21 * strong) * bright + b.travel * 0.33 * strong;
        // At arm's length the outer lip can stretch almost all the
        // way across the lens. Reserve the last subdivision for those
        // high-contrast banks, easing through the same paired grid.
        const limit = 1380 + 861 * ease(1.56, 1.17, range) * ease(0.041, 0.076, density);
        // Resolve the surface as one before its layers separate.
        const lip = ease(2.32, 1.4, range) * ease(-1.11, -0.36, edge);
        const scale = 0.46 + 0.54 * Math.max(lip, 0.34 * contour);
        const fine = 0.52 + 0.48 * ease(0.005, 0.032, density);
        // A foreshortened fold can span hundreds of pixels even when
        // the bank itself is small. Its exterior needs enough samples
        // to turn a full curl, particularly on tall displays.
        const rim = ease(-1.52, -0.16, edge) * ease(16.1, 8.9, b.depth);
        const budget = 565 * length / b.radius;
        const arc = rim * Math.min(budget, reach * (3.51 + 1.55 * entry + 0.182 * compact)) * (0.62 + 0.38 * fine);
        const detailScale = 1 + entry * (b.cap >= 0 ? 1.86 : 0.207);
        b.travel = Math.max(b.travel, 0.79 * arc) * detailScale;
        b.footprint = Math.max(arc, fine * scale * Math.max(b.travel, Math.min(limit, detail) * detailScale));
      }
      if (!b.visible || study?.received || (isolate && (!study.ambient || !subject.pools.includes(b)))) continue;
      const free = stock ? stock.unclaimed : b.free;
      // The spare skin belongs to the deep reservoirs alone. Within
      // the passage all remaining pigment travels on assigned sheets.
      b.rest = b.independent ? free : free * 0.32;
      if (free > b.rest) loose(b, free - b.rest, b.seed - 1.19);
    }
    for (const body of receivers) {
      const { o, start, stop } = body;
      if (isolate && (chosen !== o.index || study.reserveOnly)) continue;
      if (states[o.index].size <= .001) continue;
      const p = states[o.index],
        ink = p.ink,
        span = stop - start,
        g = clamp((ink - start) / span);
      const supply = p.supply ?? 1;
      const kind = o.kind,
        height = body.height;
      const centre = localPoint([0, o.tile ? 0 : height * 0.5, 0], p);
      const d = project(camera.fwd, centre);
      const edge = margin(centre, d) / p.size;
      const seen = edge > -(o.tile ? 1.31 : 0.69 * height + 0.215);
      const focus = isolate ? 1 : ease(-0.48, 0.32, edge);
      if (ink >= body.firstSet && seen && !study?.liquid && !study?.core && study?.pulse === undefined) {
        const key = o.tile && g === 1 ? 'flat' : o.star && kind === 'P' ? 'pawn' : kind;
        const occupant = o.tile ? occupants.get(o.id) : o;
        const down = occupant ? ease(occupant.land - 0.32, occupant.land, t) : 0;
        const record = [
          ...p.pos,
          p.size,
          ...p.rot,
          g,
          +o.black,
          +o.tile,
          height,
          o.seed,
          o.land,
          o.index,
          down,
          role[kind],
        ];
        groups[key].push(...record);
      }
      if (ink >= stop || study?.surface) continue;
      const bands = integrate ? combined[kind] : streams[o.index];
      if (!integrate) for (const band of bands) band.data.length = 0;
      const distance = Math.max(
        d,
        0.76 * p.size,
        Math.abs(project(camera.right, centre)) * 0.79,
        Math.abs(project(camera.up, centre)) * 0.77,
      );
      const screen = pixels((o.tile ? 1 : height) * p.size, distance);
      const lodScale = isolate ? 1 : (0.145 + 0.855 * focus) * (0.48 + 0.52 * ease(13, 5, d));
      const feature = featured(o);
      const subjectScale = feature ? 1 : o.tile ? 0.363 : 0.465;
      // In a close pass only a fraction of the body projects on the
      // window. Saturate smoothly as more slides past its edges.
      // A smaller subject still needs to resolve a muzzle or a mitre.
      // Spend the extra samples on the parts inside the near turns.
      const projected = screen * subjectScale * lodScale;
      const fine = feature && !o.tile && !isolate ? ease(10, 4, d) * focus * ease(517, 175, projected) : 0;
      const detail = 0.076 + compact * (o.guard ? 1.204 : 0.444);
      const image = projected * (1 + fine * (detail + 0.77 * entry));
      const demand = isolate ? image : image / Math.sqrt(Math.hypot(1, (image / 703) ** 2));
      for (const fold of body.folds) {
        const { bank: b, guide, depart, arrive, sweep, phase, mass } = fold;
        if (study?.pulse !== undefined && study.pulse !== fold.pulse) continue;
        if (study?.received && ink <= arrive) continue;
        if ((study?.upstream || study?.travelling) && ink >= arrive + sweep) continue;
        if (accept && !accept(b)) continue;
        if (ink <= depart) {
          b.rest += supply * mass * supplied(fold, b.entry);
          continue;
        }
        if (!seen && ink > arrive + sweep) continue;
        if (!seen && !b.visible && d < -p.size && b.depth < 0) continue;
        const moving = ease(depart, arrive + sweep, ink);
        const signal = isolate ? 1 : fold.detail;
        const target = signal * fold.extent * demand;
        const pulled = 4 * moving * (1 - moving);
        // As the racing lip leaves the bank it has a much smaller
        // projected section than the freely curling layer.
        const lip = isolate ? 1 : 1 - (feature ? 0.36 : 0.76) * ease(0, 0.29, moving);
        const release = ease(0, 0.056, moving);
        const channel = isolate ? b.travel : feature ? b.travel * (0.71 + 0.29 * signal) : Math.min(505, b.travel);
        const coasting = b.footprint + release * (channel - b.footprint);
        const grid =
          (1 - moving) * coasting * lip + moving * target + pulled * Math.min(111, screen * (feature ? 0.21 : 0.047));
        // The lip can turn in front of the lens even though its two
        // ends project outside the frame. Keep the strain resolved.
        const reach = Math.max(b.travel, screen * lodScale);
        const size =
          feature && !isolate ? grid + pulled * Math.min(225 * quality, 0.51 * reach) * signal * fold.stretch : grid;
        const lod = level(size);
        bands[lod].data.push(
          ...p.pos,
          p.size,
          ...p.rot,
          g,
          +o.black,
          o.index,
          height,
          o.seed,
          guide.row,
          supply * mass * concentration,
          fold.orbit,
          phase,
          ...b.center,
          b.radius,
          b.bearing,
          b.tilt,
          b.seed,
          fold.turn,
          (depart - start) / span,
          (arrive - start) / span,
          sweep / span,
          subdivide(size, lod),
          role[kind],
          fold.laps,
          b.independent ? -1.19 : 0,
          -span,
          ...fold.bend,
          (fold.flip ? -fold.peel : fold.peel) / span,
          fold.inlet,
          fold.run / span,
          guide.time,
          b.profile,
        );
      }
      if (!integrate)
        for (const band of bands)
          if (band.data.length) {
            band.depth = d;
            layers.push(band);
          }
    }
    // Before separation, coincident layers see identical strain. Sum
    // their optical depths and tessellate that common surface only once.
    for (const b of banks) {
      if (b.rest > 0) loose(b, b.rest, b.independent ? b.seed - 1.19 : b.seed);
    }
    if (!integrate) for (const band of batches) for (const b of band) if (b.data.length) layers.push(b);

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    if (casting) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadeMap);
      gl.disable(gl.SCISSOR_TEST);
      gl.viewport(0, 0, mapSize, mapSize);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      use(caster);
      for (const k of TYPES) batch(meshes[k], groups[k]);
      batch(meshes.pawn, groups.pawn);
      if (integrate) film.begin(W, H);
      else gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      gl.enable(gl.SCISSOR_TEST);
    }
    use(solids);
    // Give the wet lacquer the actual time and position of every
    // touchdown. A wave can reach the neighbours of its own square.
    let count = 0;
    if (!isolate && t > 12 && t < IMPACT + .23) {
      for (const o of occupants.values()) {
        const dt = t - o.land;
        if (dt < -.06 || dt > .42) continue;
        const force = o.kind === 'P' ? .61 : o.kind === 'K' ? 1.36 : .89;
        contacts[count++] = o.x;
        contacts[count++] = o.z;
        contacts[count++] = .28 + 4.38 * dt;
        contacts[count++] = force * ease(-.06, .004, dt) * ease(.42, .012, dt);
      }
    }
    gl.uniform1i(solids.uniform.landings, count / 4);
    if (count) gl.uniform4fv(solids.uniform['waves[0]'], contacts, 0, count);
    for (const key in groups) batch(meshes[key], groups[key]);
    if (t > 11.49 && !isolate) {
      const r = ease(11.49, 13.04, t);
      batch(meshes.flat, [0, tide(t) - 0.119 - (1 - r) * 1.6, 0, 2 * BED.half * r, 0, 0, 0, 1, 1, 2, 1, 0, 0, 0, 0, 0]);
    }
    if (integrate && study?.coverage) film.coverage(study.coverage);
    gl.disable(gl.CULL_FACE);
    gl.depthMask(false);
    // The nearest carving stores radiance and the fraction of it
    // transmitted through the water. Light the rest of that ray with
    // the *actual* background, even at the far side of a pool of light.
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE_MINUS_DST_ALPHA, gl.ONE);
    gl.bindVertexArray(null);
    use(sky);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const { wash: plumes, depths, jets: cores, history, flux, falling } = flow.buffers();
    if (!isolate && !study?.dry && t < 3.78 && cores.length) {
      use(air);
      for (let j = 0; j < Math.min(192, cores.length); j += 96) {
        gl.uniform4f(air.uniform.entry, cores[j], cores[j + 1], cores[j + 2], cores[j + 4]);
        gl.uniform4f(air.uniform.tip, cores[j + 12], cores[j + 13], cores[j + 14], cores[j + 10]);
        gl.drawArrays(gl.POINTS, 0, 124);
      }
    }
    if (t > WAKE_START && t < IMPACT && !isolate && !study?.dry && !study?.surface) {
      paths.length = 0;
      for (const r of receivers) traceWake(paths, r, states[r.o.index], t, camera);
      use(wake);
      batch(curl, paths);
    }
    let next = 0;
    function banksUntil(depth) {
      if (isolate || study?.dry || study?.surface) return;
      let end = next;
      while (end < depths.length && depths[end] >= depth) end++;
      if (end === next) return;
      use(wash);
      batch(skins, plumes.subarray(16 * next, 16 * end));
      next = end;
    }
    function inlet() {
      if (!falling || study?.dry || study?.surface || study?.received || study?.travelling) return;
      use(jets);
      if (isolate)
        for (const bank of subject.pools) {
          if (bank.cap >= 0) inletStudy(bank, t, flux, study);
        }
      gl.uniform2fv(jets.uniform['feedRadius[0]'], history);
      gl.uniform4fv(jets.uniform['entryRate[0]'], flux);
      gl.uniform4fv(
        jets.uniform.budget,
        concentration === 1 ? inventoryAtMouth : inventoryAtMouth.map(x => x * concentration),
      );
      gl.uniform3fv(jets.uniform.acrossJet, plunge.right);
      gl.uniform3fv(jets.uniform.intoJet, plunge.fwd);
      if (!isolate && !accept) return batch(column, cores);
      for (let i = 0; i < cores.length; i += 96) {
        const bank = banks.find(b => b.cap === cores[i + 10]);
        if (isolate && !subject.pools.includes(bank)) continue;
        if (!accept || accept(bank)) batch(column, cores.slice(i, i + 96));
      }
    }
    layers.sort((a, b) => b.depth - a.depth);
    if (integrate) {
      banksUntil(-Infinity);
      film.integrate();
      inlet();
      use(folds);
      gl.activeTexture(gl.TEXTURE3);
      for (const kind in combined) {
        gl.bindTexture(gl.TEXTURE_3D, cages[kind] || cages.P);
        for (const band of combined[kind])
          if (band.data.length) batch((sheets[band.lod] ??= sheet(band.lod)), band.data);
      }
    } else {
      for (const layer of layers) {
        banksUntil(layer.depth);
        use(folds);
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_3D, cages[layer.key] || cages.P);
        batch((sheets[layer.lod] ??= sheet(layer.lod)), layer.data);
      }
    }
    banksUntil(-Infinity);
    if (integrate) {
      film.finish(study?.thickness);
      gl.bindVertexArray(null);
      use(resolve);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }
    if (!integrate) inlet();
    if (!integrate && (line > 0 || (study?.live && t > IMPACT + 0.5))) {
      gl.bindVertexArray(null);
      gl.disable(gl.DEPTH_TEST);
      gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
      use(resolve);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.enable(gl.DEPTH_TEST);
    }
    if (!isolate && t >= IMPACT && t < IMPACT + 0.97) {
      use(dust);
      gl.uniform1f(dust.uniform.height, H);
      gl.bindVertexArray(grit.vao);
      gl.drawArrays(gl.POINTS, 0, grit.count);
    }
    gl.bindVertexArray(null);
  }
  await nextFrame();
  // Warm up vertex layouts and blend modes behind the prints. Let the
  // browser return to the reel between compiles, with no sync readback.
  for (const cue of [2.65, 5.72, 13.4]) {
    if (stopped()) return dispose();
    render(cue, 300, 150, [104, 20, 132, 110]);
    gl.flush();
    await nextFrame();
  }
  return { render, dispose };
}
