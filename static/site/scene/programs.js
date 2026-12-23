// Keep independent batches independent. In particular the opening can be
// linked, drawn and scrolled while other pages' shaders are still in flight.
export function later(cb) {
  if (window.requestIdleCallback) window.requestIdleCallback(cb, { timeout: 600 });
  else setTimeout(cb, 40);
}

export function compilePrograms(gl, jobs, receive, { urgent = false, stagger = false } = {}) {
  const ext = gl.getExtension('KHR_parallel_shader_compile');
  let stopped = false;
  const stop = () => { stopped = true; };
  function attach(p, type, src) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    gl.attachShader(p, shader);
    return shader;
  }
  function link({ name, vs, fs }) {
    const p = gl.createProgram();
    const v = attach(p, gl.VERTEX_SHADER, vs);
    const f = attach(p, gl.FRAGMENT_SHADER, fs);
    gl.linkProgram(p);
    return { name, p, v, f };
  }
  function settle({ name, p, v, f }) {
    const linked = gl.getProgramParameter(p, gl.LINK_STATUS);
    if (!linked)
      console.warn(`The ${name} transit did not build; its seam stays plain.`, gl.getShaderInfoLog(v) || gl.getShaderInfoLog(f) || gl.getProgramInfoLog(p));
    gl.deleteShader(v);
    gl.deleteShader(f);
    if (!linked) {
      gl.deleteProgram(p);
      receive(name, null);
      return;
    }
    const U = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const uniform = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, '');
      U[uniform] = gl.getUniformLocation(p, uniform);
    }
    receive(name, { p, U });
  }
  if (ext) {
    // On WebKit the later chapters share the driver with a live WebGPU
    // opening. Budget submissions as well as uniform queries so we don't
    // enqueue the entire chapter list behind a single animation frame.
    let pending = stagger ? [] : jobs.map(link);
    let next = pending.length;
    const poll = () => {
      if (stopped || gl.isContextLost()) return;
      const until = stagger ? performance.now() + 2 : Infinity;
      pending = pending.filter(job => {
        if (stagger && performance.now() >= until) return true;
        if (!gl.getProgramParameter(job.p, ext.COMPLETION_STATUS_KHR)) return true;
        settle(job);
        return false;
      });
      const end = Math.min(jobs.length, next + 3);
      while (next < end && performance.now() < until) pending.push(link(jobs[next++]));
      if (!pending.length && next === jobs.length) return;
      if (stagger) requestAnimationFrame(poll);
      else setTimeout(poll, urgent ? 4 : 50);
    };
    if (stagger) requestAnimationFrame(poll);
    else poll();
  } else {
    // Without parallel compilation, yield between programs. Even a warm
    // Metal cache can take a whole frame to resolve one program's uniforms.
    const schedule = urgent ? cb => setTimeout(cb, 0) : stagger ? requestAnimationFrame : later;
    let index = 0;
    const next = () => {
      if (stopped || gl.isContextLost()) return;
      settle(link(jobs[index++]));
      if (index < jobs.length) schedule(next);
    };
    schedule(next);
  }
  return stop;
}
