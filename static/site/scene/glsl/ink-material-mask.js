// A conservative union of the finite cores that already populated each source
// atlas. Each screen cell holds the nearest and farthest occupied slices.
// The tank uses a positive homogeneous divisor, so its eight corners enclose
// the represented density, including the atlas's trilinear interpolation tent.
export const INK_MATERIAL_MASK_MAIN=/*glsl*/`
uniform int uMaskCells;
flat out vec2 vMaskDepth;
void main(){
 int list=uCount*4+gl_InstanceID,id=int(texelFetch(uNodes,ivec2(list%256,list/256),0).r);
 vec4 m=meta(id,0),target=meta(id,1),event=meta(id,2),links=meta(id,3);
 vec3 p;float phase,strain,q;drawNode(id,p,phase,strain,q);
 float born=smoothstep(event.x,event.x+.006,uProgress),attached=materialEase(event.y,event.z,q);
 if(m.x*born*(1.-attached)<=0.){gl_Position=vec4(3,3,3,1);return;}
 int source=plumeOf(m.w);vec4 center,halfExtent;headFrame(source,center,halfExtent);
 mat3 basis=headBasis(links.xy,event.w,max(0.,q-event.x));
 float sigma=headSigma(source,target.w,q,event.x,attached,born,halfExtent.xyz,basis);
 vec3 support=headSupport(sigma,basis);
 if(headShare(p,center.xyz,halfExtent.xyz,support)<=0.){gl_Position=vec4(3,3,3,1);return;}
 // A nonzero volume texel contributes up to one cell beyond its center.
 // Preserve that interpolation footprint before projecting and rasterizing.
 support+=2.*halfExtent.xyz/float(uHeadCells)+vec3(2e-6);
 vec3 lo3=max(center.xyz-halfExtent.xyz,p-support),hi3=min(center.xyz+halfExtent.xyz,p+support);
 if(any(greaterThanEqual(lo3,hi3))){gl_Position=vec4(3,3,3,1);return;}
 // The integration lattice runs from the glass back into the tank.
 // Round both ends out, then reverse the first index so MAX blending
 // unions both bounds. Zero means empty even for a single end slice.
 float n=float(uHeadCells);
 vec2 j=(center.z+halfExtent.z-vec2(hi3.z,lo3.z))*(.5*n/halfExtent.z)-.5;
 vec2 spanZ=clamp(vec2(floor(j.x),ceil(j.y)),0.,n-1.);
 vMaskDepth=vec2(n-spanZ.x,1.+spanZ.y)/n;
 vec2 frameLo,frameHi,occupiedLo,occupiedHi;
 headScreenBounds(center.xyz,halfExtent.xyz,frameLo,frameHi);
 headScreenBounds(.5*(lo3+hi3),.5*(hi3-lo3),occupiedLo,occupiedHi);
 // Rasterize in the same camera as the ray. Every slice along a
 // moving ray can then share a single conservative cell lookup.
 swimBounds(center.xyz,halfExtent.xyz,frameLo,frameHi);
 swimBounds(.5*(lo3+hi3),.5*(hi3-lo3),occupiedLo,occupiedHi);
 vec2 span=max(frameHi-frameLo,vec2(1e-8));
 vec2 lo=clamp(floor((occupiedLo-frameLo)/span*float(uMaskCells))-1.,vec2(0),vec2(uMaskCells));
 vec2 hi=clamp(ceil((occupiedHi-frameLo)/span*float(uMaskCells))+1.,vec2(0),vec2(uMaskCells));
 vec2 corner=vec2(gl_VertexID & 1,gl_VertexID >> 1);
 vec2 cell=mix(lo,hi,corner);
 vec2 tile=vec2(source,0)*float(uMaskCells);
 gl_Position=vec4((tile+cell)/(vec2(float(textureSize(uHeadFrames,0).x/2),1.)*float(uMaskCells))*2.-1.,0,1);
}`;

export const INK_MATERIAL_MASK_FS=/*glsl*/`#version 300 es
precision highp float;
flat in vec2 vMaskDepth;
out vec4 o;
void main(){o=vec4(vMaskDepth,0.,1.);}
`;
