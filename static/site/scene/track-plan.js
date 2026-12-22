// One stadium geometry for the worker, GPU and generated SVG. CSS pixels, y down.
export const TRACK = Object.freeze({ lanes: 8, straight: .25, start: .11, inner: .17, lane: .01, tilt: -Math.PI / 15, squash: .86, settle: [.96, 1.14] });
// One material chart, unrolled along the bend. Phase advances in the
// prograde direction, from right to left on the upper straight.
export const RUBBER = Object.freeze({ columns: 512, rowsPerLane: 4, brake: .882, first: .946, spread: .063, scatter: .023 });
export const PAINT = Object.freeze({ ignition: .927, stagger: .032, lap: .149, delay: .065 });
const clamp = x => Math.max(0, Math.min(1, x));
export const trackEase = x => { x = clamp(x); return x*x*x*(x*(x*6-15)+10); };
// Extra drift when a visitor holds the disc in view. Ease the angular
// velocity itself. Multiplying elapsed time by an ease makes a long
// pause turn into a burst of speed when scrolling resumes.
export function orbitDrift(phase, P, dt) {
  if (P <= .63) return 0;
  const rate = .51 * trackEase((P-.70)/.10) * (1-trackEase((P-.83)/(RUBBER.brake-.83)));
  const next = phase + rate * dt;
  return next > Math.PI ? next - 2*Math.PI : next;
}
export function trackFrame(W, H, card, P = 0) {
  const t = trackEase((P - TRACK.settle[0]) / (TRACK.settle[1] - TRACK.settle[0]));
  const big = [W*.5, H*.49+20, Math.min(W*.84, (H-150)/.65)];
  const small = [card[0]+card[2]/2, card[1]+card[3]/2, Math.min(card[2]*.88, card[3]/.70)];
  return big.map((v,i)=>v+(small[i]-v)*t);
}
export function trackToWorld(q, frame) {
  const c=Math.cos(TRACK.tilt), s=Math.sin(TRACK.tilt), x=q[0]*frame[2], y=q[1]*frame[2]*TRACK.squash;
  return [frame[0]+c*x-s*y,frame[1]+s*x+c*y];
}
export function trackLocal(q, frame) {
  const c=Math.cos(TRACK.tilt),s=Math.sin(TRACK.tilt),x=q[0]-frame[0],y=q[1]-frame[1];
  return [(c*x+s*y)/frame[2],(-s*x+c*y)/(frame[2]*TRACK.squash)];
}
export function trackRadius(lane) { return TRACK.inner+(lane+.5)*TRACK.lane; }
export function trackPoint(phase, lane) {
  const a=TRACK.straight,r=trackRadius(lane),L=4*a+2*Math.PI*r;
  let s=((phase%1)+1)%1*L;
  if(s<2*a)return [a-s,-r]; s-=2*a;
  if(s<Math.PI*r){const t=-Math.PI/2-s/r;return [-a+r*Math.cos(t),r*Math.sin(t)];} s-=Math.PI*r;
  if(s<2*a)return [-a+s,r]; s-=2*a;
  const t=Math.PI/2-s/r;return [a+r*Math.cos(t),r*Math.sin(t)];
}
export function trackTangent(phase,lane) {
  const a=trackPoint(phase-1e-6,lane),b=trackPoint(phase+1e-6,lane),d=Math.hypot(b[0]-a[0],b[1]-a[1]);return [(b[0]-a[0])/d,(b[1]-a[1])/d];
}
export function trackDistance(q,frame) {
  const p=trackLocal(q,frame),r=Math.hypot(Math.max(Math.abs(p[0])-TRACK.straight,0),p[1]);
  return Math.max(TRACK.inner-r,r-(TRACK.inner+8*TRACK.lane),0)*frame[2];
}
export function trackShardAt(sh, P, W, H, card) {
  const entry=clamp((P-sh.t0)/(sh.join-sh.t0));
  if(P<sh.join){const v=1-entry;return sh.start.map((x,i)=>v*v*v*x+3*v*v*entry*sh.control[i]+3*v*entry*entry*sh.control2[i]+entry**3*sh.entry[i]);}
  const u=clamp((P-sh.join)/(sh.t1-sh.join));
  return trackToWorld(trackPoint(sh.phase+sh.laps*u,sh.lane),trackFrame(W,H,card,P));
}
// Shared functions are constant-time; no particle searches in fragment shaders.
export const TRACK_GLSL = /* glsl */ `
const float TR_A = ${TRACK.straight};
const float TR_START = ${TRACK.start};
const float TR_IN = ${TRACK.inner};
const float TR_LANE = ${TRACK.lane};
const vec2 TR_CELLS = vec2(${RUBBER.columns}.0,${RUBBER.rowsPerLane}.0);
// The position inside a granule cell is shared between moving debris
// (vertex shader) and the rubber relief (fragment shader).
vec2 trGrainCenter(vec2 cell) {
 return .5+.38*(hash2(cell)-.5);
}
vec2 trRotate(vec2 p) { return mat2(${Math.cos(TRACK.tilt)}, ${Math.sin(TRACK.tilt)}, ${-Math.sin(TRACK.tilt)}, ${Math.cos(TRACK.tilt)}) * p; }
float trEase(float x) { x=clamp(x,0.0,1.0); return x*x*x*(x*(x*6.0-15.0)+10.0); }
vec3 trFrame(vec2 wh, vec4 card, float P) {
  vec3 big=vec3(wh*vec2(.5,.49)+vec2(0.0,20.0),min(wh.x*.84,(wh.y-150.0)/.65));
  vec3 small=vec3(card.xy+card.zw*.5,min(card.z*.88,card.w/.70));
  return mix(big,small,trEase((P-.96)/.18));
}
vec2 trWorld(vec2 p,vec3 frame) { return frame.xy+trRotate(p*vec2(1.0,${TRACK.squash})*frame.z); }
vec2 trLocal(vec2 p,vec3 frame) { vec2 d=p-frame.xy; return vec2(dot(d,trRotate(vec2(1,0))),dot(d,trRotate(vec2(0,1))))/frame.z/vec2(1.0,${TRACK.squash}); }
float trRadius(vec2 p) { return length(vec2(max(abs(p.x)-TR_A,0.0),p.y)); }
vec4 trSample(float phase,float lane) {
 float r=TR_IN+(lane+.5)*TR_LANE,s=fract(phase)*(4.0*TR_A+6.28318530718*r);
 if(s<2.0*TR_A)return vec4(TR_A-s,-r,-1.0,0.0);s-=2.0*TR_A;
 if(s<3.14159265359*r){float t=-1.57079632679-s/r;return vec4(-TR_A+r*cos(t),r*sin(t),sin(t),-cos(t));}s-=3.14159265359*r;
 if(s<2.0*TR_A)return vec4(-TR_A+s,r,1.0,0.0);s-=2.0*TR_A;
 float t=1.57079632679-s/r;return vec4(TR_A+r*cos(t),r*sin(t),sin(t),-cos(t));
}
vec2 trPoint(float phase,float lane) { return trSample(phase,lane).xy; }
float trDistance(vec2 q,vec3 frame) { float r=trRadius(trLocal(q,frame));return max(max(TR_IN-r,r-.25),0.0)*frame.z; }
`;
export function trackSVG() {
  const paths=Array.from({length:9},(_,i)=>{const r=TRACK.inner+i*TRACK.lane;return `<path d="M .25 ${-r} H -.25 A ${r} ${r} 0 0 0 -.25 ${r} H .25 A ${r} ${r} 0 0 0 .25 ${-r} Z"/>`;}).join('');
  // On the static and reduced-motion track, keep the grain
  // clipped to the slab and its direction of light aligned with the shader.
  const pose='translate(200 150) rotate(-12) scale(352 302.72)';
  const oval='<rect x="-.5" y="-.25" width="1" height=".5" rx=".25"/>';
  const turf='<rect x="-.42" y="-.17" width=".84" height=".34" rx=".17"/>';
  return `<svg class="r-track-still" viewBox="0 26.5 400 247" aria-hidden="true">
          <defs>
            <clipPath id="track-face"><g transform="${pose}">${oval}</g></clipPath>
            <linearGradient id="track-clay" x2=".9" y2=".5">
              <stop stop-color="#da7751"/><stop offset=".74" stop-color="#9f3927"/><stop offset="1" stop-color="var(--track-bend)"/>
            </linearGradient>
            <linearGradient id="track-turf" x2=".9" y2=".6">
              <stop stop-color="#4b754e"/><stop offset="1" stop-color="var(--track-grass)"/>
            </linearGradient>
            <pattern id="track-mow" width=".096" height="1" patternUnits="userSpaceOnUse">
              <rect width=".048" height="1" fill="#c0f2bd" opacity=".09"/>
            </pattern>
            <filter id="track-grain"><feTurbulence type="fractalNoise" baseFrequency=".7" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
          </defs>
          <g transform="${pose}">
            <g fill="#692e22" transform="translate(0 .009)">${oval}</g>
            <g fill="url(#track-clay)">${oval}</g>
            <g fill="url(#track-turf)">${turf}</g>
            <g fill="url(#track-mow)">${turf}</g>
            <g class="track-borders" fill="none" stroke="#f4eee1" stroke-width=".00174">${paths}</g>
            <path d="M ${TRACK.start+.003} -.25 V -.17" stroke="#562520" stroke-opacity=".62" stroke-width=".004"/>
            <path d="M ${TRACK.start} -.25 V -.17" stroke="#fff8e8" stroke-width=".004"/>
          </g>
          <rect width="400" height="300" clip-path="url(#track-face)" filter="url(#track-grain)" opacity=".12"/>
        </svg>`;
}

// The accretion disc and stadium are one nested family; q=0..1 is the material coordinate.
export function capsulePoint(phase,q,morph) {
  const m=trackEase(morph),a=TRACK.straight*m,r=(3.6+8.4*q)/24*(1-m)+(TRACK.inner+8*TRACK.lane*q)*m;
  let d=((phase%1)+1)%1*(4*a+2*Math.PI*r);
  if(d<2*a)return [a-d,-r];d-=2*a;
  if(d<Math.PI*r){const t=-Math.PI/2-d/r;return [-a+r*Math.cos(t),r*Math.sin(t)];}d-=Math.PI*r;
  if(d<2*a)return [-a+d,r];d-=2*a;
  const t=Math.PI/2-d/r;return [a+r*Math.cos(t),r*Math.sin(t)];
}
export const ACCRETION_GEOMETRY=/* glsl */`
float acStop(float lane,float seed) {
 return ${RUBBER.first}+${RUBBER.spread}*((lane+.5)/8.)+${RUBBER.scatter}*seed;
}
// Integral of 1-smoothstep. Each fragment keeps its angular velocity
// on entry, and its final material coordinate is stationary on exit.
float acBrake(float P,float stop) {
 float span=stop-${RUBBER.brake},u=clamp((P-${RUBBER.brake})/span,0.,1.);
 return min(P,stop)-span*u*u*u*(1.-.5*u);
}
float acMorph(float P){return trEase((P-1.02)/.12);}
float acSquash(float P){return cos(mix(1.2217304764,acos(.86),acMorph(P)));}
vec3 acFrame(vec2 wh,vec4 card,float P){
 vec3 big=trFrame(wh,card,0.0),small=trFrame(wh,card,1.2);
 return mix(big,small,trEase((P-1.02)/.12));
}
vec2 acWorld(vec2 p,vec3 f,float P){return f.xy+trRotate(p*vec2(1.0,acSquash(P))*f.z);}
vec2 acLocal(vec2 p,vec3 f,float P){vec2 d=p-f.xy;return vec2(dot(d,trRotate(vec2(1,0))),dot(d,trRotate(vec2(0,1))))/f.z/vec2(1.0,acSquash(P));}
float acRadius(float q,float P){return mix((3.6+8.4*q)/24.0,TR_IN+8.0*TR_LANE*q,acMorph(P));}
vec2 acCapsule(float phase,float q,float P){
 float a=TR_A*acMorph(P),r=acRadius(q,P),s=fract(phase)*(4.0*a+6.28318530718*r);
 if(s<2.0*a)return vec2(a-s,-r);s-=2.0*a;
 if(s<3.14159265359*r){float t=-1.57079632679-s/r;return vec2(-a+r*cos(t),r*sin(t));}s-=3.14159265359*r;
 if(s<2.0*a)return vec2(-a+s,r);s-=2.0*a;
 float t=1.57079632679-s/r;return vec2(a+r*cos(t),r*sin(t));
}
`;
