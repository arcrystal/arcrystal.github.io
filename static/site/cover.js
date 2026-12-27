// Measure the source plot and the destination paper in the page layer.
import {smoothstep} from './lerp.js';
import {measureEtching} from './etch.js';
import {ink,plots} from './scene/plot-palette.js';
import {cuePhase,openingPose,openingProgress,openingScreens,openingScrollFollower,openingStartup,release,windowStart as lift,windowEnd} from './scene/opening-plan.js';

const pinAt=cuePhase(14.22), tileOnly=cuePhase(lift*14), seated=.169;
const step=(a,b,p)=>smoothstep((p-a)/(b-a));

export function sectionCaption(band, name) {
  const cap = document.createElement('p');
  cap.className = 'seam-cap';
  cap.textContent = name || band.querySelector('.band-title a')?.textContent.trim()
    || band.getAttribute('aria-label') || band.dataset.band;
  return cap;
}

export function createCover(hero, about, header, scope) {
  const inner = about.querySelector('.band-inner');
  const info = about.querySelector('.band-info');
  const head = about.querySelector('.band-head');
  const sketch = about.querySelector('.ab-sketch');
  let box,copy,exposure;
  // Read real text runs once per layout, including wrapped lines and
  // changes in font size. The rays and clip share a single x coordinate.
  function measureLanding(sy){
    const offset=sy-top-shift;
    if(sketch){
      const r=sketch.getBoundingClientRect();
      box=[r.left,r.top+offset,r.width,r.height];
    }
    if(!head)return;
    const r=head.getBoundingClientRect();
    copy={left:r.left,width:r.width,top:r.top+offset,bottom:r.bottom+offset,etch:measureEtching(head)};
  }
  function landing(pose,y,h){
    const k=pose.dock;
    if(!k&&!pose.rays)return {};
    const [x,b,w,a]=box||[.48*width,.2*h,.47*width,.282*width];
    const dy=y+pose.shift;
    const top=(b+dy)*pose.lower;
    const result={box:[x*k,top,width+(w-width)*k,Math.max(1,h+(b+dy+a-h)*k-top)]};
    if(copy&&pose.rays){
      const cut=copy.width*pose.write;
      result.beam=[copy.left+cut,copy.top+dy,copy.bottom+dy,pose.rays];
      // Keep endpoints local. A zero denotes a line which has finished.
      result.lines=copy.etch.sampleRays(cut,new Float32Array(16));
    }
    return result;
  }
  // GL leaves the band itself transparent. Ask CSS to resolve its paper
  // token on an unpainted pseudo-element, including light-dark() and
  // inherited theme changes. Sample only at layout or appearance changes.
  let paper;
  function samplePaper() {
    const base=getComputedStyle(about).backgroundColor;
    const color=base==='rgba(0, 0, 0, 0)' ? getComputedStyle(about,'::after').backgroundColor : base;
    const rgb=color.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if(rgb) paper=rgb.slice(1).map(v=>+v/255);
    else {
      // Let the browser convert wide-gamut CSS colours to the GL sRGB target.
      const swatch=document.createElement('canvas');
      swatch.width=swatch.height=1;
      const ctx=swatch.getContext('2d');
      ctx.fillStyle=color;
      ctx.fillRect(0,0,1,1);
      paper=Array.from(ctx.getImageData(0,0,1,1).data.slice(0,3),v=>v/255);
    }
    entry=null;
    previous=null;
  }
  scope.on(document,'themechange',samplePaper);
  const plateDom=hero.querySelector('.fit-cover');
  const captions=hero.querySelectorAll('.hero-inner,.plot-label');
  const drawings=hero.querySelectorAll('.ph > svg.plot');
  let canvas, aperture;
  function resetWindow(){
    canvas?.classList.remove('plot-window','in-flight');
    canvas?.style.removeProperty('--fit-clip');
  }
  scope.add(resetWindow);
  const firstField=hero.querySelector('.plot-field');
  const ns='http://www.w3.org/2000/svg';
  const guides=document.createElementNS(ns,'svg');
  guides.classList.add('fit-guides');
  guides.setAttribute('aria-hidden','true');
  function element(type,attrs){
    const node=document.createElementNS(ns,type);
    for(const [name,value] of Object.entries(attrs))node.setAttribute(name,value);
    guides.append(node);
    return node;
  }
  const threads=Object.values(plots).slice(1).map(colors=>element('path',{
    fill:'none',stroke:colors[1],'stroke-width':2.5,'stroke-linecap':'round',
  }));
  const rim=element('rect',{fill:'none','stroke-width':1.15,stroke:ink.mint});
  const corners=Array.from({length:4},()=>element('rect',{fill:ink.line}));
  const glint=element('path',{fill:'none',stroke:ink.cyan,'stroke-width':1.5});
  const echo=element('rect',{fill:ink.mint,stroke:ink.cyan,'stroke-width':1});
  const traces=[...hero.querySelectorAll('.plot-trace')].slice(1);
  let samples;
  let origin,curves,drift=0;

  // The drawn traces peel up from the actual plot paths. Measure only at
  // layout time, including the nested viewBox of the elevation drawing.
  function measureTraces(sy) {
    // A font load or a new chapter can cause layout during the roll.
    // Only the transform changes. Sample the engraved paths once.
    samples??=traces.map(path=>{
      const length=path.getTotalLength();
      return Array.from({length:37},(_,j)=>path.getPointAtLength(j*length/36));
    });
    return traces.map((path,i)=>{
      const ctm=path.getScreenCTM();
      return samples[i].map(point=>{
        const pt=point.matrixTransform(ctm);
        return [pt.x,pt.y+sy-drift-excess];
      });
    });
  }
  // The loose ends straighten under tension before leaving the prints.
  // Feed them into the two edges of the frame in shallow hanging arcs.
  function seatTraces(p,X,Y,W,H,cell) {
    threads.forEach((el,i)=>{
      const inset=cell*(.65+.48*(i<2?i:i-2));
      const ty=i<2?Y+inset:Y+H-inset;
      const path=curves[i],start=path[0],end=path.at(-1);
      const pull=step(lift+.002*i,.115+.002*i,p);
      const d=curves[i].map(([a,b],j)=>{
        const u=j/36;
        const tx=X+inset+(W-2*inset)*u;
        const f=step(lift+.002*i+.013*u,.13+.002*i+.013*u,p);
        const slack=4*f*(1-f)*4*u*(1-u);
        const x=a+(start[0]+u*(end[0]-start[0])-a)*pull;
        const y=b+(start[1]+u*(end[1]-start[1])-b)*pull;
        const px=x+(tx-x)*f;
        const py=y+(ty-y)*f+slack*(i<2?-1:1)*H*.14;
        return (j?'L':'M')+px.toFixed(1)+' '+py.toFixed(1);
      }).join('');
      el.setAttribute('d',d);
      el.setAttribute('stroke-width',1.65*cell/9);
      el.setAttribute('opacity',(.4+.6*pull)*(1-step(.14,seated,p)));
    });
  }
  function setHandle(el,x,y,side) {
    el.setAttribute('x',x-side/2);
    el.setAttribute('y',y-side/2);
    el.setAttribute('width',side);
    el.setAttribute('height',side);
  }
  function select(sy,h,pose){
    const p=pose.glass, k=1-pose.cover;
    const [x,y,w,b]=origin;
    const X=x*(1-k),Y=(y-excess)*(1-k);
    const W=w+(width-w)*k,H=b+(h-b)*k;
    const open=p>0&&p<windowEnd;
    if(!previous || !!previous.glass!==!!p)
      canvas?.classList.toggle('in-flight',!!p);
    if(!previous || (previous.glass>0 && previous.glass<windowEnd)!==open)
      canvas?.classList.toggle('plot-window',open);
    // Keep the printed backing in the compositor during a flick back
    // from the bank. It leaves in normal flow under the incoming city.
    const next=Math.max(0,Math.min(sy-excess,top-excess-h));
    if(drift!==next){
      drift=next;
      plateDom.style.translate=drift?'0 '+drift+'px':'';
    }
    if(previous && !previous.glass && !p)return;
    if(previous && previous.glass>=windowEnd && p>=windowEnd)return;
    if(pose.exit!==previous?.exit)for(const label of captions)label.style.setProperty('--exit',pose.exit);
    // Let the engravings recede into the graph paper as their traces lift.
    // Keep each SVG stationary so its path and the moving guide still meet.
    if(pose.cover!==previous?.cover){
      const opacity=pose.cover===1 ? '' : pose.cover*pose.cover;
      for(const drawing of drawings)drawing.style.opacity=opacity;
    }
    // Clip the one composited WebGL layer. The printed reliefs stay intact
    // underneath it, even as the camera crosses the four handles.
    aperture=null;
    if(canvas?.classList.contains('opening-surface')){
      // WebKit can crop in the existing render pass. Keep the layer
      // attached through zero instead of rebuilding its CSS mask.
      if(!p)aperture=[0,0,0,0];
      else if(open)aperture=[X,Y,W,H];
    }else canvas?.style.setProperty('--fit-clip',!p ? 'inset(50%)' :
      'inset('+Y+'px '+(width-W-X)+'px '+(h-H-Y)+'px '+X+'px)');
    guides.style.display=open?'block':'none';
    if(!open)return;
    rim.setAttribute('x',X);rim.setAttribute('y',Y);
    rim.setAttribute('width',W);rim.setAttribute('height',H);
    // Each of the 20 small divisions in the printed field is one cell.
    // The ghost moves exactly one division before the frame can expand.
    const cell=w/20, side=cell*7/9;
    const slip=step(.004,.047,p), offset=cell*slip;
    const visible=1-step(.145,windowEnd,p);
    const alpha=step(.026,lift,p)*visible;
    rim.setAttribute('opacity',alpha);
    corners.forEach((el,i)=>{
      setHandle(el,X+(i%2)*W,Y+(i>>1)*H,side);
      el.setAttribute('opacity',alpha);
    });
    const x1=X+W+offset, y1=Y-offset;
    setHandle(echo,x1,y1,side);
    echo.setAttribute('opacity',slip*visible);
    glint.setAttribute('d','M'+(X+W)+' '+Y+'L'+x1+' '+y1);
    glint.setAttribute('opacity',slip*visible);
    if(p>lift && p<seated)seatTraces(p,X,Y,W,H,cell);
    else threads.forEach(el=>el.removeAttribute('d'));
  }
  let spacer, cap, width, top, excess, shift = 0, last, follow, touchLayout;
  let resetTravel = true;
  let previous, entry, lastY, lastH, headerInk, pressing = false;
  function enable(on) {
    if (on === !!spacer) return;
    about.classList.toggle('from-cover', on);
    hero.classList.toggle('has-plots', on);
    if (on) {
      // Prepare the concealed landing in the initial layout, before
      // the first scroll can trigger a repaint of the whole engraving.
      about.classList.add('in-flight');
      for(const [node,prop] of arrival)node.style.setProperty('--about-'+prop,0);
      canvas ??= document.querySelector('canvas.scene');
      spacer = document.createElement('div');
      spacer.dataset.opening = '';
      spacer.setAttribute('aria-hidden','true');
      cap = sectionCaption(about,hero.querySelector('.plot-title')?.textContent.trim());
      spacer.append(cap,guides);
      hero.after(spacer);
      if(sketch){
        const canvas=document.createElement('canvas');
        canvas.className='ab-sunrise';
        canvas.setAttribute('aria-hidden','true');
        canvas.width=0;
        sketch.after(canvas);
        exposure={canvas,ctx:canvas.getContext('2d'),offset:0};
      }
    } else {
      exposure?.canvas.remove();
      exposure=null;
      spacer.remove();
      spacer = cap = null;
      shift = 0;
      pressing = false;
      drift=0;
      resetWindow();
      plateDom.style.removeProperty('translate');
      for(const label of captions)label.style.removeProperty('--exit');
      for(const drawing of drawings)drawing.style.removeProperty('opacity');
      header?.removeAttribute('data-prism');
      header?.style.removeProperty('--prism-shade');
      header?.style.removeProperty('--prism-tone');
      inner?.style.removeProperty('translate');
      if (info) {
        info.style.removeProperty('translate');
        info.style.removeProperty('opacity');
      }
      head?.style.removeProperty('--burn-x');
      for (const [node,prop] of arrival) node.style.removeProperty('--about-'+prop);
      for (const prop of ['--grid-top','--grid-height']) about.style.removeProperty(prop);
      about.classList.remove('in-flight','pressing');
    }
    resetTravel = true;
    last = previous = entry = null;
  }
  function size(h, touch) {
    if (!spacer) return;
    if (!follow || touchLayout !== touch) {
      touchLayout = touch;
      follow = openingScrollFollower(touch);
    }

    // Unpin before measuring the grid in its natural layout on rotation.
    if (pressing) about.classList.remove('pressing');
    const px = Math.round((openingScreens(touch)-1) * h) + 'px';
    if (spacer.style.height !== px) spacer.style.height = px;
  }
  function measure(band, heroBox, vh, sy) {
    const r=firstField.getBoundingClientRect();
    origin=[r.left,r.top+sy-drift,r.width,r.height];
    width = hero.clientWidth;
    const overrun = heroBox.top + sy + Math.max(0,heroBox.height - vh);
    // A font or paint invalidation can remeasure the whole page mid-gesture.
    // Only discard the spring when the actual scroll range has changed.
    if (top !== band.top || excess !== overrun) resetTravel = true;
    top = band.top;
    excess = overrun;
    if (spacer) {
      curves=measureTraces(sy);
      samplePaper();
    }
    if (spacer && inner?.isConnected) {
      measureLanding(sy);
      const grid = inner.getBoundingClientRect();
      about.style.setProperty('--grid-top',grid.top + sy - top - shift + 'px');
      about.style.setProperty('--grid-height',grid.height + 'px');
      if (pressing) about.classList.add('pressing');
    }
    last = previous = entry = null;
  }
  function moveTrain(offset){
    if(exposure)exposure.offset=offset;
  }
  function pendingPrint(){
    return exposure && exposure.painted!==exposure.offset ? exposure : null;
  }
  const arrival=[];
  if(head)arrival.push([head,'write']);
  for(const el of about.querySelectorAll('.ab-trip,figcaption'))arrival.push([el,'controls']);
  const startup=openingStartup();
  function frame(sy, h, dt=0, carry=null, starting=false, riverReady=true) {
    if (!spacer) return null;
    const y = top - sy;
    const raw = openingProgress(y - (carry ?? 0), top, excess);
    // Let a wheel step finish even after scrollY stops changing. Playback
    // already has its own continuous clock, including fractional pixels.
    // The first gesture moves the printed plot, guides and labels on the
    // DOM even while WebKit is compiling. Keep the real tile underneath
    // until the GPU can draw the expanding window at the current scroll.
    const travel = follow(raw, !resetTravel && carry == null ? dt : 0);
    resetTravel = false;
    const p = starting && travel<1 ? Math.min(travel,tileOnly) : startup(travel,dt,riverReady);
    const print=p>=release ? pendingPrint() : null;
    if (previous && last === p && lastY === sy && lastH === h && !print)return entry;
    lastY = sy;
    lastH = h;
    if (p === 1 && last === 1) return null;
    const pose = openingPose(p,y,h,box && copy && box[1]>=copy.bottom-1);
    select(sy,h,pose);
    // Only pin a live page grid. Keep the next chapter in normal flow.
    const pin = p >= pinAt && p < release && !!inner?.isConnected;
    if (pin !== pressing) {
      pressing = pin;
      about.classList.toggle('pressing',pin);
    }
    const rise = p >= pinAt ? pose.shift + (pressing ? y : 0) : 0;
    if (!previous || last !== p || shift !== rise) {
      for (const [node,prop] of arrival) {
        if (previous?.[prop] === pose[prop]) continue;
        if (pose[prop]===1) node.style.removeProperty('--about-'+prop);
        else node.style.setProperty('--about-'+prop,pose[prop]);
      }
      if (copy && previous?.write!==pose.write) {
        if (pose.write>0&&pose.write<1) head.style.setProperty('--burn-x',copy.width*pose.write+'px');
        else head.style.removeProperty('--burn-x');
      }
      if (info && previous?.controls !== pose.controls) info.style.opacity=pose.controls;
      if (!previous || shift !== rise) {
        const translate = rise ? '0 '+rise+'px' : '';
        if (inner) inner.style.translate=translate;
        if (info) info.style.translate=translate;
      }
      if (!previous || (previous.phase < release) !== (p < release)) about.classList.toggle('in-flight',p < release);
      if (pose.caption && last !== p) cap.style.setProperty('--p',pose.glass);
      if (previous?.caption !== pose.caption) cap.style.setProperty('--caption-alpha',pose.caption);
      // The top edge is the last part of the sky to brighten.
      if (previous?.shade !== pose.shade) {
        if (pose.shade) header?.style.setProperty('--prism-shade',pose.shade);
        else header?.style.removeProperty('--prism-shade');
      }
      const ink = pose.night > .5 ? 'dark' : pose.shade ? 'dimming' : null;
      if (previous?.tone !== pose.tone) {
        if (pose.tone) header?.style.setProperty('--prism-tone',Math.round(100*pose.tone)+'%');
        else header?.style.removeProperty('--prism-tone');
      }
      if (!previous || headerInk !== ink) {
        if (ink) header?.setAttribute('data-prism',ink);
        else header?.removeAttribute('data-prism');
        headerInk = ink;
      }
      last = p;
      shift = rise;
      previous = pose;
    }
    entry = p >= 1 ? null : { p, phase:pose.phase, ...landing(pose,y,h), print, aperture, frame:[origin[0],origin[1]-Math.min(sy,excess),origin[2],origin[3]],
      paper };
    return entry;
  }
  // Move with Tab, but respect the router's preventScroll when it restores
  // focus on Back, or starts a smooth scroll from the brand.
  let tabbing = false;
  scope.on(document,'keydown',e => {
    if (e.key !== 'Tab') return;
    tabbing = true;
    setTimeout(() => { tabbing = false; },0);
  });
  scope.on(about, 'focusin', () => {
    if (tabbing && spacer && top - scrollY > 1) scrollTo({top,behavior:'instant'});
  });
  scope.on(hero,'focusin', event => {
    if (!tabbing || !spacer) return;
    // A narrow sheet extends below the fold. On Shift+Tab the last two
    // plots need the bottom of the sheet, while the buttons need its top.
    const tile=event.target.closest('.ph');
    const r=tile?.getBoundingClientRect();
    const center=r ? r.top+scrollY-drift+.5*(r.height-innerHeight) : 0;
    const y=Math.max(0,Math.min(excess,center));
    if (last>0 || (r && (r.bottom>innerHeight || r.top<0))) {
      scrollTo({top:y,behavior:'instant'});
    }
  });
  // Layout offsets are removed when measuring subsequent sections.
  function useSurface(next) {
    if (canvas === next) return;
    resetWindow();
    canvas = next;
    previous = entry = null;
  }
  return { enable, measure, size, frame, useSurface, moveTrain, pendingPrint, get enabled() { return !!spacer; },
    get shift() { return shift; } };
}
