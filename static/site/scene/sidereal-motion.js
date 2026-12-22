// Position is the integral of a smooth velocity profile. Acceleration
// and speed match at all four knots, even while the user scrolls back.
function distance(x,a,b){
  const t=Math.min(1,Math.max(0,(x-a)/(b-a)));
  return (b-a)*t*t*t*(1-.5*t)+Math.max(0,x-b);
}
export function travel(x,a,b,c,d){
  return Math.min(1,Math.max(0,2*(distance(x,a,b)-distance(x,c,d))/(d+c-a-b)));
}

// The aperture and the sky have separate frames of reference. Only the
// nine blades turn. The stars keep the orientation of the negative.
const BLADE_TURN=.214;
// Frame 01 develops in close-up and lifts with the other eleven prints.
// Its pitch is shared with the stock coordinates in reel.js.
export const EXPOSURE={wide:1.12,tall:.98};
export const GATE={open:.37,through:.443,flat:.594};

// Eye and terrain in kilometres, east, north, up. The screen starts
// exactly on the Outdoors plate. Drop west of Lincoln, then skim north
// along the ridge. Start looking up while still descending, so the last
// sun, the ridge line and the first stars all share one camera move.
export function ridgeFlight(x,aspect){
  const run=(...knots)=>travel(x,...knots);
  const span=Math.min(62/1.07,71.78/aspect);
  const west=run(0,.051,.089,.185);
  const north=run(.104,.168,.211,.287);
  const descent=run(.001,.048,.099,.198);
  const lift=run(0,.028,.052,.102);
  const pitch=Math.PI/2-1.513*run(.008,.057,.083,.174)-1.03*run(.116,.24,.274,.34);
  // Follow the crest into the lee after the eclipse. It would otherwise
  // slide out of the portrait crop before the spindrift clears it.
  const yaw=.352*run(.003,.072,.102,.213)+.514*run(.16,.188,.222,.258);
  const focal=.943-.191*run(.039,.09,.169,.27);
  const h=span*.943;
  const eye=[37-13.95*west+.18*north,37-10.48*west+4.54*north,
    h*(3.065/h)**descent-.26*north+.83*run(.178,.215,.24,.276),2.17*lift];
  const view=[Math.cos(pitch),Math.sin(pitch),yaw,focal];
  // Project the setting sun as a distant direction, not a point glued
  // to the viewport. Both the snow highlights and the flare use this ray.
  const azimuth=.234;
  const altitude=.123-.251*run(.105,.139,.169,.204);
  const side=Math.sin(azimuth-yaw),ahead=Math.cos(azimuth-yaw),up=Math.tan(altitude);
  const lens=focal/Math.max(.08,ahead*view[0]-up*view[1]);
  const sun=[side*lens,(ahead*view[1]+up*view[0])*lens,azimuth,up];
  return {eye,view,sun};
}

// Follow the rays through the re-opening pupil to the film plane. Once
// even the corners see through the blades, the camera is behind us and
// its shoulder re-enters at the edge of the frame. Keep the exterior
// dolly independent so the strip has one continuous reference frame.
export function gateProjection(x,aspect,lens){
  const [size,bank,cx,cy]=lens;
  if(x<=GATE.open || x>=.553)return lens;
  if(x<GATE.through){
    const enter=travel(x,GATE.open,.404,.406,.44);
    return [size+(Math.hypot(1,aspect)-size)*enter*enter,bank,cx*(1-enter),cy*(1-enter)];
  }
  // The body spans 3200 pixels about a 425 pixel pupil. Account for
  // the shoulder's perspective and rotation on both aspect ratios.
  const rejoin=travel(x,.451,.488,.503,.553);
  const left=-.5*aspect-4.5*size;
  return [size,bank,left+(cx-left)*rejoin,cy];
}

// Follow the film slot past the lens, then follow the first exposure.
// The centre of the lens can pass well outside the viewport. The whole
// camera only fits in the shot again once the rest of the roll unfurls.
export function cameraTrack(x,aspect){
  const run=(...knots)=>travel(x,...knots);
  const tall=aspect<1,w=Math.min(aspect,1.95);
  const width=tall?Math.min(.59*w,.48):w*.286;
  const radius=425/3200*width;
  const start=.629*Math.hypot(1,aspect);
  const collar=.655*Math.pow(Math.min(1,w),.66);
  const glass=.429*Math.pow(Math.min(1,w),.63);
  const close=tall?4.53:Math.min(5.14,8.24/w);
  const ring=run(.266,.31,.323,.367);
  const shutter=run(.31,.354,.376,.426);
  const pull=run(.371,.426,.485,.583);
  const widen=tall?run(.566,.611,.633,.687):run(.567,.617,.637,.702);
  const size=start*(collar/start)**ring*(glass/collar)**shutter*
             (close*radius/glass)**pull*(1/close)**widen;
  const bank=.056-.139*run(.357,.417,.456,.567)+.083*run(.549,.636,.653,.735);
  const pass=tall?run(.386,.446,.47,.546):run(.382,.449,.493,.579);
  const turn=tall?run(.432,.48,.49,.519)*(1-run(.495,.522,.531,.559)):0;
  const down=tall?run(.448,.498,.512,.564):pass;
  const frameX=tall?.30:.212;
  const dx=w*(frameX*pass+.119*turn);
  const dy=tall?-.194*down:-.05*width*down;
  const c=Math.cos(bank),s=Math.sin(bank);
  const settle=tall?run(.581,.618,.632,.675):run(.609,.647,.663,.715);
  const leave=run(.784,.817,.834,.892);
  const cx=-(c*dx-s*dy)*size/radius*(1-settle)-w*((tall?.064:.348)*settle+(tall?.083:.079)*leave);
  const cy=-(s*dx+c*dy)*size/radius*(1-settle)+(tall?.285:.181)*settle+(tall?.17:.081)*leave;
  return [size,bank-.048*leave,cx,cy];
}

// A return takes one pitch *in the negative* but covers much more
// distance on screen. Invert the cumulative distance to move the light
// smoothly through the two horizontal tangencies and the vertical bend.
// Use the same measure for the second pass that frees each print.
export function filmPosition(distance,aspect,peel=false,intro=distance){
  const portrait=aspect<1;
  const w=Math.min(1.95,aspect);
  const start=portrait?(peel?-1.8:-1.58):(peel?-1:-.734);
  const end=(portrait?14:13)+(peel?1.97:.278);
  if(distance<=0&&intro<=0)return start;
  if(distance>=1)return end;
  const excess=portrait?Math.min(1.59,Math.max(.27,.86/w-.55)):
                        Math.min(2.06,Math.max(.73,3.35/w-.764));
  const arc=(s,u)=>{
    const x=Math.min(1,Math.max(0,s-u));
    return x*x*(3-2*x);
  };
  const measure=s=>s-start+excess*(portrait?arc(s,4)+arc(s,9):arc(s,6));
  // The strip takes up its slack, rests for development, then continues
  // through the same arc-length map. The release travels in a single pass.
  const first=portrait?EXPOSURE.tall:EXPOSURE.wide;
  const goal=distance*measure(end)+(intro-distance)*measure(first);
  let a=start,b=end;
  for(let i=0;i<24;i++){
    const mid=(a+b)*.5;
    if(measure(mid)<goal)a=mid;
    else b=mid;
  }
  return (a+b)*.5;
}
export function siderealMotion(x,aspect){
  const run=(...knots)=>travel(x,...knots);
  const blade=-BLADE_TURN*run(.235,.296,.31,.378);
  // Wind leaves the crest ahead of the light, then the lens resolves
  // the individual grains back onto the source image.
  const gust=run(.158,.186,.243,.301);
  const focus=run(.235,.272,.283,.325);
  const intro=run(.454,.494,.514,.562);
  const feed=filmPosition(run(.611,.654,.73,.778),aspect,false,intro);
  const peel=filmPosition(run(.776,.814,.872,.916),aspect,true);
  const lens=cameraTrack(x,aspect);
  // During the close-up the lens moves off screen. Include the pan
  // and bank in the exposure so a tracked star stays sharp as we pull out.
  const half=.5*.46/(60*20);
  const a=cameraTrack(x-half,aspect),b=cameraTrack(x+half,aspect);
  const shutter=[Math.log(a[0]/b[0]),a[1]-b[1],a[2]-b[2],a[3]-b[3]];
  return {lens,gate:gateProjection(x,aspect,lens),sky:[gust,blade,focus,feed],shutter,peel};
}
