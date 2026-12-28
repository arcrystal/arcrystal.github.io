// Linear optical depth has to survive many small contributions per
// pixel. Keep a separate, additive half-float target for the liquid.
// It shares depth *samples* with the solid pass, so a ridge of ink or
// a battlement cuts the right hole even on an antialiased edge.
import { BED } from './passage.js';
import { fs } from './light.js';
import { interfaceWave } from './prints.js';

export const resolveF =
  fs +
  interfaceWave +
  `
uniform highp sampler2D plate, depthMap;
uniform bool live, integrate;
uniform vec2 surface;
in vec2 uv;
float releaseBoard() {
  // Recoil has finished. Clear the water above the four rails first,
  // exposing the actual refined board underneath. The disturbance in
  // the sand can travel another second with the game already in place.
  if(live && t>strike+.5) {
    vec2 dir=(uv*2.-1.-lens.zw)/lens.xy;
    vec3 ray=fwd+right*dir.x+up*dir.y;
    vec2 ground=eye.xz-ray.xz*eye.y/min(-.01,ray.y);
    vec2 q=abs(ground+vec2(0.,.26))-vec2(${BED.half},${BED.half + 0.26});
    float span=length(max(q,0.));
    return smoothstep(.5,.86,t-strike)*(1.-smoothstep(.32,1.03,span));
  }
  return 0.;
}
void main() {
  float exposed=releaseBoard();
  if(surface.x>0.){
    float gap=1.-uv.y-surface.x;
    if(gap<.024) {
      float h=displacement(uv.x,surface.y,t);
      exposed=1.-smoothstep(-.71,.71,(gap-h)*res.y);
    }
  }
  // Without a floating-point render target, use the same projected
  // footprint to remove the settled board from the drawing buffer.
  if(!integrate) {
    outColor=vec4(0.,0.,0.,exposed);
    return;
  }
  // Integrate thickness over a pixel footprint before exponentiating.
  // The support is in pixels and does not change with scroll velocity.
  vec2 r=vec2(.329,.329)/res;
  vec4 ne=texture(depthMap,uv+r),sw=texture(depthMap,uv-r);
  vec4 nw=texture(depthMap,uv+vec2(-r.x,r.y)),se=texture(depthMap,uv+vec2(r.x,-r.y));
  vec4 amount=(ne+sw+nw+se)*.25;
  vec2 dye=clamp(amount.xy/max(.000001,amount.z),0.,1.);
  // A pleat does not occupy the whole footprint. Average Beer-Lambert
  // over a gamma distribution of subpixel path lengths. Unlike a cap
  // on per-layer opacity this keeps responding to added pigment, even
  // in a dense fold. The relative gaps close as more turns overlap.
  float layers=.81+.048*amount.w;
  float optical=layers*log(1.+amount.w/layers);
  float trans=exp(-optical);
  // Recover an effective optical distance from the colour weight.
  // Unlit ivory still scatters. A strongly lit tangent on the ebony
  // side catches a cooler, much narrower window of light.
  float distance=-log2(clamp(amount.z/max(.000001,amount.w),.003,1.))/.646;
  float light=dye.y;
  float crowd=smoothstep(.58,3.18,optical);
  float slope=clamp(1.837*(light-.382)+.517,0.,1.);
  float bounce=.512+(light-.536)*1.748;
  light=mix(light,mix(bounce,slope,dye.x),crowd*.8);
  vec3 carbon=mix(vec3(.049,.031,.081),vec3(.31,.225,.416),smoothstep(.037,.833,light));
  // Roll the ivory highlights into warm white. A tightly wound cheek
  // still has separation between the facing and backlit turns.
  vec3 milk=mix(vec3(.32,.298,.523),vec3(1.,.988,.947),.389+.611*smoothstep(-.155,.924,light));
  // The far turns see less of the overhead window than a tangent
  // crease on the near side. Preserve colour in the white return.
  // Thick creases cast a lavender shadow into the milky middle.
  // Use log thickness here. Even two nearly opaque turns still differ.
  float shadow=smoothstep(.91,3.87,log(1.+amount.w));
  milk-=shadow*vec3(.219,.266,.162)*clamp(1.19-1.27*light,.284,1.);
  carbon+=crowd*vec3(.03,.026,.065)*smoothstep(.14,.57,light);
  vec3 col=mix(water(uv),mix(milk,carbon,dye.x),sqrt(transmission(distance/max(.01,attenuation))));
  // Weak refraction by a nearby fold. Opposed samples measure the
  // gradient of column concentration. Limit the displacement to
  // less than one pixel. The integrated depth itself is unchanged.
  vec2 grad=vec2(ne.w-sw.w,se.w-nw.w);
  grad=vec2(grad.x+grad.y,grad.x-grad.y)/(.78+amount.w);
  float bend=.72*smoothstep(0.,3.,amount.w)*(1.-smoothstep(2.,7.,distance));
  vec2 offset=bend*grad*inversesqrt(1.+dot(grad,grad));
  vec4 base=texture(plate,uv+offset/res);
  vec3 spectral=exp(-optical*mix(vec3(1.),vec3(.997,1.052,.907),dye.x));
  outColor=vec4(mix(col,base.rgb,spectral),mix(1.,base.a,trans));
  outColor*=1.-exposed;
}`;

// An attachment pair has a multisample draw side and a filterable
// resolve side. Keep both across seeks and only resize with the panel.
export function optics(gl, make) {
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  // The two passes share depth samples. Prefer two to resolve fine
  // moving folds economically. Some implementations only offer four.
  // Colour and depth must all support the same sample count.
  const counts = [gl.RGBA16F, gl.RGBA8, gl.DEPTH_COMPONENT24].map(
    format => gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES) || [],
  );
  const samples = [2, 4].find(n => counts.every(c => c.includes(n))) || 0;
  const depth = make('Renderbuffer');
  function target(format, unit) {
    const draw = make('Framebuffer');
    return {
      format,
      unit,
      draw,
      read: samples ? make('Framebuffer') : draw,
      texture: make('Texture'),
      color: samples && make('Renderbuffer'),
    };
  }
  const scene = target(gl.RGBA8, 6),
    liquid = target(gl.RGBA16F, 7);
  const FB = gl.FRAMEBUFFER,
    RB = gl.RENDERBUFFER,
    ATT = gl.COLOR_ATTACHMENT0;
  let width = 0,
    height = 0,
    complete = false;
  function resize(w, h) {
    if (w === width && h === height) return complete;
    width = w;
    height = h;
    complete = false;
    gl.bindRenderbuffer(RB, depth);
    gl.renderbufferStorageMultisample(RB, samples, gl.DEPTH_COMPONENT24, w, h);
    for (const pair of [scene, liquid]) {
      const { format, unit, texture, color, draw, read } = pair;
      gl.bindFramebuffer(FB, draw);
      gl.framebufferRenderbuffer(FB, gl.DEPTH_ATTACHMENT, RB, depth);
      if (samples) {
        gl.bindRenderbuffer(RB, color);
        gl.renderbufferStorageMultisample(RB, samples, format, w, h);
        gl.framebufferRenderbuffer(FB, ATT, RB, color);
      }
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        format,
        w,
        h,
        0,
        gl.RGBA,
        pair === liquid ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
        null,
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(FB, read);
      gl.framebufferTexture2D(FB, ATT, gl.TEXTURE_2D, texture, 0);
    }
    for (const framebuffer of new Set([scene.draw, liquid.draw, scene.read, liquid.read])) {
      gl.bindFramebuffer(FB, framebuffer);
      if (gl.checkFramebufferStatus(FB) !== gl.FRAMEBUFFER_COMPLETE) return false;
    }
    complete = true;
    return true;
  }
  function resolve(pair) {
    if (!samples) return;
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, pair.read);
    gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  }
  return {
    begin(w, h) {
      const ok = resize(w, h);
      gl.bindFramebuffer(FB, ok ? scene.draw : null);
      return ok;
    },
    // Optional study readback before the background is exposed.
    // With zero water attenuation, alpha counts covered samples.
    coverage(pixels) {
      gl.disable(gl.SCISSOR_TEST);
      resolve(scene);
      gl.bindFramebuffer(FB, scene.read);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      gl.bindFramebuffer(FB, scene.draw);
      gl.enable(gl.SCISSOR_TEST);
    },
    integrate() {
      // The resolve filter straddles the photographed waterline. On
      // reverse seeks its upper tap must see an empty sample, never a
      // row left over from a deeper dive. Scissor only the draws.
      gl.disable(gl.SCISSOR_TEST);
      resolve(scene);
      gl.bindFramebuffer(FB, liquid.draw);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.SCISSOR_TEST);
      gl.blendFunc(gl.ONE, gl.ONE);
    },
    finish(thickness) {
      gl.disable(gl.SCISSOR_TEST);
      resolve(liquid);
      gl.enable(gl.SCISSOR_TEST);
      // Diagnostic readback only. Alpha here is optical depth, *before*
      // the exponential, with the same occlusion samples as the film.
      if (thickness) {
        gl.bindFramebuffer(FB, liquid.read);
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.FLOAT, thickness);
      }
      gl.bindFramebuffer(FB, null);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
    },
  };
}
