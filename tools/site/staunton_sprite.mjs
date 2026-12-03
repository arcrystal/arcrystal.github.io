// Build the diagrams from the same side profiles and crown dimensions as the 3D set.
// node tools/site/staunton_sprite.mjs [--check]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AXIS, FOOT, SQ, SR, SY, PATHS, DETAIL, TALL, TYPES, fromR, fromY } from '../../static/site/scene/staunton.js';

const target = fileURLToPath(new URL('../../chess/page/pieces.svg', import.meta.url));
const names = ['king', 'queen', 'bishop', 'knight', 'rook', 'pawn'];
const n = value => String(+value.toFixed(3));
const xy = (x, y) => n(fromR(x)) + ' ' + n(fromY(y));
const rUnits = world => world * SQ / SR;
const yUnits = world => world * SQ / SY;

function crown(type) {
  if (type === 'K') {
    const [cy, arm, hm, he, top, head, neck, foot] = DETAIL.cross;
    const vertices = [[-head,top],[head,top],[neck,cy+hm],[arm,cy+he],[arm,cy-he],
      [neck,cy-hm],[head*.92,foot],[-head*.92,foot],[-neck,cy-hm],[-arm,cy-he],[-arm,cy+he],[-neck,cy+hm]];
    return '<path d="M' + vertices.map(([x,y]) => xy(x,y)).join(' L') + ' Z"/>';
  }
  if (type === 'Q') {
    const [reach, py, pr, rim, rimY] = DETAIL.tines;
    // A side elevation projects the eight tines onto five locations. The
    // central one sits behind the finial, which is already in the body.
    return [-1,-Math.SQRT1_2,Math.SQRT1_2,1].map(x => {
      const a = x*rim*.9, b = x*reach;
      return '<path d="M' + xy(a-.024,rimY-.012) + ' L' + xy(b-.011,py) + ' L' + xy(b+.011,py)
        + ' L' + xy(a+.024,rimY-.012) + ' Z"/><ellipse cx="' + n(fromR(b)) + '" cy="' + n(fromY(py))
        + '" rx="' + n(rUnits(pr)) + '" ry="' + n(yUnits(pr)) + '"/>';
    }).join('');
  }
  return '';
}

function cutMasks() {
  const [ax,ay,bx,by,width] = DETAIL.slit;
  const [height,gap,reach] = DETAIL.crenel;
  const gaps = [-.47,.47].map(side => '<rect x="' + n(fromR(reach*side-gap/2)) + '" y="10" width="'
    + n(rUnits(gap)) + '" height="' + n(fromY(TALL.R-height)-10) + '"/>').join('');
  return `<mask id="stauntonMitre" maskUnits="userSpaceOnUse" x="0" y="0" width="45" height="45">
      <rect width="45" height="45" fill="white"/><path d="M${xy(ax,ay)} L${xy(bx,by)}" stroke="black" stroke-width="${n(1.35*rUnits(width))}" stroke-linecap="round"/>
    </mask>
    <mask id="stauntonCrenels" maskUnits="userSpaceOnUse" x="0" y="0" width="45" height="45">
      <rect width="45" height="45" fill="white"/><g fill="black">${gaps}</g>
    </mask>`;
}

function pieceSymbol(type, black) {
  const side = black ? 'b' : 'w';
  const stain = black ? 'stauntonEbony' : 'stauntonIvory';
  const edge = black ? '#1e1916' : '#675c4c';
  const incision = black ? '#a49785' : '#6c5946';
  const mask = type === 'B' ? ' mask="url(#stauntonMitre)"' : type === 'R' ? ' mask="url(#stauntonCrenels)"' : '';
  const lift = (SQ - FOOT - fromY(TALL[type])) * .5;
  const center = type === 'N' ? -1.0 : 0;
  const knight = type === 'N' ? `
        <g fill="none" stroke="${incision}" stroke-linecap="round" stroke-width=".62">
          <path d="M16 30.9 C15.85 25.3 17.4 19.75 21.55 16.15" opacity=".64"/>
          <path d="M23 22 C24.2 23.45 25.75 23.85 27.22 23.22" opacity=".70"/>
          <path d="M26 17.53 C26.65 17.14 27.43 17.35 27.78 17.88" stroke-width=".83"/>
          <path d="M34.26 22.56 L34.79 22.92"/>
        </g>` : '';
  const colour = black ? 'Black' : 'White';
  return `  <symbol id="${side}${type}" viewBox="0 0 45 45">
    <title>${colour} ${names[TYPES.indexOf(type)]}</title>
    <g transform="translate(${center} ${n(lift)})" fill="url(#${stain})" stroke="${edge}" stroke-width=".6" stroke-linejoin="round">
      <use href="#staunton${type}"${mask}/>${crown(type)}${knight}
    </g>
  </symbol>`;
}

export function tournamentSprite() {
  const outlines = Array.from(TYPES, type => `    <path id="staunton${type}" d="${PATHS[type]}"/>`);
  const symbols = Array.from(TYPES, type => [pieceSymbol(type,false),pieceSymbol(type,true)]).flat();
  return `<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute">
  <!-- Built by tools/site/staunton_sprite.mjs from the tournament woodturning profiles. -->
  <defs>
    <linearGradient id="stauntonIvory" x2="100%" y2="14%"><stop stop-color="#bfb29b"/><stop offset=".27" stop-color="#fff6e3"/><stop offset=".57" stop-color="#e7dac1"/><stop offset="1" stop-color="#ac9980"/></linearGradient>
    <linearGradient id="stauntonEbony" x2="100%" y2="14%"><stop stop-color="#252322"/><stop offset=".27" stop-color="#57514c"/><stop offset=".55" stop-color="#36302b"/><stop offset="1" stop-color="#211d1b"/></linearGradient>
    ${cutMasks()}
${outlines.join('\n')}
  </defs>
${symbols.join('\n')}
</svg>\n`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const expected = tournamentSprite();
  if (process.argv.includes('--check')) {
    if (fs.readFileSync(target,'utf8') !== expected) throw Error('Chess symbols need regeneration');
  } else {
    fs.writeFileSync(target, expected);
  }
}
