import { scanPath, VOLUME } from './imaging-model.js';
import { knightSurface, histogram, backproject, pointCloud } from './imaging-scan.js';

const surface = knightSurface();
const volume = new Float32Array(VOLUME.w*VOLUME.h*VOLUME.d);
let spots, precision, done, generation;
self.onmessage = ({data}) => {
  if (data.density) {
    generation = data.id;
    spots = scanPath(data.density);
    precision = data.precision;
    volume.fill(0);
    done = 0;
  }
  // A static high-density scan can request all 484 spots together.
  // Yield between batches so a slider change supersedes it promptly.
  function advance() {
    if(generation!==data.id)return;
    let bins;
    const deadline = performance.now()+12;
    while(done < data.count && done < spots.length) {
      bins = histogram(surface,spots[done],precision);
      backproject(volume,bins,spots[done],precision);
      done++;
      if(done<data.count && performance.now()>=deadline) {
        setTimeout(advance,0);
        return;
      }
    }
    if(!bins)return;
    const cloud = pointCloud(volume);
    const message = { bins, cloud, count:done, id:data.id };
    const transfers = [bins.buffer,cloud.buffer];
    if(data.sendObject) {
      message.object=surface.slice();
      transfers.push(message.object.buffer);
    }
    self.postMessage(message,transfers);
  }
  advance();
};
