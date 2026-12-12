// Four foreground columns occupy the first rank. Pack each Z slice as a
// separate square tile: the distant ranks can then use their own pitch
// without leaving rows of unused high-resolution voxels.
const NEAR=4,COLUMNS=12;
// The analytic mushroom supplies the local rolled lip up to collection.
// From that point the whole-plume density grid carries the incoming core.
export { CLOUD_GATHER_START as INK_CAP_END } from './ink-material-config.js';
export function capGridLayout(mobile,plumes){
 const close=mobile?30:56,far=mobile?17:24;
 const width=COLUMNS*(close+2);
 const closeHeight=Math.ceil(Math.min(NEAR,plumes)*close/COLUMNS)*(close+2);
 const farColumns=Math.floor(width/(far+2));
 const height=closeHeight+Math.ceil(Math.max(0,plumes-NEAR)*far/farColumns)*(far+2);
 return {capN:close,capFarN:far,capW:width,capH:height};
}
export const INK_CAP_PACK=/*glsl*/`
const int capColumns=${COLUMNS},nearCaps=${NEAR};
int capCellsFor(int drop,int close){return drop<nearCaps?close:(close==30?17:24);}
int capCloseHeight(int close){return ((nearCaps*close+capColumns-1)/capColumns)*(close+2);}
ivec2 capOrigin(int drop,int layer,int close){
 int pitch=capCellsFor(drop,close)+2,cols=capColumns;
 int tile=drop*close+layer,y=0;
 if(drop>=nearCaps){
  cols=(capColumns*(close+2))/pitch;
  tile=(drop-nearCaps)*(pitch-2)+layer;
  y=capCloseHeight(close);
 }
 return ivec2((tile%cols)*pitch,y+(tile/cols)*pitch);
}
void capVoxel(ivec2 pixel,int close,out int drop,out int layer,out int cells,out ivec2 xy){
 int y=capCloseHeight(close),cols=capColumns;
 bool distant=pixel.y>=y;
 cells=capCellsFor(distant?nearCaps:0,close);
 if(distant){pixel.y-=y;cols=(capColumns*(close+2))/(cells+2);}
 int tile=pixel.y/(cells+2)*cols+pixel.x/(cells+2);
 drop=(distant?nearCaps:0)+tile/cells;layer=tile%cells;xy=pixel%(cells+2)-1;
 if(pixel.x>=cols*(cells+2)||(!distant&&drop>=nearCaps))drop=16;
}
`;
