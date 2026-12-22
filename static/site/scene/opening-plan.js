// Screens at the player's 0.6 viewport heights per second. The natural
// excess above the six plots is read at ordinary scroll speed first.
import {clamp,step} from './fit-plan.js';
export const openingScreens = touch => touch ? 6 : 8.4;
export const openingProgress = (y,top,excess) => clamp(1-y/(top-Math.max(0,excess)));
export const openingPhase = p => clamp(p);
export function openingPose(travel,y,h) {
  const p=openingPhase(travel),ease=(a,b)=>step(a,b,p);
  const d=Math.max(0,y);
  // Fit the last few pixels into the pullback. The exact .999 pose should
  // already register against the live plate on a tall screen.
  // Release at the native scroll velocity over the final CSS pixel.
  const glide=.8*d/Math.hypot(.8,d)+.021*h*d*d/(d*d+(.048*h)**2);
  const shade=ease(.051,.111)*(1-ease(.815,.879));
  const night=ease(.112,.125)*(1-ease(.782,.80));
  return {
    phase:p,cover:1-ease(.05,.17), exit:ease(.0,.051),
    // Change foreground and local backing together. White type must
    // never arrive before the dark field reaches the masthead.
    shade,night,tone:night>.5?1:0,
    shift:(glide-d)*ease(.71,.806),
    title:ease(.892,.963),body:ease(.907,.972),
    sketch:ease(.879,.912),rail:ease(.84,.972),train:ease(.853,.972),
    caption:ease(.168,.202)*(1-ease(.483,.534)),
  };
}
