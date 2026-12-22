// The printed frame, camera and illustrated bridge share measured corners.
// All layout reads are made on resize, including the natural mobile overrun.
import {step,lens,height as elevation} from './scene/fit-plan.js';
import {plots} from './scene/plot-palette.js';
import { openingPose, openingProgress, openingScreens } from './scene/opening-plan.js';

// Shared with the isolated art study. All motion is a function of scroll.
const pinAt = .748;
export function printSketch({head,info,plate,sketch,cars}, pose, previous, target, rise, width, height) {
  const [x,top,w,h] = target;
  const y = top + rise;
  const close = pose.phase < pinAt || !w ? 0 : 1 - pose.rail;
  const dx = close*(width*.5 - x - .5*w);
  const dy = close*(height*.539 - y - .6*h);
  const scale = close ? 1 + close*(Math.max(width/w,height/h)*1.06 - 1) : 1;
  // Update the two transforms on the moving layers themselves. Changing
  // inherited variables on the band every frame restyles every city path.
  if (close) sketch.transform = `translate(${dx}px,${dy}px) scale(${scale})`;
  else if (!previous || previous.phase >= pinAt && previous.rail < 1) sketch.transform = '';
  if (previous?.sketch !== pose.sketch) sketch.opacity = pose.sketch;
  for (const name of ['title','body']) {
    if (previous?.[name] !== pose[name]) head.setProperty('--about-'+name,pose[name]);
  }
  if(info && previous?.body!==pose.body) info.opacity = pose.body;
  // The lamp must stay inside the narrower crop during the pullback.
  if (previous?.train !== pose.train) {
    const distance=.226+.371*Math.min(1,width/height);
    cars.transform = `translateX(${(pose.train-1)*distance*100}%)`;
    // The frame and caption only move during the last third of the run.
    plate.setProperty('--about-train',pose.train>2/3 ? pose.train : 0);
  }
  return [x+dx-.5*w*(scale-1), y+dy-.6*h*(scale-1), w*scale, h*scale];
}

export function sectionCaption(band) {
  const cap = document.createElement('p');
  cap.className = 'seam-cap';
  cap.textContent = band.querySelector('.band-title a').textContent.trim();
  return cap;
}

export function createCover(hero, about, header, scope) {
  const inner = about.querySelector('.band-inner');
  const sketch = about.querySelector('.ab-sketch');
  const trip = about.querySelector('.ab-trip');
  const info = about.querySelector('.band-info');
  const drawing = {
    head:inner.querySelector('.band-head').style, info:info?.style,
    plate:about.querySelector('.ab-plate').style, sketch:sketch.style,
    cars:sketch.querySelector('.ab-cars').style,
  };
  const plateDom=hero.querySelector('.fit-cover');
  const captions=hero.querySelectorAll('.hero-inner,.plot-label');
  let canvas;
  function resetWindow(){
    canvas?.classList.remove('plot-window');
    canvas?.style.removeProperty('--fit-clip');
  }
  scope.add(resetWindow);
  const fields=[...hero.querySelectorAll('.plot-field')];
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
  const threads=Object.values(plots).slice(1).map((colors,i)=>element('path',{
    fill:'none',stroke:colors[1],'stroke-width':2.5,'stroke-linecap':'round',
  }));
  const rim=element('rect',{fill:'none','stroke-width':1.25,stroke:plots.about[1]});
  const corners=fields.slice(0,4).map(()=>element('rect',{fill:plots.about[1],width:9,height:9}));
  const traces=[...hero.querySelectorAll('.plot-trace')].slice(1);
  let origin,curves,drift=0;

  // The drawn traces peel up from the actual plot paths. Measure only at
  // layout time, including the nested viewBox of the elevation drawing.
  function measureTraces(sy) {
    return traces.map(path=>{
      const ctm=path.getScreenCTM(), length=path.getTotalLength();
      return Array.from({length:37},(_,j)=>{
        const pt=path.getPointAtLength(j*length/36).matrixTransform(ctm);
        return [pt.x,pt.y+sy-drift-excess];
      });
    });
  }
  // During the orthographic part of the shot we can project the five
  // receiving rows exactly. Each leading end seats before its tail.
  function threadRows(p,h) {
    const camera=lens(p,width,h,[origin[0],origin[1]-excess,origin[2],origin[3]]);
    const [cx,cy,cz,k]=camera.center,[ox,oy]=camera.lens;
    const span=1.125*(1+.78*step(.118,.24,p));
    threads.forEach((el,i)=>{
      const y=(i-2)*.3;
      const d=curves[i].map(([a,b],j)=>{
        const u=j/36;
        const x=(2*u-1)*span-.38, z=elevation(x,y);
        const tx=ox+k*(.8*(x-cx)-.6*(y-cy));
        const ty=oy-k*(.3*(x-cx)+.4*(y-cy)+.8660254*(z-cz));
        const start=.041+.004*i+.032*u;
        const f=step(start,.117+.032*u+.002*i,p);
        const slack=Math.sin(f*Math.PI)*Math.sin(Math.PI*u);
        const px=a+(tx-a)*f+slack*(i-2)*.024*width;
        const py=b+(ty-b)*f-slack*.085*h;
        return (j?'L':'M')+px.toFixed(1)+' '+py.toFixed(1);
      }).join('');
      el.setAttribute('d',d);
      el.setAttribute('stroke-width',2.25*(1-step(.154,.16,p)));
    });
  }
  function select(sy,h,pose){
    const p=pose.phase, k=1-pose.cover;
    const [x,y,w,b]=origin;
    const X=x*(1-k),Y=(y-excess)*(1-k);
    const W=w+(width-w)*k,H=b+(h-b)*k;
    const open=p>0&&p<.17;
    const gone=p>=.17;
    if(!previous || (previous.phase>=.17)!==gone)hero.classList.toggle('departed',gone);
    if(!previous || (!!previous.phase)!==!!p)hero.classList.toggle('departing',!!p);
    if(!previous || (previous.phase>.04)!==(p>.04))hero.classList.toggle('threading',p>.04);
    if(previous && !previous.phase && !p)return;
    if(!open && previous && previous.phase>=.17 && gone)return;
    if(!previous || (previous.phase>0&&previous.phase<.17)!==open) {
      if(open)canvas?.classList.add('plot-window');
      else resetWindow();
    }
    const st=plateDom.style;
    drift=open?Math.max(0,sy-excess):0;
    st.translate=drift?'0 '+drift+'px':'';
    if(pose.exit!==previous?.exit)for(const label of captions)label.style.setProperty('--exit',pose.exit);
    // Clip the one composited WebGL layer. The printed reliefs stay intact
    // underneath it, even as the camera crosses the four handles.
    if(open)canvas?.style.setProperty('--fit-clip',
      'inset('+Y+'px '+(width-W-X)+'px '+(h-H-Y)+'px '+X+'px)');
    guides.style.display=open?'block':'none';
    if(!open)return;
    rim.setAttribute('x',X);rim.setAttribute('y',Y);
    rim.setAttribute('width',W);rim.setAttribute('height',H);
    corners.forEach((el,i)=>{
      el.setAttribute('x',X+(i%2)*W-4.5);
      el.setAttribute('y',Y+(i>>1)*H-4.5);
    });
    const scale=1-step(.141,.17,p);
    corners.forEach(el=>{el.style.scale=String(scale);});
    if(p>.04 && p<.16)threadRows(p,h);
    else threads.forEach(el=>el.removeAttribute('d'));
  }
  let spacer, cap, width, top, excess, target, shift = 0, last;
  let previous, entry, lastY, lastH, headerInk, pressing = false;
  function enable(on) {
    if (on === !!spacer) return;
    about.classList.toggle('from-cover', on);
    hero.classList.toggle('has-plots', on);
    if (on) {
      canvas=document.querySelector('canvas.scene');
      spacer = document.createElement('div');
      spacer.dataset.opening = '';
      spacer.setAttribute('aria-hidden','true');
      cap = sectionCaption(about);
      spacer.append(cap,guides);
      hero.after(spacer);
    } else {
      spacer.remove();
      spacer = cap = null;
      shift = 0;
      pressing = false;
      drift=0;
      resetWindow();
      plateDom.style.removeProperty('translate');
      for(const label of captions)label.style.removeProperty('--exit');
      hero.classList.remove('departed');
      hero.classList.remove('departing','threading');
      header?.removeAttribute('data-prism');
      header?.style.removeProperty('--prism-shade');
      header?.style.removeProperty('--prism-tone');
      drawing.sketch.transform = drawing.sketch.opacity = drawing.cars.transform = '';
      inner.style.translate = '';
      if (info) info.style.translate = info.style.opacity = '';
      drawing.head.removeProperty('--about-body');
      drawing.head.removeProperty('--about-title');
      drawing.plate.removeProperty('--about-train');
      for (const prop of ['--grid-top','--grid-height','--trip-room']) about.style.removeProperty(prop);
      about.classList.remove('in-flight','pressing');
    }
    last = previous = entry = null;
  }
  function size(h, touch) {
    if (!spacer) return;

    // Measure the natural grid on layout changes, including rotation.
    if (pressing) {
      // Unpin the drawing at its natural size. Measuring a 137% span in
      // flow can grow the mobile viewport again on each theme switch.
      drawing.sketch.transform = '';
      about.classList.remove('pressing');
    }
    // The stop control uses some of the old margin below the bridge.
    // Take it off both the minimum height and the padding so the resting
    // drawing stays put and the shoreline reaches Science at the same time.
    if (trip) {
      const stacked = matchMedia('(max-width:849px) and (orientation:portrait)').matches;
      const gap = parseFloat(getComputedStyle(trip.parentElement).rowGap) || 0;
      const height = trip.getBoundingClientRect().height;
      const room = stacked ? Math.floor(height) : Math.round((height+gap)/2);
      about.style.setProperty('--trip-room',Math.min(room,Math.round(h*.12))+'px');
    }
    const px = Math.round((openingScreens(touch)-1) * h) + 'px';
    if (spacer.style.height !== px) spacer.style.height = px;
  }
  function measure(band, heroBox, vh, sy) {
    const plates=fields.map(field=>{
      const r=field.getBoundingClientRect();
      return [r.left,r.top+sy-drift,r.width,r.height];
    });
    origin=plates[0];
    width = about.clientWidth;
    top = band.top;
    excess = heroBox.top + sy + Math.max(0,heroBox.height - vh);
    if(spacer)curves=measureTraces(sy);
    const box = sketch.getBoundingClientRect();
    target = [box.left, box.top + sy - top - shift, box.width, box.height];
    if (spacer) {
      const grid = inner.getBoundingClientRect();
      about.style.setProperty('--grid-top',grid.top + sy - top - shift + 'px');
      about.style.setProperty('--grid-height',grid.height + 'px');
      if (pressing) about.classList.add('pressing');
    }
    last = previous = entry = null;

  }
  function frame(sy, h) {
    if (!spacer) return null;
    // The preview can animate independently of the tile geometry. Keep
    // that geometry stable between scroll samples, until a fresh measure.
    if (previous && lastY === sy && lastH === h) return entry;
    lastY = sy;
    lastH = h;
    const y = top - sy;
    const p = openingProgress(y, top, excess);
    if (p === 1 && last === 1) return null;
    const pose = openingPose(p,y,h);
    select(sy,h,pose);
    // Pin the illustration and the rail to the same compositor frame.
    const pin = pose.phase >= pinAt && pose.phase < .972;
    if (pin !== pressing) {
      pressing = pin;
      about.classList.toggle('pressing',pin);
    }
    const rise = pose.shift + (pressing ? y : 0);
    const rail = printSketch(drawing,pose,previous,target,y+pose.shift,width,h);
    if (last !== p || shift !== rise) {
      if (!previous || shift !== rise) {
        inner.style.translate = '0 '+rise+'px';
        if (info) info.style.translate = inner.style.translate;
      }
      if (!previous || (previous.phase < .972) !== (pose.phase < .972)) about.classList.toggle('in-flight',pose.phase < .972);
      if (last !== p) cap.style.setProperty('--p',p);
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
    entry = p >= 1 ? null : { p, phase:pose.phase, frame:[origin[0],origin[1]-Math.min(sy,excess),origin[2],origin[3]],
      rail };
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
  // Science leaves from the same measured drawing as the train.
  return { enable, measure, size, frame, get enabled() { return !!spacer; },
    get sketch() { return target; } };
}
