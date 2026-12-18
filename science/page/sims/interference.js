// The two slits carry opposite phases at a point x on the screen. Project
// their Jones vectors onto each output of a lossless polarization analyzer
// before squaring. The detector retains both channels, including their sum.
import { opticsStage, polygon, line, glow, mono, ease } from './optics-stage.js';

export function intensity(x, marked, angle=0) {
  const a = Math.PI*.84*x;
  const envelope = a===0 ? 1 : Math.sin(a)/a;
  const phase = Math.PI*5.5*x;
  const re = Math.cos(phase)*envelope*.5, im = Math.sin(phase)*envelope*.5;
  const c=Math.cos(angle), s=Math.sin(angle);
  function project(left,right) {
    const real=(left+right)*re, imaginary=(left-right)*im;
    return real*real + imaginary*imaginary;
  }
  return [project(c,marked?s:c),project(-s,marked?c:-s)];
}

// Store coordinates in detector space. Sorting only changes where a plate is
// displayed. A detection never moves to a different x or changes its output.
export function exposure(marked, diagonal, limit=24000, random=Math.random) {
  const x = new Float32Array(limit), y = new Float32Array(limit);
  const output = new Uint8Array(limit);
  const angle = diagonal ? Math.PI/4 : 0;
  let count=0;
  function expose(to) {
    while(count<Math.min(limit,to)) {
      const u=random()*2-1;
      const [plus,minus]=intensity(u,marked,angle);
      const test=random()*(marked?.5:1);
      if(test>=plus+minus)continue;
      x[count]=.5+.5*u;
      y[count]=.12*random()+.18*random()+.70*random();
      output[count]=+(test>=plus);
      count++;
    }
  }
  return {x,y,output,expose,get count(){ return count; }};
}

function layer(w,h,dpi) {
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(w*dpi));
  canvas.height=Math.max(1,Math.round(h*dpi));
  const ctx=canvas.getContext('2d');
  ctx.scale(dpi,dpi);
  return ctx;
}

// A cross-section of the bench. The cones are illumination of the optics,
// independent of the randomly sampled arrivals on the detector.
function bench(ctx,w,h,marked) {
  const cx=w/2, y=h*.422, small=w<510;
  const gap=Math.max(20,w*.049), size=Math.min(w/620,1.5);
  const gold='#ffe1a7', violet='#c5aaff', silver='#e4e0ff';
  const top=h*.106, slit=h*.229;
  const back=ctx.createLinearGradient(0,0,0,h);
  back.addColorStop(0,'#04080f');back.addColorStop(.5,'#0b0a1b');back.addColorStop(1,'#04080f');
  ctx.fillStyle=back;ctx.fillRect(0,0,w,h);
  glow(ctx,cx,slit,w*.49,y*1.17,'#403170',.38);
  // Slim gold source with a machined silver collar.
  const material=ctx.createLinearGradient(cx-14,0,cx+14,0);
  ['#0c0f1e','#717085','#eceeff','#454560','#17172d','#9792ab','#101022'].forEach((s,i)=>material.addColorStop(i/6,s));
  ctx.fillStyle=material;
  ctx.fillRect(cx-14,top*.19,28,top*.55);
  ctx.fillRect(cx-10,top*.79,20,top*.14);
  for(let i=1;i<6;i++) line(ctx,cx-14,top*.2+i*top*.074,cx+14,top*.2+i*top*.074,'#100c20ce',1);
  ctx.globalCompositeOperation='lighter';
  const cone=ctx.createLinearGradient(0,top,0,slit);
  cone.addColorStop(0,'#ffda98c8'); cone.addColorStop(.3,'#ffdb9056'); cone.addColorStop(1,'#ffbc6419');
  polygon(ctx,[[cx-2,top],[cx+2,top],[cx+1.28*gap,slit],[cx-1.28*gap,slit]],cone);
  glow(ctx,cx,top,42,19,'#ffbb59',.44);
  glow(ctx,cx,top,29,2.4,gold);
  glow(ctx,cx,top,5,6,'#fff9cd');
  for (const side of [-1,1]) {
    const sx=cx+side*gap;
    const color=marked && side>0 ? gold : violet;
    line(ctx,cx,top,sx,slit,'#ffe8bb88',.85);
    const bank=ctx.createLinearGradient(0,slit,0,y);
    bank.addColorStop(0,color+'aa');bank.addColorStop(.26,color+'29');bank.addColorStop(1,color+'03');
    polygon(ctx,[[sx-1.6,slit],[sx+1.6,slit],[w*.944,y],[w*.056,y]],bank);
    for(let i=1;i<52;i++) {
      const t=i/52;
      line(ctx,sx,slit,w*(.056+.888*t),y,color+(i%6?'09':'1b'),i%6?.7:1.1);
    }
    // Light suspended in the glass, away from the dark photographic plate.
    for(let i=0;i<130;i++) {
      const t=((i*317)%139)/139;
      const x=sx+t*((.056+.888*((i*29)%113)/113)*w-sx);
      ctx.fillStyle=color+'3c';ctx.fillRect(x,slit+t*(y-slit),1,1);
    }
    glow(ctx,sx,slit,56*size+12,9,color,.5);
  }
  ctx.globalCompositeOperation='source-over';
  const steel=ctx.createLinearGradient(0,slit-4,0,slit+6);
  ['#373844','#dadbe8','#37384f','#121321','#201f34'].forEach((s,i)=>steel.addColorStop(i/4,s));
  ctx.fillStyle=steel;
  const edge=Math.min(.34*w,2.1*gap+65), hole=2.6;
  for(const [a,b] of [[cx-edge,cx-gap-hole],[cx-gap+hole,cx+gap-hole],[cx+gap+hole,cx+edge]])ctx.fillRect(a,slit-4,b-a,10);
  for(const side of [-1,1]) {
    const sx=cx+side*gap;
    const color=marked && side>0?gold:violet;
    ctx.globalCompositeOperation='lighter';
    glow(ctx,sx,slit,24,15,color,.85);
    glow(ctx,sx,slit,3,18,'#fffffc');
    glow(ctx,sx,slit,45,1.7,color,.75);
    ctx.globalCompositeOperation='source-over';
    if(marked) {
      ctx.beginPath();ctx.arc(sx,slit,10,0,Math.PI*2);
      ctx.fillStyle='#101321';ctx.fill();ctx.strokeStyle=color;ctx.lineWidth=1.2;ctx.stroke();
      const dx=side>0?0:6,dy=side>0?6:0;
      line(ctx,sx-dx,slit-dy,sx+dx,slit+dy,color,2);
    }
  }
  ctx.font=mono(small?10:12);
  ctx.fillStyle='#d5d1e7';ctx.textBaseline='middle';
  function label(text,yy,dir,gap) {
    const x=cx+dir*gap, end=dir<0?w*.045:w*.955;
    ctx.textAlign=dir<0?'left':'right';
    const to=end-dir*(ctx.measureText(text).width+9);
    if(dir*(to-x)>5)line(ctx,x,yy,to,yy,'#75748d',.7);
    ctx.fillText(text,end,yy);
  }
  label('Source',top,-1,28);
  label(marked?'H / V':'Slits',slit,1,edge+6);
}

// The instrument moves before the exposure starts. Its two orthogonal
// output axes stay visible, including while the channels are combined.
function analyzer(ctx,w,h,rotation) {
  const cx=w*.5,plate=h*.337,span=Math.min(w*.29,260);
  const angle=ease(rotation)*Math.PI/4, dx=Math.tan(angle)*5;
  ctx.fillStyle='#18122edb';ctx.fillRect(cx-span,plate-6,2*span,12);
  for(let x=cx-span+6;x<cx+span-5;x+=8)line(ctx,x-dx,plate+5,x+dx,plate-5,'#d2c5fe84',1);
  line(ctx,cx-span,plate-6,cx+span,plate-6,'#a8abd0');
  line(ctx,cx-span,plate+6,cx+span,plate+6,'#756793');
  ctx.save();ctx.translate(cx,plate);ctx.rotate(-angle);
  const R=Math.max(11,Math.min(16,h*.034));
  ctx.beginPath();ctx.arc(0,0,R,0,2*Math.PI);
  ctx.fillStyle='#101321';ctx.fill();ctx.strokeStyle='#e8e5f4';ctx.lineWidth=1.1;ctx.stroke();
  line(ctx,4-R,0,R-4,0,'#ffe4a5',1.75);
  line(ctx,0,4-R,0,R-4,'#c5aaff',1.75);
  ctx.restore();
  const text=rotation===1?'±45°':Math.round(angle*180/Math.PI)+'°';
  ctx.font=mono(w<510?10:12);ctx.fillStyle='#d5d1e7';
  ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(text,w*.045,plate);
  line(ctx,w*.045+ctx.measureText(text).width+8,plate,cx-span-6,plate,'#75748d',.7);
}

function grain(color) {
  const ctx=layer(32,32,1);
  glow(ctx,16,16,16,16,color,.42);
  glow(ctx,16,16,5.1,5.1,color);
  ctx.fillStyle='#fffcec';ctx.beginPath();ctx.arc(16,16,1.65,0,2*Math.PI);ctx.fill();
  return ctx.canvas;
}

const MAX=24000;
export function mount(el,options={}) {
  const find=s=>el.querySelector('[data-'+s+']');
  const mark=find('mark-paths'), basis=find('analyzer'), sort=find('separate');
  const play=find('exposure'), status=find('optics-status'), hits=find('hits');
  let marked=false, diagonal=false, separate=false;
  let clock=0, split=0, rotation=0, recording=true, record, image, printed=0;
  const colors=['#b69aff','#ffe4a5','#ac90ff'];
  const dust=colors.map(grain);
  const stage=opticsStage(el,options,draw,freeze);
  status.setAttribute('role','status');
  function controls() {
    mark.setAttribute('aria-pressed',String(marked));
    basis.setAttribute('aria-pressed',String(diagonal));
    basis.disabled=!marked;
    sort.disabled=!diagonal || !record.count;
    sort.setAttribute('aria-pressed',String(separate));
    sort.textContent=separate?'Recombine':'Separate';
    play.textContent=record.count===MAX?'New exposure':stage.frozen?'Finish exposure':recording?'Pause':'Resume';
    status.textContent=!marked?'Both paths carry the same polarization.':!diagonal?
      'The two slits now have perpendicular polarizations.':separate?
      'A bright band in one group fills a dark band in the other.':
      'The detector records both diagonal outcomes together.';
    stage.wake();
  }
  function freeze(frozen) {
    if(frozen) {
      recording=false;
      split=+separate;
      rotation=+diagonal;
    }
    controls();
  }
  function begin() {
    image=null;
    split=0;separate=false;clock=0;
    record=exposure(marked,diagonal);
    recording=!stage.frozen;
    if(stage.frozen || !marked)rotation=+diagonal;
    if(rotation===+diagonal)record.expose(recording?18:MAX);
    controls();
  }
  stage.on(mark,'click',()=>{marked=!marked;diagonal=false;begin();});
  stage.on(basis,'click',()=>{diagonal=!diagonal;begin();});
  stage.on(sort,'click',()=>{
    separate=!separate;
    recording=false;
    if(stage.frozen)split=+separate;
    controls();
  });
  stage.on(play,'click',()=>{
    if(record.count===MAX)begin();
    else if(stage.frozen){record.expose(MAX);controls();}
    else {recording=!recording;controls();}
  });
  stage.on(find('reset'),'click',()=>{marked=diagonal=false;begin();});
  function draw(ctx,w,h,dt,dpi) {
    const margin=w<450?12:22;
    const W=w-margin*2,H=h*.492,top=h*.422;
    if(!image || image.size!==w+','+h+','+dpi) {
      const backdrop=layer(w,h,dpi);
      bench(backdrop,w,h,marked);
      image={size:w+','+h+','+dpi,bench:backdrop.canvas,plates:Array.from({length:diagonal?3:1},()=>layer(W,H,dpi))};
      for(const plate of image.plates)plate.globalCompositeOperation='lighter';
      printed=0;
    }
    if(recording) {
      rotation=Math.max(0,Math.min(1,rotation+(diagonal?1:-1)*dt*2.6));
      if(rotation===+diagonal)clock+=dt;
      if(rotation===+diagonal) {
        record.expose(Math.floor(18+clock*55+clock*clock*370));
        if(diagonal && sort.disabled)sort.disabled=false;
      }
      if(record.count===MAX){recording=false;controls();}
    }
    const size=Math.max(5.4,Math.sqrt(W*H/(1120*300))*7.4);
    const baseGain=Math.min(.7,.035+W/1850);
    for(;printed<record.count;printed++) {
      const x=record.x[printed]*W,y=record.y[printed]*H;
      // A short exposure needs more gain per dot. Roll off gently as
      // density grows, before neighboring detections saturate the image.
      const gain=baseGain+(1-baseGain)*Math.exp(-printed/2200);
      const d=size*(.8+.42*((printed*479)%89)/89);
      const plate=(k,intensity)=>{
        const c=image.plates[k];
        c.globalAlpha=Math.min(1,intensity);c.drawImage(dust[k],x-d/2,y-d/2,d,d);
      };
      plate(0,gain);
      if(diagonal)plate(1+record.output[printed],gain*1.35);
    }
    ctx.drawImage(image.bench,0,0,w,h);
    if(marked)analyzer(ctx,w,h,rotation);
    split=Math.max(0,Math.min(1,split+(separate?1:-1)*dt*2.2));
    const s=ease(split);
    ctx.fillStyle='#070611';ctx.fillRect(margin,top,W,H);
    const band=(H-10)/2;
    if(s<1) {
      ctx.globalAlpha=1-s;
      ctx.drawImage(image.plates[0].canvas,margin,top,W,H);
    }
    if(s>0) {
      ctx.globalAlpha=s;ctx.globalCompositeOperation='lighter';
      for(let k=0;k<2;k++)ctx.drawImage(image.plates[k+1].canvas,margin,top+s*k*(band+10),W,H-s*(H-band));
      ctx.globalCompositeOperation='source-over';
      ctx.fillStyle='#04080f';ctx.fillRect(margin,top+H/2-s*5,W,s*10);
      ctx.font=mono(w<430?11:13);ctx.textAlign='left';ctx.textBaseline='middle';
      for(let k=0;k<2;k++) {
        ctx.fillStyle=colors[1+k];
        ctx.fillText(k?'−45°':'+45°',margin+9,top+band/2+k*(band+10));
      }
    }
    ctx.globalAlpha=1;
    ctx.strokeStyle='#9991b770';ctx.lineWidth=.8;ctx.strokeRect(margin,top,W,H);
    for(const j of [-1,1]) {
      const x=margin+(j>0?W:0);
      for(const k of [-1,1]) {
        const y=top+(k>0?H:0);
        line(ctx,x-j*12,y,x,y,'#edeaff',1.3);
        line(ctx,x,y,x,y-k*12,'#edeaff',1.3);
      }
    }
    if(recording && record.count) {
      ctx.globalCompositeOperation='lighter';
      // Let a handful of arrivals cool over a quarter second. Their
      // coordinates refer to actual events even at high exposure rates.
      for(let tick=Math.floor(clock*42);tick>=0 && tick>clock*42-11;tick--) {
        const t=tick/42;
        const i=Math.min(record.count-1,Math.floor(17+t*55+t*t*370));
        const x=record.x[i]*W+margin,y=record.y[i]*(H-s*(H-band))+s*record.output[i]*(band+10)+top;
        const a=(1-(clock*42-tick)/11)**2;
        glow(ctx,x,y,11,11,'#ffddad',.62*a);glow(ctx,x,y,3,3,'#fffdeb',a);
      }
      ctx.globalCompositeOperation='source-over';
    }
    ctx.font=mono(w<440?10:12);ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle='#bcb6d3';ctx.fillText('Photographic detector',w/2,h*.963);
    const text=record.count.toLocaleString('en-US')+' detections';
    if(hits.textContent!==text)hits.textContent=text;
    if(!el.hasAttribute('data-ready'))el.setAttribute('data-ready','');
    return recording || split!==+separate;
  }
  begin();
  return {destroy(){stage.destroy();image=null;}};
}
