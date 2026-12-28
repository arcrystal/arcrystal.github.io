// The emulsion and the submerged wash share a moving surface and clock.
import { CROSSING, leads, ease, mix, compactView } from './passage.js';
import { MOUNTAIN, FUJI, PRINT_FEED, printEdges } from '../../mountain-print.js';

// The physical surface keeps moving above the lens after the visible
// waterline reaches the edge of the viewport.
export const surfaceLevel = t => .92 * (1 - (Math.max(0, t) / CROSSING) ** 2.6358381667684117);
export const waterline = t => Math.max(0, surfaceLevel(t));

// One surface for the plate, its reflection and the submerged pass.
// The long swell carries shorter waves spreading from both impacts.
// Distances are relative to the shorter side of the photographic tray.
export const interfaceWave = `
float dimple(float dx,float age){
  float r=abs(dx),d=r-.23*age;
  float tip=smoothstep(0.,.106,age);
  float offset=r-.037*tip;
  float lip=.0091*exp(-306.*r*r)-.0066*exp(-2000.*offset*offset)*tip;
  float crest=sin(d*114.+.23*sin(48.*d))*.00241/(1.+234.*d*d);
  return tip*(lip+crest);
}
float displacement(float x,float aspect,float time){
  float unit=min(aspect,1.);
  float q=(x-.5)*aspect/unit;
  float wave=sin(10.41*q+2.12*time);
  float c=sin(23.16*q-3.27*time+wave*.68);
  float h=.0047*wave+.00214*c+.00103*sin(38.*q+3.9*time-.78*c)+
          .00054*cos(72.*q-5.3*time+wave);
  h*=smoothstep(.16,1.44,time);
  h+=dimple((x-${leads[0][0]})*aspect/unit,time-${leads[0][1]});
  h+=dimple((x-${leads[1][0]})*aspect/unit,time-${leads[1][1]});
  return unit*h*(1.-smoothstep(1.97,${CROSSING},time));
}
`;

// A continuous film meets the water and opens into a broad, slowly
// undulating inlet. The underwater mesh reads this same cross-section
// at the time each layer passed through the surface.
export function entryRadius(dark, age) {
  const width = dark ? 0.034 : 0.029;
  const phase = dark ? 0.4 : 2.1;
  const surge = 1 + 0.105 * Math.sin(6.2 * age + phase) + 0.04 * Math.sin(11.3 * age - phase);
  return width * surge * ease(0, 0.104, age) * (1 + 0.7 * ease(0, 1, age));
}

const SUNSET = 5; // Presidential Traverse at sunset, directly above the first current.

// Sort each drying line independently. Each sheet feeds the print
// directly below it, including the extra row on portrait screens.
export function filmOrder(prints, tall) {
  const order = PRINT_FEED[tall ? 'tall' : 'wide'];
  const count = tall ? 4 : 6;
  if (prints.length !== order.length) throw Error('The gallery needs all twelve frames');
  const rows = [];
  for (let i = 0; i < order.length; i += count) {
    rows.push(
      order
        .slice(i, i + count)
        .map((id) => ({ ...prints[id] }))
        .sort((a, b) => a.x - b.x),
    );
  }
  const last = rows.at(-1);
  const at = last.findIndex((p) => p.id === SUNSET);
  for (const [i, p] of last.entries()) {
    const col = [at, at + 1, at - 1, at + 2].indexOf(i);
    p.inlet = leads[col];
    p.dark = p.inlet ? p.inlet[4] : p.id !== MOUNTAIN;
  }
  for (let i = rows.length - 2; i >= 0; i--) {
    rows[i].forEach((p, j) => {
      p.next = rows[i + 1][j];
      p.dark = p.next.dark;
    });
  }
  return rows.flat();
}

const vertex = `#version 300 es
uniform vec4 bounds;
uniform vec2 size;
out vec2 pixel;
void main(){
  vec2 corner=vec2(gl_VertexID%2, gl_VertexID/2);
  pixel=mix(bounds.xy,bounds.zw,corner);
  gl_Position=vec4((pixel/size-.5)*vec2(2.,-2.),0.,1.);
}`;

const shared = `#version 300 es
precision highp float;
in vec2 pixel;
uniform vec2 size;
uniform float t,night,line;
uniform sampler2D image;
out vec4 color;
float sq(float x){return x*x;}
float sheen(float x){return 1./sq(1.+x*x);}
float band(float a,float b){return smoothstep(a,b,t);}
`;

// Work backwards from the moving film to the original photograph. The
// dye follows one unbroken surface from the print to the water. Its
// trailing edge sweeps down over the exposed fibre of the paper.
const emulsion =
  shared +
  `
uniform vec4 frame;    // centre of bottom edge, width, height
uniform vec4 stock;    // print index, tilt, border, porcelain or carbon
uniform vec4 flow;     // horizontal destination, length, arrival, mouth
uniform bool above;     // the lower edge feeds another print
uniform vec2 cell;     // size of a grid cell in the photographic atlas

float cover(float d){
  float px=max(.17,.67*fwidth(d));
  return 1.-smoothstep(-px,px,d);
}
vec3 photograph(vec2 uv){
  vec2 origin=vec2(mod(stock.x,4.),floor(stock.x/4.));
  // A small portrait can occupy the same atlas cell as a landscape
  // twice as wide. Keep its dry grain until the first pleats develop.
  float grain=mix(.9,1.62,smoothstep(3.65,6.1,cell.x/frame.z));
  float bias=-grain*(1.-band(.12,.61));
  return texture(image,(origin+clamp(uv,.5/cell,1.-.5/cell))/vec2(4.,3.),bias).rgb;
}

void main(){
  vec2 d=pixel-frame.xy;
  float w=frame.z,h=frame.w;
  float id=stock.x, angle=stock.y, border=stock.z, pale=stock.w;
  float seed=id*5.31;
  float age=t-.046*(1.+sin(1.7*id));
  float melt=smoothstep(.02,.86,age);
  float hot=smoothstep(.12,1.12,age);
  vec2 local=mat2(cos(angle),-sin(angle),sin(angle),cos(angle))*d;
  vec2 uv=local/frame.zw+vec2(.5,1.);

  // The dry margin and the soft shadow have the same registration as
  // the twelve prints in the gallery. The paper grows translucent as
  // the colour slips away.
  float wick=smoothstep(.24,.98,age);
  vec2 edgeWave=vec2(sin(5.7*uv.y+seed+age*1.7),cos(11.*uv.x+seed-age*2.));
  vec2 sag=vec2(.107, .177)*wick*(1.+.34*edgeWave);
  vec2 box=abs(local+vec2(0.,(.5-.168*wick)*h))-(.5-sag)*frame.zw;
  float curl=.154*wick*min(w,h);
  float edge=length(max(box+curl,0.))+min(0.,max(box.x,box.y)+curl)-curl;
  float paper=cover(mix(max(box.x,box.y),edge,melt)-border);
  // Match the gallery's 12px offset, 26px blur and -6px spread.
  // Approximate the integrated penumbra along each edge separately.
  float under=abs(local.y+(.5-.168*wick)*h-12.)-(.5-sag.y)*h;
  vec2 margin=vec2(box.x,under)+6.;
  vec2 occlusion=smoothstep(vec2(-28.),vec2(28.),-margin);
  float shadow=.702*occlusion.x*occlusion.y*(1.-smoothstep(.16,.8,age));
  vec4 bed=vec4(.027,.012,.024,1.)*shadow;
  if(id==${FUJI}. && t<.42){
    float r=length((uv-vec2(1.09,.36))/vec2(1.68,.79));
    vec3 lamp=mix(vec3(1.,.97,.84),vec3(1.,.41,.24),night);
    float a=.94*(1.-smoothstep(0.,1.,r))*(1.-band(0.,.42));
    bed=mix(bed,vec4(lamp,1.),a);
  }
  vec3 dry=vec3(.949,.933,.902);
  vec3 original=photograph(uv-sag*(1.+edgeWave));
  vec3 ghost=mix(dry,original,.29+.18*hot);
  float clear=smoothstep(.15,.898,age+.138*wick*(.83+.55*edgeWave.x+.39*edgeWave.y));
  vec3 backing=mix(dry,ghost,cover(edge)*melt);
  bed=mix(bed,vec4(backing,1.),paper*(1.-clear));

  // The upper edge remains on the tilted paper. The lower edge turns
  // level as it approaches the horizontal waterline.
  float lengthY=flow.y;
  float depth=clamp(local.y/lengthY,0.,1.);
  float z=mix(local.y,d.y,smoothstep(0.,.56,depth));
  float a=clamp(z/lengthY,0.,1.);
  float fold=smoothstep(0.,.90,a);
  // The outside prints have farther to travel sideways. Let them
  // come over the point of entry before the end of the fall.
  float flank=smoothstep(1.65,2.05,flow.z)*smoothstep(1.,1.81,age);
  float aim=smoothstep(1.65,2.05,flow.z)*smoothstep(.82,1.4,age);
  float pull=smoothstep(.04-.097*aim,.9-.33*aim,z/lengthY);
  float bend=sin(3.141593*a)*(.053*sin(5.*a-2.8*t+seed)+.036*cos(3.*a+seed)
                              +.022*sin(11.4*a-4.8*t+seed));
  float draw=smoothstep(.89,1.88,age);
  float x=mix(local.x,d.x-flow.x,pull)-bend*w*(1.-.69*draw);
  float tail=sin(seed+4.*a-3.1*t);
  float neck=smoothstep(.61,1.61,age);
  float radius=mix(w*(.5-.2*neck-.103*draw),max((.106-.039*draw)*w,flow.w),fold);
  radius=mix(radius,flow.w,smoothstep(.9,1.,a));
  radius+=w*melt*(1.-.61*draw)*(.021*tail*fold*(1.-pull)+.014*sin(seed+8.3*a-4.5*t)*sin(3.141593*a));
  float q=max(0.,(t-.03)/(flow.z-.03));
  float clock=min(q,1.);
  float reach=clock*sqrt(clock)*(1.5-.5*clock);
  radius*=1.+aim*(.487*sheen((a-reach+.06)*19.)-.57*smoothstep(.235,.62,a));
  radius*=1.-smoothstep(.85,1.36,age)*(.321+.069*tail)*(1.-smoothstep(.1,.64,a));
  float u=x/max(radius,.01);
  float side=abs(x)-radius;
  float v=clamp(u,-1.,1.);
  float turn=seed+1.1*sin(2.*v-1.5*t)-1.7*t;
  float ridge=.5+.5*cos(5.4*v+turn+1.4*a);
  float valley=.5+.5*sin(10.*v-turn*.64+1.6*a);
  float lobe=sin(15.*v+1.5*ridge-1.53*t+seed);
  float shear=.58*ridge+.21*valley+.14*sq(v)+.035*lobe+.035;
  float taper=sin(3.141593*reach)*min(.48*h,.84*lengthY*reach);
  float hem=lengthY*reach-taper*shear*(1.-.878*draw)*(1.-.94*aim)+.46*h*smoothstep(1.,1.15,q);
  float toe=hem-z-.565*aim*radius*v*v;
  float start=h*hot*(.54+.38*shear+.08*sin(4.*v+seed));
  // The meeting edges round over into a narrower continuous film.
  float join=smoothstep(.693,1.23,age);
  start=mix(start,h*(.745+.18*v*v+.085*sin(seed+3.*v-3.67*age)),join);
  if(!above)start+=.29*lengthY*band(1.19,2.28);
  float shoulder=h+z-start;
  float weld=smoothstep(.73,1.21,age)*(1.-smoothstep(.0,.32*h,shoulder));
  // Round the moving corners. At contact the edge turns horizontally
  // into a meniscus, continuous with the neck just under the surface.
  float rolloff=min(.21*h,(.76+.22*flank)*radius)*melt;
  float corner=max(0.,min(rolloff,.23*(h+hem-start)));
  vec2 margins=vec2(side,max(-toe,-shoulder))+corner;
  float profile=length(max(margins,0.))+min(0.,max(margins.x,margins.y))-corner;
  float mask=cover(profile);

  // Viscous shear stretches the actual features of the print along
  // the pleats. Colour stays in the valleys longest.
  float fluid=smoothstep(-.75*h,.12*h,z)*melt;
  float p=clamp(shoulder/max(h+hem-start,1.),0.,1.);
  float roll=5.2*v+1.5*tail+seed-1.8*t+2.8*a;
  float whorl=sin(1.71*roll-.49*turn+.44*cos(11.*v+3.*a));
  roll+=.19*whorl+.083*sin(22.*v+roll)*cos(4.37*a-2.7*t+seed);
  float vein=sin(roll)+.38*sin(2.37*roll-.76*turn)+.14*sin(26.*v+turn);
  float warp=sin(p*3.14159)*melt;
  vec2 src=vec2(.5+.5*v+.041*vein*(1.-sq(v))*warp,
                p+.143*(ridge-valley)*warp+.071*vein*fluid);
  vec3 dye=photograph(src);
  if(id==${MOUNTAIN}. && t<.63){
    vec2 q=(uv-vec2(.53,.17+.91*band(.014,.61)))/vec2(.33,.175);
    dye*=1.-vec3(0.,.38,.59)*exp(-dot(q,q))*band(0.,.147)*(1.-band(.51,.63));
  }
  vec3 ink=mix(vec3(.033,.031,.064),vec3(.92,.864,.782),pale);
  float stain=smoothstep(.02,.89,.86*a+.37*fluid+.18*hot-.10*vein*melt+.23*neck);
  vec3 col=mix(dye,ink,stain);

  // A grazing strip of light follows the ridges of liquid. Roll both
  // margins, and the advancing and receding lips, into the same normal.
  float wet=melt*(.27+.73*smoothstep(-h,.23*h,z))*(1.-.61*weld);
  float skirt=smoothstep(0.,1.,min(toe,shoulder)/mix(.097*h,min(.12*h,.84*radius),aim));
  float curvature=cos(roll)+.61*cos(2.37*roll-.76*turn)+.32*cos(26.*v+turn);
  float slope=.89*v-.24*curvature*(1.-.52*abs(v));
  float meridian=(shoulder<toe?1.:-1.)*(1.-skirt);
  vec3 n=normalize(vec3(slope,meridian,.87));
  float light=.82*n.x+.39*n.y+.61*n.z;
  float rim=1.-n.z;
  float bright=.46*sheen((light-.94)*17.)+.13*sheen((light-.84)*27.);
  bright+=.14*sheen((v+.47+.149*sin(turn+3.8*a))*38.);
  bright+=.63*sheen((n.y-.34)*13.)+.43*(1.-.38*aim)*sheen((n.y+.48)*14.);
  float trace=43.*v+turn*2.+5.2*vein+.51*sin(3.1*roll-3.8*t);
  float filament=sheen(4.3*cos(trace*.5))/(1.+.48*fwidth(trace));
  float frost=sheen((-profile-1.3)*1.16);
  bright+=filament*(.034+.055*whorl*whorl)+.13*sheen((v-.78+.12*whorl)*38.);
  vec3 key=mix(vec3(1.,.84,.71),vec3(.94,.78,.84),night);
  col*=1.+wet*(.145*vein+.098*n.x-.35*rim-.25*pale*abs(n.y)-.064*filament);
  col+=wet*(1.-.39*pale)*(key*(bright+.19*rim+.27*frost)+vec3(.12,.16,.25)*sheen((n.x+.45)*8.));
  // Finer striations turn with the pleats. Filter them as the neck
  // narrows and roll the ivory highlights off before they clip.
  float threads=sin(2.72*trace+.63*whorl+3.77*a-.84*t);
  float marbling=(.7*threads+.3*sin(1.17*trace+turn))/(1.+1.3*fwidth(trace));
  float run=wet*(.55+.45*fluid);
  float reflection=sheen((n.x-.32-.068*whorl)*12.);
  col+=run*(vec3(.029,.047,.113)*reflection-.011*pale*marbling);
  vec3 excess=max(col-.787,vec3(0.));
  col-=pale*run*excess*(1.-.231/(.231+excess));
  col*=1.+run*(-.001+.026*marbling+.091*(1.-pale)*whorl);
  // Where a second print lands on the same river of dye, let the
  // exposed shoulder disappear into the receiving fold.
  float merge=above ? 1.-smoothstep(.77,.956,a) : 1.;
  merge*=1.-.79*weld;
  if(!above)merge*=mix(1.,smoothstep(-.08*h,.17*h,shoulder),.66*band(.82,1.45));

  color=mix(bed,vec4(col,1.),mask*merge);
}`;

// The same plate appears just below the meniscus, reflected through
// moving water. Only soft rings travel out from a new contact.
const surface =
  shared +
  interfaceWave +
  `
uniform vec4 inlets;
vec4 plate(vec2 p){return texture(image,vec2(0.,1.)+vec2(1.,-1.)*p/size);}
float ripple(vec2 anchor,float height){
  float age=t-anchor.y;
  float unit=min(size.x,size.y);
  vec2 delta=(pixel-vec2(anchor.x,line+height))*vec2(1.,7.8)/unit;
  float r=length(delta), d=r-age*.23;
  return smoothstep(-.041,.071,delta.y)*(.54+.46*cos(229.*d))*sheen((d+.012)*27.)*
         smoothstep(0.,.19,age)*(1.-smoothstep(.19,.77,age));
}
void main(){
  float fade=band(.02,.48)*(1.-band(1.25,2.06));
  float height=displacement(pixel.x/size.x,size.x/size.y,t)*size.y;
  float y=pixel.y-line-height;
  vec4 c;
  // The tip refracts across the same ripples in air and underwater.
  float s=pixel.x/min(size.x,size.y);
  float capillary=.75*sin(33.*s+1.32*t)+.4*sin(51.*s-2.9*t)+.27*cos(114.*s-3.7*t);
  float rippleY=capillary*band(.46,1.35)*(1.-band(1.97,2.12));
  if(y<0.)c=plate(pixel-vec2(0.,height*(1.-smoothstep(0.,.14*size.y,-y))));
  else{
    float p=y/(.3*size.y);
    float dx=(5.*sin(.29*y-8.*t)+14.*cos(.127*y+4.*t+.74*capillary))*p+2.6*sin(s*88.+.6*capillary+4.*t)*(1.-exp(-.18*y));
    float dy=.04*y*sin(.108*y+5.*t+1.29*capillary);
    float src=y*(1.+(1.-band(.93,1.5))*8.*y/size.y);
    float k=fade*(.81-.79*band(1.14,1.73))*(1.-smoothstep(.08,1.,p));
    // The wet footprint of each neck crosses into the top of
    // the falling column, behind a bright, moving meniscus.
    float depth=7.+.027*min(size.x,size.y);
    float filmEdge=band(1.15,1.32)*(1.-band(1.99,2.12))*sheen(y/depth);
    float inlet=min(abs(pixel.x-inlets.x),abs(pixel.x-inlets.z));
    filmEdge*=1.-smoothstep(.07,.13,inlet/min(size.x,size.y));
    vec4 film=plate(vec2(pixel.x+dx,line-src+dy))*mix(k,.92,filmEdge);
    film.rgb*=mix(vec3(1.),vec3(.89,.84,.98),filmEdge);
    vec3 tray=mix(vec3(.97,.71,.65),vec3(.43,.16,.21),night);
    float bloom=.56*fade*(1.-smoothstep(0.,1.24,p));
    c=film+vec4(tray,1.)*bloom*(1.-film.a);
  }
  vec3 glint=mix(vec3(1.,.87,.73),vec3(.87,.74,.84),night);
  float wave=ripple(inlets.xy,height)+ripple(inlets.zw,height);
  float ly=y-.61*rippleY;
  float facet=.5+.5*sin(20.6*s+2.2*t+1.9*capillary);
  float rim=band(.02,.45)*((.54+.38*facet)*sheen(ly*1.11)+.19*sheen((ly-1.6)*.48));
  rim+=.32*facet*sheen((ly+2.4+.5*capillary)*1.8)*band(.63,1.41);
  float trough=band(.3,.86)*(.07+.1*facet)*sheen((ly-3.-rippleY)*.47);
  float gather=band(.47,1.49)*(1.-band(1.98,2.12));
  float wet=smoothstep(-.8,4.,y)*sheen((y-4.)/(8.+6.*gather));
  vec3 pool=mix(vec3(.162,.112,.298),vec3(.067,.039,.118),night);
  c=mix(c,vec4(pool,1.),trough+.337*wet*gather);
  float shard=sin(72.*s+2.68*t+2.07*capillary);
  rim+=.507*sheen((ly-.69*shard+1.1)*.45)*(.27+.73*shard*shard)*gather;
  rim+=.46*sheen((ly-6.-1.95*capillary)*.48)*facet*gather*(.69+.31*shard);
  color=mix(c,vec4(glint,1.),clamp(rim+.57*wave,0.,1.));
  // The gallery rail reflects paper until the header switches to
  // pale type at the dive. At night it casts a shadow throughout.
  float rail=band(.16,.50)*(1.-smoothstep(44.,136.,pixel.y));
  vec3 tint=mix(vec3(.978,.874,.82),vec3(.055,.027,.054),max(night,band(1.44,1.76)));
  color.rgb=mix(color.rgb,tint*color.a,.73*rail);
}`;

export function createPrints(canvas, frames) {
  // A paused plate must still be available after the browser composites it.
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, preserveDrawingBuffer: true });
  if (!gl) throw Error('Gallery film unavailable');
  const release = [];
  function resource(type) {
    const obj = gl['create' + type]();
    if (!obj) throw Error('Cannot create gallery ' + type);
    release.push(() => gl['delete' + type](obj));
    return obj;
  }
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  function program(frag) {
    const id = resource('Program');
    for (const [kind, src] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, frag],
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
  function locate(p) {
    const { id } = p;
    if (!gl.getProgramParameter(id, gl.LINK_STATUS))
      throw Error(
        gl.getProgramInfoLog(id) +
          gl
            .getAttachedShaders(id)
            .map((sh) => gl.getShaderInfoLog(sh))
            .join('\n'),
      );
    const U = {};
    const count = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const key = gl.getActiveUniform(id, i).name;
      U[key] = gl.getUniformLocation(id, key);
    }
    p.U = U;
  }
  function texture() {
    const tex = resource('Texture');
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }
  let prints = [],
    lead;
  let film, reflection, sheet, plate, buffer;
  let cropW = 0,
    cropH = 0;
  function dispose() {
    gl.useProgram(null);
    for (const fn of release.splice(0)) fn();
    prints = [];
    lead = null;
    canvas.width = canvas.height = 0;
  }
  try {
    film = program(emulsion);
    reflection = program(surface);
    gl.flush();
    sheet = texture();
    plate = texture();
    buffer = resource('Framebuffer');
  } catch (error) {
    dispose();
    throw error;
  }

  function resize(w, h) {
    // Two high-resolution seconds, with no multisample or depth buffers.
    // Match the dry paper at phone and laptop scale, cap larger displays.
    const pixels = 5200000 - 2100000 * compactView(w, h);
    const dpr = Math.min(devicePixelRatio || 1, 3, Math.sqrt(pixels / (w * h)));
    const cw = Math.round(dpr * w),
      ch = Math.round(dpr * h);
    if (!cw || !ch || (canvas.width === cw && canvas.height === ch && cropW)) return;
    canvas.width = cw;
    canvas.height = ch;
    gl.viewport(0, 0, cw, ch);
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.bindTexture(gl.TEXTURE_2D, plate);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cw, ch, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, plate, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw Error('Gallery reflection unavailable');
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  // Bake the same crops as the live contact sheet once per layout.
  async function measure(layout, sheetWidth) {
    prints = frames.map((el, id) => {
      const img = el.querySelector('img');
      const { rect, tilt } = layout?.[id] ?? {
        rect: ['left', 'top', 'width', 'height'].map((key) => parseFloat(el.style[key])),
        tilt: parseFloat(el.style.rotate) || 0,
      };
      const [left, top, width, height] = rect;
      return {
        id,
        img,
        tilt,
        width,
        height,
        x: left + width * 0.5,
        y: top + height,
        border: Math.max(2, Math.min(5, Math.min(width, height) * 0.034)),
      };
    });
    lead = prints[SUNSET];
    if (!lead) return;
    const tall = sheetWidth < innerHeight;
    prints = filmOrder(prints, tall);
    if (gl.isContextLost()) return;
    const batch = prints;
    // The water job has warmed its own context. Give these two
    // gallery shaders the same opportunity before querying the links.
    if (!film.U) {
      const linking = p => !gl.getProgramParameter(p.id, parallel.COMPLETION_STATUS_KHR);
      do {
        await new Promise(resolve => requestAnimationFrame(resolve));
        if (prints !== batch || gl.isContextLost()) return false;
        if (!parallel) break;
      } while (linking(film) || linking(reflection));
      locate(film);
      locate(reflection);
    }
    const cold = !cropW;
    resize(sheetWidth, innerHeight);
    const density = tall ? 3.75 : 3;
    cropW = Math.min(512, Math.ceil(Math.max(...prints.map((p) => p.width)) * density));
    cropH = Math.min(448, Math.ceil(Math.max(...prints.map((p) => p.height)) * density));
    // The browser can evict all twelve decoded photos during a long tour.
    // Stage one crop per frame on first use. Keep only one tile in CPU
    // memory, and never read a full canvas back from the GPU.
    const tile = document.createElement('canvas');
    tile.width = cropW;
    tile.height = cropH;
    const ctx = tile.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#f2eee6';
    gl.bindTexture(gl.TEXTURE_2D, sheet);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cropW * 4, cropH * 3, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const { img, id, width, height } of batch) {
      if (cold) {
        await new Promise(resolve => requestAnimationFrame(resolve));
        // A resize replaces the batch. Disposal clears it altogether.
        if (prints !== batch || gl.isContextLost()) return false;
      }
      ctx.fillRect(0, 0, cropW, cropH);
      if (img.naturalWidth && width && height) {
        // object-fit: cover also snaps the larger, uncropped image.
        // Odd overflow leaves one more pixel on the right or bottom.
        const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
        const w = scale * img.naturalWidth, h = scale * img.naturalHeight;
        const [x, y, sw, sh] = printEdges([(width-w)/2, (height-h)/2, w, h]);
        const u = img.naturalWidth / sw, v = img.naturalHeight / sh;
        ctx.drawImage(img, -x * u, -y * v, width * u, height * v, 0, 0, cropW, cropH);
      }
      gl.bindTexture(gl.TEXTURE_2D, sheet);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, (id % 4) * cropW, Math.floor(id / 4) * cropH,
        gl.RGBA, gl.UNSIGNED_BYTE, tile);
    }
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    tile.width = tile.height = 0;
    return true;
  }

  function draw(t, w, h, night) {
    if (gl.isContextLost()) return;
    if (t < 0 || t >= CROSSING || !lead?.width) {
      gl.clear(gl.COLOR_BUFFER_BIT);
      return;
    }
    resize(w, h);
    const line = waterline(t) * h;
    const scale = 1 + 0.18 * t + 0.218 * t ** 2 + 0.086 * t ** 3;
    const [impactX, contact] = leads[0];
    const anchor = mix(lead.x, impactX * w, ease(0, contact, t));
    const base = lead.y - (lead.y - 0.403 * h) * ((0.19 * t) / contact + 0.81 * (t / contact) ** 1.89);
    function use({ id, U }, tex) {
      gl.useProgram(id);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform2f(U.size, w, h);
      gl.uniform1f(U.t, t);
      gl.uniform1f(U.night, +night);
      gl.uniform1f(U.line, line);
      return U;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const U = use(film, sheet);
    gl.uniform2f(U.cell, cropW, cropH);
    // Gravity straightens the falling film. Carry the join between
    // the upper and lower sheets with it as the camera descends.
    function shoulder(p) {
      const x = anchor + (p.x - lead.x - Math.sin(p.tilt) * p.height * 0.5) * scale;
      if (!p.inlet) return x;
      const side = p.inlet[1] > CROSSING;
      return mix(x, p.inlet[0] * w, side ? 0.87 * ease(0.86, 1.77, t) : 0.62 * ease(0.77, 1.98, t));
    }
    for (const p of prints) {
      const angle = p.tilt;
      const x = shoulder(p);
      const y = base + (p.y - lead.y + (Math.cos(angle) - 1) * p.height * 0.5) * scale;
      const a = p.width * scale,
        b = p.height * scale;
      const { next, inlet, dark } = p;
      const arrival = next ? (next.next ? 0.82 : 0.94) : (inlet?.[1] ?? 1.68);
      const dx = next ? shoulder(next) - x : inlet ? inlet[0] * w - x : 0;
      const len = next ? (next.y - p.y + 0.26 * next.height) * scale : Math.max(1, line - y);
      const mouth = next
        ? (0.24 - 0.136 * ease(0.82, 1.47, t)) * next.width * scale
        : Math.min(w, h) * entryRadius(dark, t - arrival);
      const pad = 0.63 * a + 0.12 * b + 40;
      const x1 = x + Math.min(0, dx) - pad,
        x2 = x + Math.max(0, dx) + pad;
      const y1 = y - b - 44,
        y2 = Math.min(line + 1, y + len + 44);
      if (x2 <= 0 || x1 >= w || y1 >= line || y2 <= 0) continue;
      gl.uniform4f(U.frame, x, y, a, b);
      gl.uniform4f(U.stock, p.id, p.tilt, p.border * scale, +!dark);
      gl.uniform4f(U.flow, dx, len, arrival, mouth);
      gl.uniform1i(U.above, +!!next);
      gl.uniform4f(U.bounds, x1, y1, x2, y2);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const R = use(reflection, plate);
    gl.uniform4f(R.inlets, impactX * w, contact, leads[1][0] * w, leads[1][1]);
    gl.uniform4f(R.bounds, 0, 0, w, h);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  // Exercise the actual texture, reflection and blend formats once
  // behind the gallery. A quick seek can skip this layer entirely.
  function warm(w, h) {
    draw(0, w, h, false);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.flush();
  }
  return { measure, draw, warm, dispose, waterline };
}
