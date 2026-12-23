// Positions use the same top-left origin as the uploaded photograph. Measure
// contrast against the surrounding sky so bright Galactic dust isn't a star.
export function starField({width,height,data},limit=720){
  const light=new Uint8Array(width*height);
  for(let i=0,j=0;i<light.length;i++,j+=4){
    light[i]=(data[j]+2*data[j+1]+data[j+2])>>2;
  }
  const peaks=[],r=3*width;
  for(let y=3;y<height-3;y++){
    candidate: for(let x=3;x<width-3;x++){
      const i=y*width+x,peak=light[i];
      if(peak<76)continue;
      // Keep the first local maximum when a core spans several white pixels.
      for(let v=-2;v<=2;v++)for(let u=-2;u<=2;u++){
        const j=i+v*width+u;
        if(light[j]>peak || (light[j]===peak && j<i))continue candidate;
      }
      const sky=(light[i-r-3]+light[i-r]+light[i-r+3]+light[i-3]+light[i+3]+
                 light[i+r-3]+light[i+r]+light[i+r+3])/8;
      if(peak-sky<38)continue;
      // A centre of light locates the star even between pixels.
      // Include the halo to distinguish the brightest, saturated cores.
      let flux=0,dx=0,dy=0;
      for(let v=-1;v<=1;v++)for(let u=-1;u<=1;u++){
        const weight=Math.max(0,light[i+v*width+u]-sky);
        flux+=weight;dx+=u*weight;dy+=v*weight;
      }
      peaks.push({x:(x+.5+dx/flux)/width,y:(y+.5+dy/flux)/height,
                  score:peak-sky+.25*flux});
    }
  }
  peaks.sort((a,b)=>b.score-a.score);
  const count=Math.min(limit,peaks.length),stars=new Float32Array(3*count);
  for(let i=0;i<count;i++){
    const {x,y,score}=peaks[i];
    stars[3*i]=x;
    stars[3*i+1]=y;
    stars[3*i+2]=(score/peaks[0].score)**1.5;
  }
  return stars;
}

export function readStars(image){
  if(!image.naturalWidth || !image.naturalHeight)return null;
  try{
    const canvas=document.createElement('canvas');
    canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    if(!ctx)return null;
    ctx.drawImage(image,0,0);
    return starField(ctx.getImageData(0,0,canvas.width,canvas.height));
  }catch{
    // A browser may disallow canvas readback. Keep the sky without the individual grains.
    return null;
  }
}
