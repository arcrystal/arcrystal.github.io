// Numerical invariants of the earlier canal study and the live print release. The
// lens fallback, release and gallery click are covered by lens.test.mjs.
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { HELD, HOLD, afterimageEase as darkroomEase, afterimageRaw as darkroomRaw, darkroomScrollFollower, darkroomRaw as siderealRaw, holdFor, transitP } from '../../../static/site/lerp.js';
import { HIKED, TERRAIN } from '../../../static/site/scene/terrain-plan.js';
import { REDS } from '../../../static/site/scene/glsl/folio.js';
import { spanOf } from '../../../static/site/scene/lens-plan.js';
import { MATERIAL, STRIDE, monitors, screenRects, vaultMesh } from '../../../static/site/scene/afterimage-vault.js';
import { MOUNTAIN, PHOTO_ROUTES } from '../../../static/site/mountain-print.js';
import { SUNRISE, SUN, SHUTTER, SENSOR_Z, macroView, MOUTH, EXIT, SCREEN, DOCK, dock, boreY, flightTime, PLATE_END, IRIS, CONTACT, POWER, LIFT, SAMPLES,
  circuit, beacons, lightPaths, framing, filmTime, EXPOSE, releaseAt, printOpacity } from '../../../static/site/scene/afterimage-plan.js';

const sizes=[[1440,900],[3440,1440],[768,1024],[390,844],[320,940],
  [844,390],[568,320],[1024,1024],[1119,1000],[1120,1000]];
const [reveal,duration]=HELD.darkroom;
const arrival=.92;
const near=(x,y,tol=1e-6)=>assert.ok(Math.abs(x-y)<tol,`${x} ≠ ${y}`);

test('the camera locks on the processor before the prints separate and stays put through landing',()=>{
  assert.equal(flightTime(-.13),0);
  assert.ok(flightTime(.8)<CONTACT && CONTACT<flightTime(arrival));
  assert.ok(arrival<=EXPOSE[0] && EXPOSE[0]<reveal);
  assert.ok(reveal<EXPOSE[1]);
  assert.equal(EXPOSE[1],reveal+duration,'the links unlock on the landing frame');
  assert.equal(releaseAt(EXPOSE[0]),0);
  assert.equal(printOpacity(reveal),0);
  assert.equal(printOpacity(EXPOSE[1]),1);
  assert.equal(flightTime(1.2),1);
  for(const [w,h] of sizes){
    const end=framing(CONTACT,w,h);
    for(const p of [arrival,EXPOSE[0],reveal,reveal+duration/2,EXPOSE[1],reveal+duration,1.2]){
      assert.deepEqual(framing(flightTime(p),w,h),end);
    }
  }
});

test('both the flight and the release follow scroll distance in either direction on both holds',()=>{
  for(const pin of [HOLD.pin,HOLD.pinTouch]){
    for(const [start,end,clock] of [[-.13,arrival,filmTime],[...EXPOSE,releaseAt]]){
      const a=darkroomRaw(start,pin),b=darkroomRaw(end,pin);
      const phase=i=>transitP(darkroomEase(a+(b-a)*i/1000,pin));
      const seek=i=>clock(phase(i),pin);
      assert.equal(clock(start-.01,pin),0);
      assert.equal(clock(end+.01,pin),1);
      const forward=Array.from({length:1001},(_,i)=>seek(i));
      for(let i=1000;i>=0;i--){
        assert.equal(forward[i],seek(i));
        near(forward[i],i/1000,.0013);
        if(i)assert.ok(forward[i]>forward[i-1]);
        if(clock===releaseAt && i){
          const delta=printOpacity(phase(i))-printOpacity(phase(i-1));
          assert.ok(delta>=0 && delta<.016);
        }
      }
    }
  }
});

test('the window stays under the live tracks until the board is etched, before the lights lift',()=>{
  assert.ok(POWER<PLATE_END && PLATE_END<LIFT);
  for(const [pin,minimum] of [[HOLD.pin,1.4],[HOLD.pinTouch,.7]]){
    const start=darkroomRaw(-.13,pin);
    const screens=HOLD.by.darkroom.pin*pin+HOLD.leadIn;
    const at=sec=>flightTime(transitP(darkroomEase(start+.6*sec/screens,pin)));
    assert.ok(at(minimum)<PLATE_END);
    assert.ok(at(minimum+.15)>PLATE_END);
    assert.ok(at(minimum/2)>POWER && at(minimum/2)<PLATE_END);
  }
});

test('each light starts on a visible summit pane, with the first and last traverses in landscape',()=>{
  for(const [w,h] of sizes){
    const positions=beacons(w,h);
    assert.ok(positions[0][0]<0 && positions[1][0]>0);
    for(const [j,[x,y]] of positions.entries()){
      const pos=[x,y].map(c=>c*spanOf(w,h)+TERRAIN.size/2);
      const panel=REDS.find(r=>r.c.every((v,k)=>Math.abs(v-pos[k])<=r.h[k]));
      assert.ok(panel);
      if(w>=h)assert.equal(HIKED[panel.order],j?'Washington':'Lafayette');
    }
  }
});

test('the electrons stay on the copper through the camera tilt and depart from the two terminals',()=>{
  for(const [w,h] of sizes){
    const lines=circuit(w,h), path=lightPaths(w,h);
    for(const {corners,at,distance} of lines){
      assert.ok(corners.length<=10 && corners.length>6);
      let length=0;
      for(let i=1;i<corners.length;i++){
        const dx=Math.abs(corners[i][0]-corners[i-1][0]),dy=Math.abs(corners[i][1]-corners[i-1][1]);
        assert.ok(dx<1e-6||dy<1e-6||Math.abs(dx-dy)<1e-6);
        length+=Math.hypot(dx,dy);
        at(length/distance).forEach((v,j)=>near(v,corners[i][j]));
      }
      near(length,distance);
    }
    // Unproject the two sampled lights as the fragment shader does, then
    // compare with distances on the physical board for every table entry.
    for(let i=0;i<=LIFT*(SAMPLES-1);i++){
      const t=i/(SAMPLES-1);
      const {eye:[x,y,z,f],basis:[c,s,cr,sr],heading:[a,b]}=framing(t,w,h);
      for(const [j,line] of lines.entries()){
        const X=path[4*i+2*j],Y=path[4*i+2*j+1];
        const u=cr*X+sr*Y,v=cr*Y-sr*X;
        const scale=-y/(v*c+f*s),forward=f*c-v*s;
        const [px,py]=line.at((t-POWER)/(LIFT-POWER));
        near((x+scale*(a*u+b*forward))/40,px);
        near((z+scale*(a*forward-b*u))/40,py);
      }
    }
  }
});

test('the shutter wakes beyond the bore and shuts on the sun before the paper lifts',()=>{
  const {wake,open,snap}=IRIS;
  const {start,cover,stop,developed}=SHUTTER;
  assert.ok(wake<open && open<start && start<snap && snap<cover && cover<stop);
  assert.ok(stop<CONTACT && CONTACT<developed);
  assert.ok(flightTime(EXPOSE[0])<developed);
  // The print must still cover the viewport while it develops.
  assert.ok(flightTime(.948)>developed && releaseAt(.948)<.116);
  for(const [w,h] of sizes){
    assert.ok(framing(wake,w,h).eye[2]>EXIT);
    assert.ok(framing(open,w,h).eye[2]<DOCK);
    near(framing(CONTACT,w,h).eye[2],DOCK,.05);
  }
  // Measure actual screen heights so that changes to the easing or the
  // length of the hold cannot silently cut the alley or the iris short.
  for(const [pin,alley,iris] of [[HOLD.pin,1.217,1.506],[HOLD.pinTouch,.622,.771]]){
    const screens=HOLD.by.darkroom.pin*pin+HOLD.leadIn;
    const distance=t=>{
      let a=-.13,b=EXPOSE[0];
      for(let i=0;i<24;i++){
        const p=(a+b)/2;
        if(flightTime(p)<t)a=p;else b=p;
      }
      return darkroomRaw(b,pin)*screens;
    };
    near(distance(.46)-distance(.285),alley,.005);
    near(distance(stop)-distance(wake),iris,.005);
    const pause=darkroomRaw(EXPOSE[0],pin)*screens-distance(CONTACT);
    assert.ok(pause>0 && pause<.15,'the first prints lift within a quarter second of contact');
  }
});

test('wheel steps settle at the same distance across frame rates and give way to the live gallery',()=>{
  for(const pin of [HOLD.pin,HOLD.pinTouch]){
    const screens=holdFor('darkroom',pin).pin*pin+HOLD.leadIn;
    const mid=siderealRaw(.561,pin),step=.12/screens,finish=siderealRaw(EXPOSE[1],pin);
    for(const hz of [30,60,120]){
      const dt=1/hz,follow=darkroomScrollFollower(pin);
      assert.equal(follow(mid,dt),mid);
      let prev=mid;
      for(let i=1;i<=hz/2;i++){
        const value=follow(mid+step,dt);
        assert.ok(value>=prev && value<=mid+step);
        if(i===hz/10)near((value-mid)/step,1-4.6*Math.exp(-3.6));
        prev=value;
      }
      assert.equal(prev,mid+step);
      const reverse=follow(mid,dt);
      assert.ok(reverse>mid && reverse<prev);
      assert.ok(follow(mid+step,dt)>reverse);
      assert.equal(follow(mid,0),mid);
      assert.equal(follow(mid+1/screens,dt),mid+1/screens);
      const landing=darkroomScrollFollower(pin);
      assert.equal(landing(finish-step,dt),finish-step);
      assert.equal(landing(finish,dt),finish);
    }
  }
});

test('the pupil arrives near centre and its projected growth stays bounded during the zoom',()=>{
  for(const [w,h,pin,rate] of [[1440,900,HOLD.pin,1.7],[390,844,HOLD.pinTouch,3.3],[844,390,HOLD.pinTouch,3.3]]){
    const screens=HOLD.by.darkroom.pin*pin+HOLD.leadIn;
    const fps=120;
    let last;
    for(let raw=darkroomRaw(.66,pin);raw<darkroomRaw(.83,pin);raw+=.6/(screens*fps)){
      const t=flightTime(transitP(darkroomEase(raw,pin)));
      const {eye:[,y,z,f],basis:[c,s],focus:[,offset]}=macroView(t,w,h);
      const dy=boreY(EXIT)-y,dz=SENSOR_Z-z;
      const scale=f/(dy*s+dz*c);
      if(t>=IRIS.wake){
        assert.ok(Math.abs(offset+scale*(dy*c-dz*s))<.045);
        const growth=fps*Math.log(scale/last);
        assert.ok(growth>=-1e-6 && growth<rate,`growth ${growth} at ${t}`);
      }
      last=scale;
    }
  }
});

test('the board tilt and tunnel bank stay gentle at the playback rate on both holds',()=>{
  // Measure actual camera angles per second, including the site easing.
  // Smooth individual keyframes can still combine into a fast turn.
  for(const [w,h,pin,pitch,roll] of [[1440,900,HOLD.pin,46,2.1],[390,844,HOLD.pinTouch,90,4.1],[320,940,HOLD.pinTouch,90,4.1]]){
    const screens=HOLD.by.darkroom.pin*pin+HOLD.leadIn;
    const start=darkroomRaw(-.13,pin),end=darkroomRaw(EXPOSE[0],pin);
    const fps=120,step=.6/(screens*fps);
    let previous,speed;
    for(let raw=start;raw<=end;raw+=step){
      const t=flightTime(transitP(darkroomEase(raw,pin)));
      const {basis:[c,s,cr,sr],eye}=framing(t,w,h);
      const angles=[Math.atan2(s,c),Math.atan2(sr,cr)].map(a=>a*180/Math.PI);
      if(previous){
        const rate=angles.map((v,i)=>(v-previous.angles[i])*fps);
        assert.ok(Math.abs(rate[0])<pitch && Math.abs(rate[1])<roll,`turn too fast at ${t}`);
        if(speed)assert.ok(Math.abs(rate[0]-speed[0])*fps<4.25*pitch,`pitch jerk at ${t}`);
        assert.ok(Math.abs(Math.log(eye[3]/previous.focal))*fps<.5,`zoom surge at ${t}`);
        speed=rate;
      }
      previous={angles,focal:eye[3]};
    }
  }
});

test('the two trails stay in frame and meet in the pupil',()=>{
  for(const [w,h] of sizes){
    const data=lightPaths(w,h);
    assert.deepEqual(data,lightPaths(w,h));
    assert.equal(data.length,4*SAMPLES);
    beacons(w,h).flat().forEach((v,k)=>near(data[k],v));
    for(let i=0;i<SAMPLES;i++){
      const t=i/(SAMPLES-1);
      const [x,y,u,v]=data.subarray(4*i,4*i+4);
      assert.ok(Math.max(Math.abs(x),Math.abs(u))<.45*w/h);
      assert.ok(Math.max(Math.abs(y),Math.abs(v))<.38);
      // Stay on opposite sides of the optical axis, then converge
      // continuously, even on portrait screens where the span is smaller.
      if(t>LIFT && t<IRIS.snap)assert.ok(x<0 && u>0);
      if(t<.63)assert.ok(Math.hypot(x-u,y-v)>.04*Math.min(1,w/h));
      if(t<IRIS.snap)assert.ok(x!==u || y!==v);
      else{
        near(x,u);near(y,v);
        near(x,0);near(y,0);
      }
      if(i>0)for(let j=0;j<4;j++){
        const limit=t<LIFT?.009:.0065;
        assert.ok(Math.abs(data[4*i+j]-data[4*i+j-4])<limit);
      }
    }
  }
});

test('the projected sensor, pinhole and sun coincide on both sides of the cut',()=>{
  const gallery=new URL('../../../image%20portfolio/page/meta.json',import.meta.url);
  const {preview}=JSON.parse(readFileSync(gallery,'utf8'));
  assert.equal(preview.reel[SUNRISE],'p55');
  assert.notEqual(SUNRISE,MOUNTAIN);
  for(const [w,h] of sizes){
    assert.deepEqual(macroView(.516,w,h),framing(.516,w,h));
    for(let i=0;i<=100;i++){
      const t=IRIS.open+(SHUTTER.cover-IRIS.open)*i/100;
      const {eye:[x,y,z,f],basis:[c,s,cr,sr],heading:[a,b],focus:[ox,oy]}=macroView(t,w,h);
      const side=-a*x-b*(SENSOR_Z-z),forward=a*(SENSOR_Z-z)-b*x;
      const vertical=(boreY(EXIT)-y)*c-forward*s;
      const scale=f/((boreY(EXIT)-y)*s+forward*c);
      near(ox+(cr*side-sr*vertical)*scale,0);
      near(oy+(sr*side+cr*vertical)*scale,0);
      if(i===100)near(2*scale,.215*Math.sqrt(Math.min(1,w/h)));
    }
    const height=1.042*Math.max(.5*h/SUN[1],.5*w/((1-SUN[0])*4/3));
    for(const [d,span,uv] of [[height*4/3,w,SUN[0]],[height,h,SUN[1]]]){
      assert.ok(.5*span-d*uv<0 && .5*span+d*(1-uv)>span);
    }
  }
});

test('the camera projects the glass 1:1, clears both bridges and descends inside the tunnel',()=>{
  for(const [w,h] of sizes){
    const {eye,basis}=framing(0,w,h);
    const port=dock(w,h);
    near(eye[1]/eye[3],40);
    near(basis[1],-1);
    near(basis[3],0);
    let z=0;
    for(let i=0;i<=1000;i++){
      const {eye:[x,y,depth,f],basis:[c,s,cr,sr],heading:[ch,sh],focus:[a,b,tall,lock]}=framing(i/1000,w,h);
      assert.equal(tall,Number(port.tall));
      assert.ok(lock>=0 && lock<=1);
      near(a,port.x*lock);near(b,port.y*lock);
      near(c*c+s*s,1);
      near(cr*cr+sr*sr,1);
      near(ch*ch+sh*sh,1);
      assert.ok(Math.abs(x)<2.5 && depth>=z && depth-z<.495);
      if(depth<MOUTH-6)assert.ok(y>=3.6);
      if(depth>=MOUTH-.1&&depth<=EXIT+.5){
        const radius=Math.hypot(x/4.98,(y-boreY(depth))/4.03);
        assert.ok(radius<.24,'clearance inside the .883 radius collars');
      }
      z=depth;
      // Deck undersides, allowing for skew, gantries and rail depth.
      if(Math.abs(z-42)<2.5)assert.ok(y<9.05-4);
      if(Math.abs(z-67.5)<2.5)assert.ok(y<11.1-4);
      // The view points along the bore before the surface disappears.
      if(i===495)assert.ok(z>MOUTH && s<-.46);
      if(i===590)assert.ok(z>EXIT && y<boreY(EXIT));
      if(z>=EXIT)assert.ok(y<0 && z<SCREEN);
      if(i>=CONTACT*1000){
        near(lock,1);near(x,0);near(y,boreY(EXIT));
        near(sh,0);near(sr,0);near(s,0);
        near(ch,1);near(cr,1);near(c,1);
        near(z,DOCK);near(f,port.focal);
      }
    }
  }
});


test('a steady scroll carries a smooth, reversible camera through the floodgate and archive',()=>{
  for(const pin of [HOLD.pin,HOLD.pinTouch]){
    const a=darkroomRaw(-.13,pin),b=darkroomRaw(EXPOSE[0],pin);
    const [w,h]=pin===HOLD.pin?sizes[0]:sizes[3];
    const sample=i=>{
      const t=flightTime(transitP(darkroomEase(a+(b-a)*i/5000,pin)));
      const {eye,basis,heading,focus}=framing(t,w,h);
      return [t,...eye,...basis,...heading,...focus];
    };
    const frames=Array.from({length:5001},(_,i)=>sample(i));
    for(let i=5000;i>0;i--){
      const f=frames[i],g=frames[i-1];
      assert.deepEqual(sample(i),f);
      assert.ok(f[0]>g[0]&&f[0]-g[0]<.00026);
      for(let k=1;k<f.length;k++){
        if(k===3)assert.ok(f[k]>=g[k]);
        assert.ok(Math.abs(f[k]-g[k])<(k<4?.11:.005));
        if(i>1)assert.ok(Math.abs(f[k]-2*g[k]+frames[i-2][k])<(k<4?.001:.0001));
      }
    }
  }
});

test('the wide archive carries all twelve photographs once, with the mountain on the optical axis',()=>{
  const {vertices,tunnelEnd}=vaultMesh();
  assert.deepEqual(vertices,vaultMesh().vertices);
  assert.ok(vertices.every(Number.isFinite));
  assert.equal(vertices.length%(STRIDE*3),0);
  assert.ok(tunnelEnd>0 && tunnelEnd<vertices.length/STRIDE);
  const screens=[];
  for(let i=0;i<vertices.length;i+=STRIDE*3){
    if(vertices[i+5]!==MATERIAL.display)continue;
    const id=vertices[i+6], [index,x,y,z,w,angle]=monitors.find(m=>m[0]===id);
    screens[index]=(screens[index]||0)+1;
    for(let k=i;k<i+STRIDE*3;k+=STRIDE){
      const [X,Y,Z,u,v]=vertices.subarray(k,k+5);
      near(X,x+(u-.5)*w*Math.cos(angle),1e-5);
      near(Y,boreY(EXIT)+y+(v-.5)*w*.696,1e-5);
      near(Z,z+(u-.5)*w*Math.sin(angle),1e-5);
    }
  }
  assert.deepEqual(screens,PHOTO_ROUTES.map(()=>2));
  assert.deepEqual(monitors.find(m=>m[0]===MOUNTAIN).slice(1,4),[0,0,SCREEN]);
});

test('all twelve launch rectangles line up with the projected glass, stay in view and never overlap',()=>{
  const meshes=[vaultMesh(false),vaultMesh(true)];
  for(const [w,h] of sizes){
    const {eye:[x,y,z,f],focus:[sx,sy,tall]}=framing(flightTime(EXPOSE[0]),w,h);
    const skews=new Float32Array(12);
    const rects=screenRects(w,h,skews), {vertices}=meshes[tall];
    const tag=`${w}×${h}`;
    assert.equal(rects.length,12);
    assert.equal(tall,Number(w/h<1.12),tag);
    for(const [id,[left,top,width,height]] of rects.entries()){
      // Even the smallest image has two world units of glass on the
      // centre plane. The clickable print is sized in galleryLayout.
      const unit=h*f/(SCREEN-DOCK);
      assert.ok(width>=2*unit && height>=2*unit,`${tag} small display ${id}`);
      assert.ok(left>=0 && top>=0 && left+width<=w && top+height<=h,`${tag} clipped ${id}`);
      for(const [other,[a,b,c,d]] of rects.slice(0,id).entries()){
        assert.ok(left+width<=a || a+c<=left || top+height<=b || b+d<=top,
          `${tag} overlap ${id}/${other}`);
      }
    }
    // At lock the camera faces +z with no roll. Project the actual display
    // triangles as the shader does, including the changing edge depth.
    const counts=rects.map(()=>0);
    for(let i=0;i<vertices.length;i+=STRIDE){
      if(vertices[i+5]!==MATERIAL.display)continue;
      const [X,Y,Z,u,v,,id]=vertices.subarray(i,i+STRIDE);
      const [left,top,width,height]=rects[id];
      const scale=f*h/(Z-z);
      const px=w*.5+h*sx+(X-x)*scale,py=h*(.5-sy)-(Y-y)*scale;
      assert.ok(Z>z && px>=0 && px<=w && py>=0 && py<=h,`${tag} clipped glass ${id}`);
      near(px,left+u*width,.001);
      const slope=skews[id]*(2*u-1);
      const releaseY=h*.5+(top+(1-v)*height-h*.5)/(1+slope);
      near(py,releaseY,.001);
      counts[id]++;
    }
    assert.deepEqual(counts,Array(12).fill(6));
  }
});

// Occlusion matters too. Shear along the viewing ray so the test point
// is (0,0) in every depth slice. The signed areas about that origin
// give the barycentric weights, including for tilted screens and cables.
function firstSurface({vertices:v,tunnelEnd},[x,y,z],dx,dy){
  let depth=Infinity,hit=-1;
  for(let i=tunnelEnd*STRIDE;i<v.length;i+=3*STRIDE){
    const j=i+STRIDE,k=j+STRIDE;
    const a=v[i+2]-z,b=v[j+2]-z,c=v[k+2]-z;
    if(Math.max(a,b,c)<=0 || Math.min(a,b,c)>=depth)continue;
    const ax=v[i]-x-a*dx,ay=v[i+1]-y-a*dy;
    const bx=v[j]-x-b*dx,by=v[j+1]-y-b*dy;
    const cx=v[k]-x-c*dx,cy=v[k+1]-y-c*dy;
    const p=bx*cy-by*cx,q=cx*ay-cy*ax,r=ax*by-ay*bx;
    if(p*q<0 || q*r<0 || r*p<0 || p+q+r===0)continue;
    const d=(a*p+b*q+c*r)/(p+q+r);
    if(d>.24 && d<depth){ depth=d;hit=i; }
  }
  return hit>=0 && v[hit+5]===MATERIAL.display ? v[hit+6] : null;
}

test('no scenery blocks the centre or inset corners of any photograph in either bank',()=>{
  for(const [w,h] of [[1440,900],[390,844]]){
    const {eye,focus:[sx,sy,tall]}=framing(CONTACT,w,h);
    const mesh=vaultMesh(tall);
    for(const [id,[left,top,width,height]] of screenRects(w,h).entries()){
      for(const u of [.1,.5,.9])for(const v of [.1,.5,.9]){
        const dx=((left+width*u-w*.5)/h-sx)/eye[3];
        const dy=(.5-(top+height*v)/h-sy)/eye[3];
        assert.equal(firstSurface(mesh,eye,dx,dy),id,`${w}×${h} screen ${id} at ${u},${v}`);
      }
    }
  }
});
