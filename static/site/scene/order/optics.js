// Linear optical depth has to survive many small contributions per
// pixel. Keep a separate, additive half-float target for the liquid.
// It shares depth *samples* with the solid pass, so a ridge of ink or
// a battlement cuts the right hole even on an antialiased edge.
import { BED } from './passage.js';
import { fs } from './light.js';

export const resolveF =
  fs +
  `
uniform highp sampler2D plate, depthMap;
uniform bool live, integrate;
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
  // Without a floating-point render target, use the same projected
  // footprint to remove the settled board from the drawing buffer.
  if(!integrate) {
    outColor=vec4(0.,0.,0.,exposed);
    return;
  }
  // Integrate thickness over a pixel footprint before exponentiating.
  // The support is in pixels and does not change with scroll velocity.
  vec2 r=vec2(.472,.472)/res;
  vec4 amount=texture(depthMap,uv+r)+texture(depthMap,uv-r);
  amount+=texture(depthMap,uv+vec2(-r.x,r.y))+texture(depthMap,uv+vec2(r.x,-r.y));
  amount*=.25;
  vec2 dye=clamp(amount.xy/max(.000001,amount.z),0.,1.);
  float trans=exp(-amount.w);
  // Recover an effective optical distance from the colour weight.
  // Unlit ivory still scatters. A strongly lit tangent on the ebony
  // side catches a cooler, much narrower window of light.
  float distance=-log2(clamp(amount.z/max(.000001,amount.w),.003,1.))/.646;
  float light=dye.y;
  vec3 carbon=mix(vec3(.033,.017,.053),vec3(.232,.153,.306),smoothstep(.168,.699,light));
  // Roll the ivory highlights into warm white. A tightly wound cheek
  // still has separation between the facing and backlit turns.
  vec3 milk=mix(vec3(.552,.512,.698),vec3(1.,.991,.969),.327+.673*smoothstep(.015,.713,light));
  vec3 col=mix(water(uv),mix(milk,carbon,dye.x),sqrt(transmission(distance/max(.01,attenuation))));
  vec4 base=texture(plate,uv);
  vec3 spectral=exp(-amount.w*mix(vec3(1.),vec3(.997,1.052,.907),dye.x));
  outColor=vec4(mix(col,base.rgb,spectral),mix(1.,base.a,trans));
  outColor*=1.-exposed;
}`;

// An attachment pair has a multisample draw side and a filterable
// resolve side. Keep both across seeks and only resize with the panel.
export function optics(gl, make) {
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  // The depth samples are shared. Pick the highest supported count
  // common to *every* colour and depth attachment, up to four.
  const counts = [gl.RGBA16F, gl.RGBA8, gl.RG8, gl.DEPTH_COMPONENT24].map(
    format => gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES) || [],
  );
  const samples = [4, 2].find(n => counts.every(c => c.includes(n))) || 0;
  const depth = make('Renderbuffer');
  function target(format, unit, draw = make('Framebuffer')) {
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
  const wet = target(gl.RG8, 8, scene.draw);
  const FB = gl.FRAMEBUFFER,
    RB = gl.RENDERBUFFER,
    ATT = gl.COLOR_ATTACHMENT0;
  const both = [ATT, gl.COLOR_ATTACHMENT1],
    front = [ATT],
    zero = new Float32Array(4);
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
    for (const pair of [scene, wet, liquid]) {
      const { format, unit, texture, color, draw, read } = pair;
      const attachment = pair === wet ? gl.COLOR_ATTACHMENT1 : ATT;
      gl.bindFramebuffer(FB, draw);
      gl.framebufferRenderbuffer(FB, gl.DEPTH_ATTACHMENT, RB, depth);
      if (samples) {
        gl.bindRenderbuffer(RB, color);
        gl.renderbufferStorageMultisample(RB, samples, format, w, h);
        gl.framebufferRenderbuffer(FB, attachment, RB, color);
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
        pair === wet ? gl.RG : gl.RGBA,
        pair === liquid ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
        null,
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(FB, read);
      gl.framebufferTexture2D(FB, samples ? ATT : attachment, gl.TEXTURE_2D, texture, 0);
    }
    // The surface shares both the scene's depth and its draw target.
    // Validate only AFTER all attached images have their new size.
    for (const framebuffer of new Set([scene.draw, liquid.draw, scene.read, wet.read, liquid.read])) {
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
    // A second colour attachment receives coverage and its first depth
    // moment for the porous parts of the surface. It can attenuate more
    // distant folds before there is a fully opaque sample to write Z.
    surface() {
      gl.drawBuffers(both);
      gl.clearBufferfv(gl.COLOR, 1, zero);
    },
    integrate(hasSurface) {
      if (hasSurface) {
        gl.drawBuffers(front);
        if (samples) {
          gl.readBuffer(gl.COLOR_ATTACHMENT1);
          resolve(wet);
          gl.readBuffer(ATT);
        }
      }
      resolve(scene);
      gl.bindFramebuffer(FB, liquid.draw);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.blendFunc(gl.ONE, gl.ONE);
    },
    finish() {
      resolve(liquid);
      gl.bindFramebuffer(FB, null);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
    },
  };
}
