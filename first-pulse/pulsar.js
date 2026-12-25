// A corotating magnetic dipole. Distances inside the material shaders are in
// stellar radii. Both passes use the same pole in world space.
window.createPulsar = function createPulsar({ gl, program, quad, projection }) {
  const shared = `
    precision highp float;
    ${projection}
    const float PI = 3.14159265359;
    const float latitude = .38;
    float square(float x) { return x*x; }
    float bell(float x) { return exp(-x*x); }
    float phase() { return (t - 9.30) * (2. * PI / 1.50); }
    vec3 pole(float a) {
      return vec3(sin(a)*cos(latitude), sin(latitude), cos(a)*cos(latitude));
    }
    // A narrow emission profile, sampled at the actual direction of the eye.
    float received(vec3 magnet) {
      vec3 offAxis = magnet - normalize(eye);
      float d2 = dot(offAxis,offAxis);
      return exp(-d2*17.) * (1.-smoothstep(.028,.074,d2)) * smoothstep(6.95,7.42,t);
    }
    // The sightline through the expanding sheet is longest at the crossing.
    float transmission() {
      float covered = bell(normalize(eye).y/.025);
      return 1.-covered*smoothstep(5.6,5.88,t)*(1.-smoothstep(6.28,6.55,t));
    }
    float focal() { return .5*(project(upDir).y - project(vec3(0)).y); }
    float angularRadius() {
      return focal() * starR * inversesqrt(dot(eye,eye) - square(starR));
    }
  `;

  const body = quad(`#version 300 es
    ${shared}
    in vec2 uv;
    out vec4 color;

    // Continuous three-dimensional noise, evaluated in rotating coordinates
    // to keep every detail attached to the surface as it crosses the limb.
    vec4 hash4(vec4 n) {
      n = fract(n * .1031);
      n *= n + 33.33;
      return fract(n*(n+n));
    }
    float cell(vec3 p) {
      vec3 i = floor(p), f = fract(p);
      f = f*f*(3.-2.*f);
      vec4 c = dot(i,vec3(1,57,113)) + vec4(0,1,57,58);
      vec4 b = mix(hash4(c),hash4(c+113.),f.z);
      return mix(mix(b.x,b.y,f.x),mix(b.z,b.w,f.x),f.y);
    }
    vec3 crust(vec3 n, float mu, vec3 magnet, float radiusPx) {
      vec3 spin = vec3(sin(phase()),0,cos(phase()));
      vec3 p = vec3(dot(n,vec3(spin.z,0,-spin.x)), n.y, dot(n,spin));
      p += .095*vec3(cell(p*5.+t*.37),cell(p*4.-t*.4),cell(p*5.5+t*.21));
      p.y += .073*sin(5.*p.x+2.*p.z+t*.64);
      // Larger, wandering islands of heat are resolved even in the long shot.
      float islands = cell(p*4.8+t*.2)*.58 + cell(p.zxy*12.1-t*.32)*.42;
      float convection = cell(p*25.+t*.54);
      float texels = radiusPx*sqrt(mu);
      float heat = mix(islands,convection,.24*smoothstep(20.,50.,texels));
      float grain = cell(p*56.-t*.62)*.62 + cell(p.yzx*105.+t*.53)*.38;
      heat += (grain-.5)*.37*smoothstep(35.,122.,texels);
      float cracks = bell((heat-.54)*21.)*smoothstep(.12,.55,islands);
      vec3 pearl = mix(vec3(.22,.36,.67),vec3(1.01,.95,.891),
                       smoothstep(.03,.87,heat));
      pearl += vec3(.063,.108,.145)*cracks + vec3(.045,.05,.095);
      pearl *= .286+.715*mu;
      pearl += vec3(.54,.88,1.30)*exp(-6.*mu);
      // Two emitting caps and the return currents around their edges.
      float rim = 1.-abs(dot(n,magnet));
      pearl += vec3(1.,.86,.56) * (1.6*exp(-178.*rim) + .37*exp(-9.*rim));
      pearl += vec3(.39,.74,1.) * (.68*bell((rim-.023)*88.)+.14*exp(-6.*rim));
      // Subpixel convection resolves to a luminous, smooth disc.
      return mix(pearl,pearl*.60+vec3(.405,.423,.462),
                 1.-smoothstep(24.,68.,radiusPx));
    }

    vec3 beam(vec2 p, vec3 magnet, vec3 toEye, float px, float disc) {
      vec2 axis = vec2(dot(magnet,rightDir),dot(magnet,upDir));
      float sine = length(axis), cosine = dot(magnet,toEye);
      vec2 dir = axis/max(sine,1e-6);
      float along = dot(p,dir);
      float side = dot(p,vec2(dir.y,-dir.x));
      float facing = sign(along)*cosine;
      float s = abs(along);
      // Invert perspective along the ray. A finite length of entrained gas
      // makes the visible beam shorten as it approaches the line of sight.
      float parallax = clamp(starR/length(eye) * facing,-.065,.034);
      float axial = s/max(.0001,sine+s*parallax);
      float start = smoothstep(.80,1.09,axial);
      float visible = 1.-disc*(1.-smoothstep(-.04,.04,facing));
      float limit = mix(9.,17.,smoothstep(.58,1.64,aspect));
      float fade = (1.-smoothstep(limit*.44,limit,axial)) * visible * start;
      fade *= smoothstep(.012,.105,sine);
      float width = .071+.043*axial;
      float d = side/width;
      if (fade<.0001 || abs(d)>7.5) return vec3(0);
      float g = cell(vec3(axial*.69-t*2.,d*4.,phase()));
      float turb = cell(vec3(axial*1.51-t*3.6,d*12.,phase()*.5));
      float spine = bell(side/max(px*.78,.037+axial*.007));
      float scatter = .26+.73*g+.46*turb;
      vec3 core = vec3(1.05,1.01,.89)*spine;
      vec3 glow = vec3(.36,.75,1.06)*bell(d)*.72
                + vec3(.092,.29,.72)*bell(d*.37)*.46;
      glow += vec3(.20,.45,.91)*bell((abs(d)-1.08)*4.2)*.28;
      return (core + glow*scatter) * fade * (1.+.24*facing) / (1.+axial*.115);
    }

    void main() {
      vec3 magnet = pole(phase()), toEye = normalize(eye);
      vec2 screen = (uv-.5)*vec2(aspect,1.);
      float radius = angularRadius();
      vec2 p = screen/radius;
      float r = length(p), px = 1./(height*radius);
      float disc = 1.-smoothstep(1.-px*.66,1.+px*.66,r);
      float limb = max(0.,r-1.);
      float pulse = received(magnet);
      vec3 light = vec3(.059,.159,.395)*exp(-.73*limb)/(1.+limb);
      light += vec3(.36,.58,.96)*exp(-limb*16.);
      if (r > 1.-px && r < 1.9) {
        vec3 radial = (rightDir*p.x + upDir*p.y)/max(r,1e-5);
        vec3 curl = cross(magnet,radial);
        vec3 q = radial + .64*limb*curl;
        float wisps = cell(q*25.-magnet*t);
        float haze = mix(.5,cell(q*70.+magnet*t),smoothstep(40.,110.,1./px));
        float corona = haze*.61 + wisps*wisps;
        light += vec3(.24,.48,.83)*exp(-limb*8.)*corona;
      }
      if (disc > 0.) {
        vec3 ray = normalize(rightDir*screen.x + upDir*screen.y - focal()*toEye);
        vec3 impact = cross(ray,cross(eye,ray))/starR;
        float mu = sqrt(max(0.,1.-dot(impact,impact)));
        vec3 n = normalize(impact - mu*ray);
        light = mix(light,crust(n,mu,magnet,1./px),disc);
      }
      float exposed = smoothstep(6.70,7.40,t);
      if (exposed>0.) light += exposed*beam(p,magnet,toEye,px,disc);
      // Compact white core, blue scattering halo, warm inner edge.
      light += pulse*(vec3(1.8,1.55,1.23)*bell(r*.92)
                     + vec3(.39,.63,.99)*bell(r*.39)
                     + vec3(.095,.183,.381)*bell(r*.20));
      color = vec4(light*smoothstep(4.6,4.655,t)*transmission(),0.);
    }
  `);

  // Every group contains a family of neighbouring field lines. Stagger
  // azimuth and loop height within each bundle to leave channels between them.
  const lines = program(`#version 300 es
    ${shared}
    uniform float segments;
    out vec3 radiance;
    out vec3 world;
    out float across;
    out float knot;
    out float prominent;
    float rand(float k) {
      k = fract(k*.1031);
      k *= k+33.33;
      return fract(k*(k+k));
    }
    // An ideal dipole obeys r = L sin²(theta). A small toroidal component
    // opens the loops. Propagation delay trails the outer field behind.
    vec3 dipole(float angle, float apex, float phi) {
      float s = sin(angle), c = cos(angle);
      float r = apex*s*s;
      // The high arches trail the corotating inner field. At their
      // outermost reaches only a slow precession remains visible.
      float lag = smoothstep(7.,13.,r);
      float rot = mix(phase(),phase()*.08-3.4,lag) - .065*(r-1.);
      vec3 axis = pole(rot), tangent = vec3(cos(rot),0.,-sin(rot));
      float twist = phi + c*(.35+.094*r) + .073*r;
      vec3 meridian = tangent*cos(twist) + cross(axis,tangent)*sin(twist);
      return starR*r*(c*axis + s*meridian);
    }
    void main() {
      float group = float(gl_InstanceID % 22);
      float strand = float(gl_InstanceID / 22);
      float seed = float(gl_InstanceID)+1.;
      float bundle = rand(31.*group+1.);
      float pos = float(gl_VertexID/2)/segments;
      across = float(gl_VertexID%2)*2.-1.;
      prominent = 1.-step(1.,strand);
      float feather = (rand(seed*37.)-.5)*(1.-prominent);
      float spread = clamp(aspect/.93,.67,1.);
      float high = step(18.,group);
      float apex = (2.+5.76*bundle+feather*1.12)*spread + 9.4*high;
      float phi = group*2.39996 + .37*feather + .077*sin(phase()+group);
      float foot = asin(inversesqrt(max(1.02,apex)));
      float theta = mix(foot,PI-foot,pos);
      world = dipole(theta,apex,phi);
      vec4 clip = project(world);
      vec3 nextPoint = dipole(theta+.001,apex,phi);
      vec4 next = project(nextPoint);
      vec2 tangent = (next.xy*clip.w - clip.xy*next.w)*vec2(aspect,1.);
      vec2 normal = vec2(tangent.y,-tangent.x)/max(length(tangent),1e-9);
      float pxWidth = (2.4 + 1.1*prominent) * max(1.,sqrt(height/950.));
      clip.xy += normal * across * pxWidth*2./height * clip.w / vec2(aspect,1.);
      gl_Position = clip;

      float depth = dot(world,normalize(eye))/starR;
      float nearSide = smoothstep(-2.8,2.2,depth);
      float poleSide = smoothstep(-.57,.61,cos(theta));
      float copper = poleSide * (.33+.67*rand(group*4.51));
      vec3 blue = mix(vec3(.088,.22,.63),vec3(.24,.67,1.),nearSide);
      vec3 gold = vec3(1.,.555,.162);
      vec3 tint = mix(blue,gold,copper);
      float activity = .67+.33*sin(16.*pos+group*12.+t*3.);
      float strength = (.27+.73*nearSide) * (.55+.45*activity);
      strength *= .069 + .063*rand(seed*4.) + .241*prominent;
      strength *= 1. + .85*smoothstep(.044,.130,angularRadius());
      strength *= mix(1.,.256*(1.-smoothstep(8.05,8.95,t)),high);
      strength *= mix(.20,1.,smoothstep(.0,.22,min(pos,1.-pos)));
      // Avoid a subpixel bright cusp when we look end-on down a thread.
      float foreshortening = length(cross(normalize(nextPoint-world),normalize(world-eye)));
      strength *= smoothstep(.0,.22,foreshortening);
      knot = pos*1.23+rand(seed*14.)-t*(.27+.29*bundle);
      // The first close sweep illuminates a single arch from foot to foot.
      float pass = bell((phase()+2.*PI-(pos-.5)*1.27)/.28) * (1.-step(.5,abs(group-13.)));
      float response = received(pole(phase())) * smoothstep(-1.,3.,depth);
      tint += vec3(.63,.75,.83) * (pass*4.2+response*1.8);
      // As the pulse recedes, its warm echo travels down a copper arc.
      float echo = bell((pos - .59*phase()/(2.*PI))/.058);
      tint += vec3(2.88,1.64,.44)*echo*(1.-step(.5,abs(group-6.)));
      radiance = tint*strength*smoothstep(5.25,7.25,t)*transmission();
    }
  `,`#version 300 es
    ${shared}
    in vec3 radiance;
    in vec3 world;
    in float across;
    in float knot;
    in float prominent;
    out vec4 color;
    void main() {
      // Spherical occultation at the actual depth of this fragment.
      vec3 ray = normalize(world-eye);
      float impact = length(cross(eye,ray))/starR;
      float edge = 1./(height*angularRadius());
      float visibility = smoothstep(1.-edge,1.+edge,impact);
      float fore = 1.-step(0.,dot(world,ray));
      float transit = fore*(1.-visibility);
      visibility += transit*.25;
      float thread = bell(across*4.05) + .143*bell(across*1.94);
      float trail = fract(knot+.5)-.5;
      float hot = bell(trail/(trail > 0. ? .008 : .053));
      float wake = hot * (.8+1.5*prominent);
      // The near strands absorb a little of the photosphere behind them.
      float opticalDepth = smoothstep(1.,1.48,length(world)/starR) * (.026+.07*prominent);
      float opacity = transit*thread*opticalDepth*smoothstep(6.8,7.32,t);
      color = vec4(radiance*visibility*thread*(1.+wake),opacity);
    }
  `);

  const segments = gl.getUniformLocation(lines, 'segments');
  return function draw(t, aspect, quality) {
    if (t <= 4.60) return;
    gl.blendFunc(gl.ONE,gl.ONE);
    gl.useProgram(body);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (t <= 5.25) return;
    const count = quality ? 192 : 104;
    gl.useProgram(lines);
    gl.uniform1f(segments, count);
    gl.blendFuncSeparate(gl.ONE,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2*(count+1), 22*(quality ? 13 : 8));
    gl.blendFunc(gl.ONE,gl.ONE);
  };
};
