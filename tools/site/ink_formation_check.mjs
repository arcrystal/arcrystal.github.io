#!/usr/bin/env node
// Actual homepage pixels at each body's closest visible 20/50/80% collected-mass state.
// At most 35 full captures; no second physics bake and no simulated screenshots.
// node tools/site/ink_formation_check.mjs --size 1440x900@2 --out scene-shots/ink-material/formation
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {parseArgs} from 'node:util';
import {launch,parseSize,REPO_ROOT} from './cdp.mjs';

function sources(){
  const files=['ink-assembly.js','ink-swim.js','ink-material.js','ink-material-plan.js','ink-material-sampling.js','ink-sculpture.js','ink-material-config.js','ink-material-layout.js','ink-material-support.js','ink-material-anatomy.js','ink-material-membrane.js','ink-material-transfer.js','ink-material-bounds.js','ink-material-clock.js','ink-material-worker.js','worker-cache.js','scene.js','transit.js','living-ink.js','ink-tank.js','ink-tiles.js','ink-tiles-plan.js','glsl/ink-tiles.js','glsl/unmix.js','staunton.js','board3d.js','board-piece-state.js','glsl/ink-material.js','glsl/ink-knight.js','glsl/ink-current.js','glsl/ink-tendrils.js','glsl/ink-material-head.js','glsl/ink-material-mask.js','glsl/ink-material-head-light.js','glsl/ink-mushroom.js','glsl/ink-pigment-resolve.js','glsl/mountain-print.js','glsl/ink-material-light.js','glsl/ink-material-optics.js','glsl/ink-material-sheet-light.js','glsl/ink-material-volume-sampling.js','glsl/ink-material-water-light.js','glsl/board3d.js'];
  return Object.fromEntries(files.map(file=>[file,createHash('sha256').update(fs.readFileSync(path.join(REPO_ROOT,'static/site/scene',file))).digest('hex')]));
}

const {values:o}=parseArgs({options:{
  base:{type:'string',default:'http://127.0.0.1:8100'},
  size:{type:'string',default:'1440x900@2'},
  out:{type:'string',default:'scene-shots/ink-material/formation'},
  frames:{type:'string',default:'33'},
}});
const count=Number(o.frames);
if(!Number.isInteger(count)||count<3||count>33)throw Error('--frames must be an integer between 3 and 33');
const output=path.resolve(o.out),framesDir=path.join(output,'frames'),cropsDir=path.join(output,'crops');
fs.mkdirSync(framesDir,{recursive:true});fs.mkdirSync(cropsDir,{recursive:true});
const moments=[.56,...Array.from({length:count},(_,i)=>.72+.32*i/(count-1)),1.132];
const targetFractions=[.2,.5,.8],frames=[],pieces=[],issues=[];
const sourceBefore=sources();
const browser=await launch({preset:'gpu'});
try{
  const page=await browser.newPage(parseSize(o.size));
  await page.goto(o.base+'/',{waitUntil:'load',timeout:30000});
  await page.waitFor(()=>document.documentElement.classList.contains('visuals-ready'),{timeout:125000});
  await page.waitFor(async()=>(await import('/static/site/scene/scene.js')).getScene()?.inkReady(),{timeout:60000});
  const setup=await page.eval(async()=>{
    const L=await import('/static/site/lerp.js');
    const {KNIGHT_SHOT,inkScreenPoint,inkLens,inkAssemblyBox}=await import('/static/site/scene/ink-assembly.js');
    const {swimCamera,swimPoses}=await import('/static/site/scene/ink-swim.js');
    const {materialPoses}=await import('/static/site/scene/ink-material-sampling.js');
    const {TYPES}=await import('/static/site/scene/staunton.js');
    const scene=(await import('/static/site/scene/scene.js')).getScene();
    const canvas=document.querySelector('canvas.scene'),sites=scene.inkState().sites;
    // Use the actual materialSites records after preparation has adjusted
    // individual departure times. Reconstruct placement only, never history.
    if(sites?.length!==32)throw Error('Prepared formation sites unavailable');
    window.__formationSeek=P=>{
      const el=document.querySelector('.seam-hold[data-to="ink"]');
      if(!el)throw Error('Formation evidence requires the animated ink hold');
      const wrap=el.closest('.seam-wrap'),pin=matchMedia('(pointer:coarse)').matches||innerWidth<700?L.HOLD.pinTouch:L.HOLD.pin;
      const hold=L.holdFor('ink',pin),shift=parseFloat(wrap.querySelector('.band').style.getPropertyValue('--held-shift'))||0;
      const start=wrap.getBoundingClientRect().top+scrollY-hold.leadIn*innerHeight;
      const travel=el.offsetHeight+shift+(hold.leadIn+hold.leadOut)*innerHeight;
      scrollTo({top:start+L.inkRaw(P,pin)*travel,behavior:'instant'});
    };
    window.__formationState=()=>{
      const s=scene.inkState(),v=canvas.getBoundingClientRect();
      const board=document.querySelector('.band[data-style="ink"] .pv-board-wrap').getBoundingClientRect();
      const P=s.clock?.anchor,box=inkAssemblyBox(P,v.width,v.height,[board.left,board.top,board.width,board.height]);
      if(!Number.isFinite(P)||s.collectedFractions?.length!==32||!s.collectedFractions.every(Number.isFinite))throw Error('Material clock or mass ledger unavailable');
      const zoom=inkLens(P)[2];
      const base=materialPoses({sites:s.sites},P,v.width,v.height,box,undefined,s.clock.bodyTimes);
      const poses=swimPoses(base,swimCamera(P,v.width/v.height),v.width,v.height).map((p,id)=>{
        const [x,y]=inkScreenPoint(P,v.width,v.height,p.x,p.y);
        return {id,slot:p.slot,x:v.left+x,y:v.top+v.height-y,pixels:p.pixels*zoom,tall:p.tall,flight:p.flight};
      });
      if(!poses.every(p=>[p.x,p.y,p.pixels,p.flight].every(Number.isFinite)))throw Error('Non-finite formation pose');
      return {P,materialP:s.materialP,bodyTimes:Array.from(s.clock.bodyTimes),fractions:Array.from(s.collectedFractions),
        completed:s.completed,poses,view:[v.left,v.top,v.width,v.height],box,viewport:[innerWidth,innerHeight],
        error:canvas.getContext('webgl2').getError()};
    };
    return {portrait:KNIGHT_SHOT.out,ensemble:KNIGHT_SHOT.wide,pieces:sites.map((s,id)=>({id,slot:s.slot,type:TYPES[s.piece.type],black:s.piece.black,
      square:'abcdefgh'[s.piece.file]+s.piece.rank,rank:s.piece.rank})),viewport:[innerWidth,innerHeight]};
  });
  for(let i=0;i<moments.length;i++){
    const P=moments[i];
    await page.eval(async P=>{
      window.__formationSeek(P);
      // Let the real scene render at the new scroll anchor without waiting
      // for an idle breath to change that anchor's material phase.
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    },P);
    const before=await page.eval(()=>window.__formationState());
    const file=path.join(framesDir,`${String(i).padStart(2,'0')}-P${P.toFixed(3)}.png`);
    const image=await page.screenshot(file);
    const after=await page.eval(()=>window.__formationState());
    frames.push({index:i,requestedP:P,file,width:image.width,height:image.height,before,after,
      fractions:before.fractions.map((v,id)=>(v+after.fractions[id])*.5)});
    if(before.error||after.error)issues.push({kind:'WebGL error',frame:i,before:before.error,after:after.error});
  }
  const candidates=frames.filter(f=>f.requestedP>=.72&&f.requestedP<=1.040001);
  for(const piece of setup.pieces){
    // A deliberate close-up can move distant branches out of shot. Require
    // b8 until the swim begins and all 32 centers once the lens is wide.
    // Retain actual mass and phase errors on the nearest visible sample.
    const visible=candidates.filter(f=>{
      const pose=f.before.poses[piece.id],[w,h]=f.before.viewport;
      const inside=pose.x>=0&&pose.x<=w&&pose.y>=0&&pose.y<=h;
      if(!inside&&((piece.slot===1&&f.before.P<=setup.portrait)||f.before.P>=setup.ensemble))
        issues.push({kind:'piece center outside viewport',id:piece.id,frame:f.index,pose});
      return inside;
    });
    if(!visible.length)throw Error('No visible sample for '+piece.square);
    const samples=targetFractions.map(target=>{
      const frame=visible.reduce((a,b)=>Math.abs(a.fractions[piece.id]-target)<=Math.abs(b.fractions[piece.id]-target)?a:b);
      const pose=frame.before.poses[piece.id],fraction=frame.fractions[piece.id];
      const radius=Math.max(38,pose.pixels*.98),rect=[pose.x-radius,pose.y-radius,radius*2,radius*2];
      const [vw,vh]=frame.before.viewport,x=Math.max(0,rect[0]),y=Math.max(0,rect[1]);
      const w=Math.max(0,Math.min(vw,rect[0]+rect[2])-x),h=Math.max(0,Math.min(vh,rect[1]+rect[3])-y);
      const visibleShare=w*h/(rect[2]*rect[3]),centerOutside=pose.x<0||pose.x>vw||pose.y<0||pose.y>vh;
      const sample={target,fraction,fractionRange:[frame.before.fractions[piece.id],frame.after.fractions[piece.id]].sort((a,b)=>a-b),
        difference:Math.abs(fraction-target),frame:frame.index,P:frame.before.P,pose,requestedRect:rect,
        rect:[x,y,w,h],visibleShare,centerOutside,file:path.join(cropsDir,`${piece.black?'black':'white'}-${piece.type}${piece.square}-${Math.round(target*100)}.png`)};
      if(centerOutside||!w||!h)issues.push({kind:'piece center outside viewport',id:piece.id,target,pose});
      if(visibleShare<.999)issues.push({kind:'crop clipped by viewport',id:piece.id,target,visibleShare});
      if(sample.difference>.12)issues.push({kind:'missing close phase sample',id:piece.id,target,actual:fraction});
      return sample;
    });
    pieces.push({...piece,samples});
  }
  // Crop photographed pixels with the browser's standard Canvas 2D image
  // tooling. It does not render or approximate any material or piece shape.
  for(const frame of frames){
    const selected=pieces.flatMap(p=>p.samples).filter(s=>s.frame===frame.index&&s.rect[2]>0&&s.rect[3]>0);
    if(!selected.length)continue;
    const images=await page.eval(async(source,viewport,samples)=>{
      const image=new Image();image.src=source;await image.decode();
      const sx=image.naturalWidth/viewport[0],sy=image.naturalHeight/viewport[1];
      const out=[];
      for(const s of samples){
        const [x,y,w,h]=s.rect,c=new OffscreenCanvas(Math.max(1,Math.round(w*sx)),Math.max(1,Math.round(h*sy)));
        c.getContext('2d').drawImage(image,x*sx,y*sy,w*sx,h*sy,0,0,c.width,c.height);
        const blob=await c.convertToBlob({type:'image/png'});
        out.push(await new Promise(resolve=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.readAsDataURL(blob);}));
      }
      return out;
    },'data:image/png;base64,'+fs.readFileSync(frame.file).toString('base64'),frame.before.viewport,selected);
    images.forEach((data,i)=>fs.writeFileSync(selected[i].file,Buffer.from(data.split(',')[1],'base64')));
  }
  const sheets=[];
  for(const rank of [8,7,2,1]){
    const rows=pieces.filter(p=>p.rank===rank).sort((a,b)=>a.slot-b.slot);
    const data=rows.map(p=>({...p,samples:p.samples.map(s=>({...s,image:fs.existsSync(s.file)?'data:image/png;base64,'+fs.readFileSync(s.file).toString('base64'):null}))}));
    const image=await page.eval(async(rows,size)=>{
      const width=936,cell=280,rowHeight=270,top=82,label=84;
      const c=new OffscreenCanvas(width,top+rowHeight*rows.length+30),ctx=c.getContext('2d');
      ctx.fillStyle='#ece8df';ctx.fillRect(0,0,c.width,c.height);
      ctx.fillStyle='#222623';ctx.font='600 22px system-ui';ctx.fillText(`${rows[0].black?'Black':'White'} pieces · rank ${rows[0].rank}`,20,30);
      ctx.font='13px system-ui';ctx.fillText(`${size} · Actual homepage pixels; percentages are collected material`,20,53);
      for(let k=0;k<3;k++){ctx.font='600 15px system-ui';ctx.fillText(`Nearest ${[20,50,80][k]}%`,label+k*cell+10,75);}
      for(let r=0;r<rows.length;r++){
        const p=rows[r],y=top+r*rowHeight;
        ctx.fillStyle='#222623';ctx.font='600 22px system-ui';ctx.fillText(p.type+p.square,14,y+30);
        ctx.font='11px system-ui';ctx.fillText(`owner ${p.id}`,14,y+49);
        for(let k=0;k<3;k++){
          const s=p.samples[k],x=label+k*cell,pad=8,area=cell-pad*2;
          ctx.fillStyle='#d4d0c8';ctx.fillRect(x+pad,y,area,216);
          if(s.image){const im=new Image();im.src=s.image;await im.decode();const f=Math.min(area/im.naturalWidth,216/im.naturalHeight);
            ctx.drawImage(im,x+pad+(area-im.naturalWidth*f)/2,y+(216-im.naturalHeight*f)/2,im.naturalWidth*f,im.naturalHeight*f);}
          ctx.fillStyle='#222623';ctx.font='600 14px system-ui';ctx.fillText(`${(s.fraction*100).toFixed(1)}% · P ${s.P.toFixed(3)}`,x+pad,y+235);
          ctx.font='11px system-ui';ctx.fillText(`center ${s.pose.x.toFixed(0)}, ${s.pose.y.toFixed(0)}${s.visibleShare<.999?' · clipped crop':''}`,x+pad,y+252);
        }
      }
      const blob=await c.convertToBlob({type:'image/png'});
      return await new Promise(resolve=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.readAsDataURL(blob);});
    },data,o.size);
    const file=path.join(output,`${rank>4?'black':'white'}-rank-${rank}.png`);
    fs.writeFileSync(file,Buffer.from(image.split(',')[1],'base64'));sheets.push(file);
  }
  const problems=page.problems(),arrival=frames.at(-1).after;
  const sourceAfter=sources(),sourceChanged=JSON.stringify(sourceBefore)!==JSON.stringify(sourceAfter);
  if(sourceChanged)issues.push({kind:'source changed during capture'});
  const report={size:o.size,base:o.base,sourceBefore,sourceAfter,sourceChanged,description:'Actual page crops selected by measured collected fractions; shares come from the prepared mass ledger, not a claim of measured pixel occupancy.',
    screenshots:frames.length,pieces,sheets,issues,arrival:{completed:arrival.completed,minimum:Math.min(...arrival.fractions)},frames,problems};
  fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify({screenshots:frames.length,pieces:pieces.length,samples:pieces.reduce((n,p)=>n+p.samples.length,0),sheets,
    maximumPhaseDistance:Math.max(...pieces.flatMap(p=>p.samples.map(s=>s.difference))),arrival:report.arrival,issues,problems},null,2));
  if(sourceChanged||arrival.completed!==32||issues.some(x=>x.kind==='WebGL error'||x.kind==='piece center outside viewport')||problems.consoleErrors.length||problems.exceptions.length)process.exitCode=1;
}finally{await browser.close();}
process.exit(process.exitCode??0);
