// The player travels at .6 viewport heights per second. Keep the original
// 14 s material clock through the crest, extending only the shot after it.
// Touch uses the same framing and its previous 10/14 playback ratio.
import {clamp01,smoothstep,scrollFollower,stretch} from '../lerp.js';

export const crossing=15.6;
const written=19.1;
// Keep the last .4 s interactive. Centering the rail beneath the fixed
// header can scroll a little back into the tail of the opening.
export const duration=written+.4, release=written/duration;
export const glassPhase=p=>p*duration/14;
export const windowStart=.065, windowEnd=.19;
export const openingScreens=touch=>(touch ? 6 : 8.4)*duration/14;

// A first-frame jump can reach Boston before Metal has finished the
// water pass. Keep the last part of the scroll range live on the fold.
// Restore the full range once, never advancing it against a reversal.
export function openingStartup(){
  const start=10.5/duration;
  // Compress the remaining scroll to the three seconds before the
  // bridge enters at 13.59 s, even when the text reveal gets longer.
  const hold=1-3/(duration-10.5);
  let previous=0, ready=1;
  return (travel,dt,riverReady)=>{
    if(!riverReady)ready=0;
    else if(travel<=start || travel>=1 || dt>.25)ready=1;
    else if(travel>=previous)ready=Math.min(1,ready+dt/.18);
    previous=travel;
    if(travel<=start || travel>=1 || ready===1)return travel;
    return travel-(travel-start)*hold*(1-smoothstep(ready));
  };
}
// Smooth short wheel steps once the plot fills the canvas. Direct seeks
// and the live DOM at either end follow the actual page position.
export function openingScrollFollower(touch){
  const screens=openingScreens(touch), start=windowEnd*14/duration;
  const follow=scrollFollower(40,1.35/screens,p=>
    smoothstep((p-start)*screens/.42)*smoothstep((release-p)*screens/.76),
    {settle:.125,track:.26});
  // Don't pay for a missed refresh with one oversized camera step. Keep
  // exact seeks, playback and the first sample after a suspension intact.
  return (p,dt)=>follow(p,dt>.25 ? dt : Math.min(dt,1/30));
}
export const openingProgress=(y,top,excess)=>clamp01(1-y/(top-Math.max(0,excess)));
export const openingPhase=p=>clamp01(p);
export function openingPose(travel,y,h,stacked=false) {
  const p=openingPhase(travel), glass=glassPhase(p), t=p*duration;
  const early=(a,b)=>smoothstep((glass-a)/(b-a)), ease=(a,b)=>smoothstep((t-a)/(b-a));
  const d=Math.max(0,y);
  // Ease the last few pixels of the page into place, reaching native
  // scroll speed over the final pixel.
  const glide=.8*d/Math.hypot(.8,d)+.001*h*d*d/(d*d+(.15*h)**2);
  // The push into the plot is answered by the retreat into the frame.
  // Bring the left edge clear of the writing head as it starts moving.
  const dock=stretch(t,crossing,16.12,16.75,17.6);
  // In a single column the skyline has to clear the *bottom* of the
  // last line before the first column of letters can be exposed.
  const lower=stacked ? stretch(t,crossing,15.92,16.18,16.48) : dock;
  // Run the whole pen motion at half speed, including acceleration and
  // braking. Both layouts finish together after the city has settled.
  const write=stacked ? stretch(t,16.7,17.14,18.56,written) : stretch(t,16.1,16.68,18.44,written);
  const shade=early(.055,.111)*(1-ease(15.768,16.632));
  const night=early(.112,.125)*(1-ease(15.642,16.344));
  const tone=t<15.48 ? +(night>.5) : .46*night+.54*(night>.5);
  return {
    phase:p,glass,cover:1-early(windowStart,windowEnd),exit:early(.028,.09),
    shade,night,tone,
    shift:(glide-d)*ease(11.7,13.05),
    dock,lower,write,controls:ease(17.5,written),
    rays:ease(crossing,16.08)*(1-ease(18.2,written)),
    caption:early(.19,.224)*(1-early(.45,.504)),
  };
}

// The scene canvas is discardable between presentations. Take the
// last exposure once and refresh it only if the reader drives the train.
// Draw the whole plate even when part of it falls below the viewport.
export function exposeCity(renderer,surface,print,view){
  if(!print || print.painted===print.offset)return;
  const {canvas,offset}=print;
  const ctx=print.ctx ?? canvas.getContext('2d');
  if(!ctx)return;
  const opening={phase:crossing/duration,frame:[0,0,180,120],trainShift:offset};
  if(!renderer.draw({opening},{...view,vpW:1000,vpH:600}))return;
  if(!canvas.width){
    canvas.width=Math.min(1600,surface.width);
    canvas.height=Math.round(canvas.width*.6);
  }
  ctx.drawImage(surface,0,0,canvas.width,canvas.height);
  print.painted=offset;
}
