// Small material studies, drawn once at build time. The six 100-unit
// viewBoxes inherit their pigments from the plots. No external images.
export function relief(id) {
  const ink = name => 'var(--plot-' + name + ')';
  const [field, line, neon, wash, paper] = ['field', 'line', 'neon', 'wash', 'paper'].map(ink);
  const defs = [];
  const key = name => id + '-relief-' + name;
  function gradient(type, attrs, colors) {
    const name = key(defs.length);
    const stops = colors.map((stop, i) => {
      const [color, pos = i/(colors.length-1), alpha = 1] = Array.isArray(stop) ? stop : [stop];
      return `<stop offset="${+pos.toFixed(3)}" stop-color="${color}"${alpha < 1 ? ' stop-opacity="' + alpha + '"' : ''}/>`;
    }).join('');
    defs.push(`<${type}Gradient id="${name}" ${attrs}>${stops}</${type}Gradient>`);
    return `url(#${name})`;
  }
  const linear = (x, y, colors) => gradient('linear', `x2="${x}" y2="${y}"`, colors);
  const radial = (x, y, r, colors) => gradient('radial', `cx="${x}" cy="${y}" r="${r}"`, colors);
  const path = (d, fill, attrs = '') => `<path d="${d}" fill="${fill}" ${attrs}/>`;
  const plate = fill => path('M-30-30H130V130H-30Z', fill);
  const hair = (d, color, width, opacity) => path(d, 'none',
    `stroke="${color}" stroke-width="${width}" opacity="${opacity}"`);
  // Disturb an entire group together. Both edges of a vein bend in
  // the same current and gradients stay registered to their outlines.
  function liquid(body, freq, scale, seed) {
    const name = key('flow');
    defs.push(`<filter id="${name}" filterUnits="userSpaceOnUse" x="-15" y="-15" width="130" height="130" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="4" seed="${seed}" result="tide"/>
      <feDisplacementMap in="SourceGraphic" in2="tide" xChannelSelector="R" yChannelSelector="G" scale="${scale}"/>
    </filter>`);
    return `<g filter="url(#${name})">${body}</g>`;
  }

  function silk() {
    // Lay successive glazes from the crest to the trough on the same
    // cubic. Alternating the highlight direction pinches the fold.
    const backlight = linear(.68,.43,[line,field,line,neon,wash,line]);
    const gold = linear(.86,.2,[neon,wash,paper,wash,neon,line]);
    const shade = linear(.68,.27,[field,field,line,field]);
    let cloth = plate(backlight);
    const folds = [
      [42,2,30,-50], [49,-2,57,-30], [57,3,51,-25],
      [58,23,56,4], [99,25,85,-14], [106,41,76,6],
      [136,30,118,-9], [129,39,96,21], [147,53,141,48],
      [155,33,120,44], [160,94,158,94],
    ];
    const curve = ([a,b,c,d]) => 'M-5 '+a+'C28 '+b+' 72 '+c+' 105 '+d;
    const glazes = [[0,1],[.06,.18],[.13,.14],[.2,.13],[.27,.15],[.34,.17],[.41,.19],[.48,.22],[.55,.23],[.62,.26],[.69,.3],[.76,.35],[.84,.38],[.92,.4]];
    for(let i=0;i<folds.length-1;i++){
      const edge = folds[i], end = folds[i+1];
      const bright = i%2===0;
      for (const [t,opacity] of glazes) {
        const profile = curve(edge.map((v,j)=>+(v+(end[j]-v)*t).toFixed(1)));
        cloth += path(profile+'V160H-5Z', t===0 ? (bright ? gold : shade) : (bright ? shade : gold), 'opacity="'+opacity+'"');
      }
      if (bright) cloth += hair(curve(edge),paper,.38,.82);
    }
    return cloth;
  }

  function nebula() {
    const hot = radial(.59,.32,.52,[paper,wash,neon,line,field]);
    const cold = radial(.52,.33,.69,[field,line,neon,wash,neon,line,field]);
    const gas = 'M-22 40C29 123 18 30 72 31S107 21 130-19';
    let stars = '';
    for (let i=0; i<98; i++) {
      const x = (i*73 + 1)%101, y = (17*i*i + 7*i + 1)%101;
      stars += `M${x} ${y}h.1`;
    }
    return plate(radial(.24,.63,.72,[neon,line,field])) +
      liquid(path(gas+'V110H-22Z',hot) +
        path('M-20 79C40 112 25 18 74 38S105 10 120 18V134H-20Z', cold) +
        path('M-16 120C54 95 32 16 71 47S111 36 126 32V121Z', hot) +
        path('M-18 130C36 126 42 53 68 59S103 36 124 46V140Z', field) +
        path('M-22 6C18 123 18 14 72 21S107 14 130-19C105 10 105 26 72 24S31 94-22 6', hot, 'opacity=".58"') +
        path('M-9 97C45 83 47 29 72 43S104 39 130 15C100 44 95 64 74 47S48 86-9 97', cold, 'opacity=".72"') +
        path('M-15 87C40 122 42 27 72 50S101 25 130 25C100 44 88 70 70 52S35 128-15 87', wash, 'opacity=".55"') +
        hair(gas, paper, .88, .88) +
        hair('M-8 78C46 101 15 15 60 22S93 28 126-20M-4 115C45 92 40 31 70 53S121 21 126 48', wash, .42, .92),
      '.031 .044',63,8) +
      `<g stroke-linecap="round">${hair(stars, paper, .84, .85)}</g>` +
      path('M26 19L26.6 25.4L31 26L26.6 26.6L26 33L25.4 26.6L21 26L25.4 25.4Z', paper);
  }

  function ice() {
    const glint = linear(.18,.87,[wash,neon,line,field]);
    const shadow = linear(.69,.26,[field,line,neon,wash]);
    const chipped = linear(.63,.71,[field,neon,paper,wash,line]);
    // Several fracture fronts meet in a Y. The refracted planes
    // share edges, the secondary cracks shear away on a diagonal.
    const shards = [
      ['0 0H25L14 28L0 23',glint], ['9 0L25 0L14 28L0 24L13 24',wash],
      ['26 0H64L42 17L38 41L14 28',shadow], ['29 0H64L42 17L38 41',chipped],
      ['65 0L100 0L72 11L47 37L38 41L43 17',glint], ['43 17L65 0L38 41',wash],
      ['100 0V45L72 33L55 45L47 37L72 11',shadow], ['100 0L80 32L55 45L72 11',glint],
      ['0 24L20 32L30 57L0 78',chipped], ['0 37L18 38L30 57L0 66',shadow],
      ['20 32L38 41L47 37L55 46L30 57',glint], ['38 41L55 45L30 57',wash],
      ['0 78L30 58L21 80L35 100H0',shadow], ['0 78L30 58L10 100H0',glint],
      ['22 80L30 58L55 46L74 79L35 100',chipped], ['22 80L30 58L55 46L32 80L35 100',glint],
      ['36 100L74 79L82 100',shadow], ['56 46L72 33L100 46L74 79',shadow],
      ['56 46L100 46L74 79',glint], ['56 46L87 51L64 57',wash],
      ['100 46V100H82L74 79',chipped], ['100 46L83 78L82 100L74 79',shadow],
    ];
    return plate(field) + shards.map(([d,fill])=>path('M'+d+'Z',fill)).join('') +
      hair('M0 23L14 28L38 41L43 17L65 0M0 78L30 57L55 45L72 33L100 46M20 32L30 57L22 80L35 100M55 45L74 79L100 46M38 41L47 37L55 45', paper, .77, .93) +
      hair('M0 75L22 68L34 70L43 53L54 49L62 38L79 38L100 12M36 66L48 65L56 74L85 81L95 100M32 50L26 33L36 17L35 0M6 100L92 1M46 28L93 60L96 67L100 68M7 0L36 56L32 77', paper, .49, .9);
  }

  function terraces() {
    const name = key('shelf');
    const slope = linear(.98,.07,[neon,line,field,line,neon,line,neon,wash,line,wash]);
    const ridge = linear(.10,.94,[field,line,field,line,neon,line,field,field]);
    defs.push(`<path id="${name}" d="M-60 80C-35 70 12 97 22 61S45 62 52 28S95 25 120-36H-60Z"/>`);
    let strata = plate(field);
    for (let i=8;i>=-6;i--) {
      const scale = +(1 + i*.033).toFixed(3);
      const transform = `translate(${i*4} ${i*3}) scale(${scale})`;
      const shelf = `<use href="#${name}"`;
      strata += `<g transform="${transform}">` +
        `${shelf} y="4" fill="${field}"/>${shelf} y="2" fill="${ridge}"/>` +
        `${shelf} fill="${slope}" stroke="${wash}" stroke-width=".63"/></g>`;
    }
    return strata;
  }

  function emulsion() {
    const dye = radial(.4,.5,.58,[field,line,neon,wash,neon,line,field]);
    const meniscus = radial(.39,.27,.77,[wash,neon,line,field,[wash,.84],neon,line]);
    const front = 'M-10 86C2 77 29 92 37 49S84 4 110 27';
    const cells = [[18,13,11],[4,28,5],[38,27,3],[8,62,18],[31,53,3],[25,41,4],
      [47,4,8],[69,10,3],[52,19,6],[26,34,2],[47,35,2],[32,22,2],[24,67,2]];
    return plate(dye) +
      liquid(path(front+'V-24H-10Z',radial(.62,.85,.83,[neon,line,field])) +
        hair(front, wash, 1.6, .84) + hair('M-18 92C42 95 40 71 45 47S77 14 112 31',wash,.48,.82) +
        cells.map(([x,y,r])=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${meniscus}"/>`).join(''),
      '.056 .065',6,23) +
      path('M-7 107C76 93 22 30 106 34V107Z',linear(.86,.4,[field,line,wash,line,field]),'opacity=".74"') +
      path('M4 107C74 91 46 31 106 51V104Z',dye) +
      [[52,76,3],[68,75,7],[68,45,2],[59,57,2],[76,53,5],[93,61,8],[58,87,3],[35,99,2]].map(([x,y,r])=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${meniscus}"/>`).join('');
  }

  function plume() {
    const cloud = radial(.7,.31,.63,[paper,wash,neon,line,field]);
    const eddy = radial(.12,.53,.79,[field,line,neon,wash,neon,line,field]);
    const curl = 'M58-10C58 37 92 14 91 56C90 78 66 82 58 61C52 41 79 37 74 56';
    return plate(linear(.29,.94,[neon,wash,paper])) +
      liquid(path('M19-24C21 32-10 39 12 66C25 80 35 46 46 76S89 100 81 76C117 55 57 14 79-24Z', cloud) +
        path('M26-19C39 20-6 44 17 61C39 72 40 32 22 44C51 3 36 4 54-19Z',eddy) +
        path(curl+'C53 59 43 56 44 26L37-10Z',radial(.55,.31,.68,[field,line,field,neon,wash])) +
        path('M65-19C58 37 78 28 79 54S75 26 67 52S70 85 82 76C92 49 60 18 65-19Z',cloud) +
        path('M40-19C88 64 45 39 64 80S26 59 53 34L40-19Z',eddy, 'opacity=".68"') +
        path('M70-19C18 64 93 2 90 62C106 16 44 49 70-19Z',wash,'opacity=".57"') +
        path('M35-20C52 32 9 50 53 75C85 92 50 101 43 80S32 45 25 42C38 33 39 3 35-20Z', eddy) +
        hair(curl,neon,1.6,.83) +
        hair('M27-8C29 24-3 40 9 57S44 53 26 49M64-10C62 43 125 46 85 74',line,.74,.86),
      '.039 .027',36,44);
  }

  const content = {about:silk, science:nebula, racing:ice, outdoors:terraces, photography:emulsion, chess:plume}[id]();
  return '<defs>' + defs.join('') + '</defs>' + content;
}
