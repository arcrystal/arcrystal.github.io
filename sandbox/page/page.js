import { createPress } from '/static/site/scene/sandbox.js';
import { diagram, disc } from '/static/site/scene/sandbox-map.js';
import { clamp } from '/static/site/lib/util.js';

// A shadow-to-paper ramp and a separate spot color for the train, lamps
// and new subway line. The original (Harbor) keeps the artist's inks.
const palettes = [
  ['Harbor', '#061923','#185160','#247973','#82bbaa','#fff0cb','#e54828'],
  ['After dark', '#100d2b','#3b235c','#765091','#ef93a7','#ffe6c5','#ff5c30'],
  ['Pine', '#142825','#355343','#809956','#c6ce75','#fff4c9','#c64521'],
  ['Blueprint', '#061439','#133579','#205eb9','#5bc6e6','#effff7','#ffae28'],
  ['Brick', '#311621','#7a2630','#cd4e33','#f69a4c','#ffe8ae','#216b63'],
];
const options = {
  palette:palettes.map(p => p[0]),
  style:['Poster', 'Halftone', 'Pixel'],
  background:['Original', 'Rays', 'Grid'],
};

// Precompute the two ink separations once per palette. An ochre highlight
// should still read differently from blue water of the same brightness.
function inkTable([,shadow,deep,mid,light,paper,spot]) {
  const table = new Uint8ClampedArray(32*256*3);
  const rgb = hex => [1,3,5].map(i => parseInt(hex.slice(i,i+2),16));
  const cool = [shadow,deep,mid,light,paper].map(rgb);
  const warm = [shadow,deep,spot,light,paper].map(rgb);
  for (let y=0;y<256;y++) {
    const i = y >> 6, u = (y & 63)/64;
    for (let c=0;c<3;c++) {
      const a = cool[i][c]*(1-u) + cool[i+1][c]*u;
      const b = warm[i][c]*(1-u) + warm[i+1][c]*u;
      for(let k=0;k<32;k++) table[3*(k*256+y)+c] = a+(b-a)*k/31;
    }
  }
  return table;
}
const inks = palettes.map(inkTable);

function separate(g, w, h, palette, dots) {
  if (!palette && !dots) return;
  const print=g.getImageData(0,0,w,h), data=print.data, ink=inks[palette];
  // The screen is diagonal. The dot radius follows the local tone.
  const pitch=Math.max(4, Math.round(w/116));
  const screen=Array.from({length:pitch}, (_,i) => Math.cos(2*Math.PI*i/pitch));
  for(let y=0,j=0;y<h;y++) for(let x=0;x<w;x++,j+=4) {
    const r=data[j], green=data[j+1], b=data[j+2];
    const l=(54*r+183*green+19*b)>>8;
    if (palette) {
      const spot=Math.min(31, Math.max(0,(r-green)>>1));
      const k=3*(spot*256+l);
      data[j]=ink[k]; data[j+1]=ink[k+1]; data[j+2]=ink[k+2];
    }
    if (dots) {
      const delta=screen[x%pitch]*screen[y%pitch]*.43 + (l/255-.5)*.54;
      const gain=delta<0 ? .71:1.22;
      data[j]*=gain; data[j+1]*=gain; data[j+2]*=gain;
    }
  }
  g.putImageData(print,0,0);
}

// Register the new backdrop at the mouth of the cavern or at the sun.
// The near structures keep their ink as the pattern recedes behind them.
function backdrop(g, kind, pattern, w,h) {
  const dark=kind==='cave', map=kind==='line';
  const x=w/2+(kind==='city'?h/30:0), y=h*(dark ? .06 : map ? .5 : .245);
  const wash=g.createLinearGradient(0,0,0,h);
  const color=dark?'#88fcdc':'#e6692b';
  wash.addColorStop(0,color);
  if (!map) {
    wash.addColorStop(.22,color);
    wash.addColorStop(.47,color+'00');
  }
  g.save();
  if(!map) g.globalCompositeOperation=dark?'overlay':'multiply';
  g.globalAlpha=pattern===1 ? (dark ? .62 : .38) : .84;
  g.fillStyle=wash;
  g.strokeStyle=wash;
  if (pattern===1) {
    const r=Math.hypot(w,h);
    for(let i=0;i<40;i+=2) {
      g.beginPath();
      g.moveTo(x,y);
      g.arc(x,y,r,i*Math.PI/20,(i+1)*Math.PI/20);
      g.fill();
    }
  } else {
    const gap=w/28;
    g.beginPath();
    for(let u=x%gap;u<w;u+=gap) {g.moveTo(u,0); g.lineTo(u,h);}
    for(let v=y%gap;v<h;v+=gap) {g.moveTo(0,v); g.lineTo(w,v);}
    g.lineWidth=gap/18;
    g.stroke();
  }
  g.restore();
}

const defaults=()=>[[.1,.78],[.33,.78],[.5,.47],[.7,.47],[.87,.17]];
const maxStops=16;
function drawLine(g,w,h,stops,t) {
  g.save();
  const width=Math.max(w/56,h/36);
  g.lineJoin=g.lineCap='round';
  const n=t*(stops.length-1);
  g.beginPath();
  let x=stops[0][0]*w, y=stops[0][1]*h;
  g.moveTo(x,y);
  for(let i=1;i<=Math.ceil(n);i++) {
    const f=Math.min(1,n-i+1);
    x+=(stops[i][0]*w-x)*f; y+=(stops[i][1]*h-y)*f;
    g.lineTo(x,y);
  }
  for (const [weight,color] of [[1.65,'#fff0cb'],[1.28,'#10343c'],[1,'#e54828']]) {
    g.strokeStyle=color;
    g.lineWidth=weight*width;
    g.stroke();
  }
  for (let i=0;i<=n;i++) {
    const [u,v]=stops[i];
    disc(g,u*w,v*h,width,'#10343c');
    disc(g,u*w,v*h,width*.7,'#fff0cb');
  }
  disc(g,x,y,width*1.16,'#10343c');
  disc(g,x,y,width*.85,'#fff0cb');
  disc(g,x,y,width*.49,'#e54828');
  g.restore();
}

// All three tools work on the same plate. Paint operations stay on a small
// source during playback, then strike the full proof when motion stops.
function createDesk(press) {
  const plate=document.createElement('canvas');
  const g=plate.getContext('2d',{willReadFrequently:true});
  function paint(canvas,kind,t,state,stops,moving) {
    const {palette,style,background}=state;
    const {width,height}=canvas;
    const scale=style===2 ? 180/width : Math.min(1, Math.sqrt((moving?350000:2100000)/(width*height)));
    const d=Math.min(devicePixelRatio||1,2);
    if(kind==='line') {
      const w=Math.round(width*scale), h=Math.round(height*scale);
      if (plate.width!==w || plate.height!==h) {plate.width=w; plate.height=h;}
      if(!background) {
        g.save();
        g.translate(w*.6,h*.48);
        const k=Math.max(w/4100,Math.min(w/1980,h/1175));
        g.scale(k,k);
        diagram(g);
        g.restore();
      } else {
        g.fillStyle='#fff0cb'; g.fillRect(0,0,w,h);
      }
    } else {
      press.draw(plate,kind,t,width*scale/d,height*scale/d);
      g.resetTransform();
    }
    const {width:w,height:h}=plate;
    if (background) backdrop(g,kind,background,w,h);
    if (kind==='line') drawLine(g,w,h,stops,t);
    separate(g,w,h,palette,style===1);
    const ctx=canvas.getContext('2d');
    ctx.imageSmoothingEnabled=style!==2;
    ctx.drawImage(plate,0,0,width,height);
  }
  return paint;
}

function addOptions(page,kind) {
  const controls=document.getElementById('sb-tools').content.cloneNode(true);
  for(const field of controls.querySelectorAll('[data-options]')) {
    const key=field.dataset.options;
    options[key].forEach((name,i)=>{
      const label=document.createElement('label'), input=document.createElement('input');
      input.type='radio'; input.name=kind+'-'+key; input.value=i; input.checked=i===0;
      const sample=document.createElement('span');
      if (key==='palette') {
        const [,dark,,mid,light,,spot]=palettes[i];
        sample.style.cssText='--dark:'+dark+';--mid:'+mid+';--light:'+light+';--spot:'+spot;
        input.setAttribute('aria-label',name);
        label.title=name;
      } else {
        sample.textContent=key==='background' && !i && kind==='line' ? 'Map':name;
      }
      label.append(input,sample);
      field.querySelector('div').append(label);
    });
  }
  controls.querySelector('.sb-inks').append(page.querySelector('.sb-note'));
  page.querySelector('figure').after(controls);
}

// The HTML handles lie on the station circles, but don't appear on export.
function editLine(host,stops,paint,scope) {
  const caption=host.nextElementSibling;
  const add=caption.querySelector('[data-add]'), remove=caption.querySelector('[data-remove]');
  let dragging;
  const limits=([x,y])=>[clamp(x,.05,.95),clamp(y,.08,.92)];
  function point(e) {
    const r=host.getBoundingClientRect();
    return limits([(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]);
  }
  function mark() {
    const nodes=[...host.querySelectorAll('.sb-stop')];
    for(let i=0;i<stops.length;i++) {
      const node=nodes[i] || document.createElement('button');
      node.type='button';
      node.className='sb-stop';
      node.dataset.stop=i;
      node.setAttribute('aria-label','Stop '+(i+1));
      node.style.left=stops[i][0]*100+'%';
      node.style.top=stops[i][1]*100+'%';
      if (!nodes[i]) host.append(node);
    }
    nodes.slice(stops.length).forEach(node=>node.remove());
    remove.disabled=stops.length<=2;
    add.disabled=stops.length>=maxStops;
  }
  function change() {mark(); paint();}
  function append(p) {
    if(add.disabled) return;
    stops.push(p); change();
    host.lastElementChild.focus({preventScroll:true});
  }
  scope.on(add,'click',()=>{
    const [x,y]=stops.at(-1);
    append([x>.75 ? x-.23:x+.19,y>.55?y-.25:y+.25]);
  });
  scope.on(remove,'click',()=>{stops.pop(); change();});
  scope.on(host,'click',e=>{
    if(!e.target.closest('button')) append(point(e));
  });
  scope.on(host,'pointerdown',e=>{
    if(!e.target.matches('button') || e.button!==0) return;
    e.target.setPointerCapture(e.pointerId);
    dragging=e.pointerId;
  });
  scope.on(host,'lostpointercapture',()=>{dragging=null;});
  scope.on(host,'pointermove',e=>{
    if(dragging!==e.pointerId || !e.target.matches('button')) return;
    stops[e.target.dataset.stop]=point(e); change();
  });
  scope.on(host,'keydown',e=>{
    const i=+e.target.dataset.stop;
    if (!stops[i]) return;
    const [x,y]=stops[i];
    const delta=e.shiftKey ? .05 : .01;
    if (e.key==='Delete'||e.key==='Backspace') {
      e.preventDefault();
      if(remove.disabled) return;
      stops.splice(i,1); change();
      if(!e.target.isConnected) host.lastElementChild.focus({preventScroll:true});
      return;
    }
    const next={ArrowRight:[x+delta,y],ArrowLeft:[x-delta,y],ArrowUp:[x,y-delta],ArrowDown:[x,y+delta]};
    if (!next[e.key]) return;
    e.preventDefault();
    stops[i]=limits(next[e.key]); change();
  });
  mark();
  return mark;
}

export function mount(main,{scope,motion,announce}) {
  if (!document.createElement('canvas').getContext('2d')) return;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const press=createPress(), paint=createDesk(press);
  const prints=new Map();
  const ro=new ResizeObserver(entries=>{
    for (const {target,contentRect} of entries) prints.get(target).resize(contentRect);
  });
  for (const host of main.querySelectorAll('[data-print]')) {
    const page=host.closest('[data-tab-panel]'), kind=host.dataset.print;
    const canvas=document.createElement('canvas');
    canvas.setAttribute('aria-hidden','true');
    host.append(canvas);
    addOptions(page,kind);
    const paletteName=page.querySelector('[data-palette-name]');
    const action=page.querySelector('[data-action]'), slider=page.querySelector('[type=range]');
    const state={palette:0,style:0,background:0};
    const stops=kind==='line'?defaults():null;
    let raf=0, t=1;
    function draw() {
      if (!page.hidden) paint(canvas,kind,t,state,stops,!!raf);
    }
    function stop() {
      cancelAnimationFrame(raf); raf=0;
      action.removeAttribute('aria-disabled');
      t=slider ? +slider.value/100:1;
      draw();
    }
    const mark=stops ? editLine(host,stops,stop,scope):null;
    function choose() {
      for(const key of Object.keys(state)) {
        page.querySelector('input[name="'+kind+'-'+key+'"][value="'+state[key]+'"]').checked=true;
      }
      paletteName.textContent=palettes[state.palette][0];
    }
    choose();
    scope.on(page.querySelector('.sb-inks'),'change',e=>{
      const key=e.target.closest('fieldset').dataset.options;
      state[key]=+e.target.value;
      paletteName.textContent=palettes[state.palette][0];
      draw();
    });
    scope.on(page.querySelector('[data-shuffle]'),'click',()=>{
      for(const key of Object.keys(state)) {
        const count=options[key].length;
        state[key]=(state[key]+1+Math.floor(Math.random()*(count-1)))%count;
      }
      choose(); draw();
      announce(Object.keys(state).map(k=>options[k][state[k]]).join(', '));
    });
    scope.on(page.querySelector('[data-reset]'),'click',()=>{
      for(const key of Object.keys(state)) state[key]=0;
      if(slider) slider.value=100;
      if(stops) {stops.splice(0,stops.length,...defaults()); mark();}
      choose(); stop();
      announce('Original print restored');
    });
    scope.on(page.querySelector('[data-save]'),'click',()=>{
      // Keep phone exports crisp without allocating this size for touch input.
      const proof=document.createElement('canvas');
      const scale=Math.sqrt(2100000/(canvas.width*canvas.height));
      proof.width=Math.round(canvas.width*scale);
      proof.height=Math.round(canvas.height*scale);
      paint(proof,kind,t,state,stops,false);
      const name=palettes[state.palette][0].toLowerCase().replace(' ','-');
      proof.toBlob(blob=>{
        if(scope.disposed) return;
        if(!blob) {announce('The print could not be saved.'); return;}
        const a=document.createElement('a');
        a.href=URL.createObjectURL(blob);
        a.download=page.dataset.tabPanel+'-'+name+'.png';
        a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),15000);
      });
    });
    if(slider) scope.on(slider,'input',stop);
    scope.on(action,'click',()=>{
      if(raf || reduced.matches || motion.paused) return;
      action.setAttribute('aria-disabled','true');
      const start=performance.now();
      function tick(now) {
        t=Math.max(0,now-start)/(kind==='line'?2100:kind==='city'?3900:4200);
        if (slider) slider.value=Math.round(100*t);
        if(t>=1 || page.hidden) {stop(); return;}
        draw();
        raf=requestAnimationFrame(tick);
      }
      raf=requestAnimationFrame(tick);
    });
    prints.set(host,{
      resize({width,height}) {
        if(!width || !height) {if(raf) stop(); return;}
        const d=Math.min(devicePixelRatio||1,2,Math.sqrt(2100000/(width*height)));
        canvas.width=Math.round(width*d); canvas.height=Math.round(height*d);
        draw();
      },
      setMotion() {
        action.hidden=reduced.matches || motion.paused;
        if (raf) stop();
      },
      release() {cancelAnimationFrame(raf); canvas.width=1;},
    });
    ro.observe(host);
  }
  function setMotion() {for(const print of prints.values()) print.setMotion();}
  scope.on(reduced,'change',setMotion);
  setMotion();
  scope.add(()=>{
    ro.disconnect();
    for(const print of prints.values()) print.release();
    press.release();
  });
  return {setMotion};
}
