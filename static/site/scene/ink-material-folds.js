// R carries the collection folds. G is the optical depth of the carbon
// jet; B is the side-lit relief of fine plies measured along a pearl jet.
const WIDTH=512;
const mipTexels=(width,height)=>width===1&&height===1?1:width*height+mipTexels(Math.max(1,width/2),Math.max(1,height/2));
export const INK_STUDY_BYTES=4*mipTexels(WIDTH,WIDTH);

export function makeInkStudy(gl,image){
 const texture=gl.createTexture();
 gl.bindTexture(gl.TEXTURE_2D,texture);
 if(image.naturalWidth===WIDTH&&image.naturalHeight===WIDTH){
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,image);
  gl.generateMipmap(gl.TEXTURE_2D);
 }else{
  // A missing optical study leaves the simulated volume fully usable.
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([128,128,128,255]));
 }
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.bindTexture(gl.TEXTURE_2D,null);
 return texture;
}
