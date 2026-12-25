(() => {
  'use strict';
  const canvas = document.querySelector('canvas');
  const gl = canvas.getContext('webgl2', {
    antialias: false, alpha: false, depth: false, stencil: false,
    powerPreference: 'high-performance'
  });
  if (!gl) throw Error('First Pulse needs WebGL 2.');
  const hdr = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
  const query = new URLSearchParams(location.search);
  const limited = !hdr || navigator.hardwareConcurrency <= 4 || navigator.deviceMemory <= 4;
  const quality = query.has('quality') ? Number(query.get('quality') !== '0') : Number(!limited);
  const clamp = x => Math.min(1, Math.max(0, x));
  const smooth = x => x*x*(3-2*x);
  const programs = [];
  const projection = `
    uniform mat4 vp;
    uniform vec3 eye, rightDir, upDir;
    uniform float t, aspect, starR, height;
    vec4 project(vec3 p) { return vp * vec4(p,1.); }
  `;
  const full = `#version 300 es
    out vec2 uv;
    void main(){
      uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
      gl_Position=vec4(uv*2.-1.,0.,1.);
    }`;
  function program(vs, fs) {
    const p = gl.createProgram();
    for (const [type,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s,source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) {
        throw Error(gl.getShaderInfoLog(s)+'\n'+source.split('\n').map((l,i)=> (i+1)+' '+l).join('\n'));
      }
      gl.attachShader(p,s);
      gl.deleteShader(s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const loc = {};
    for (const name of ['vp','eye','rightDir','upDir','t','aspect','starR','height']) {
      loc[name]=gl.getUniformLocation(p,name);
    }
    if (Object.values(loc).some(x=>x!==null)) programs.push([p,loc]);
    return p;
  }
  const quad = fs => program(full,fs);
  const api = {gl,program,quad,projection,quality,refract};
  const boston = window.createBoston(api);
  const storm = window.createStorm(api);
  const plasma = window.createPlasma(api);
  const star = window.createPulsar(api);

  // Shape-preserving cubic Hermite splines share tangents at every knot.
  function spline(points) {
    const slope = (a,b) => (b[1]-a[1])/(b[0]-a[0]);
    const m = points.map((point,i) => {
      if (!i || i===points.length-1) return 0;
      const a=slope(points[i-1],point), b=slope(point,points[i+1]);
      return a*b<=0 ? 0 : 2*a*b/(a+b);
    });
    return t => {
      if (t<=points[0][0]) return points[0][1];
      for (let i=1;i<points.length;i++) {
        const [end,y1] = points[i];
        if (t>end) continue;
        const [start,y0] = points[i-1], dt=end-start, s=(t-start)/dt;
        return y0+(y1-y0)*smooth(s)+s*(1-s)*dt*((1-s)*m[i-1]-s*m[i]);
      }
      return points.at(-1)[1];
    };
  }
  const distance = spline([[1.95,4.1],[2.23,3.1],[2.62,3.56],[3.2,5.37],[4.1,6],[4.54,6],[5.26,5.82],[5.85,4.72],[6.45,4.12],[6.79,3.75],[7.17,2.12],[7.56,1.01],[7.75,.846],[7.99,1],[8.44,2.55],[8.9,3.46]]);
  const elevation = spline([[2,.01],[2.43,-.105],[3.19,-.055],[4.15,.035],[4.63,.048],[5.27,.22],[5.62,.196],[5.9,.079],[6.05,0],[6.36,-.235],[6.65,-.29],[7.03,-.214],[7.47,-.01],[7.8,.10],[8.53,.33],[8.9,.38]]);
  const azimuth = spline([[2,0],[2.63,.028],[3.71,.255],[4.65,.29],[5.48,.226],[6.64,-.16],[7.18,-.082],[7.72,0]]);
  const bank = spline([[2,0],[2.65,-.032],[3.42,.068],[4.56,0],[5,.022],[5.6,.137],[6.05,.348],[6.48,.231],[6.9,.08],[7.75,-.275],[8.9,-.36]]);
  const radius = spline([[4.6,0],[4.627,.021],[4.71,.038],[4.99,.065],[5.57,.096],[6.94,.109],[7.45,.115]]);

  function camera(t,aspect,height) {
    const tall = clamp((1.2-aspect)*1.45), distant = 1+tall*(.16+.38*smooth(clamp((t-6.8)/1.9)));
    const d=distance(t)*distant, a=azimuth(t)*(1-tall*.58), b=elevation(t), c=bank(t)*(1-tall*.26);
    const ca=Math.cos(a), sa=Math.sin(a), cb=Math.cos(b), sb=Math.sin(b), cc=Math.cos(c), sc=Math.sin(c);
    const n = [sa*cb,sb,ca*cb], eye = n.map(x=>x*d);
    const r = [ca,0,-sa], u = [-sa*sb,cb,-ca*sb];
    const right = r.map((x,i)=>cc*x-sc*u[i]), up = u.map((x,i)=>cc*x+sc*r[i]);
    const f=1.04, vp=new Float32Array(16);
    for (let i=0;i<3;i++) {
      vp[i*4]=2*f*right[i]/aspect;
      vp[i*4+1]=2*f*up[i];
      vp[i*4+2]=-n[i]*1.0002;
      vp[i*4+3]=-n[i];
    }
    vp[14]=d*1.0002-.02;
    vp[15]=d;
    for (const [p,l] of programs) {
      gl.useProgram(p);
      if (l.t) gl.uniform1f(l.t,t);
      if (l.aspect) gl.uniform1f(l.aspect,aspect);
      if (l.height) gl.uniform1f(l.height,height);
      if (l.eye) gl.uniform3fv(l.eye,eye);
      if (l.rightDir) gl.uniform3fv(l.rightDir,right);
      if (l.upDir) gl.uniform3fv(l.upDir,up);
      if (l.vp) gl.uniformMatrix4fv(l.vp,false,vp);
      if (l.starR) gl.uniform1f(l.starR,radius(t));
    }
  }

  function target() {
    const tex=gl.createTexture(), fb=gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D,tex);
    for (const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
    for (const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
    return {tex,fb,resize(w,h) {
      gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texImage2D(gl.TEXTURE_2D,0,hdr?gl.RGBA16F:gl.RGBA8,w,h,0,gl.RGBA,hdr?gl.HALF_FLOAT:gl.UNSIGNED_BYTE,null);
    }};
  }
  const copy = target(), film = target(), light = target(), smear = target();
  const extract = quad(`#version 300 es
    precision highp float;
    uniform sampler2D frame; in vec2 uv; out vec4 color;
    void main(){
      vec2 p = 1./vec2(textureSize(frame,0));
      vec3 sum=vec3(0.);
      for (int i=0;i<4;i++) {
        vec3 s=texture(frame,uv+p*(vec2(i&1,i>>1)*2.-1.)).rgb;
        sum+=min(s,vec3(2.3))*smoothstep(.49,1.27,max(s.r,max(s.g,s.b)));
      }
      color=vec4(sum*.25,1.);
    }`);
  const blur = quad(`#version 300 es
    precision highp float;
    uniform sampler2D frame; uniform vec2 stepUV;
    in vec2 uv; out vec4 color;
    void main(){
      vec3 c=texture(frame,uv).rgb*.216;
      for (int i=-1;i<=1;i+=2) {
        vec2 d=stepUV*float(i);
        c+=texture(frame,uv+1.38*d).rgb*.309;
        c+=texture(frame,uv+3.24*d).rgb*.076;
        c+=texture(frame,uv+5.16*d).rgb*.007;
      }
      color=vec4(c,1.);
    }`);
  const develop = quad(`#version 300 es
    precision highp float;
    uniform sampler2D frame, glow;
    in vec2 uv; out vec4 color;
    void main(){
      // Average along high-contrast silhouettes. The brightest part of
      // a one-pixel filament stays sharp, even where its slope is shallow.
      vec2 px=1./vec2(textureSize(frame,0));
      vec3 c=texture(frame,uv).rgb;
      vec3 l=texture(frame,uv-vec2(px.x,0)).rgb;
      vec3 r=texture(frame,uv+vec2(px.x,0)).rgb;
      vec3 b=texture(frame,uv-vec2(0,px.y)).rgb;
      vec3 a=texture(frame,uv+vec2(0,px.y)).rgb;
      vec3 weights=vec3(.27,.53,.2);
      vec2 g=abs(vec2(dot(r-l,weights),dot(a-b,weights)));
      float contrast=smoothstep(.048,.38,g.x+g.y);
      vec3 along=mix(l+r,a+b,(g.x+.002)/(g.x+g.y+.004));
      c=mix(c,.5*along,.36*contrast);
      c+=texture(glow,uv).rgb*.21;
      vec3 peak=max(vec3(0.),c-.82);
      c=min(c,vec3(.82))+.18*peak/(peak+.18);
      float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
      color=vec4(c+grain*.0042,1.);
    }`);
  const stepUV=gl.getUniformLocation(blur,'stepUV');
  gl.useProgram(develop);
  gl.uniform1i(gl.getUniformLocation(develop,'glow'),1);

  function refract(p) {
    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,copy.tex);
    gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,w,h);
    gl.useProgram(p);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE);
  }
  let w,h,bw,bh;
  function frame(t) {
    const aspect=w/h;
    camera(t,aspect,h);
    gl.bindFramebuffer(gl.FRAMEBUFFER,film.fb);
    gl.viewport(0,0,w,h);
    gl.disable(gl.BLEND);
    gl.clearColor(.003,.009,.025,1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (t<2.5) boston(t,aspect,quality);
    if (t>=2.02) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE,gl.ONE);
      plasma.sky(t);
      storm(t,aspect,quality);
      plasma.back(t);
      if (t>=4.6) star(t,aspect,quality);
      plasma.front(t);
    }
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0);
    function pass(p,dest,texture) {
      gl.useProgram(p);
      gl.bindFramebuffer(gl.FRAMEBUFFER,dest);
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
    gl.viewport(0,0,bw,bh);
    pass(extract,light.fb,film.tex);
    gl.useProgram(blur);
    const size = Math.max(1,h/630);
    gl.uniform2f(stepUV,size/bw,0);
    pass(blur,smear.fb,light.tex);
    gl.uniform2f(stepUV,0,size/bh);
    pass(blur,light.fb,smear.tex);
    gl.viewport(0,0,w,h);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D,light.tex);
    gl.activeTexture(gl.TEXTURE0);
    pass(develop,null,film.tex);
  }
  function resize() {
    const scale = Math.min(devicePixelRatio,Math.sqrt((quality?3400000:1060000)/(innerWidth*innerHeight)));
    w=canvas.width=Math.max(1,Math.round(innerWidth*scale));
    h=canvas.height=Math.max(1,Math.round(innerHeight*scale));
    bw=Math.ceil(w/4); bh=Math.ceil(h/4);
    copy.resize(w,h); film.resize(w,h); light.resize(bw,bh); smear.resize(bw,bh);
  }

  // The renderer has no history. Playback and all input only change the
  // position of this playhead.
  let rate = Number(query.get('rate')) || 1;
  let time = query.has('t') ? 10*clamp(Number(query.get('t'))/10 || 0) : rate<0?10:0;
  let id=0, start=null, from;
  function pause() { cancelAnimationFrame(id); id=0; }
  function tick(now) {
    start ??= now;
    time=Math.max(0,Math.min(10,from+rate*(now-start)*.001));
    frame(time);
    id=((rate>0 && time<10)||(rate<0 && time>0)) ? requestAnimationFrame(tick) : 0;
  }
  function play(speed=rate) {
    pause(); rate=speed || 1;
    if (rate>0 && time>=10) time=0;
    if (rate<0 && time<=0) time=10;
    from=time; start=null;
    id=requestAnimationFrame(tick);
  }
  function seek(seconds) { pause(); time=Math.max(0,Math.min(10,Number(seconds)||0)); frame(time); }
  function toggle() { if (id) pause(); else play(); }
  window.firstPulse={play,pause,seek,get progress(){return time/10;},set progress(p){seek(p*10);}};
  addEventListener('resize',()=> {resize(); frame(time);});
  addEventListener('keydown',e=>{
    switch (e.code) {
      case 'Space': toggle(); break;
      case 'Home': seek(0); break;
      case 'End': seek(10); break;
      case 'ArrowRight': seek(time+(e.shiftKey ? .5 : 1/60)); break;
      case 'ArrowLeft': seek(time-(e.shiftKey ? .5 : 1/60)); break;
      case 'KeyR': play(-rate); break;
      case 'Digit1': play(1); break;
      case 'Digit4': play(.25); break;
      default: return;
    }
    e.preventDefault();
  });
  let pointer;
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    pointer={x:e.clientX,y:e.clientY,time};
  };
  canvas.onpointermove=e=>{
    if (!pointer) return;
    const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
    if (!pointer.drag && Math.hypot(dx,dy)<4) return;
    pointer.drag ??= Math.abs(dx)>Math.abs(dy)?'x':'y';
    seek(pointer.time+10*(pointer.drag==='x'?dx/innerWidth:dy/innerHeight));
  };
  canvas.onpointerup=()=>{ if (pointer && !pointer.drag) toggle(); pointer=null; };
  canvas.onpointercancel=()=>{pointer=null;};
  addEventListener('wheel',e=>{ if (!e.ctrlKey) seek(time+(e.deltaY+e.deltaX)*.0025*(e.deltaMode?16:1)); },{passive:true});
  let resume=false;
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden) {resume=!!id; pause();}
    else if (resume) play();
  });
  canvas.onwebglcontextrestored=()=>location.reload();
  canvas.onwebglcontextlost=e=>{e.preventDefault();pause();};
  resize();
  // Exercise the actual pipelines before starting the clock.
  frame(3.35); frame(5.32); frame(7.78); frame(time);
  if (!query.has('t')) play();
})();
