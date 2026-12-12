
// The dial's perforations repeat in opposing mirrors. Nearer diaphragms
// throw shade on the next one. Each opens past the lens in turn.
export const VAULT=/* glsl */ `
vec3 vault(vec2 px,vec3 beyond){
  float t=(P-.138)/.316;
  vec2 q=(px-.5*uView)/small();
  float r=length(q);
  float a=atan(q.y,q.x);
  float z=t*5.4+1.08*t*t;
  float light=smoothstep(.275,.425,P);
  float aa=1./min(uPixels.x,uPixels.y);
  float glow=exp(-r*7.);
  vec3 c=mix(vec3(.16,.014,.066)+vec3(.97,.182,.024)*glow,beyond,smoothstep(.302,.361,P));
  // The last aperture opens directly onto the backlit arcade.
  float zoom=1.+7.5*pow(smoothstep(.295,.455,P),3.);
  for(int k=7;k>=0;k--){
    float j=floor(z)+float(k);
    float depth=float(k)+1.25-fract(z);
    float scale=exp2((depth-2.5)*.69)/(.52*zoom);
    float radius=r*scale;
    if(radius>.1 && radius<1.88 && depth<8.25){
      float handed=mod(j,2.)*2.-1.;
      float petals=12.+4.*mod(j,3.);
      float turn=j*1.247+handed*(t*.98+.45*sin(3.8*t+.82*j)+.026*uTime);
      float theta=a+turn;
      float w=fold(theta,TAU/petals);
      float f=sat(abs(w)*petals/PI);
      float arc=sqrt(max(0.,1.-.97*f*f));
      float ogee=1.-pow(1.-f,1.7);
      float shape=.45+.294*mix(ogee,1.-arc,.5+.46*cos(.72*j+4.*t));
      float edge=radius-shape;
      float line=aa*scale*.81;
      float radial=radius+.1*arc+.057*sin(theta*petals*2.);
      float bevel=cos(theta*petals);
      float lum=.5+.5*sin(3.*a+3.5*t+.35*j);
      float m=.5+.5*cos(j*.79+handed*2.62+bevel+.18*radial);
      vec3 b=chased(a+.32*j,radius,.68*t+handed);
      vec3 face=mix(vec3(.072,.004,.072),vec3(.464,.018,.164),.21+.79*lum);
      vec3 blush=mix(vec3(.71,.032,.138),vec3(.93,.354,.108),m);
      float silk=.5+.5*cos(1.55*j-3.12*t);
      blush=mix(blush,vec3(.62,.022,.281),silk*.76);
      float leaf=abs(f-.5)-.42*sin((radius-.53)*4.8);
      float point=(abs(radius-.792)*1.52+f*.39)-.325;
      float detail=min(abs(point),abs(leaf)*.21);
      face=mix(face,blush,(.4+.37*lum)*step(point,0.));
      face*=.7+.36*abs(bevel)+.19*sign(w);
      face+=gold*(.28*hair(leaf,14.)+.21*hair(point,55.));
      face+=b*.69*fillet(detail,.0034,line);
      face+=b*(.28+.28*lum)*fillet(abs(fold(radial,.083))-.022,.0019,line);
      float cutout=max(abs(radius-.84)-.192,abs(f-.68)*.61-.082);
      float arch=length(vec2((f-.72)*.236,radius-.841))-.067;
      cutout=min(cutout,arch);
      face=mix(face,c*.79,1.-smoothstep(-line,line,cutout));
      face=rib(face,b,cutout-.003,.005,line);
      face*=.56+.44*smoothstep(.02,.26,edge);
      face=rib(face,b,edge-.068,.006,line);
      face=rib(face,b,edge-.034,.014,line);
      face=rib(face,b,edge-.006,.004,line);
      face+=b*.86*fillet(length(vec2(f-.52,radius-.956)),.029,4.*line);
      float flare=pow(.5+.5*cos(2.1*j+2.*a-6.*t),9.);
      face+=vec3(.82,.212,.026)*(.29+flare)*hair(edge-.003,21.);
      float vis=smoothstep(.25,.86,depth)*(1.-smoothstep(6.9,8.,depth));
      vis*=1.-smoothstep(10.,11.,j);
      float alpha=smoothstep(-line,line,edge)*(1.-smoothstep(1.44,1.84,radius));
      c*=1.-vis*.73*hair(edge+.013,19.);
      c=mix(c,face,alpha*vis);
      c+=cream*flare*vis*(.5*hair(edge,143.)+.21*hair(edge,25.));
    }
  }
  c+=vec3(1.,.45,.093)*glow*.76*(1.-light);
  c+=cream*pow(glow,4.)*(1.-light);
  return c;
}
`;

// A moving astronomical dial. Distances are fractions of its outer radius.
export const DIAL=/* glsl */ `
vec3 chased(float a,float r,float shine){
  float l=cos(2.*a-.6+shine+.3*cos(r*10.));
  float h=cos(a*6.+r*3.4-.63*shine);
  vec3 c=mix(vec3(.37,.135,.041),vec3(.998,.705,.306),.56+.31*l+.12*h);
  c+=cream*(.51*pow(.5+.5*l,9.)+.34*pow(.5+.5*h,13.));
  return c*(.953+.044*sin(r*748.));
}
// A bevel and a thin dark return just beyond each lip.
vec3 rib(vec3 c,vec3 b,float d,float width,float aa){
  float lit=1.08-.41*sin(2.43*clamp(d/width,-1.,1.));
  c*=1.-.5*fillet(d,1.3*width,aa);
  return mix(c,b*lit,fillet(d,width,aa));
}
float lattice(vec2 q){
  float r=length(q);
  float a=fold(atan(q.y,q.x),TAU/12.);
  vec2 v=r*vec2(cos(a),abs(sin(a)));
  float t=(v.x-.12)/.58;
  float bow=sin(PI*t)*(.073+.046*t);
  float stem=abs(v.y-bow)-.009;
  float loop=abs(v.y-.66*bow*abs(cos(PI*1.62*t)))-.005;
  float scroll=abs(length(v-vec2(.453,.045))-.037)-.005;
  float ring=abs(length(v-vec2(.339,.111))-.121)-.006;
  float drop=abs(length(v-vec2(.591,.169))-.119)-.006;
  float fret=min(min(stem,scroll),min(loop,max(min(ring,drop),.37-v.x)));
  fret=min(fret,v.y-.009+max(.56-v.x,0.));
  fret=min(fret,abs(abs(v.y-.108)-.72*abs(v.x-.346))-.005+max(v.x-.353,0.));
  return max(max(.118-r,r-.7),fret);
}
vec3 bezel(vec3 c,float a,float r,float w,float shine){
  vec3 b=chased(a,r,shine);
  float f=fold(a,TAU/12.);
  float s=abs(f);
  float facing=.5+.5*cos(2.*a-.9+shine);
  vec3 wine=mix(vec3(.121,.017,.054),vec3(.52,.084,.097),facing*.8+.16*cos(a*6.));
  wine+=.11*gold*hair(r-.831,120.);
  c=mix(c,wine,smoothstep(.689-w,.689+w,r));
  c=rib(c,b,r-.697,.012,w);
  c=rib(c,b,r-.718,.004,w);
  c=rib(c,b,r-.844,.003,w);
  float scroll=length(vec2(.79*(s-.13),r-.74));
  c=rib(c,b,r-.798+.011*cos(a*24.),.002,w);
  c=rib(c,b,scroll-.073,.0029,w);
  vec2 v=vec2(s*.82,r-.788);
  float star=pow(abs(v.x),.71)+pow(abs(v.y),.71);
  c=mix(c,b*(.73+.54*step(v.y,0.)+.17*sign(f)),1.-smoothstep(.126-2.*w,.126+2.*w,star));
  c=rib(c,b,length(v)-.042,.002,w);
  c+=b*fillet(length(v-vec2(.203,0.)),.009,w);
  c=mix(c,b*.94,smoothstep(.862-w,.862+w,r));
  float mark=abs(fold(a,TAU/240.))*r;
  float tick=.014+.02*step(.5,cos(60.*a))+.011*step(.98,cos(12.*a));
  c*=1.-.82*fillet(mark,.0021,w)*fillet(r-.921+.5*tick,.5*tick,w);
  c*=1.-.61*fillet(r-.93,.0023,w);
  c*=1.-.64*fillet(r-.865,.002,w);
  c=rib(c,b,r-.852,.008,w);
  c=rib(c,b,r-.945,.009,w);
  c=rib(c,b,r-.969,.007,w);
  c*=1.-.6*fillet(r-.963,.005,w)*(.51+.49*cos(a*256.));
  return c;
}
vec3 dialFace(vec2 px,vec3 bg){
  float lift=smoothstep(.013,.158,P);
  float push=smoothstep(.089,.249,P);
  float take=mix(.014,.046,smoothstep(1.,1.31,uView.y/uView.x));
  vec2 centre=mix(uDial.xy,.5*uView,smoothstep(take,.149,P));
  float R=mix(uDial.z,.433*small(),lift)/(1.-.974*push);
  float aa=1./R;
  vec2 q=(px-centre)/R;
  vec2 pointer=clamp((uCursor.xy-centre)/R,-1.,1.)*uCursor.z*(1.-lift);
  float shine=.24*sin(.59*uTime)+pointer.x*.69-1.42*lift;
  q.y+=q.x*.025*pointer.x;
  q*=1.+.029*dot(pointer,q);
  vec2 offset=vec2(.055,.086)*(1.+1.76*lift);
  float contact=length(q-.53*offset);
  float shadow=length(q-offset);
  bg*=1.-vec3(.32,.485,.59)*(1.-lift)*(.59*(1.-smoothstep(.75,1.22,shadow))+.41*(1.-smoothstep(.9,1.057,contact)));
  float r=length(q);
  float angle=atan(q.y,q.x);
  float a=angle+.064*sin(uTime*.18)-lift*.843;
  bg+=vec3(.94,.232,.054)*exp(-abs(r-.993)*5.)*lift*.38;
  if(r>1.026)return bg;
  vec3 b=chased(a,r,shine);
  vec3 face=vec3(.974,.913,.819)*(1.-.35*smoothstep(.52,.737,length(q-vec2(.063,.071))));
  float turn=.05*uTime+1.92*lift;
  float d=lattice(rot(turn)*q);
  float shade=lattice(rot(turn)*(q-.33*offset));
  face*=1.-vec3(.39,.51,.58)*(.48*hair(shade,32.)+.47*hair(shade,84.));
  face+=.014*noise(px*.73);
  face=mix(face,vec3(.24,.045,.024),smoothstep(.005,.144,P));
  float polished=sin(angle*12.+turn*12.+r*12.+shine);
  face=mix(face,b*(.9+.26*polished)*(.84+.31*cos(249.*d)),1.-smoothstep(-aa,aa,d));
  face*=1.-.66*fillet(d-.0024,.0019,aa);
  face+=.33*cream*fillet(d+.003,.0019,aa);
  if(r>.66)face=bezel(face,a,r,aa,shine);
  if(uFill>.001){
    vec2 uv=.5+vec2(1.,-1.)*q*.695;
    float fill=uFill*(1.-smoothstep(.04,.127,P));
    face=mix(face,texture(uRooms,uv).rgb,fill*(1.-smoothstep(.669,.69,r)));
  }
  // A raised alidade casts its own shadow over the tracery.
  vec2 arm=rot(.67+.063*sin(.54*uTime)+.13*pointer.y-lift*1.86)*q;
  float end=abs(arm.x);
  float blade=max(end-.937,abs(arm.y)-(.042-.035*end));
  blade=min(blade,abs(arm.y)+.39*abs(end-.674)-.054);
  face*=1.-.43*hair(arm.y-.038,36.)*(1.-smoothstep(.84,.99,end));
  vec3 brass=chased(a,.5*end,shine-.75);
  face=mix(face,brass*(.55+.81*step(arm.y,0.)),1.-smoothstep(-aa,aa,blade));
  face=rib(face,brass,length(vec2(end-.674,arm.y))-.025,.007,aa);
  float crown=r+.018*cos(angle*24.);
  face=mix(face,b*(.55+.43*step(cos(angle*24.),0.)),1.-smoothstep(.204-aa,.204+aa,crown));
  face=mix(face,plum,1.-smoothstep(.155-aa,.155+aa,r));
  face=rib(face,b,r-.151,.013,aa);
  face=rib(face,b,r-.119,.012,aa);
  face=mix(face,vec3(1.,.52,.066)+cream*.72*exp(-8.*length(q+.024)),1.-smoothstep(.118-aa,.118+aa,r));
  face=mix(face,vec3(.242,.073,.032),smoothstep(.971,.991,r));
  face+=.042*(hash(floor(px*uPixels/uView))-.5);
  float gleam=sin(angle*3.-shine*4.-r*.31);
  face+=cream*pow(.5+.5*gleam,56.)*.48*hair(r-.945,32.);
  face+=vec3(1.,.477,.072)*lift*exp(-r*5.7);
  return mix(bg,face,1.-smoothstep(.992-aa,.992+aa,r));
}
`;
