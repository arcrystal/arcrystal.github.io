// WebKit can postpone Metal pipeline compilation until the first draw.
// This disposable context has no scene resources. One pixel and one
// instance are enough to build each pipeline without blocking the page.
function target(gl, depth, half = false) {
  const fb = gl.createFramebuffer();
  if (!fb) return null;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  function attach(point, format) {
    const buffer = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
    gl.renderbufferStorage(gl.RENDERBUFFER, format, 1, 1);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, point, gl.RENDERBUFFER, buffer);
  }
  attach(gl.COLOR_ATTACHMENT0, half ? gl.RGBA16F : gl.RGBA8);
  if (depth) attach(gl.DEPTH_ATTACHMENT, depth === 16 ? gl.DEPTH_COMPONENT16 : gl.DEPTH_COMPONENT24);
  return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE ? fb : null;
}

function link(gl, { vs, fs }) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  return program;
}

function draw(gl, targets, program, job) {
  const { name, depth, blend = 'opaque' } = job;
  gl.useProgram(program);
  const location = key => gl.getUniformLocation(program, key);
  // Keep the mountain volume off the default 2D image unit on the
  // very first draw, before the full terrain is available.
  if (name === 'peaks') {
    gl.uniform1i(location('uClouds'), 8);
    gl.uniform1f(location('uH'), .2);
    gl.uniform1f(location('uDpr'), 1);
    gl.uniform2f(location('uRes'), 1, 1);
    gl.uniform2f(location('uView'), 1, 1);
    gl.uniform4f(location('uRegion'), 0, 0, 1, 1);
  }
  if (job.grid) {
    for (const key of ['uGrid', 'uGrid2', 'uRegion']) gl.uniform4f(location(key), 1, 1, 1, 1);
    gl.uniform2f(location('uView'), 1, 1);
  }
  if (name === 'board') {
    // The board samples a 2D array and a 2D texture on distinct units.
    gl.uniform1i(location('uProf'), 1);
    gl.uniform2f(location('uSize'), 1, 1);
    gl.uniform4f(location('uView'), 1, 1, 0, 0);
  }
  if (name === 'sidereal') {
    // Match the instance layout of the star catalogue.
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, 12, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(0, 1);
  }
  // The two waterfront profiles share one interleaved vertex buffer.
  if (name === 'fold') {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, 128, gl.STATIC_DRAW);
    for (let i = 0; i < 2; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16);
    }
  }
  function pass(fb, mode) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    if (mode === 'opaque') gl.disable(gl.BLEND);
    else {
      gl.enable(gl.BLEND);
      if (mode === 'under') gl.blendFunc(gl.ONE_MINUS_DST_ALPHA, gl.ONE);
      else if (mode === 'average') gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
      else gl.blendFunc(gl.ONE, mode === 'add' ? gl.ONE : mode === 'screen' ? gl.ONE_MINUS_SRC_COLOR : gl.ONE_MINUS_SRC_ALPHA);
    }
    if (name === 'sidereal') gl.drawArraysInstanced(gl.POINTS, 0, 1, 1);
    else gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, 1);
  }
  pass(targets[depth] || null, blend);
  if (name === 'fold') {
    gl.colorMask(false, false, false, true);
    pass(targets[depth], blend);
    gl.colorMask(true, true, true, true);
    gl.disableVertexAttribArray(0);
    gl.disableVertexAttribArray(1);
  }
  if (name === 'diffusion') pass(null, 'over');
  if (name === 'lensDiscs') {
    pass(null, 'screen');
    pass(null, 'over');
    if (targets.half) pass(targets.half, 'add');
  }
  if (name === 'board' && targets.half) {
    pass(targets.half, 'opaque');
    pass(targets.half, 'average');
  }
}

self.onmessage = ({ data }) => {
  let primed = false;
  try {
    const { vertex, fragment } = data;
    const jobs = Array.isArray(data.jobs) ? data.jobs : [];
    const gl = new OffscreenCanvas(1, 1).getContext('webgl2', {
      antialias: false, depth: false, powerPreference: 'high-performance',
    });
    if (!gl) return;
    gl.getExtension('KHR_parallel_shader_compile');
    const targets = {};
    if (jobs.length) {
      targets[0] = target(gl, 0);
      targets[16] = target(gl, 16);
      targets[24] = target(gl, 24);
      if (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))
        targets.half = target(gl, 0, true);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture());
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, 1, 1, 1);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 1, 1);
    }
    // Submit all links before any synchronous queries. Failure of one
    // optional pipeline leaves the others available to the page.
    const pending = [];
    for (const job of vertex ? [{ vs: vertex, fs: fragment }, ...jobs] : jobs) {
      try { pending.push([link(gl, job), job]); } catch { /* Skip this program only. */ }
    }
    for (const [program, job] of pending) {
      if (gl.isContextLost()) break;
      try {
        if (gl.getProgramParameter(program, gl.LINK_STATUS)) draw(gl, targets, program, job);
      } catch { /* The page handles individual shader fallbacks. */ }
      if (job.name === 'sidereal') gl.disableVertexAttribArray(0);
      gl.deleteProgram(program);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    primed = jobs.length > 0 && !gl.isContextLost();
  } finally {
    self.postMessage(primed);
  }
};
