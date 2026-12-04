// R carries the collection folds. G is the optical depth of the carbon
// jet; B is the side-lit relief of fine plies measured along a pearl jet.
const WIDTH=512;
const mipTexels=(width,height)=>width===1&&height===1?1:width*height+mipTexels(Math.max(1,width/2),Math.max(1,height/2));
export const INK_STUDY_BYTES=4*mipTexels(WIDTH,WIDTH)+2*mipTexels(WIDTH,WIDTH/2);

export function makeInkStudy(gl,image,isCap){
 const texture=gl.createTexture();
 gl.bindTexture(gl.TEXTURE_2D,texture);
 const format=isCap?gl.RG8:gl.RGBA8,channels=isCap?gl.RG:gl.RGBA;
 if(image.naturalWidth===WIDTH&&image.naturalHeight===(isCap?WIDTH/2:WIDTH)){
  gl.texImage2D(gl.TEXTURE_2D,0,format,channels,gl.UNSIGNED_BYTE,image);
  gl.generateMipmap(gl.TEXTURE_2D);
 }else{
  // A missing optical study leaves the simulated volume fully usable.
  const neutral=isCap?[128,128]:[128,128,128,255];
  gl.texImage2D(gl.TEXTURE_2D,0,format,1,1,0,channels,gl.UNSIGNED_BYTE,new Uint8Array(neutral));
 }
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 if(isCap){
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 }
 gl.bindTexture(gl.TEXTURE_2D,null);
 return texture;
}
