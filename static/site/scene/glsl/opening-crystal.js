// A double-terminated crystal. Clip the viewing ray to a convex set of
// half-spaces, keeping the runner-up at each end for the polished arris.
// Local coordinates have y down. The pointed ends lie at y = ±1.
export const CRYSTAL = /* glsl */ `
struct Cut {
  float nearT,farT,nearEdge,farEdge;
  vec3 front,back;
};
void facet(inout Cut c,vec3 n,float h,vec3 o,vec3 d) {
  float k=dot(n,d);
  float t=(h-dot(n,o))/(abs(k)<1e-6?1e-6:k);
  if(k<0.) {
    if(t>c.nearT) {
      c.nearEdge=c.nearT;
      c.nearT=t;
      c.front=n;
    } else c.nearEdge=max(c.nearEdge,t);
  } else {
    if(t<c.farT) {
      c.farEdge=c.farT;
      c.farT=t;
      c.back=n;
    } else c.farEdge=min(c.farEdge,t);
  }
}
Cut stone(vec3 o,vec3 d) {
  Cut c=Cut(-100.,100.,-100.,100.,vec3(0.),vec3(0.));
  vec2 r=vec2(1.,0.);
  for(int i=0;i<6;i++) {
    vec3 a=vec3(r.x,0.,r.y);
    vec3 b=vec3(.866025*r.x-.5*r.y,0.,.5*r.x+.866025*r.y);
    facet(c,a,.443,o,d);
    facet(c,b,.485,o,d);
    facet(c,a*.8+vec3(0.,.6,0.),.60,o,d);
    facet(c,b*.8-vec3(0.,.6,0.),.60,o,d);
    r=mat2(.5,.866025,-.866025,.5)*r;
  }
  c.front=normalize(c.front);
  c.back=normalize(c.back);
  return c;
}

// A narrow, hot horizon above dark water. The reflected and transmitted
// rays see the same horizon on different facets, including the sun itself.
vec3 environment(vec3 v,vec3 x) {
  float t=v.y+.048*sin(7.*v.x+v.z);
  vec3 c=mix(vec3(.98,.39,.13),vec3(.08,.19,.34),smoothstep(.02,.63,-t));
  c=mix(c,vec3(.025,.097,.138),smoothstep(-.04,.05,t));
  c+=vec3(1.,.78,.37)*exp(-13.*abs(t+.07));
  c+=vec3(.27,.87,1.)*(.7*exp(-6.*abs(t-.33))+.57*max(-v.z,0.));
  c+=vec3(.9,.91,1.)*pow(max(0.,cos(13.*v.x+6.*v.z+1.4*x.y)),32.);
  c+=vec3(1.9,1.36,.92)*pow(max(0.,dot(v,normalize(vec3(.49,-.3,.83)))),18.);
  return c;
}
vec3 quartz(vec3 sky,vec2 pos,float angle,float aa,float light) {
  if(dot(pos,pos)>1.06) return sky;
  mat3 m=mat3(1.);
  float w=.78*sin(angle*.86+1.)+.13;
  m[0].xy=rot(w)*vec2(1.,0.);
  m[1].xy=rot(w)*vec2(0.,1.);
  mat2 pitch=rot(.36+.39*sin(1.33*angle));
  mat2 spin=rot(angle);
  for(int i=0;i<3;i++) {
    m[i].yz=pitch*m[i].yz;
    m[i].xz=spin*m[i].xz;
  }
  vec3 o=m*vec3(pos,-3.);
  vec3 d=m*vec3(0.,0.,1.);
  Cut cut=stone(o,d);
  float path=cut.farT-cut.nearT;
  if(path < -aa*2.5) return sky;
  mat3 world=transpose(m);
  vec3 n=cut.front;
  vec3 x=o+d*cut.nearT;
  vec3 first=environment(world*reflect(d,n),x);
  vec3 v=refract(d,n,.671);
  vec3 c=vec3(0.);
  float strength=.9, rim=0.;
  // Trace through the pavilion. Different critical angles at the glass /
  // air boundary split a white reflection into coloured bands.
  for(int i=0;i<3;i++) {
    Cut hit=stone(x,v);
    x+=v*hit.farT;
    vec3 b=hit.back;
    float q=hit.farEdge-hit.farT;
    rim+=strength*exp(-41.*abs(q));
    vec3 outRay=refract(v,-b,1.49);
    vec3 albedo=environment(world*(length(outRay)<.1?reflect(v,b):outRay),x);
    vec3 fringe=vec3(.5)+.5*cos(vec3(.2,2.3,4.4)+dot(x,vec3(3.,4.,5.))+angle*.8);
    float fire=.27+.68*exp(-28.*abs(dot(v,b)-.744));
    c+=albedo*strength*mix(vec3(.94,.98,1.),.13+fringe*1.38,fire);
    v=reflect(v,b);
    strength*=length(outRay)<.1?.73:.19;
  }
  float fresnel=.105+.80*pow(1.-abs(dot(d,n)),3.);
  float edge=min(abs(cut.nearT-cut.nearEdge),path);
  float polish=1.-smoothstep(.002,.008+aa*1.5,edge);
  float silk=noise(vec2(123.*x.y,4.*(x.x+x.z)));
  c=mix(c,first,fresnel);
  c*=.634+.15*silk;
  c+=vec3(.62,.86,.98)*(.29*rim+.58*polish+.17*exp(-20.*edge));
  c+=vec3(1.,.68,.23)*light*(.24+rim+.32*polish);
  return mix(sky,c,smoothstep(-2.*aa,2.*aa,path));
}
`;
