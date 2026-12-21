import { TYPES, TALL } from '../staunton.js';
import { sculpt } from './sculpt.js';
import { BED, cast, IMPACT, pose, random, tide, view, ease } from './passage.js';
import { waterline } from './prints.js';
import { currents } from './currents.js';
import { skyV, skyF, washV, washF, sprayV, sprayF } from './light.js';
import { bodyV, bodyF, threadV, jetV, jetF, role } from './matter.js';

function grid(cols, rows) {
  const vertices = [],
    indices = [];
  for (let y = 0; y <= rows; y++)
    for (let x = 0; x <= cols; x++) {
      const j = vertices.length / 6;
      vertices.push(x / cols, y / rows, 0, 0, 0, 0);
      if (x * y) indices.push(j - cols - 2, j - 1, j, j, j - cols - 1, j - cols - 2);
    }
  return { vertices, indices };
}

function tile(flat = false) {
  const vertices = [],
    indices = [];
  for (let axis = 0; axis < 3; axis++)
    for (const side of [-1, 1]) {
      const steps = flat ? 1 : axis === 1 ? 18 : 12;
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
      for (const i of ix) indices.push(i + base);
    }
  return { vertices, indices };
}

export async function loadWash() {
  const img = new Image();
  img.src = import.meta.resolve?.('./wash.webp') ?? new URL('./wash.webp', import.meta.url);
  await img.decode();
  return img;
}

// Each instance record holds origin/size, rotation/progress, paint data
// and optional control point. The only GPU uploads per draw are these
// records, even when all 96 bodies are on screen.
export async function ocean(gl, image, cancelled) {
  const cleanup = [];
  const dispose = () => cleanup.splice(0).forEach(fn => fn());
  const stopped = () => cancelled() || gl.isContextLost();
  const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  function make(type) {
    const handle = gl['create' + type]();
    cleanup.push(() => gl['delete' + type](handle));
    return handle;
  }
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
  const threads = program(threadV, bodyF),
    jets = program(jetV, jetF),
    dust = program(sprayV, sprayF);
  // The prints are still unfurling when the sea is prepared. Uploading
  // the atlas too early can block that shot on all six shader links.
  const programs = [sky, wash, solids, threads, jets, dust];
  if (parallel) {
    gl.flush();
    while (!stopped() && programs.some(p => !gl.getProgramParameter(p.id, parallel.COMPLETION_STATUS_KHR))) {
      await nextFrame();
    }
    if (stopped()) return dispose();
  }
  const rng = random(613);
  const pixels = Uint8Array.from({ length: 65536 }, () => rng() * 256);
  for (const i of [0, 1]) {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, make('Texture'));
    if (i) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 256, 0, gl.RED, gl.UNSIGNED_BYTE, pixels);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  function geometry({ vertices, indices }) {
    const vao = make('VertexArray');
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, make('Buffer'));
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
    for (let i = 0; i < 2; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
    }
    if (!indices) return { vao, count: vertices.length / 6 };
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, make('Buffer'));
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(indices), gl.STATIC_DRAW);
    const stream = make('Buffer');
    gl.bindBuffer(gl.ARRAY_BUFFER, stream);
    for (let i = 2; i <= 5; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 64, (i - 2) * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    return { vao, count: indices.length, stream };
  }
  // Once a sheet has stopped rippling its six faces are exactly planar.
  const meshes = { S: geometry(tile()), flat: geometry(tile(true)) };
  // Leave room for the reel to draw between cold mesh builds. Keep the
  // seeded order identical on fast seeks and on slower devices.
  for (const k of TYPES) {
    await nextFrame();
    if (stopped()) return dispose();
    meshes[k] = geometry(sculpt(k));
  }
  await nextFrame();
  if (stopped()) return dispose();
  const skins = geometry(grid(12, 12)),
    strand = geometry(grid(68, 7)),
    column = geometry(grid(56, 8));
  const spray = [];
  for (let i = 0; i < 2800; i++)
    spray.push(16 * rng() - 8, 11 * rng() - 5, 27 * rng() - 11, 0.003 + 0.012 * rng() ** 3, +!!(rng() > 0.27), 0);
  const specks = geometry({ vertices: spray });
  const all = cast(),
    flow = currents(all),
    grit = geometry({ vertices: flow.grains });
  gl.bindVertexArray(null);

  for (const p of programs) {
    if (!gl.getProgramParameter(p.id, gl.LINK_STATUS)) {
      const reason =
        gl.getProgramInfoLog(p.id) +
        gl
          .getAttachedShaders(p.id)
          .map(s => gl.getShaderInfoLog(s))
          .join('');
      dispose();
      throw Error(reason);
    }
    p.uniform = {};
    const count = gl.getProgramParameter(p.id, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const { name } = gl.getActiveUniform(p.id, i);
      p.uniform[name] = gl.getUniformLocation(p.id, name);
    }
  }

  function batch(mesh, buffer) {
    if (!buffer.length) return;
    gl.bindVertexArray(mesh.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.stream);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      buffer instanceof Float32Array ? buffer : new Float32Array(buffer),
      gl.STREAM_DRAW
    );
    gl.drawElementsInstanced(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0, buffer.length / 16);
  }

  function render(t, w, h, rect, cameraTime = t, night = false) {
    const camera = view(cameraTime, w, h, rect);
    const W = gl.drawingBufferWidth,
      H = gl.drawingBufferHeight;
    function use({ id, uniform: u }) {
      gl.useProgram(id);
      gl.uniform1f(u.t, t);
      if (u.uNight) gl.uniform1f(u.uNight, +night);
      if (u.strike) gl.uniform1f(u.strike, IMPACT);
      gl.uniform3fv(u.eye, camera.eye);
      gl.uniform3fv(u.right, camera.right);
      gl.uniform3fv(u.up, camera.up);
      gl.uniform3fv(u.fwd, camera.fwd);
      gl.uniform4fv(u.lens, camera.window);
      gl.uniform2f(u.res, W, H);
      gl.uniform1i(u.grain, 0);
    }

    gl.viewport(0, 0, W, H);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, 0, W, Math.ceil((1 - waterline(t)) * H));
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    use(sky);
    gl.uniform2f(sky.uniform.sheetSize, w, h);
    gl.uniform1f(sky.uniform.boardGap, tide(t));
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    const groups = { S: [], flat: [] },
      coils = [];
    for (const k of TYPES) groups[k] = [];
    const states = all.map(o => pose(o, t));
    flow.prepare(t, camera, w, h, states);
    for (const o of all) {
      const p = states[o.index];
      const pull = flow.supply(o, p, t, coils);
      const height = TALL[o.kind] || 1;
      if (p.g <= 0) continue;
      const key = o.tile && p.g === 1 ? 'flat' : o.kind;
      // The nine foreground shapes carry the current’s local traction
      // vector and their profile index. The distant set keeps its swell.
      const motion = o.star ? pull ?? [0, 0, 0] : [1 - ease(1.9, 6.4, o.start), 0, 0];
      groups[key].push(...p.pos, p.size, ...p.rot, p.g, +o.black, +o.tile, height, o.seed,
        ...motion, o.star ? role[o.kind] : 0);
    }
    const { wash: plumes, jets: cores, history } = flow.buffers();
    gl.enable(gl.DEPTH_TEST);
    use(threads);
    batch(strand, coils);
    use(solids);
    for (const key in groups) batch(meshes[key], groups[key]);
    // Lower rail is forged beneath the floating squares.
    if (t > IMPACT - 2.48) {
      const r = ease(IMPACT - 2.48, IMPACT - .88, t);
      batch(meshes.flat, [0, tide(t) - 0.119 - (1 - r) * 1.6, 0, 2 * BED.half * r, 0, 0, 0, 1, 1, 2, 1, 0, 0, 0, 0, 0]);
    }

    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    use(wash);
    gl.uniform1i(wash.uniform.wash, 1);
    batch(skins, plumes);
    if (cores.length) {
      use(jets);
      gl.uniform2fv(jets.uniform['feedRadius[0]'], history);
      gl.uniform1i(jets.uniform.wash, 1);
      batch(column, cores);
    }
    if (t < IMPACT - 2.72 || (t >= IMPACT && t < IMPACT + .97)) {
      const points = t >= IMPACT ? grit : specks;
      use(dust);
      gl.uniform1f(dust.uniform.height, H * ease(1.5, 2.54, t));
      gl.bindVertexArray(points.vao);
      gl.drawArrays(gl.POINTS, 0, points.count);
    }
    gl.bindVertexArray(null);
  }
  return { render, dispose };
}
