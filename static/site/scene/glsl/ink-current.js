// The wet crest is part of the deposited volume. The light follows the
// same helical pressure front as the incoming ink, through the shoulder
// and into the crown. No screen-space sweep or second exposure.
export const INK_CURRENT_LIGHT=/*glsl*/`
vec3 currentLight(bool black,vec3 n,vec3 V,vec2 wrap,float front,float theta,
                  float wet,float height,float lod){
 // A pair of tributaries break along the advancing lip. Drag a narrow
 // second fold just behind it, in the shadow of the first. Both layers
 // keep the closed period of the suspended current.
 vec2 stream=vec2(.31*wrap.y+.09*wrap.x,.78*height);
 vec2 drift=vec2(sin(theta+4.*height),cos(theta-.61*wrap.x));
 vec2 at=stream+drift*vec2(.081,.063)+vec2(.071,.21)*uSculptSeed;
 vec3 dye=textureLod(uWallStudy,at,max(0.,lod-.48)).rgb-.5;
 vec3 fibre=textureLod(uWallStudy,at*2.17+.058*dye.rg-.071*drift,lod+.22).rgb-.5;
 float crease=.66*dye.r+.29*dye.g+.28*fibre.b;
 float edge=front-.045+.043*crease+.019*sin(6.*wrap.y+theta);
 float thickness=1.+.65*max(0.,lod-1.);
 float seam=edge/thickness;
 float wall=exp(-130.*edge*edge);
 float lip=exp(-1460.*seam*seam);
 float curl=(edge-.063+.029*fibre.g)/thickness;
 float returnLip=exp(-2930.*curl*curl);
 float rim=1.-clamp(dot(n,V),0.,1.);
 float sideLight=smoothstep(-.52,.86,dot(n,normalize(vec3(-.55,.75,.32))));
 float strand=smoothstep(-.29,.31,crease+.21*fibre.r);
 float turn=.35+.65*smoothstep(-.51,.59,wrap.x);
 float light=(.052+.34*rim+.19*sideLight)*turn;
 vec3 tint=black?vec3(.13,.38,.57):vec3(.80,.56,.36);
 vec3 silver=black?vec3(.47,.82,.93):vec3(.94,.92,.78);
 // A thinning fold splits off a cool returning filament behind the
 // warm lip. Its grazing reflection dies with the same absorbed mass,
 // including at points where the last strand is almost invisible.
 vec3 nacre=mix(vec3(.36,.24,.51),vec3(.46,.88,.85),strand);
 vec3 glint=silver*lip*(.22+.78*strand)+mix(silver,nacre,rim)*.43*returnLip;
 return wet*(tint*((.022+.13*sideLight)*rim*rim+light*wall*(.09+.31*strand))+light*glint);
}
`;
