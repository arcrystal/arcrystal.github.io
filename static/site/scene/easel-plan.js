// At release the stadium is cut at the four tangencies. Each piece keeps
// its original lane coordinates, even as the turns unwind to straight wood.
// Positions below are in screen heights, y down, relative to the infield.
import { TRACK, trackEase, trackFrame } from './track-plan.js';

export const EASEL = Object.freeze({ start: -.2, set: -.021, push: -.072, close: .115, parts: 9 });
const ease = (a,b,t) => trackEase((t-a)/(b-a));
const mix = (a,b,t) => a+(b-a)*t;
const PI = Math.PI;
const { straight, inner, lane, squash, tilt } = TRACK;

// Four vec4s for the camera and board, then two per timber. Each timber
// has a midpoint, half length, half breadth, tangent, half angle and cure.
// The GPU solves for the along/across coordinates of the curved surface.
export const EASEL_WORDS = 4 + EASEL.parts * 2;
export function easelPose(W,H,card,P,out = new Float32Array(4 * EASEL_WORDS)) {
  const [x,y,scale] = trackFrame(W,H,card,1.2);
  const t = Math.min(1, Math.max(0, (P-EASEL.start)/(EASEL.set-EASEL.start)));
  const a = W/H, S = scale/H;
  const narrow = 1-ease(.5,1.2,a);
  const halfH = .224+.018*narrow;
  const halfW = Math.min(.436, .39*a, Math.max(.30, .232*a));
  const foot = Math.min(.205,.337*a);
  const frame = ease(.046,.874,t), push = ease(EASEL.push,EASEL.close,P);
  // Push just inside the frame on the limiting axis. A square metre of
  // canvas maps to the same area of mountain on either side of this cut.
  const finalZoom = 1/(Math.min(halfW/a,halfH)*1.86);
  // On short screens, frame the feet above the controls. Both the live
  // track and the final map still use their own exact projections.
  const fit = mix(1, .76 + .24*ease(340,720,H), frame);
  const zoom = 1/mix(1/fit, 1/finalZoom, push);
  const roll = tilt*(1-frame);
  const mid = .465+.008*narrow;
  const world = mix(0,.092,frame)*(1-push);
  out.set([mix(x/W,.5,frame),mix(y/H,mix(mid,.5,push),frame),roll,mix(squash,1,frame)],0);
  out.set([zoom,world,t,push],4);

  // Carry the turf on the front face of a solid stretcher. It rolls
  // about its long axis, presenting the linen on the reverse. The ends
  // square up edge-on. The linen is level as the first drop descends,
  // with only the final brass jaw still closing at contact.
  const flip = ease(.188,.786,t);
  const fold = ease(.31,.696,t);
  const radius = mix(inner*S, .0025, fold);
  const turn = PI*flip;
  out.set([mix((straight+inner)*S,halfW,fold), mix(inner*S,halfH,fold), radius,
    .009*ease(.08,.36,t)],8);
  const lift = -.036*Math.sin(PI*flip);
  out.set([turn,lift,finalZoom,S],12);

  let offset = 16;
  function timber(cx,cy,length,width,angle,curve,cure) {
    out.set([cx,cy,length,width,Math.cos(angle),Math.sin(angle),curve,cure],offset);
    offset+=8;
  }
  // Three bundles from the back straight and two from the home straight.
  function straightPiece(side,lo,hi,begin,end,dx,dy,L,B,angle,bow) {
    const f=ease(begin,end,t), high=Math.sin(PI*f);
    // Lift and stretch all eight lanes as one white mark until the bend
    // starts to uncurl. Keep adjoining chalk sections coincident.
    const pull=side<0 ? ease(.006,.181,t)*(1-ease(.181,.52,t)) : 0;
    const breadth=lane*S*(1+.23*pull);
    const radius=inner*S+(lo+hi)*breadth*.5;
    timber(dx*f, mix(side*radius,dy,f)+bow*high,
      mix(straight*S,L,f),mix((hi-lo)*breadth*.5,B,f),angle*f,0,f);
  }
  straightPiece(-1,0,3,.178,.804, .013,.058,.276,.014,PI/2-.05,.035); // rear foot
  straightPiece(-1,3,6,.202,.772, 0,-.047,.309,.018,PI/2,-.028);     // slotted mast

  // The bend's half-angle goes from pi/2 to zero; length is independent
  // of curvature. The two outside lanes follow the other six a beat later,
  // then nest along their edge as a darker moulding.
  const run = foot-.012, rise = .68, beta = Math.atan2(run,rise);
  for (const trim of [false,true]) for (const side of [-1,1]) {
    const lo=trim?6:0, hi=trim?8:6, r=(inner+(lo+hi)*lane*.5)*S;
    const delay = (trim ? .055 : 0) + (side>0 ? .029 : 0);
    const f=ease(.076+delay,.772+delay,t), bend=ease(.059+delay,.682+delay,t);
    const d=trim ? .013 : -.0035, flare=Math.sin(PI*f);
    const dx=(foot+.012)*.5 + Math.cos(beta)*d;
    const spread = Math.min(.049, .077*a) * flare;
    const cx=mix(straight*S+r,dx,f)+spread*(trim ? 1.22 : 1);
    const cy=(.046-Math.sin(beta)*d)*f;
    timber(side*cx, cy, mix(r*PI*.5,Math.hypot(run,rise)*.5,f),
      mix((hi-lo)*lane*S*.5,trim ? .0035 : .013,f), PI/2-side*beta*f, (1-bend)*PI*.5,f);
  }
  straightPiece(1,5,8,.15,.8,0,.302,foot*.944,.0095,0,.04); // stretcher
  straightPiece(1,0,5,.11,.83,0,halfH+.012,halfW+.023,.015,0,.048); // paint ledge
  straightPiece(-1,6,8,.27,1,0,-halfH-.011,.061,.016,0,-.055);  // top jaw
  return out;
}
