import { formation, maySet, maySeal, filmV, filmF, shellSamples, shellV, shellF } from './condensation.js';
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
      // The grid winds towards its negative normal. Reverse the three
      // positive faces so each translucent square has one front surface.
      if (side > 0) ix.reverse();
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

// Project a broad patch of transmitted light through the channel.
// Average approaching subjects of the same pigment to avoid a jump
// when two of them exchange places. The actual camera is untouched.
function backlight(all, states, camera, t) {
  const pools = [[0, 0, 0], [0, 0, 0]];
  const [fx, fy, ox, oy] = camera.window;
  for (const o of all) {
    if (!o.star || o.tile) continue;
    const { pos, size, g } = states[o.index];
    const v = pos.map((x,i) => x - camera.eye[i]);
    v[1] += size * TALL[o.kind] * .54;
    const dot = a => a[0]*v[0] + a[1]*v[1] + a[2]*v[2];
    const depth = dot(camera.fwd);
    if (depth <= .1) continue;
    const x = .5 + .5 * (fx*dot(camera.right)/depth + ox);
    const y = .5 + .5 * (fy*dot(camera.up)/depth + oy);
    const weight = ease(0,.55,g)*ease(7.6,3.,depth)*ease(.82,.41,Math.max(Math.abs(x-.5),Math.abs(y-.5)));
    const pool = pools[+o.black];
    pool[0] += weight*x;
    pool[1] += weight*y;
    pool[2] += weight;
  }
  // At the plunge the two inlets are still tied to the prints.
  for (let i=0; i<2; i++) {
    const pool = pools[i], w = 1-ease(2.96, 4.07, t);
    pool[0] = (pool[0]+w*(i ? .31 : .78))/(.001+pool[2]+w);
    pool[1] = (pool[1]+w*.53)/(.001+pool[2]+w);
    pool[2] = Math.min(1, pool[2]+w)*ease(12.35,10.84,t);
  }
  return pools;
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
  // the atlas too early can block that shot on the shader links.
  const shells = program(shellV, shellF), films = program(filmV, filmF);
  const programs = [sky, wash, solids, threads, jets, dust, shells, films];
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

  function geometry({ vertices, indices }, instanced = false) {
    const vao = make('VertexArray');
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, make('Buffer'));
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
    for (let i = 0; i < 2; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
    }
    if (!indices && !instanced) return { vao, count: vertices.length / 6 };
    if (indices) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, make('Buffer'));
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(indices), gl.STATIC_DRAW);
    }
    const stream = make('Buffer');
    gl.bindBuffer(gl.ARRAY_BUFFER, stream);
    for (let i = 2; i <= 5; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 64, (i - 2) * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    return { vao, count: indices?.length ?? vertices.length / 6, stream };
  }
  // Once a sheet has stopped rippling its six faces are exactly planar.
  const meshes = { flat: geometry(tile(true)) }, samples = {};
  // Leave room for the reel to draw between cold mesh builds. Keep the
  // seeded order identical on fast seeks and on slower devices.
  for (const k of [...TYPES, 'S']) {
    await nextFrame();
    if (stopped()) return dispose();
    const piece = k === 'S' ? tile() : sculpt(k);
    meshes[k] = geometry(piece);
    if (k === 'S') samples[k] = geometry({ vertices: shellSamples(piece, 2400, 769 + role[k]) }, true);
  }
  await nextFrame();
  if (stopped()) return dispose();
  const skins = geometry(grid(12, 12)),
    strand = geometry(grid(68, 7)),
    ribbon = geometry(grid(48, 16)),
    column = geometry(grid(86, 24));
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

  function batch(mesh, buffer, points = 0) {
    if (!buffer.length) return;
    gl.bindVertexArray(mesh.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.stream);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      buffer instanceof Float32Array ? buffer : new Float32Array(buffer),
      gl.STREAM_DRAW
    );
    if (points) gl.drawArraysInstanced(gl.POINTS, 0, points, buffer.length / 16);
    else gl.drawElementsInstanced(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0, buffer.length / 16);
  }

  function render(t, w, h, rect, cameraTime = t, night = false) {
    const camera = view(cameraTime, w, h, rect);
    const W = gl.drawingBufferWidth,
      H = gl.drawingBufferHeight;
    // A bank can interleave the same program dozens of times. The
    // projection and lighting only need to be sent once per frame.
    const bound = new Set();
    function use({ id, uniform: u }) {
      gl.useProgram(id);
      if (bound.has(id)) return;
      bound.add(id);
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
      if (u.wash) gl.uniform1i(u.wash, 1);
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
    const states = all.map(o => pose(o, t));
    const [shade, light] = backlight(all, states, camera, t);
    gl.uniform3fv(sky.uniform.carbonLight, light);
    gl.uniform3fv(sky.uniform.ivoryShade, shade);
    gl.uniform2f(sky.uniform.sheetSize, w, h);
    gl.uniform1f(sky.uniform.boardGap, tide(t));
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    const groups = { S: [], flat: [] }, forming = [], coils = [];
    for (const k of TYPES) groups[k] = [];
    flow.prepare(t, camera, w, h, states);
    for (const o of all) {
      const p = states[o.index];
      const pull = flow.supply(o, p, t, coils);
      const height = TALL[o.kind] || 1;
      if (p.g <= 0) continue;
      const g = formation(o, t, p.g);
      const key = o.tile && g === 1 ? 'flat' : o.kind;
      // Once the tile is flat the supplying stream is gone. Reuse its
      // first coordinate for the passing reflection at touchdown.
      const motion = o.tile && g === 1 ? [o.land, 0, 0] :
        pull ?? (o.star ? [0, 0, 0] : [o.hand, .15, -.48]);
      const body = [...p.pos, p.size, ...p.rot, g, +o.black, +o.tile, height, o.seed,
        ...motion, o.tile && !o.star ? 0 : role[o.kind]];
      if (g === 1) {
        groups[key].push(...body);
        continue;
      }
      // Only introduce a new layer for a shell within reach of the lens.
      // Leave room for its spinning folds outside the carved silhouette.
      const project = basis => basis.reduce((sum,v,j) => sum + v*(p.pos[j]-camera.eye[j]),0);
      const depth = project(camera.fwd), margin = p.size*(height+1.38);
      const [fx, fy, x, y] = camera.window;
      if (depth < -margin || Math.abs(project(camera.right)+depth*x/fx) > depth/fx+margin ||
          Math.abs(project(camera.up)+depth*y/fy) > depth/fy+margin) continue;
      if (o.tile) {
        if (g >= .78) groups[key].push(...body);
        forming.push({ depth: depth-.37*p.size, key, body, count: o.star ? samples.S.count : 280 });
        continue;
      }
      if (maySeal(g)) groups[key].push(...body);
      // Interleave the back and front of the volume with the current.
      // Outer films stay farthest from the core on both sides.
      const near = [], far = [], tails = [];
      const fold = i => [...body.slice(0, 12), i, o.hand, role[key], +o.star];
      if (o.star) {
        for (let i = 0; i < 3; i++) {
          const row = fold(i);
          near.push(...row);
          far.unshift(...row);
        }
        if (g < .92) for (let i = 3; i < 10; i++) tails.push(...fold(i));
      } else {
        near.push(...fold(2));
      }
      const middle = depth - camera.fwd[1]*height*p.size*.5;
      if (far.length) forming.push({ depth: middle+.19*p.size, key, layers: far, back: true });
      if (tails.length) forming.push({ depth: middle, tails });
      forming.push({ depth: middle-.19*p.size, key, layers: near, body, both: !o.star });
    }
    const { wash: plumes, depths, jets: cores, history } = flow.buffers();
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.CULL_FACE);
    use(solids);
    gl.uniform1i(solids.uniform.translucent, 0);
    for (const key in groups) batch(meshes[key], groups[key]);
    // Lower rail is forged beneath the floating squares.
    if (t > IMPACT - 2.48) {
      const r = ease(IMPACT - 2.48, IMPACT - .88, t);
      batch(meshes.flat, [0, tide(t) - 0.119 - (1 - r) * 1.6, 0, 2 * BED.half * r, 0, 0, 0, 1, 1, 2, 1, 0, 0, 0, 0, 0]);
    }

    gl.disable(gl.CULL_FACE);
    gl.depthMask(false);
    use(threads);
    batch(strand, coils);
    let next = 0;
    function banks(end) {
      if (end === next) return;
      use(wash);
      batch(skins, plumes.subarray(16*next,16*end));
      next = end;
    }
    // Sort the unsealed surfaces into the same back-to-front sequence as
    // the banks. A translucent shell should never punch a hole in the mist.
    forming.sort((a,b) => b.depth-a.depth);
    for (const { depth, key, body, count, layers, tails, back, both } of forming) {
      let end=next;
      while (end<depths.length && depths[end]>=depth) end++;
      banks(end);
      if (tails) {
        use(films);
        batch(ribbon, tails);
        continue;
      }
      if (!both) gl.enable(gl.CULL_FACE);
      if (layers) {
        gl.cullFace(back ? gl.FRONT : gl.BACK);
        use(films);
        batch(meshes[key], layers);
        gl.cullFace(gl.BACK);
      }
      if (body && (count || maySet(body[7]))) {
        if (both) gl.enable(gl.CULL_FACE);
        use(solids);
        gl.uniform1i(solids.uniform.translucent, 1);
        batch(meshes[key], body);
      }
      gl.disable(gl.CULL_FACE);
      if (count) {
        use(shells);
        gl.uniform1f(shells.uniform.height, H);
        batch(samples[key], body, count);
      }
    }
    banks(depths.length);
    if (cores.length) {
      use(jets);
      gl.uniform2fv(jets.uniform['feedRadius[0]'], history);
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
  // WebKit defers the Metal pipeline for each blend and vertex layout
  // until its first draw, even after LINK_STATUS. Exercise the inlet,
  // wet carvings and flat board at the hidden canvas's initial size.
  // No readback or synchronous wait on the scroll path.
  for (const cue of [2.65, 5.72, 13.4]) {
    if (stopped()) return dispose();
    render(cue, 300, 150, [104, 20, 132, 110]);
    gl.flush();
    await nextFrame();
  }
  return { render, dispose };
}
