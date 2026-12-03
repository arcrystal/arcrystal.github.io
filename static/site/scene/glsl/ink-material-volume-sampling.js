// The compact source volume uses XY tiles with a gutter and adjacent Z slices.
// Both volume lighting and transported membranes sample this exact density.
export const INK_MATERIAL_VOLUME_SAMPLING=/*glsl*/`
float inkVolumeSlice(sampler2D atlas,int cells,int source,vec2 xy,int z){
 if(z<0||z>=cells)return 0.;
 float pitch=float(cells+2);
 vec2 tile=vec2(float(source)*pitch,float(z)*pitch);
 return texture(atlas,(tile+xy+1.5)/vec2(textureSize(atlas,0))).r;
}
float inkVolumeDensity(sampler2D atlas,int cells,int source,vec3 p,vec3 center,vec3 halfSize){
 vec3 q=(p-center)/(2.*halfSize)+.5;
 if(any(lessThan(q,vec3(0)))||any(greaterThan(q,vec3(1))))return 0.;
 vec3 at=q*float(cells)-.5;
 int z=int(floor(at.z));
 return max(0.,mix(inkVolumeSlice(atlas,cells,source,at.xy,z),inkVolumeSlice(atlas,cells,source,at.xy,z+1),fract(at.z)));
}
`;
