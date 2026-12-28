// Follow sun rays through a rippled patch of the surface. The rays can
// cross. Add the energy of every fold on the receiving plane, then filter
// the resulting caustics at the footprint of each material in the shot.
export const poolSize = 768;
const repeat = 23;
export const refractionV = `#version 300 es
precision highp float;
layout(location=0) in vec3 a;
uniform float rippleTime;
out vec2 source;
void main(){
  // Leave room for rays from the neighbouring repeats. The wave vectors
  // span integer periods so even the smallest filaments cross the seam.
  vec2 uv=(a.xy-.5)*1.17;
  source=uv*${poolSize}.;
  vec2 p=uv*6.2831853;
  float w=rippleTime;
  p+=.072*sin(p.yx*vec2(3.,2.)+p*vec2(-1.,3.)+w*vec2(-.65,.49));
  vec4 roll=sin(p.x*vec4(4.,-5.,2.,-2.)+p.y*vec4(2.,4.,6.,4.)+
                w*vec4(.76,-.83,.96,.62));
  vec4 curl=sin(p.x*vec4(7.,-9.,4.,-6.)+p.y*vec4(5.,-1.,-8.,7.)+
                w*vec4(-1.13,1.247,1.16,-1.09));
  vec2 slope=vec2(dot(roll,vec4(.414,-.226,.084,-.134)),
                  dot(roll,vec4(.207,.181,.252,.268)));
  slope+=vec2(dot(curl,vec4(.129,-.075,.047,-.071)),
              dot(curl,vec4(.092,-.008,-.094,.083)));
  gl_Position=vec4(2.*(uv+slope/${repeat}.),0.,1.);
}`;
export const refractionF = `#version 300 es
precision highp float;
in vec2 source;
out vec4 energy;
void main(){
  vec2 dx=dFdx(source),dy=dFdy(source);
  float gain=abs(dx.x*dy.y-dx.y*dy.x);
  energy=vec4(gain/(6.7+gain));
}`;

export const focusedLight = `
uniform sampler2D caustics;
float sunlight(vec3 world,float blur){
  vec2 p=(world.xz+vec2(.65,-.54)*world.y)/${repeat}.;
  return textureLod(caustics,p+.5,blur).r;
}
`;

// R8 with additive blending works on the direct-alpha path too. This
// map is regenerated on each seek, including during reverse playback.
export function lightPool(gl, make, mesh, shader) {
  const target = make('Framebuffer');
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.activeTexture(gl.TEXTURE11);
  const tex = make('Texture');
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, 1 + Math.floor(Math.log2(poolSize)), gl.R8, poolSize, poolSize);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return time => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, poolSize, poolSize);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ZERO);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(shader.id);
    gl.uniform1f(shader.uniform.rippleTime, time);
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.count, mesh.element, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE11);
    gl.generateMipmap(gl.TEXTURE_2D);
  };
}
