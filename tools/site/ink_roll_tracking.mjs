// Material-ID probe for comparing film tracks with real pigment parcels.
// The input q is the parcel clock used to sample the production history.
import {sampleInkMaterial,materialEase} from '../../static/site/scene/ink-material-plan.js';
import {rollParcelPoint} from '../../static/site/scene/ink-roll-flow.js';
import {materialApproachStart} from '../../static/site/scene/ink-material-config.js';
import {PLUMES,PRECIPITATION,plumeCapRadius,plumeLength,plumeRingDepth,plumeBend,plumeRollClock,smooth} from '../../static/site/scene/ink-tank.js';

const quintic=(a,b,v)=>materialEase((v-a)/(b-a));
export function turningParcel(meta,id){
 const k=id*16,n=meta.nodeData;
 return n[k+14]===id&&n[k+15]===id&&n[k+13]>=1;
}
export function sampleTurningParcel(plan,q,id,flowSeconds){
 const {meta}=plan,k=16*id,n=meta.nodeData;
 if(!turningParcel(meta,id))throw Error('The requested parcel is outside the turning head');
 const drop=PRECIPITATION[n[k+3]],plume=PLUMES[drop.plume],seed=plume.seed;
 const p=sampleInkMaterial(plan,q,id),age=Math.max(0,q-n[k+8]),headAge=Math.max(0,q-plume.hit);
 const scaleX=Math.max(1,meta.aspect),growth=materialEase(headAge/.075);
 const length=plumeLength(plume,q),width=Math.max(.012,plumeCapRadius(plume,q,meta.aspect));
 const ring=plumeRingDepth(length,Math.max(.0001,plumeCapRadius(plume,q,meta.aspect)),plume,q);
 const [bx,bz,sx,sz]=plumeBend(plume,ring,true,q,meta.aspect);
 const origin=[plume.x+bx/scaleX,ring+.006*growth,plume.z+bz];
 const tilt=quintic(.55,.87,(p[1]-.006*growth)/Math.max(.001,length))*materialEase(headAge/.23)*growth;
 const az=2*Math.PI*n[k+12],mark=2*Math.PI*(n[k+13]%1),inner=n[k+13]>=2;
 const scrub=rollParcelPoint(az,mark,seed,plumeRollClock(plume,q),inner);
 const tracked=rollParcelPoint(az,mark,seed,plumeRollClock(plume,q,flowSeconds),inner);
 const born=materialEase(age/.075),join=drop.lead?1:materialEase(age/(.245+.014*(drop.round%3)));
 const ratio=born*(drop.lead?1:.25+.75*join)/Math.max(.0001,growth);
 const approach=materialApproachStart(n[k+8],n[k+9],true,meta.aspect);
 const engaged=(drop.lead?quintic(.020,.152,age):quintic(.081,.245+.014*(drop.round%3),age))
    *(1-quintic(approach,n[k+9],q));
 const portrait=(1-smooth(.42,1,meta.aspect))*smooth(-1.85,-.72,tracked[1])*(1-smooth(1.55,2.65,tracked[1]));
 const actual=[tracked[0]*(1+.60*portrait),tracked[1]*(1-.25*portrait),tracked[2]];
 const d=actual.map((v,i)=>(v-scrub[i])*engaged*ratio);
 const secant=Math.hypot(1,sx,sz),lateral=d[0]*sx+d[2]*sz,along=(d[1]-lateral/(1+secant))/secant;
 d[0]+=tilt*sx*along;d[2]+=tilt*sz*along;d[1]+=tilt*((d[1]-lateral)/secant-d[1]);
 const gain=width*smooth(.012,.075,length)*(1-smooth(.66,.78,q))*smooth(0,1.2*width,p[1]);
 const position=[p[0]+gain*d[0]/scaleX,p[1]+gain*d[1],p[2]+gain*d[2]];
 const x=(position[0]-origin[0])*scaleX,y=position[1]-origin[1],z=position[2]-origin[2];
 const normal=(y+(x*sx+z*sz)/(1+secant))/secant;
 const local=[(x-sx*normal)/width,(y+x*sx+z*sz)/(secant*width),(z-sz*normal)/width];
 return {id,plume:plume.id,owner:n[k+2],mark,azimuth:az,local,position,origin,width};
}
