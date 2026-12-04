// Audit the exact all-owned allocation using actual prepared parcel partitions.
// Metadata-only preparation stops before trajectory integration.
import fs from 'node:fs';
import {prepareInkMaterial} from '../../static/site/scene/ink-material-plan.js';
import {createMembraneQuadrature} from '../../static/site/scene/ink-material-transfer.js';
import {TILE_INSTANCE_BYTES} from '../../static/site/scene/ink-tiles.js';
import {inkWaterLayout,inkMaterialLayout} from '../../static/site/scene/ink-material-layout.js';
import {INK_DRIP_INSTANCES} from '../../static/site/scene/glsl/ink-impact.js';
const views=[['desktop',1440,900,2,false],['narrow',1024,900,1,false],['phone',390,844,3,true],['16:9',1920,1080,2,false],['ultrawide',3440,1440,2,false],['phone-landscape',844,390,3,true]];
const rows=[],stop=Symbol('metadata');
for(const [name,w,h,dpr,mobile]of views){
 let meta;try{prepareInkMaterial(w/h,mobile,p=>{if(p.meta){meta=p.meta;throw stop;}});}catch(error){if(error!==stop)throw error;}
 const n=meta.nodeData;let headCount=0,sheetCount=0;for(let id=0;id<meta.count;id++){if(n[id*16+14]<0)sheetCount++;else if(n[id*16+14]===id&&n[id*16+15]===id)headCount++;}
 const water=inkWaterLayout({w,h,dpr,mobile,geometryBytes:INK_DRIP_INSTANCES.byteLength+18*4+64*16+33*48+TILE_INSTANCE_BYTES});
 const p=inkMaterialLayout({w,h,dpr,mobile,count:meta.count,headCount,sheetCount,headCells:meta.headCells,keys:meta.keys,plumeCount:meta.plumeCount,quadratureBytes:createMembraneQuadrature(n).data.byteLength,externalBytes:water.bytes});
 if(p.totalBytes+p.reserveBytes>p.limitBytes)throw Error(name+' exceeded budget');
 rows.push({name,w,h,dpr,mobile,headCount,sheetCount,water,...p});
}
const file=process.argv[2]||'scene-shots/ink-material/membrane-v2/allocation-audit.json';fs.mkdirSync(file.slice(0,file.lastIndexOf('/')),{recursive:true});fs.writeFileSync(file,JSON.stringify(rows,null,2));
console.log(rows.map(r=>({name:r.name,MiB:r.totalBytes/1048576,figure:[r.fw,r.fh],headCells:r.headN,reserve:r.limitBytes-r.totalBytes})));
