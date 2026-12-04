// A conservative bound on represented body density, never a replacement for
// its occupied level set. Cubic deposits use four voxel centres per axis;
// trilinear reconstruction reaches one cell beyond each nonzero centre.
export const BODY_BOUND_ROUNDING=Object.freeze({relative:.001,absolute:.000002,parallel:1e-12});
export function bodyDepositBounds(local,extent,cells){
 const base=local.map((x,c)=>Math.floor((x/extent[c]+.5)*cells-.5));
 const first=base.map(x=>Math.max(0,x-1)),last=base.map(x=>Math.min(cells-1,x+2));
 if(first.some((x,c)=>x>last[c]))return null;
 return {lo:first.map((x,c)=>((x-.5)/cells-.5)*extent[c]),hi:last.map((x,c)=>((x+1.5)/cells-.5)*extent[c])};
}
export function bodyPaddedBounds(lo,hi){
 const pad=x=>Math.abs(x)*BODY_BOUND_ROUNDING.relative+BODY_BOUND_ROUNDING.absolute;
 return {lo:lo.map(x=>x-pad(x)),hi:hi.map(x=>x+pad(x))};
}
export function bodyRayBounds(origin,direction,lo,hi,start,end){
 if(lo.some((x,c)=>x>hi[c]))return false;
 ({lo,hi}=bodyPaddedBounds(lo,hi));let near=start,far=end;
 for(let axis=0;axis<3;axis++){
  const d=direction[axis];
  if(Math.abs(d)<BODY_BOUND_ROUNDING.parallel){
   const travel=Math.abs(d)*Math.max(Math.abs(start),Math.abs(end));
   if(origin[axis]<lo[axis]-travel||origin[axis]>hi[axis]+travel)return false;
  }else{
   const a=(lo[axis]-origin[axis])/d,b=(hi[axis]-origin[axis])/d;
   near=Math.max(near,Math.min(a,b));far=Math.min(far,Math.max(a,b));if(near>far)return false;
  }
 }
 return true;
}
export const BODY_BOUNDS_GLSL=/*glsl*/`
bool bodyDepositBounds(vec3 local,vec3 extent,int cells,out vec3 lo,out vec3 hi){
 ivec3 base=ivec3(floor((local/extent+.5)*float(cells)-.5));
 ivec3 first=max(ivec3(0),base-1),last=min(ivec3(cells-1),base+2);
 if(any(greaterThan(first,last)))return false;
 lo=((vec3(first)-.5)/float(cells)-.5)*extent;
 hi=((vec3(last)+1.5)/float(cells)-.5)*extent;return true;
}
void bodyPaddedBounds(inout vec3 lo,inout vec3 hi){
 // A full half-float ulp plus an absolute guard expands both signs outward.
 // The guard also covers subnormal conversion and shader arithmetic error.
 lo-=abs(lo)*${BODY_BOUND_ROUNDING.relative}+vec3(${BODY_BOUND_ROUNDING.absolute});
 hi+=abs(hi)*${BODY_BOUND_ROUNDING.relative}+vec3(${BODY_BOUND_ROUNDING.absolute});
}
bool bodyRayBounds(vec3 origin,vec3 direction,vec3 lo,vec3 hi,float start,float end,out vec2 span){
 if(any(greaterThan(lo,hi)))return false;
 bodyPaddedBounds(lo,hi);float near=start,far=end;
 for(int axis=0;axis<3;axis++){
  float d=direction[axis];
  if(abs(d)<${BODY_BOUND_ROUNDING.parallel}){
   float travel=abs(d)*max(abs(start),abs(end));
   if(origin[axis]<lo[axis]-travel||origin[axis]>hi[axis]+travel)return false;
  }else{
   float a=(lo[axis]-origin[axis])/d,b=(hi[axis]-origin[axis])/d;
   near=max(near,min(a,b));far=min(far,max(a,b));if(near>far)return false;
  }
 }
 span=vec2(near,far);
 return true;
}
`;
