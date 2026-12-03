// A periodic volume of folded dye. Back-tracing three transverse shears
// through a stack of lamellae rolls and stretches their edges. Each shear
// has a unit Jacobian: a fold occupies the same volume as the original dye.
const size=32,levels=1+Math.log2(size),tau=2*Math.PI;
export const INK_EDDY_BYTES=4*(8**levels-1)/7;

function eddyData(){
 const data=new Uint8Array(4*size**3);
 for(let z=0,k=0;z<size;z++)for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const a=(x+.5)*tau/size,b=(y+.5)*tau/size,c=(z+.5)*tau/size;
  const dx=Math.sin(2*b+.76*Math.sin(c-a))+.44*Math.cos(b-c+.61*Math.sin(2*a));
  const dy=Math.sin(2*c+.83*Math.sin(a+b))+.49*Math.cos(c+a+.53*Math.sin(2*b));
  const dz=Math.sin(2*a+.91*Math.sin(b-c))+.42*Math.cos(a+b+.70*Math.sin(2*c));
  let u=a,v=b,w=c;
  v+=1.44*Math.sin(u+.93*Math.sin(w));
  u+=1.21*Math.sin(w-v+.83*Math.cos(v));
  w+=.74*Math.sin(v+1.27*Math.sin(u));
  v+=1.03*Math.sin(u+w);
  data[k++]=Math.round(127.5+86*dx);
  data[k++]=Math.round(127.5+84*dy);
  data[k++]=Math.round(127.5+87*dz);
  data[k++]=Math.round(127.5+127.5*Math.cos(2*u+v-w+.4*Math.sin(w+v)));
 }
 return data;
}

export function makeInkEddies(gl){
 const texture=gl.createTexture(),target=gl.TEXTURE_3D;
 gl.bindTexture(target,texture);
 gl.texStorage3D(target,levels,gl.RGBA8,size,size,size);
 gl.texSubImage3D(target,0,0,0,0,size,size,size,gl.RGBA,gl.UNSIGNED_BYTE,eddyData());
 gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 for(const wrap of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])gl.texParameteri(target,wrap,gl.REPEAT);
 gl.generateMipmap(target);
 return texture;
}
