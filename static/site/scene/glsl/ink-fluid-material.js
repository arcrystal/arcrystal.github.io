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
// stores optical pigment mass. The transported stage (glsl/ink-sim.js: 0 a
// heavy plume, 1 a rolled smoke sheet, 2 a cohesive liquid) changes scattering
// and surface response, never existence or extinction. Fine lobes ride the
// transported material coordinates; light is shadowed by the ink between
// each cell and the lamp.
precision highp sampler2DArray;
vec2 inkLayerDye(sampler2DArray field,vec2 uv,int layer){return max(vec2(0),texture(field,vec3(clamp(uv,vec2(0),vec2(1)),float(layer))).rg);}
// For light only: a layer seen with a little of its neighbours, so a fat head's
// edge is not drawn once per slab (stacked contours, like onion rings).
// Mass is untouched; the carrier keeps its own layers.
vec2 inkLayerSeen(sampler2DArray field,vec2 uv,int layer,int count){
 vec2 c=inkLayerDye(field,uv,layer);
 vec2 b=layer>0?inkLayerDye(field,uv,layer-1):c,a=layer+1<count?inkLayerDye(field,uv,layer+1):c;
 return .5*c+.25*(a+b);
}
float inkHash(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float inkNoise(vec3 p){
 vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(inkHash(i),inkHash(i+vec3(1,0,0)),f.x),mix(inkHash(i+vec3(0,1,0)),inkHash(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(inkHash(i+vec3(0,0,1)),inkHash(i+vec3(1,0,1)),f.x),mix(inkHash(i+vec3(0,1,1)),inkHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float inkColumnAt(sampler2DArray field,vec2 uv,float layer,int count){
 float l=clamp(layer,0.,float(count-1)),l0=floor(l);int a=int(l0),b=min(a+1,count-1);
 return mix(dot(inkLayerDye(field,uv,a),vec2(1)),dot(inkLayerDye(field,uv,b),vec2(1)),l-l0);
}
// A layer's depth in screen heights (desktop: eight in a .30 slab; phone: four in .19).
float inkLayerDepth(int count){return (count>4?.30:.19)/float(count);}
vec4 inkLayerLight(sampler2DArray field,sampler2DArray attributes,vec2 uv,int layer,int count,float P){
 float depth=inkLayerDepth(count);
 vec2 d=inkLayerSeen(field,uv,layer,count);
 float total=d.x+d.y;
 if(total<1e-6)return vec4(0);
 vec2 size=vec2(textureSize(field,0).xy),texel=2./size,aspect=vec2(size.x/size.y,1.);
 vec4 material=texture(attributes,vec3(uv,float(layer)));
 float smoke=clamp(material.a,0.,1.),liquid=clamp(material.a-1.,0.,1.);
 // The lobes and tears are the water's own: the plume's resolved structure
 // carries every detail (no texture is stamped on a head).
 float dense=smoothstep(.2,1.5,total);
 // Derivatives on a ring of eight samples, so no edge is outlined along the
 // grid axes: the gradient (scaled as a four-texel difference) and the crest
 // (the cell against its ring), for normals, folds and edges.
 vec2 grad=vec2(0);float ring=0.;
 for(int k=0;k<8;k++){
  vec2 dir=vec2(cos(.7853982*float(k)),sin(.7853982*float(k)));
  float s=dot(inkLayerSeen(field,uv+dir*texel,layer,count),vec2(1));grad+=s*dir;ring+=s;
 }
 grad*=.5;ring*=.125;
 // A stretched sheet is seen as a fold: its broad ridge reads a little darker,
 // its flat margins fainter (lighting of the resolved field; mean-preserving).
 float ridge=clamp(4.*(total-ring)/(.10+.6*total),-1.,1.);
 // Very dilute residue reads as clear water; resolved material keeps Beer--Lambert.
 float tau=depth/.05*(.90*d.x+.65*d.y)*(.25+.75*smoothstep(.03,.35,total))*(1.+.25*ridge*(1.-dense)),a=1.-exp(-tau);
 float white=d.y/max(total,1e-6)*exp(-.38*d.x);
 float behind=dot(inkLayerDye(field,uv,max(0,layer-1)),vec2(1));
 float ahead=dot(inkLayerDye(field,uv,min(count-1,layer+1)),vec2(1));
 // A cohesive liquid is a rounded body: its normal follows the thickness
 // (log) so dense cores stay smooth and the slope gathers at the meniscus.
 vec2 slope=grad/(.25+total);
 vec3 normal=normalize(vec3(-mix(grad*.45,slope*1.1,liquid),.85+.18*(ahead-behind)));
 vec3 light=normalize(vec3(-.48,.67,.55));
 // Self-shadow: the ink between this cell and the lamp, through the layers' depth.
 vec3 toLamp=normalize(vec3(-.30,.84,.45));float shade=0.;
 // Eight taps reaching .2 screen heights: a fat cloud shades its own underside.
 for(int i=1;i<=8;i++){
  float s=.006*float(i)+.0025*float(i*i);
  shade+=inkColumnAt(field,uv+toLamp.xy*s/aspect,float(layer)+toLamp.z*s/depth,count)*(.004+.004*float(i))*depth/.05;
 }
 float T=exp(-16.*shade);
 float diffuse=.62+.38*max(0.,dot(normal,light));
 float thin=exp(-.7*total),edge=clamp(length(grad)/(.035+.32*total),0.,1.);
 // Liquid: a deeper, wetter body (less scattered fill) whose rim reads as a
 // crisp meniscus; the fringes that stay smoky keep their soft scatter.
 float body=smoothstep(.12,.6,total)*liquid,rim=edge*smoothstep(.05,.35,total)*liquid;
 vec3 soot=mix(vec3(.007,.008,.011),vec3(.108,.115,.123),(.10+.44*thin)*diffuse*mix(.35,1.,T)*(1.-.55*body));
 // Ivory is a scattering cloud: light reaches deep into it (multiple
 // scattering), so a dense head reads pearl-white on its lit side and a soft
 // grey only in its own shade, never murky.
 float scatter=sqrt(exp(-6.*shade));
 vec3 ivory=mix(vec3(.38,.39,.40),vec3(.97,.96,.91),(.36+.64*diffuse)*mix(.58,1.,scatter)*(1.-.18*rim));
 vec3 color=mix(soot,ivory,white)*(1.-.35*rim*(1.-white));
 // Thin folds transmit the lamp (silver linings), more so as heads roll into smoke.
 float forward=pow(max(0.,dot(normal,light)),3.);
 color+=vec3(.06,.067,.074)*(1.-liquid)*thin*T*(.24+.76*edge)*(.65+.35*forward)*mix(.7,1.35,smoke);
 // Cohesive liquid: a satin crown on the rounded body and a sharp glint along
 // its meniscus, both shadowed by the ink above it.
 vec3 h=normalize(light+vec3(0,0,1));float nh=max(dot(normal,h),0.);
 float spec=pow(nh,mix(8.,52.,liquid));
 color+=vec3(.22,.23,.24)*liquid*spec*edge*mix(.35,1.,thin)*mix(.5,1.,T);
 color+=vec3(.16,.165,.17)*body*pow(nh,18.)*mix(.4,1.,T)*(1.-.5*white);
 return vec4(color*a,a);
}
vec4 inkLayersLight(sampler2DArray field,sampler2DArray attributes,vec2 uv,int count,float P){
 vec4 light=vec4(0);for(int z=0;z<8;z++){if(z>=count)break;vec4 sampleLight=inkLayerLight(field,attributes,uv,z,count,P);light=sampleLight+light*(1.-sampleLight.a);}return light;
}
`;
