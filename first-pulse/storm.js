// Two continuous fluted shells. u runs up the meridian from the point of
// contact. Each surface is traversed from the rear seam towards the lens.
window.createStorm = function({gl,program,quad,projection,quality,refract}) {
  const rows=quality ? 194 : 126, cols=quality ? 242 : 154;
  const common = `
    precision highp float;
    ${projection}
    const float PI=3.14159265;
    float sat(float x){return clamp(x,0.,1.);}
    float bell(float x){return exp(-x*x);}
    float hash(float x){return fract(sin(x*2.044+1.77)*4131.37);}
    float tall(){return 1.-smoothstep(.58,1.2,aspect);}
    float openWater(){return smoothstep(2.34,3.84,t);}
    float parting(){
      float lift=smoothstep(2.02,2.48,t);
      float fall=mix(.593,.082,smoothstep(2.47,3.97,t));
      return lift*(fall*(1.-smoothstep(3.5,4.62,t))+.022*(1.-smoothstep(4.45,4.6,t)));
    }
    float turn(float u, float s) {
      float speed=s>0.?1.:-.64;
      float dt=t-2.27;
      return speed*(.5*dt+openWater()*(4.2*log(1.+2.4*u)
        - (2.5*dt+.42*dt*dt)/(.61+2.9*u)))+s*1.7;
    }
    // The same mapping is used by the fragment shader's material coordinates
    // and by the flying knots, so they peel off an actual moving pleat.
    vec3 shell(float u, float a, float s, float angle) {
      float blue=step(s,0.), rise=openWater(), q=a-angle;
      float folds=sin(3.*q+2.2*blue)+.61*sin(5.*q+3.8*u)+.23*sin(9.*q-1.7*u);
      float lip=sin(2.*q+u)+.55*cos(4.*q+3.*u)-.41*cos(7.*q);
      float broken=smoothstep(4.97,5.85,t-.18*u);
      float H=mix(.36,2.95-.21*blue,rise)*(1.-(1.-u)*(1.-u));
      float r=mix(3.75*u*u,u*(.52+u*(2.02+5.53*u)),rise);
      r*=1.+.26*blue;
      r*=1.+(.063+.048*blue)*folds*(.25+.75*rise);
      float wave=sin(22.*u+3.*a-t*5.)*.036 + sin(45.*u-7.*t)*.017;
      float kink=.091*sin(3.*q+1.3*u+.61*sin(2.*q+2.*u))+.032*sin(8.*q+1.);
      float y=parting()+H+u*(mix(wave,kink*2.+lip*.083,rise));
      // A receding compression wave distends each rib in succession.
      float delay=t-4.68-u*.263;
      r*=1.+.27*bell((delay-.045)*18.)+.19*bell((delay-.24)*7.);
      r+=broken*u*(1.+cos(q*2.)*.5)*2.9;
      y*=1.-broken*(.53+.24*sin(3.*q));
      vec2 p = r*vec2(sin(a),cos(a));
      p.x+=.126*s*sin(5.*u+t*2.)*sin(PI*u)*rise;
      p.x-=.072*(1.-rise)*s;
      return vec3(p.x,y*s,p.y);
    }
    float life(){return smoothstep(2.02,2.46,t)*(1.-smoothstep(5.03,5.97,t));}
  `;
  const skin=program(`#version 300 es
    ${common}
    out vec3 world;
    out vec4 material;
    void main(){
      float s=gl_InstanceID < ${cols} ? 1. : -1.;
      float i=float((gl_InstanceID % ${cols})>>1)+float(gl_VertexID&1);
      float a=PI-6.2831853*i/float(${cols})+atan(eye.x,eye.z);
      if((gl_InstanceID&1)==0) a=2.*atan(eye.x,eye.z)-a;
      float u=float(gl_VertexID>>1)/float(${rows});
      float angle=turn(u,s);
      world=shell(u,a,s,angle);
      gl_Position=project(world);
      material=vec4(a,u,s,a-angle);
    }
  `,`#version 300 es
    ${common}
    in vec3 world;
    in vec4 material;
    out vec4 color;
    // Pixel-integrate the narrow strands when their spacing gets smaller
    // than a pixel. The distant ones merge into a continuous satin surface.
    float strands(float p, float width) {
      float w=min(1.,fwidth(p)*.55);
      float d=abs(fract(p+.5)-.5);
      return mix(width*1.77,bell(d/(width+w))*width/(width+w),1.-smoothstep(.21,.9,w));
    }
    void main(){
      float a=material.x, u=material.y, s=material.z, q=material.w;
      float b=step(s,0.), rise=openWater();
      vec3 view=normalize(eye-world);
      vec3 n=normalize(cross(dFdx(world),dFdy(world)));
      float grazing=1.-abs(dot(n,view));
      float glass=pow(max(grazing,0.),3.);
      float back=smoothstep(-.4,.6,cos(a-atan(eye.x,eye.z)));
      float trace=q+.112*sin(4.*q+3.*u)+.044*sin(6.*q-2.*u+t)+.025*cos(8.*q+t*1.6);
      float flow=trace+.13*s*(t-3.)/(u+.45)+.05*sin(2.*a+8.*u);
      float curl=flow+.024*sin(7.*flow+5.*u-t*1.5)+.007*sin(19.*flow+t+u*21.);
      float wave=13.*u+sin(a*2.+4.*u)+.8*t;
      float stripe=curl*3.1831;
      float gleam=sin(4.*trace+4.*u)*.42+sin(3.*q+7.*u-1.)*.32+.44;
      float silk=pow(sat(gleam),3.);
      float stria=strands(stripe*2.45,.116)*.45+strands(stripe*6.1+.06*cos(24.*flow),.047)*.72
                 +strands(stripe*13.7+sin(11.*flow),.041)*.39;
      float ridges=strands(stripe*.6+.123*sin(4.*trace),.025);
      float edge=strands(stripe*.4+.213*sin(3.*trace+u*3.),.009);
      float ripples=strands(wave,.09)+.53*strands(wave*2.9,.059);
      stria=mix(ripples,stria,rise);
      ridges=mix(ripples*.51,ridges,rise);
      edge*=rise;
      float diffuse=.064+.098*(.5+.5*cos(5.*q))+glass*.25;
      float reflection=(.16+.86*silk)*(.3+.7*stria+.35*ridges)+edge*.81;
      reflection*=.44+.56*smoothstep(-.7,.91,sin(7.*u+2.*a+q));
      float spine=.5*strands(stripe*.5+u*.2,.017)*rise+.35*glass;
      float tip=exp(-u*16.);
      float d=t-4.68-u*.263;
      float front=bell(d*22.)*smoothstep(4.67,4.7,t);
      float echo=bell((d-.083)*8.)*smoothstep(4.68,4.8,t);
      float drain=smoothstep(4.38,4.54,t)*(1.-.76*smoothstep(4.68,4.87,t));
      float exposure=(1.-.78*drain)*(1.-.64*smoothstep(4.92,5.28,t));
      vec3 base=mix(vec3(.70,.26,.044),vec3(.014,.17,.72),b);
      vec3 bright=mix(vec3(1.,.58,.175),vec3(.10,.46,1.),b);
      vec3 white=mix(vec3(1.,.87,.51),vec3(.54,.94,1.),b);
      float lit=reflection+spine*.61;
      vec3 c=base*(diffuse+.07*stria)+bright*lit+white*lit*lit*.76;
      c*=exposure*(.64+.36*back)*(.85+.15*rise);
      c+=tip*(bright*.6+white*.64)*(1.-.6*drain);
      c+=(front*(.14+stria*.48+glass*.63)+echo*lit*.55)*(white+vec3(.27,.28,.4));
      float fade=life()*smoothstep(.035,.49,length(eye-world))*(1.-.94*smoothstep(.79,1.,u)*(1.-back));
      float strandsLight=strands(3.97887*trace+.14*sin(q*9.+u*6.),.018)*(.18+.82*rise);
      c+=exposure*(.37+.63*silk)*white*strandsLight;
      c*=1.08+.42*sin(trace*2.+3.*u);
      c+=base*sat(.83*cos(8.*trace+u*2.)+.57)*.051*exposure;
      c*=mix(vec3(1.11,1.,.96),vec3(.96,.99,1.04),b);
      float absorb=(.31-.125*b+.34*glass+.24*silk)*fade;
      color=vec4(c*fade,absorb);
    }
  `);

  // Independent bundles leave a pleat, orbit the throat and thread back
  // into the surface. The racing knots travel faster than the folds.
  const steps=quality?184:116;
  const silk=program(`#version 300 es
    ${common}
    out vec3 radiance;
    out float across;
    out float current;
    vec3 filament(float u, float s, float seed, float phase, float lane) {
      float torque=turn(u,s);
      float a=torque+phase+lane*.023;
      vec3 anchor=shell(u,a,s,torque);
      float lift=.17+.53*seed+.024*lane;
      float flutter=sin(11.*u+phase+lane*.15+t);
      float spread=pow(max(0.,sin(clamp(u,0.,1.)*PI)),1.6);
      float draw=smoothstep(4.15,4.583,t)*(1.-smoothstep(4.71,5.28,t));
      anchor.xz+=vec2(sin(a),cos(a))*(lift+.12*flutter)*spread*(1.-.72*draw);
      anchor.y-=s*spread*(lift*.74+.21*flutter);
      return anchor;
    }
    void main(){
      float id=float(gl_InstanceID>>1);
      float s=(gl_InstanceID&1)==0 ? 1. : -1.;
      float lane=mod(id,6.);
      float family=floor(id/6.);
      float phase=family*2.39996;
      float seed=hash(family+8.);
      float k=hash(id+42.);
      float u=float(gl_VertexID>>1)/float(${steps});
      vec3 pos=filament(u,s,seed,phase,lane);
      vec4 p=project(pos);
      vec4 next=project(filament(u+.001,s,seed,phase,lane));
      vec2 direction=normalize((next.xy/next.w-p.xy/p.w)*vec2(aspect,1.)+1.e-7);
      across=float(gl_VertexID&1)*2.-1.;
      p.xy+=vec2(direction.y/aspect,-direction.x)*p.w*across*max(.00245,2.5/height)*(.76+.43*k);
      gl_Position=p;
      float envelope=life()*smoothstep(2.46,3.25,t)*(1.-smoothstep(5.23,5.83,t));
      float behind=smoothstep(-.52,.85,dot(normalize(pos.xz+.00001),normalize(eye.xz)));
      float glint=bell((t-4.68-.27*u)*19.)*smoothstep(4.665,4.7,t);
      float pinch=1.-.89*smoothstep(4.38,4.54,t)*(1.-smoothstep(4.68,4.91,t));
      float strength=pinch*(.066+.21*k*k)+.35*glint;
      strength*=.56+.44*sin(u*7.+seed*47.+.16*lane);
      float fade=smoothstep(0.,.24,u)*(1.-smoothstep(.69,.98,u))*smoothstep(.35,1.,p.w);
      vec3 heat=s>0. ? vec3(1.,.57,.151) : vec3(.105,.469,1.);
      radiance=mix(heat,vec3(1.,.949,.87),k*k*.41+glint*.44)*fade*envelope*strength*(.21+.79*behind);
      current=seed*5.+k+.81*u+t*(.52+.39*seed);
    }`,`#version 300 es
    precision highp float;
    in float across;
    in float current;
    in vec3 radiance;
    out vec4 color;
    void main(){
      float track=fract(current+.5)-.5;
      float speed=track/(track<0.?.003:.047);
      float line=exp(-8.*across*across)*(.68+4.*exp(-speed*speed));
      color=vec4(line*radiance,0.);
    }`);

  const drops=program(`#version 300 es
    ${common}
    out vec2 st;
    out vec3 heat;
    void main(){
      float id=float(gl_InstanceID+1);
      float seed=hash(id), lifeSpan=.54+.63*hash(id+6.);
      float age=fract(t/lifeSpan+seed);
      float s=gl_InstanceID%2==0 ? 1. : -1.;
      float u=mix(.12,.85,hash(id+4.1))-.093*age;
      float q=6.283185*hash(id+11.2);
      float stretch=hash(id+3.6);
      float a=turn(u,s);
      float shrink=smoothstep(4.38,4.55,t);
      float trail=float(gl_VertexID>>1)/5.;
      float phase=a+q+s*(trail*.101*stretch-age*.67);
      vec3 world=shell(u,phase,s,a);
      float detach=age*age*(.13+1.28*stretch);
      world+=vec3(sin(phase),-s*(.38+1.15*hash(id*1.71)),cos(phase))*detach;
      world*=1.-shrink*.994;
      vec4 p=project(world);
      vec4 q2=project(shell(u,phase+.024,s,a)*(1.-shrink*.994));
      vec2 normal=normalize(((q2.xy/q2.w)-(p.xy/p.w))*vec2(aspect,1.)+1.e-6);
      float side=float(gl_VertexID&1)*2.-1.;
      float width=(1.65+2.95*pow(seed,5.))*max(1.,.002*height);
      p.xy+=vec2(-normal.y/aspect,normal.x)*side*width/height*p.w;
      gl_Position=p;
      st=vec2(side,trail);
      float envelope=smoothstep(0.,.17,age)*(1.-smoothstep(.5,1.,age));
      heat=(s>0.?vec3(1.,.63,.24):vec3(.23,.65,1.))*(.28+1.25*seed*seed)*life()*envelope*(1.-shrink);
    }`,`#version 300 es
    precision highp float;
    in vec2 st; in vec3 heat; out vec4 color;
    void main(){
      float f=exp(-st.y*4.-st.x*st.x*7.);
      color=vec4(heat*f+heat*heat*f*f,0.);
    }`);

  const needle=quad(`#version 300 es
    ${common}
    in vec2 uv; out vec4 color;
    float line(vec2 p,vec2 a,vec2 b){
      vec2 v=b-a;
      return length(p-a-v*sat(dot(p-a,v)/dot(v,v)));
    }
    void main(){
      vec2 p=(uv-.5)*vec2(aspect,1.);
      vec3 c=vec3(0.);
      for(int i=0;i<2;i++) {
        float s=i==0?1.:-1.;
        vec4 tip=project(shell(0.,0.,s,0.));
        vec2 v=p-tip.xy/tip.w*vec2(aspect,1.)*.5;
        vec3 lamp=i==0?vec3(1.,.49,.069):vec3(.053,.35,1.);
        float pinch=smoothstep(3.72,4.52,t);
        float k=1.-openWater();
        float beyond=smoothstep(-.001,.0008,s*v.y);
        float thread=bell(v.x/(.0017+.016*abs(v.y)))*bell(v.y/.076)*beyond;
        float l=length(v);
        float shine=exp(-l*46.)*.49+exp(-l*12.)*.11;
        float burn=bell(l/.003)*beyond;
        c+=lamp*shine*(1.-.73*pinch)+(lamp+vec3(.68))*(burn+thread*pinch);
        if(i==0){
          float scale=mix(.46,1.,min(aspect,1.))*(.008+.075*k+.023*bell((t-2.53)*4.));
          float drop=bell((t-3.46)*8.);
          vec2 v2=(v-vec2(-.039*k,.029*openWater()))/scale;
          v2.y+=.14*sin(v2.x*3.+4.*t);
          vec2 a=vec2(-1.,-.15), b=vec2(.24,.05), d=vec2(-.31,.13), e=vec2(1.,.32);
          float r=min(line(v2,a,b),min(line(v2,b,d),line(v2,d,e)));
          c+=vec3(1.,.81,.41)*(exp(-r*5.)+bell(r*22.))*(1.-drop)*(1.-smoothstep(3.82,4.31,t));
        }
      }
      color=vec4(c*smoothstep(2.02,2.23,t)*(1.-smoothstep(4.61,4.92,t)),0.);
    }`);

  // A crest close to the camera acts as a second, displaced optical path.
  // Sample the already drawn surfaces, including the moving reflection.
  const glass=quad(`#version 300 es
    ${common}
    uniform sampler2D beneath;
    in vec2 uv;
    out vec4 color;
    void main(){
      vec2 p=(uv-.5)*vec2(aspect,1.);
      float pass=bell((t-3.354)*6.);
      float x=p.x+.31*(1.-tall())+.19+(t-3.35)*1.72;
      float summit=.365-.96*pow(abs(x),1.62)+.073*cos(x*7.3+4.1*t)-1.12*(1.-pass);
      float depth=summit-p.y;
      float body=smoothstep(-.002,.002,depth)*exp(-max(0.,depth)*1.09);
      float u=depth+.018*sin(7.3*x-3.*depth)*sin(depth*6.);
      float l=body*pass;
      vec2 delta=vec2(.153/aspect*(1.-tall()*.51),.036+.047*x)*pass;
      delta*=.95+.047*cos(23.*u);
      vec3 a=texture(beneath,uv).rgb;
      vec3 b=texture(beneath,uv+delta).rgb;
      b=mix(a,b,smoothstep(-.17,.016,p.y));
      vec3 c=a*vec3(.48,.55,.78)+b*vec3(.62,.72,.89);
      float glint=exp(-abs(u)*164.)+.28*exp(-abs(u)*25.);
      float arc=.003+.019*pow(abs(sin(3.*x+5.*u+1.3)),2.);
      glint+=.21*bell((u-arc)*325.)+.078*bell((u-arc*2.6)*191.);
      float silk=.5+.5*cos(56.*u+sin(82.*u));
      c+=vec3(.085,.51,.94)*glint*(.49+.46*bell(x*3.));
      c+=vec3(.004,.05,.25)*(.24+.24*silk+bell((u-.108)*12.))*exp(-abs(u)*2.);
      color=vec4(mix(a,c,l),1.);
    }`);

  return function draw(t) {
    if (t>=5.97) return;
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(skin);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*(rows+1),cols*2);
    gl.blendFunc(gl.ONE,gl.ONE);
    if(t>2.46 && t<5.83){
      gl.useProgram(silk);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*(steps+1),quality?216:108);
    }
    if(t<4.55){
      gl.useProgram(drops);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,12,quality?1660:784);
    }
    if(t<4.92){
      gl.useProgram(needle);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
    if(t>3.04 && t<3.68) refract(glass);
  };
};
