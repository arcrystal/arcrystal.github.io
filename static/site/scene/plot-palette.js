// The plate printer and the live scene use the same inks. RGB is in display space.
export const ink = {
  paper:'#FAFAFA', field:'#005850', line:'#007468', mint:'#94D8CC', cyan:'#A0EBFA', lime:'#C0F498',
  deep:'#051F20', teal:'#003D39', shade:'#092F2C', lemon:'#FFE23D',
  day:'#FFF3B8', night:'#241D09', glass:'#fff9cb', brass:'#6c4807', red:'#c43527', ember:'#ff6656',
};
export const plots = {
  about:       ['#FFF3A6','#FFE23D','#A87900','#5C4300'],
  science:     ['#BFE3FF','#5CC8FF','#1767B8','#062F66'],
  racing:      ['#FFD9AD','#FF9A3D','#C4500F','#6B2406'],
  outdoors:    ['#CFF2C4','#9BEF7A','#23804A','#0C4429'],
  photography: ['#FFD0C9','#FF7A6B','#C23528','#661410'],
  chess:       ['#DED2FF','#B79CFF','#6F47C2','#321A6B'],
};
export const rgb = hex => hex.slice(1).match(/../g).map(c=>parseInt(c,16)/255);
export const vec = hex => 'vec3('+rgb(hex).map(v=>v.toFixed(5)).join(',')+')';
