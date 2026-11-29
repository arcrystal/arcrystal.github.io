// Display-space light from the transported concentration. The free fluid and
// the first liquid coat on a piece call this same function at the same UV.
// No screen-space grain or independent animation can separate their pixels.
export const INK_FLUID_MATERIAL=/* glsl */`
vec2 inkFluidDye(sampler2D tex,vec2 uv){return max(vec2(0),texture(tex,uv).rg);}
float inkFluidThickness(sampler2D tex,vec2 uv){return log(1.+dot(inkFluidDye(tex,uv),vec2(1)));}
vec4 inkFluidLight(sampler2D tex,vec2 uv,float P){
 vec2 texel=1./vec2(textureSize(tex,0));
 vec2 d=inkFluidDye(tex,uv);
 float total=d.x+d.y;
 float liquid=smoothstep(.655,.775,P);
 float a=1.-exp(-total*mix(.62,1.,liquid));
 float white=d.y/max(total,1e-5)*exp(-.48*d.x);
 float l=inkFluidThickness(tex,uv-vec2(texel.x,0));
 float r=inkFluidThickness(tex,uv+vec2(texel.x,0));
 float b=inkFluidThickness(tex,uv-vec2(0,texel.y));
 float t=inkFluidThickness(tex,uv+vec2(0,texel.y));
 vec2 gradient=vec2(r-l,t-b);
 // A broad differential supplies a rounded wet body, while only resolved
 // fine boundaries catch the small sharp crease. This avoids embossing
 // every little concentration fluctuation into a metallic wrinkle.
 vec2 wide=vec2(
   inkFluidThickness(tex,uv+vec2(3.*texel.x,0))-inkFluidThickness(tex,uv-vec2(3.*texel.x,0)),
   inkFluidThickness(tex,uv+vec2(0,3.*texel.y))-inkFluidThickness(tex,uv-vec2(0,3.*texel.y)))/3.;
 vec3 n=normalize(vec3(-mix(.75,2.8,liquid)*mix(wide,gradient,.32),1.));
 vec3 light=normalize(vec3(-.48,.67,.55));
 float diffuse=.66+.34*dot(n,light);
 float edge=clamp(length(gradient)/(.10+.20*total),0.,1.);
 float thin=exp(-.55*total);
 float body=1.-exp(-.52*total);
 float lamp=exp(-2.1*dot((uv-vec2(.68,.72))*vec2(1.,.8),(uv-vec2(.68,.72))*vec2(1.,.8)));
 vec3 soot=mix(vec3(.007,.009,.012),vec3(.100,.109,.116),(.14+.40*thin)*diffuse);
 vec3 ivory=mix(vec3(.35,.40,.43),vec3(.95,.94,.89),.26+.74*diffuse);
 vec3 c=mix(soot,ivory,white);
 // Dilute skirts scatter softly. Their dense shoulders cool and become a
 // wet absorbing liquid, with silver light confined to grazing filaments.
 c+=vec3(.064,.071,.077)*(1.-liquid)*thin*edge;
 float spec=pow(max(dot(n,normalize(light+vec3(0,0,1))),0.),49.);
 c+=vec3(.17,.18,.19)*liquid*spec*edge*(.24+.76*thin)*body;
 c+=vec3(.115,.13,.14)*lamp*edge*thin*mix(.38,.83,liquid);
 return vec4(c*a,a);
}

// All suspended and condensed material uses one Beer--Lambert law. A layer
// stores optical pigment mass, so changing its constitutive phase changes
// scattering and surface response, never its existence or extinction.
precision highp sampler2DArray;
vec2 inkLayerDye(sampler2DArray field,vec2 uv,int layer){return max(vec2(0),texture(field,vec3(clamp(uv,vec2(0),vec2(1)),float(layer))).rg);}
vec4 inkLayerLight(sampler2DArray field,sampler2DArray attributes,vec2 uv,int layer,int count,float P){
 vec2 d=inkLayerDye(field,uv,layer),texel=2./vec2(textureSize(field,0).xy);
 float total=d.x+d.y;
 if(total<1e-6)return vec4(0);
 vec4 material=texture(attributes,vec3(uv,float(layer)));
 float liquid=clamp(material.a,0.,1.);
 float tau=.90*d.x+.65*d.y,a=1.-exp(-tau);
 float white=d.y/max(total,1e-6)*exp(-.38*d.x);
 vec2 grad=vec2(
 dot(inkLayerDye(field,uv+vec2(texel.x,0),layer)-inkLayerDye(field,uv-vec2(texel.x,0),layer),vec2(1)),
 dot(inkLayerDye(field,uv+vec2(0,texel.y),layer)-inkLayerDye(field,uv-vec2(0,texel.y),layer),vec2(1)));
 float behind=dot(inkLayerDye(field,uv,max(0,layer-1)),vec2(1));
 float ahead=dot(inkLayerDye(field,uv,min(count-1,layer+1)),vec2(1));
 vec3 normal=normalize(vec3(-grad*mix(.45,1.45,liquid),.85+.18*(ahead-behind)));
 vec3 light=normalize(vec3(-.48,.67,.55));
 float diffuse=.62+.38*max(0.,dot(normal,light));
 float thin=exp(-.7*total),edge=clamp(length(grad)/(.035+.32*total),0.,1.);
 float folds=sin(dot(material.xyz,vec3(31.,43.,29.)))+.45*sin(dot(material.xyz,vec3(-71.,47.,53.)));
 vec3 soot=mix(vec3(.008,.009,.012),vec3(.105,.112,.12),(.12+.42*thin)*diffuse);
 vec3 ivory=mix(vec3(.34,.39,.43),vec3(.96,.95,.90),.28+.72*diffuse);
 vec3 color=mix(soot,ivory,white);
 float forward=pow(max(0.,dot(normal,light)),3.);
 color+=vec3(.06,.067,.074)*(1.-liquid)*thin*(.24+.76*edge)*(.65+.35*forward);
 float spec=pow(max(dot(normal,normalize(light+vec3(0,0,1))),0.),mix(8.,52.,liquid));
 color+=vec3(.20,.21,.22)*liquid*spec*edge*thin;
 color*=1.+.012*folds*(1.-.55*liquid);
 return vec4(color*a,a);
}
vec4 inkLayersLight(sampler2DArray field,sampler2DArray attributes,vec2 uv,int count,float P){
 vec4 light=vec4(0);for(int z=0;z<6;z++){if(z>=count)break;vec4 sampleLight=inkLayerLight(field,attributes,uv,z,count,P);light=sampleLight+light*(1.-sampleLight.a);}return light;
}
`;
