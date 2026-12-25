// The impact, a corrugated equatorial surface and the polar outflow.
window.createPlasma = function({gl,program,quad,projection,quality}) {
  const shared = `
    precision highp float;
    ${projection}
    const float PI=3.14159265;
    float bell(float x){return exp(-x*x);}
    float sat(float x){return clamp(x,0.,1.);}
    float hash(vec2 p){
      vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
      q+=dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z);
    }
    float noise(vec2 p){
      vec2 i=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                 mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }
    float edgeOn(){return bell((t-6.05)*19.);}
    #ifndef VERTEX
    float thin(float x,float w) {
      float z=fwidth(x)*.6;
      return w/(w+z)*bell(x/(w+z));
    }
    #endif
  `;
  const sky=quad(`#version 300 es
    ${shared}
    in vec2 uv; out vec4 color;
    float stars(vec2 p, float n) {
      p*=n;
      vec2 id=floor(p),point=fract(p)-.5;
      float k=hash(id*1.37);
      vec2 offset=vec2(hash(id),hash(id+2.))-.5;
      float size=max(.68,.00073*height)*(1.+k*k);
      return (.06+.85*pow(k,13.))*bell(length(point-offset*.76)*height/(size*n))*step(.69,hash(id+73.));
    }
    void main(){
      vec2 p=(uv-.5)*vec2(aspect,1.);
      vec3 view=normalize(rightDir*p.x+upDir*p.y-normalize(eye)*1.04);
      vec2 pos=view.xy/(1.-view.z)*2.;
      float radius=length(p);
      float fog=noise(pos*5.9)*.61+noise(pos*14.)*.28+noise(pos*41.)*.11;
      float reveal=smoothstep(7.1,8.95,t);
      float emerging=smoothstep(2.15,3.,t)*(1.-smoothstep(4.38,4.59,t));
      vec3 c=vec3(.016,.056,.127)*bell(radius*2.2)*(.23+.87*fog)*emerging;
      c+=vec3(.22,.072,.013)*exp(-9.*length(p-vec2(0,.29)))*emerging;
      c+=vec3(.012,.038,.18)*exp(-7.*length(p+vec2(0,.28)))*emerging;
      c+=vec3(.024,.062,.116)*exp(-radius*3.)*(.38+fog)*smoothstep(4.6,5.26,t);
      if(reveal>0.){
        float dots=stars(pos,19.)*.79+stars(pos,37.)*.36;
        vec3 tint=mix(vec3(.47,.7,1.),vec3(1.,.82,.63),fog*fog);
        c+=tint*dots*reveal*(.61+.56*fog);
        float mist=bell((p.y-.38*p.x+.42-1.12*fog)*4.);
        c+=vec3(.019,.047,.125)*fog*fog*mist*reveal;
      }
      color=vec4(c,0.);
    }`);

  const jets=quad(`#version 300 es
    ${shared}
    in vec2 uv; out vec4 color;
    void main(){
      vec2 p=(uv-.5)*vec2(aspect,1.);
      vec2 axis=normalize(vec2(rightDir.y,upDir.y));
      vec2 v=vec2(dot(p,vec2(axis.y,-axis.x)),dot(p,axis));
      float r=length(p), y=abs(v.y);
      float fromStar=length(eye);
      float limb=1.04*starR/sqrt(fromStar*fromStar-starR*starR);
      float shock=t-4.6;
      float ignition=exp(-shock*3.1);
      float nova=bell((shock-.392)*4.);
      vec3 c=vec3(1.,.94,.88)*(2.*bell(r/.0046)+.76*exp(-r*84.))*exp(-shock*14.);
      c+=vec3(.42,.61,1.)*exp(-r*23.)*nova*.59;
      c+=vec3(1.,.48,.185)*exp(-r*13.2)*ignition*.46;
      float extent=(t-4.82)*7.72;
      float launch=smoothstep(-.045,.03,extent-y);
      float late=smoothstep(5.37,7.64,t);
      float distance=(y+limb)*fromStar;
      float boundary=1.-smoothstep(1.18,2.27,distance);
      float fade=mix(1.,boundary,late);
      fade*=smoothstep(limb*.978,limb+.0017,r)*(1.-edgeOn());
      // Displacement through the thickening lower lip of the sheet.
      float refracted=bell((t-5.717)*5.9)*smoothstep(.037,.32,-v.y);
      float x=v.x+refracted*(.116+.062*sin(v.y*9.+t*7.));
      float surge=bell((t-4.89-.4*y)*9.);
      float width=(.002+.003*late+.018*y)*(1.+surge*2.15);
      width*=1.+refracted*1.98;
      float q=x/width;
      float acceleration=12.*sqrt(y+.028)-9.*t;
      float eddy=noise(vec2(q*1.74,acceleration*3.));
      float trail=noise(vec2(q*6.4,acceleration*7.));
      float knot=cos(acceleration+5.*eddy+v.y);
      vec3 core=vec3(1.14,1.39,1.56)*thin(x,.00108+.00147*nova+.00051*surge);
      float sheath=bell(q*.82)*(.45+.31*trail+.24*eddy);
      float air=bell((abs(q)-1.18+.22*knot)*6.)*.32;
      vec3 flow=core+vec3(.11,.41,.99)*(sheath+air)*(.64+surge);
      flow+=vec3(.09,.24,.63)*exp(-abs(q)*.34)*(.24+surge*.64);
      flow+=vec3(.58,.87,1.)*thin((abs(x)-width*(1.82+.28*knot)),.00067)*surge;
      c+=flow*launch*fade*mix(1.32,.57,late)/(1.+y*1.88);
      color=vec4(c,0.);
    }`);

  const surface = `
    float advance(float t0) {
      return 6.46*(1.-exp(-2.07*t0))+.87*t0;
    }
    float under(float time) {return smoothstep(6.04,6.49,time);}
    float buckling(float time){
      return smoothstep(5.106,5.69,time)*smoothstep(0.,.208,abs(time-6.05));
    }
    float angleWarp(float a,float r,float time) {
      return a+.27*sin(2.*a+.38*r-time*1.28)+.085*sin(4.*a+.5*r+time)
         +1.52*log(1.+.34*r)-1.31*time;
    }
    vec3 point(float a,float u,float time) {
      float lead=advance(max(0.,time-4.98));
      float r=lead*u;
      float q=angleWarp(a,r,time), dt=time-5.43;
      float shoulder=sin(4.*q+.47*r+.84*time);
      float major=sin(2.*q+2.1*dt+.34*r);
      float chop=sin(6.*q-.3*r)*.54+cos(9.*q+1.4*dt)*.24;
      float crest=bell((u-.92)*14.)+.64*bell((u-.644)*18.);
      float swell=buckling(time);
      float rolling=(.079*major+.06*shoulder+.038*chop-.068*crest);
      float fluke=sin(5.*r-dt*4.81+q);
      rolling+=.035*fluke+.075*sin(3.*a+dt*3.16)*crest;
      // The rim curls back on itself as the camera passes underneath it.
      float arch=a+.24+.1*sin(.91*r-.79*time);
      float drape=.183-.68*pow(abs(sin(arch)),1.68);
      drape+=.08*cos(6.*arch+.83*r)+.032*sin(12.*arch+.1*r+time*1.76);
      float nearSide=smoothstep(-.44,.3,cos(a));
      float y=r*swell*mix(rolling,drape+.49*rolling,under(time)*nearSide);
      r*=1.+swell*(.041*major+.046*shoulder+.027*chop+.052*crest);
      return vec3(r*sin(a),y,r*cos(a));
    }
    float border(float u,float a){
      float hole=mix(.032,.192,smoothstep(5.44,6.5,t));
      hole+=.249*smoothstep(6.78,7.81,t);
      return u-hole-.022*sin(a*3.+t)*under(t);
    }
  `;
  const columns=quality?328:196, rows=quality?242:161;
  const sheet=program(`#version 300 es
    #define VERTEX
    ${shared}
    ${surface}
    uniform float face;
    out vec3 world;
    out vec3 coord;
    void main(){
      float u=float(gl_InstanceID+int(gl_VertexID&1))/float(${rows});
      if(face<0.) u=1.-u;
      float a=PI*(float(gl_VertexID>>1)/float(${columns})-.5)+atan(eye.x,eye.z);
      if(face<0.) a+=PI;
      world=point(a,u,t);
      coord=vec3(a,u,angleWarp(a,u*advance(t-4.98),t));
      gl_Position=project(world);
    }`,`#version 300 es
    ${shared}
    ${surface}
    in vec3 world;
    in vec3 coord;
    uniform float face;
    out vec4 color;
    float threads(float x, float width){
      float pixel=min(.6,.66*fwidth(x));
      float d=fract(x+.5)-.5;
      return mix(thin(d,width),width*1.77,smoothstep(.18,.58,pixel));
    }
    void main(){
      float a=coord.x, u=coord.y, q=coord.z;
      float r=length(world.xz);
      float hollow=border(u,a);
      float near=step(0.,face);
      float vault=under(t)*near;
      float rise=buckling(t);
      float launch=smoothstep(4.98,5.036,t);
      float loss=smoothstep(6.94,8.54,t);
      float end=(1.-loss)*launch;
      vec3 toward=normalize(eye-world);
      vec3 n=normalize(cross(dFdx(world),dFdy(world)));
      float grazing=1.-abs(dot(n,toward));
      float rim=pow(max(0.,grazing),7.);
      float current=q+.04*sin(5.*q+t+r)+.007*sin(19.*q-t+3.*r);
      float phase=3.*a+.17*r-1.69*t;
      float run=hollow*(1.+.18*rise*sin(phase+.8*r));
      float radial=run*19.+.216*sin(16.*run+t*1.47+cos(phase));
      float bands=sin(6.*current-.75*t+.6*r);
      float w=sin(7.*run-3.9*t+.86*sin(3.*q));
      float caustic=bell((bands-.52)*4.6);
      float ridges=threads(2.228*current+.192*sin(5.*q+.3*r),.035);
      float strand=threads(10.*current+.16*cos(17.*q+.9*r),.036);
      float weave=threads(26.*current+.13*cos(8.*current+1.82*r),.024);
      float rings=(threads(radial*.51,.065)*.38+threads(radial*1.61,.052)*.38+threads(radial*4.52,.034)*.27)
                 *(1.-.83*vault)*(.76+.24*bands);
      float grain=noise(vec2(32.*current,run*9.-t));
      float mist=noise(vec2(93.*current,run*21.-t*4.));
      float crease=thin(u-.993,.0042)+.19*thin(u-.965,.0028);
      float lips=thin(hollow-.006,.0027)+.33*thin(hollow-.018,.0015);
      float lit=(.16+.84*grain)*(.61+.39*mist);
      float root=exp(-abs(hollow)*10.);
      float clarity=smoothstep(.01,.13,u);
      float gap=.17+.83*smoothstep(-.59,.88,sin(3.*q-.6*r)+.36*w);
      float burn=.085+.48*rim+.19*caustic+.29*root;
      float flecks=(.37+.63*grain)*(1.14*ridges+.97*strand+.84*weave);
      float iridescent=lit*(.27+.24*bands+.48*rings)+.54*rim;
      float line=burn*(.19+.79*lit)+flecks*(.18+.59*root)+.32*rings;
      float hot=mix(.64,.12,vault);
      hot+=.43*bands+.18*sin(7.*run-3.*t)+.18*rim;
      vec3 blue=mix(vec3(.001,.036,.204),vec3(.043,.30,.91),iridescent);
      vec3 copper=mix(vec3(.63,.159,.039),vec3(1.,.597,.246),lit);
      vec3 gold=vec3(1.,.634,.28);
      vec3 pearl=vec3(1.,.85,.596);
      vec3 field=mix(blue,copper,smoothstep(.12,.78,hot));
      vec3 c=field*(line+.14+.14*lit)*(.44+.94*gap);
      c+=blue*(.16+.64*iridescent)*vault;
      c+=gold*(.42+.5*caustic)*ridges*gap*vault;
      c+=pearl*pow(max(0.,line),2.)*.33;
      c+=crease*(.65+lit)*(pearl+vec3(.16,.19,.41))+gold*bell((u-.984)*41.)*.38;
      c+=lips*(1.08+.42*ridges)*mix(pearl,gold,vault)+gold*root*.18;
      c+=vec3(.28,.57,1.)*thin(u-.92,.006)*rise;
      float vis=smoothstep(-.006,.004,hollow)*(1.-smoothstep(.997,1.,u));
      float opacity=(.245+.51*rim+.17*grain+.16*caustic)*near;
      // Copper striations run outward along the furrows in the surface.
      float rib=a+.28*run+.049*sin(3.*a+5.3*run-t*1.18)+.012*cos(12.*a+2.*r);
      float filaments=threads(8.276*rib,.012)+.54*threads(9.23*rib+.21,.012);
      float sheen=threads(3.183*rib,.085)+.63*threads(17.984*rib,.023);
      float veins=filaments+.41*sheen;
      float heating=bell((fract(run-.08-.85*t-.12*sin(4.*a)+.5)-.5)*8.);
      float tracer=.41+.37*sin(6.*a+3.*r-3.1*t)+.34*heating;
      c+=gold*veins*tracer*near*(.29+.67*vault)*(.46+lit);
      c+=mix(vec3(.049,.193,.76),pearl,hot*.51)*threads(radial*1.39+.62*noise(vec2(q,run*19.)),.017)
        *(.14+.48*lit)*near*(1.-vault);
      c+=gold*thin(hollow-.007,.00067)*.81*near;
      c+=vec3(.042,.178,.516)*bell((hollow-.032)*31.)*vault*(.48+.32*grain);
      float z=dot(eye-world,normalize(eye));
      float tunnel=1.-smoothstep(6.8,7.65,t)*smoothstep(.19,.74,cos(a));
      float protect=smoothstep(.77,1.46,length(cross(eye,toward))/starR);
      float weight=vis*end*smoothstep(.12,.78,z)*tunnel*protect*(1.-edgeOn());
      c*=mix(.77,1.,near)*(.76+.24*clarity);
      color=vec4(c*weight,opacity*weight);
    }`);
  const edge=quad(`#version 300 es
    ${shared}
    in vec2 uv; out vec4 color;
    void main(){
      vec2 p=(uv-.5)*vec2(aspect,1.);
      float y=dot(p,normalize(vec2(rightDir.y,upDir.y)));
      float light=thin(y,.00096)*2.35+.31*exp(-abs(y)*163.);
      vec3 c=mix(vec3(1.,.58,.16),vec3(1.,.96,.83),sat(light*.65));
      color=vec4(c*light*edgeOn()*(.84+.16*cos(p.x*6.)),0.);
    }`);
  const side=gl.getUniformLocation(sheet,'face');
  function surfacePass(t,face){
    if(t<=4.98 || t>=8.54) return;
    gl.useProgram(sheet);
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1f(side,face);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*(columns+1),rows);
    gl.blendFunc(gl.ONE,gl.ONE);
  }

  // Ballistic fragments sample their own birth position on the moving
  // crest. Their analytic velocity gives each head a tapered, trailing tail.
  const ash=program(`#version 300 es
    #define VERTEX
    ${shared}
    ${surface}
    out vec3 radiance;
    out vec2 coord;
    void main(){
      float id=float(gl_InstanceID);
      float k=hash(vec2(7.,id));
      float az=hash(vec2(id,2.51))*2.*PI;
      float emit=5.07+1.41*pow(hash(vec2(id,3.72)),1.52);
      float offset=t-emit;
      float vigor=hash(vec2(id,16.));
      float age=offset/(.35+.79*vigor);
      float u=k<.38 ? .99 : (k<.71 ? .644 : .92);
      if(emit>5.72) u=.162+.234*k;
      vec3 birth=point(az,u,emit);
      vec3 tangent=normalize(point(az+.001,u,emit)-birth);
      vec3 velocity=tangent*(.55+vigor*1.44) + normalize(birth)*(1.1+1.55*k);
      velocity.y+=1.75*(hash(vec2(8.,id))-.5);
      vec4 p=project(birth+velocity*offset);
      vec4 next=project(birth+velocity*(offset+.012));
      vec2 axis=vec2(aspect,1.);
      vec2 stepUV=(next.xy/next.w-p.xy/p.w)*axis;
      vec2 along=normalize(stepUV+1e-7);
      float across=float(gl_VertexID&1)*2.-1.;
      float trail=float(gl_VertexID>>1);
      float depth=sat(2.1/max(.01,p.w));
      float width=(1.71+2.28*k*k)*max(1./height,.0015)*(.61+depth);
      vec2 shift=width*(across*vec2(-along.y,along.x)+along*(1.-trail*2.));
      shift-=stepUV*trail*(.24+.72*k);
      coord=vec2(across,trail);
      p.xy+=shift*p.w/axis;
      gl_Position=p;
      float hot=(1.-smoothstep(.0,.68,age));
      float envelope=smoothstep(0.,.11,age)*(1.-smoothstep(.29,1.,age));
      radiance=mix(vec3(1.,.43,.078),vec3(1.26,1.06,.74),hot)
              *envelope*(.32+.98*vigor)*smoothstep(.32,.81,p.w);
    }`,`#version 300 es
    precision highp float;
    in vec3 radiance;
    in vec2 coord;
    out vec4 color;
    void main(){
      float v=coord.y-.21;
      float head=exp(-8.*coord.x*coord.x-abs(v)*(v<0.?19.:4.3));
      color=vec4(radiance*head*1.67,0.);
    }`);

  function full(p){
    gl.useProgram(p);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  return {
    sky(t) {full(sky);},
    back(t) {surfacePass(t,-1); if(t>=4.6) full(jets);},
    front(t) {
      surfacePass(t,1);
      if(t>5.84 && t<6.25) full(edge);
      if(t>5.06 && t<7.63) {
        gl.useProgram(ash);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,quality?1396:648);
      }
    }
  };
};
