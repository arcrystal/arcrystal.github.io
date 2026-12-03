self.onmessage=async({data})=>{
  try{
    const planner=data.planner||new URL('./ink-material-plan.js',import.meta.url).href;
    const cache=data.cache||new URL('./ink-material-worker-cache.js',import.meta.url).href;
    if(new URL(cache).origin!==self.location.origin)throw Error('Ink cache helper must use the worker origin');
    const { refreshInkMaterialDependencies }=await import(cache);
    await refreshInkMaterialDependencies(planner);
    const { prepareInkMaterial }=await import(planner);
    prepareInkMaterial(data.aspect,!!data.mobile,packet=>{
      const transfer=packet.records?[packet.records.buffer]:packet.done?[packet.ledger.buffer,packet.massBook.buffer,packet.tileBook.buffer,packet.tileDonors.buffer,...(packet.headFrames?[packet.headFrames.buffer]:[])]:[];
      self.postMessage(packet,transfer);
    },{},{headCells:data.headCells});
  }catch(error){self.postMessage({failed:true,error:String(error?.stack||error)});}
};
