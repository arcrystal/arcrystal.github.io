// A four-plate Boston panorama. The clock tower and dome are drawn head-on like
// the train, but each block casts a long, oblique shadow towards the harbor.
// All plates are in the same 3000 × 900 print space, except the train. Its
// origin is the nose, on the running surface, so the cab can be tracked directly.
const paper = '#fff0cb', sun = '#ffcf58', red = '#e54828', ink = '#10343c';
const sea = '#247973', mist = '#82bbaa', blue = '#195661', white = '#fff9db';

function plate(ctx, seed) {
  const path = (color, d) => {
    ctx.fillStyle = color;
    ctx.fill(new Path2D(d));
  };
  const pen = (color, width, d) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke(new Path2D(d));
  };
  const rect = (color, x, y, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const disk = (color, x, y, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  // Separate repeatable sequences keep the buildings and passengers fixed on a resize.
  const random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
  return { path, pen, rect, disk, random };
}

export function skyline(ctx) {
  const { path, pen, rect, disk, random } = plate(ctx, 1848);
  ctx.save();
  rect(paper, 0, 0, 3000, 900);
  const apricot = '#ffc47c', haze = '#ffda91', distance = '#abceaf', coral = '#f66637';
  // Strips of cloud cut into the sun. The hairlines continue through the gaps.
  path(haze, 'M0 160L360 190L266 195L919 233L700 238L1450 296L2610 176L2370 179L3000 96V550H0Z');
  path(apricot, 'M0 289L719 263L331 299L1220 321L2160 286L1990 305L3000 195V500H0Z');
  disk(coral, 1530, 220, 140);
  path(paper, 'M245 111L540 143L460 146L910 202L533 175L614 172ZM906 176L1360 215L1310 218L1471 238L1221 219L1260 217ZM1576 181L2033 111L1966 132L2230 102L1840 176L1920 149Z');
  path(haze, 'M1088 245L1618 282L1370 277L1530 292L1141 267L1330 269ZM1596 251L2270 169L1904 230L1969 214Z');
  pen(paper, 3, 'M1802 115L2380 34M1788 174L2210 113M81 86L594 137M1180 187L1460 217M1148 239L1610 272');
  for (const [x, y, size] of [[1186,143,1.15],[1246,117,.66],[1329,153,.52],[1280,164,.8],[1864,83,.56],[1780,112,.78],[1727,99,.46]]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    path(blue, 'M-23 -10Q-5 -7 0 0Q7 -8 24 -8Q5 -4 0 6Q-7 -5 -23 -10');
    ctx.restore();
  }
  // Back Bay and the waterfront. Keep the middistance in one pale ink.
  for (let x = 0; x < 3000;) {
    const w = 20 + random() * 68, y = 298 + random() * 95;
    rect(distance, x, y, w, 535 - y);
    rect(distance, x + w * .38, y - 12, w * .48, 13);
    rect(distance, x + w * .63, y - 23, 2, 24);
    rect(haze, x, y, 6, 535 - y);
    x += w;
  }
  rect(distance, 0, 515, 3000, 385);
  function block(x, y, w, side, face, shadow, band = 0) {
    ctx.save();
    ctx.translate(x, y);
    path(shadow, 'M0 0h' + w + 'l' + side + ' 16V' + (580 - y) + 'H0Z');
    rect(face, 0, 0, w, 580 - y);
    rect(shadow, 4, -7, w * .44, 7);
    if (band) {
      for (let j = 7; j < 480 - y; j += band) {
        rect(shadow, 4, j, w - 5, band * .43);
      }
      for (let i = 6; i < w; i += 21) rect(face, i, 3, 3, 500 - y);
    } else {
      for (let i = 5; i < w - 5; i += 8) rect(shadow, i, 7, 3, 500 - y);
    }
    ctx.restore();
  }
  for (const [x, y, w] of [[0,246,166],[200,194,140],[433,259,119],[699,262,149],[1091,288,119],[1377,323,76],[1630,255,82],[1780,199,88],[1924,267,112],[2157,288,70],[2453,224,156],[2762,303,100],[2881,168,75]]) {
    block(x, y, w, 32, x < 1500 ? haze : mist, x < 1500 ? mist : sea, random() > .6 ? 10 : 0);
  }

  // Prudential's mast and stepped crown.
  rect(sea, 663, 78, 3, 110);
  rect(sea, 661, 118, 7, 48);
  pen(sea, 2, 'M642 182V140M675 170V100M689 170V118M692 166V129');
  block(605, 201, 98, 34, apricot, sea, 8);
  rect(sea, 621, 162, 76, 45);
  rect(sea, 604, 174, 102, 28);
  path(blue, 'M698 174L740 191V218L698 202Z');
  for (let i = 0; i < 15; i++) rect(haze, 609 + i * 6, 182, 2, 12);
  // A sliver of sun down the re-entrant face of the Hancock.
  path(sea, 'M870 522V188L1016 125L1051 168V490Z');
  path(blue, 'M1016 125L1051 168V480H1016Z');
  path(mist, 'M870 189L931 163L931 540H870Z');
  path(haze, 'M931 163L944 177V400H931Z');
  path(distance, 'M870 229L931 191L931 214L870 249ZM944 186L1016 141V164L944 206Z');
  pen(haze, 3, 'M871 188V476M1015 127V446');
  for (let i = 0; i < 21; i++) {
    const a = 208 + i * 13;
    pen(blue, 1, 'M944 ' + (a - 30) + 'l72 -31M873 ' + a + 'l57 -24');
  }
  block(790, 306, 99, 16, paper, sea, 12);
  block(977, 339, 82, 33, apricot, blue, 9);
  block(1041, 318, 64, 20, mist, sea);
  block(1662, 326, 101, 39, haze, blue, 12);

  // State House, seen over the tree line.
  ctx.save();
  ctx.translate(1268, 0);
  rect(sea, -167, 389, 334, 189);
  rect(paper, -154, 386, 305, 120);
  rect(sea, -112, 365, 224, 89);
  path(sun, 'M-64 334A64 64 0 0 1 64 334Z');
  path(apricot, 'M-62 334Q-56 279 -8 271Q-42 291 -35 334Z');
  path(coral, 'M0 270Q64 276 64 334H13Q18 297 0 270');
  path(paper, 'M-39 319Q-28 281 0 270Q-23 296 -21 319Z');
  pen(haze, 2, 'M0 270Q46 292 46 333M0 270Q32 288 31 333M0 270Q2 290 -1 331');
  rect(sea, -9, 256, 18, 17);
  rect(paper, -9, 256, 9, 15);
  path(sea, 'M-14 257L0 246L14 257Z');
  rect(sea, -1, 238, 2, 12);
  disk(sun, 0, 235, 5);
  rect(sea, -69, 333, 138, 5);
  rect(sea, -66, 339, 132, 39);
  for (let i = -63; i <= 63; i += 14) rect(paper, i, 338, 6, 36);
  for (let i = -150; i <= 144; i += 18) rect(blue, i, 400, 8, 68);
  rect(blue, -93, 386, 196, 62);
  for (let i = -88; i <= 88; i += 22) rect(white, i - 5, 381, 10, 78);
  path(white, 'M-108 391L0 349L108 391Z');
  path(sea, 'M-93 388L0 355L93 388Z');
  path(paper, 'M-82 388L0 359L78 388Z');
  ctx.restore();

  // The Custom House clock face, left open to the sunset.
  ctx.save();
  ctx.translate(1550, 0);
  path(blue, 'M-58 480V318H-48V244H-43V191L-31 179L0 103L31 179L43 191V244H48V318H58V480Z');
  path(haze, 'M-43 191L-30 179L0 103L10 179L25 191Z');
  path(sea, 'M-29 179L0 103L-9 179Z');
  pen(blue, 3, 'M0 108V76M-28 184L0 102L11 178M-33 181H30');
  disk(sun, 0, 100, 4);
  rect(ink, -47, 190, 94, 5);
  rect(paper, -42, 195, 60, 52);
  rect(sea, 24, 195, 13, 51);
  disk(blue, -11, 221, 22);
  disk(sun, -11, 221, 18);
  for (let i = 0; i < 12; ++i) {
    const a = i * Math.PI / 6;
    disk(blue, -11 + 15 * Math.cos(a), 221 + 15 * Math.sin(a), 1);
  }
  pen(ink, 3, 'M-22 213L-11 221L-3 214');
  rect(ink, -51, 245, 102, 8);
  rect(haze, -49, 246, 70, 3);
  rect(sea, 15, 257, 9, 60);
  for (let i = -46; i <= 20; i += 10) rect(paper, i, 253, 5, 222);
  rect(blue, -57, 313, 115, 10);
  rect(haze, -56, 315, 82, 4);
  for (let i = -56; i <= 23; i += 20) rect(white, i, 322, 5, 125);
  ctx.restore();

  // Cables fan out into Charlestown. The second tower is further away.
  for (const [x, scale] of [[2430,.78],[2135,1]]) {
    ctx.save();
    ctx.translate(x, 447);
    ctx.scale(scale, scale);
    for (let i = 1; i <= 12; i++) {
      const top = -227 + (12 - i) * 7;
      pen(sea, 1.6, 'M' + (-24 * i - 71) + ' 0L0 ' + top + 'L' + (i * 18 + 55) + ' 0');
    }
    path(blue, 'M-82 130L-76 -77L-14 -157L-10 -264L0 -303L10 -264L14 -157L76 -77L82 130H58V-73L0 -135L-58 -73V130Z');
    path(haze, 'M-76 -77L-14 -157L-10 -264L0 -303V-149L-68 -74V130H-82Z');
    rect(blue, -421, -3, 811, 18);
    rect(sea, -418, 15, 806, 15);
    rect(paper, -421, -3, 811, 4);
    ctx.restore();
  }
  // A last band of trees pushing up in front of the skyline.
  rect(sea, 0, 473, 3000, 427);
  for (let x = 3; x < 3000; x += 9) {
    const y = 443 + 16 * Math.sin(x * .026) + 11 * Math.cos(x * .011) + random() * 16;
    disk(mist, x, y - 4, 14 + random() * 18);
    disk(sea, x, y + 19, 30 + random() * 15);
  }
  ctx.restore();
}

export function streets(ctx) {
  ctx.save();
  const { rect, path, disk, pen, random } = plate(ctx, 1912);
  const brick = '#bb4b32', sienna = '#8c3d2a', peach = '#f59853', charcoal = '#563833';
  // The Common drops back in the opening between the two rows of houses.
  rect(blue, 0, 544, 3000, 356);
  rect(mist, 0, 817, 3000, 83);
  path(sea, 'M0 843L1494 817L3000 849V900H0Z');
  for (let i = 0; i < 60; i++) rect(blue, random() * 3000, 845 + random() * 50, random() * 140, 3);

  function sash(x, y, w, h) {
    const day = random(), color = day < .32 ? blue : day < .73 ? ink : day < .88 ? sun : paper;
    rect(charcoal, x - 3, y - 3, w + 6, h + 7);
    rect(color, x, y, w, h);
    if (random() < .44) rect(day < .73 ? sea : peach, x, y, w, random() * h * .4);
    rect(ink, x, y + h * .48, w, 3);
    rect(charcoal, x + w * .5 - 1, y, 2, h);
    rect(peach, x - 4, y - 3, w + 9, 3);
    rect(peach, x - 4, y + h + 1, w + 9, 3);
  }
  function stoop(x, eave, wall, mansard) {
    ctx.save();
    ctx.translate(x, eave);
    const h = 849 - eave, light = wall === sienna ? brick : peach;
    rect(wall, 0, 0, 157, h);
    for (let i = 0; i < 132; i++) rect(random() < .5 ? sienna : light, random() * 143, 7 * Math.floor(random() * h / 7), 7 + 7 * random(), 2);
    path(charcoal, 'M0 0H157V' + h + 'L136 132L0 42Z');
    rect(wall, 121, 94, 24, h - 94);
    rect(sienna, 143, 106, 14, h - 106);
    rect(light, 1, 0, 4, h);
    for (let i = 0; i < 3; i++) {
      const y = h - 160 - i * 83;
      if (y < 23) break;
      for (let k = 0; k < 3; k++) sash(17 + 47 * k, y, 25, 55);
    }
    if (mansard) {
      path(ink, 'M-7 3L12 -54H145L163 3Z');
      path(blue, 'M-6 1L12 -54H142L129 1Z');
      pen(mist, 2, 'M4 -52H146');
      for (const d of [26,80,130]) {
        ctx.save();
        ctx.translate(d, 0);
        path(ink, 'M-14 0V-28L0 -46L40 0Z');
        path(paper, 'M-15 -2V-29L0 -47L15 -29V-2Z');
        rect(blue, -9, -30, 18, 28);
        rect(mist, -9, -16, 18, 3);
        rect(sun, -8, -14, 8, 10);
        path(ink, 'M-23 -25L0 -53L23 -25L0 -42Z');
        ctx.restore();
      }
    }
    const chimney = mansard ? -88 : -37;
    rect(sienna, 111, chimney, 19, 37);
    rect(brick, 112, chimney, 10, 35);
    rect(charcoal, 107, chimney, 27, 6);
    rect(peach, 107, chimney, 17, 3);
    rect(ink, -4, -2, 165, 12);
    rect(light, -6, -3, 168, 4);
    for (let i = 3; i < 154; i += 12) rect(light, i, 4, 5, 10);
    pen(light, 2, 'M0 16H157');
    // Bay window caps and the deep shadows beneath their copper roofs.
    const bay = h > 330 ? h - 259 : h - 176;
    path(charcoal, 'M8 ' + bay + 'h85l56 44V' + h + 'H8Z');
    rect(light, 4, bay, 89, h - bay);
    rect(wall, 24, bay, 47, h - bay);
    rect(sienna, 71, bay, 22, h - bay);
    for (let j = bay + 16; j < h - 24; j += 83) {
      sash(9, j, 10, 50);
      sash(31, j, 32, 50);
      sash(76, j, 10, 50);
      rect(sienna, 5, j + 55, 88, 8);
    }
    const cap = 'M0 ' + bay;
    path(blue, cap + 'l24 -27h43l30 27Z');
    path(mist, cap + 'l24 -27h43l8 27Z');
    rect(ink, 0, bay, 98, 9);
    rect(paper, -1, bay, 99, 3);
    disk(ink, 123, h - 67, 20);
    rect(ink, 103, h - 67, 40, 66);
    disk(peach, 123, h - 66, 14);
    rect(blue, 109, h - 66, 29, 57);
    rect(sun, 114, h - 61, 18, 16);
    rect(ink, 121, h - 61, 3, 18);
    for (let i = 0; i < 5; i++) {
      rect(ink, 102 - i * 3, h - 12 + 6 * i, 44 + 6 * i, 6);
      rect(peach, 102 - i * 3, h - 12 + 6 * i, 44 + 6 * i, 2);
    }
    ctx.restore();
  }
  for (const [left, heights] of [
    [-37,[416,471,492,451,488]],
    [757,[456,550,494]],
    [1488,[548,499,472,459,501,485]],
    [2516,[492,444,468,474]],
  ]) {
    heights.forEach((y, i) => stoop(left + i * 157, y, [brick,sienna,brick,'#d6623d'][i%4], i%3 !== 0));
  }

  // Green canopies against the burnt brick. Leaves are cut marks.
  for (const [x, y, k] of [[202,631,1],[727,618,.87],[1112,681,.78],[1332,566,1.18],[1503,655,.97],[1903,618,.94],[2444,547,1.12],[2710,656,.76]]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    const trunk = (878 - y) / k;
    path(ink, 'M-15 ' + trunk + 'L-9 152L-91 58L-7 126L0 -4L8 115L98 30L11 135L16 ' + trunk + 'Z');
    for (let i = 0; i < 13; i++) {
      const a = i * 2.41, dx = Math.cos(a) * 84, dy = Math.sin(a) * 62 + 33;
      disk(ink, dx, dy, 55);
      disk(sea, dx - 8, dy - 19, 43);
      for (let j = 0; j < 8; j++) {
        const x0 = dx - 55 + random() * 62, y0 = dy - 54 + random() * 30;
        path(random() < .7 ? mist : sun, 'M' + x0 + ' ' + y0 + 'l7 -9l16 -6l-12 11Z');
      }
    }
    ctx.restore();
  }
  rect(ink, 0, 878, 3000, 22);
  rect(peach, 0, 877, 3000, 4);
  // Gas lights and railings.
  for (let x = 0; x < 3000; x += 12) {
    rect(ink, x, 844 + (x % 60 === 0 ? -8 : 0), 3, 38);
    disk(ink, x + 1.5, 844, 3);
  }
  rect(ink, 0, 850, 3000, 3);
  for (let x = 93; x < 3000; x += 392) {
    ctx.save();
    ctx.translate(x, 877);
    path(ink, 'M-10 0L-7 -20H-3V-106L-11 -131L0 -147L11 -131L3 -106V-20H7L10 0Z');
    path(sun, 'M-7 -130L-3 -111H3L7 -130Z');
    rect(ink, -15, -133, 30, 4);
    ctx.restore();
  }
  ctx.restore();
}

export function viaduct(ctx) {
  ctx.save();
  const { rect, pen, path, disk } = plate(ctx);
  // Steel arches pass in front of the houses. Open webs keep the street visible.
  for (let x = 45; x <= 3200; x += 490) {
    ctx.save();
    ctx.translate(x, 0);
    for (const side of [-1,1]) {
      ctx.save();
      ctx.scale(side, 1);
      path(ink, 'M0 671H246Q76 717 42 863H0Z');
      path(blue, 'M36 682H162Q72 731 36 798Z');
      path(ink, 'M47 695H127L47 754Z');
      pen(sea, 3, 'M44 800Q99 708 218 677');
      ctx.restore();
    }
    path(ink, 'M-41 900V682H41V900Z');
    rect(blue, -28, 681, 50, 215);
    rect(sea, -34, 699, 5, 180);
    rect(mist, -42, 677, 4, 218);
    rect(ink, -57, 871, 114, 29);
    rect(blue, -57, 871, 70, 9);
    rect(ink, -61, 672, 122, 21);
    rect(blue, -55, 680, 82, 4);
    for (let i = 0; i < 5; i++) {
      const y = 700 + i * 34;
      pen(ink, 5, 'M-27 ' + y + 'l47 34m0 -34l-47 34');
      disk(mist, -34, y + 5, 2);
      disk(blue, 30, y + 5, 2);
    }
    ctx.restore();
  }
  rect(ink, 0, 600, 3000, 19);
  rect(mist, 0, 600, 3000, 3);
  rect(blue, 0, 612, 3000, 6);
  rect(ink, 0, 657, 3000, 18);
  rect(sea, 0, 661, 3000, 4);
  for (let x = -60; x < 3000; x += 98) {
    ctx.save();
    ctx.translate(x, 617);
    path(ink, 'M-14 0H11L53 33L88 0H109L63 46H35Z');
    path(blue, 'M-10 0H2L45 37H35ZM92 0H100L60 37H53Z');
    rect(ink, -7, -4, 14, 53);
    disk(mist, 0, 0, 2);
    disk(mist, 0, 44, 2);
    ctx.restore();
  }
  ctx.restore();
}

// The running gear stays exposed beneath the car skirts. Both the outer tires
// and the little pale crescents on the sidewalls read even in a reduced print.
export function train(ctx) {
  const { rect, path, disk, pen, random } = plate(ctx, 1934);
  const black = '#08242b', enamel = '#fc5532', shadow = '#a62c1c';
  function bogie(x) {
    rect(black, x - 60, -36, 120, 23);
    for (const dx of [-26,26]) {
      const axle = x + dx;
      disk(black, axle, -21, 21);
      disk(blue, axle, -21, 14);
      disk(mist, axle, -21, 10);
      disk(ink, axle, -21, 7);
      disk(white, axle - 1, -22, 3);
      pen(mist, 1.5, 'M' + (axle - 17) + ' -16q2 9 13 12');
    }
    rect(blue, x - 35, -33, 70, 6);
    rect(black, x - 7, -31, 14, 13);
  }

  function passengers(x) {
    ctx.save();
    ctx.translate(x, -76);
    rect(black, -4, -38, 61, 43);
    rect(sun, 0, -35, 54, 35);
    rect('#ec9f3f', 2, -32, 49, 13);
    rect(shadow, 26, -35, 2, 35);
    for (let i = 0; i < 2; i++) {
      const n = random();
      if (n < .25) continue;
      const body = n < .48 ? blue : ink;
      ctx.save();
      ctx.translate(13 + i * 26, 0);
      if (random() < .5) ctx.scale(-1, 1);
      ctx.scale(1, .77 + n*.42);
      disk(body, 0, -17, 5);
      if (n > .74) disk(body, -4, -20, 4);
      path(body, 'M-11 0Q-11 -7 -3 -10V-15L4 -17L6 -15L4 -14L2 -11L10 -7L13 0Z');
      if (n > .56 && n < .69) path(red, 'M-5 -20Q-4 -26 3 -23L5 -21L10 -19H-5Z');
      if (n > .84) path(body, 'M0 -18Q-12 -25 -10 -6L1 -8Z');
      if (n > .27 && n < .4) path(paper, 'M1 0L-6 -13L5 -10L13 -14L10 -1Z');
      ctx.restore();
    }
    path('#fff7d85c', 'M0 0L18 -35H27L7 0ZM32 -8L46 -35H50Z');
    ctx.restore();
  }

  function door(x) {
    ctx.save();
    ctx.translate(x, 0);
    rect(shadow, 0, -116, 47, 87);
    rect(red, 2, -114, 43, 81);
    rect(ink, 23, -116, 1.5, 85);
    for (const d of [5,27]) {
      rect(ink, d, -108, 15, 46);
      rect(mist, d + 1, -106, 12, 38);
      rect(blue, d + 1, -80, 12, 12);
      path(white, 'M' + (d + 2) + ' -89l10 -13v8l-10 13Z');
      rect(white, d, -54, 15, 3);
    }
    rect(paper, 0, -32, 47, 2);
    ctx.restore();
  }

  ctx.save();
  ctx.lineJoin = 'round';
  for (let i = 0; i < 3; i++) {
    // Bellows and the rooftop vents.
    if (i < 2) {
      rect(black, -497, -125, 32, 84);
      for (let k = -495; k < -467; k += 5) rect(blue, k, -122, 2, 68);
    }
    path(ink, 'M-459 -139L-447 -149H-319L-308 -137ZM-292 -137L-281 -152H-207L-195 -137Z');
    rect(mist, -445, -148, 117, 3);
    rect(mist, -279, -151, 67, 3);
    rect(black, -447, -67, 374, 54);
    rect(blue, -288, -28, 97, 12);
    bogie(-396);
    bogie(-82);
    ctx.save();
    if (i) {
      ctx.beginPath();
      ctx.rect(-480, -141, 473, 115);
      ctx.clip();
    }
    path(shadow, 'M-480 -40V-115Q-480 -141 -454 -141H-91Q-47 -141 -29 -112L-5 -75Q1 -64 -4 -51L-18 -28H-466Z');
    path(enamel, 'M-480 -43V-112Q-480 -141 -452 -141H-95Q-42 -141 -28 -112L-3 -74Q0 -60 -6 -49H-460Z');
    path(white, 'M-480 -66V-113Q-480 -141 -455 -141H-91Q-46 -141 -28 -112L-6 -79L-93 -66Z');
    path(ink, 'M-480 -68V-111Q-480 -123 -469 -123H-49Q-31 -119 -20 -99L-7 -80L-94 -68Z');
    path(blue, 'M-480 -118Q-477 -134 -454 -135H-102Q-71 -135 -55 -129H-459Z');
    path(paper, 'M-479 -56H-140Q-91 -55 -13 -78L-9 -72Q-60 -49 -147 -49H-479Z');
    pen(sun, 3, 'M-480 -42H-119Q-69 -42 -40 -54');
    ctx.restore();
    // Only the front car has a slanted nose. The coaches are square where
    // they meet the bellows, with an extra window at the end.
    if (i) {
      rect(white, -110, -141, 103, 52);
      rect(blue, -110, -135, 103, 6);
      rect(ink, -111, -123, 104, 57);
      rect(enamel, -111, -68, 104, 34);
      rect(shadow, -111, -38, 104, 10);
      rect(paper, -148, -56, 141, 7);
      rect(sun, -119, -44, 112, 3);
      rect(sun, -47, -110, 33, 34);
      path(blue, 'M-44 -76Q-41 -86 -33 -87Q-25 -87 -24 -76Z');
      disk(blue, -33, -92, 6);
    }
    for (const x of [-405,-292,-228,-164]) passengers(x);
    // A winged roundel at the belt line and a fan's pennant at the last window.
    disk(paper, -200, -52, 13);
    disk(red, -200, -52, 9);
    disk(paper, -200, -52, 6);
    path(red, 'M-198 -52L-192 -56V-48Z');
    if (!i) {
      pen(ink, 1.6, 'M-242 -76L-249 -106');
      path(red, 'M-249 -106L-268 -96L-246 -95Z');
      pen(paper, 1.5, 'M-248 -103L-262 -98');
    }
    door(-344);
    door(-103);
    // Destination blind and channel stripes.
    rect(sun, -465, -110, 47, 18);
    pen(ink, 2.25, 'M-454 -104Q-455 -106 -458 -106C-463 -106 -463 -96 -458 -96Q-455 -96 -454 -98M-452 -95L-448 -106H-447L-443 -95M-450 -99H-445M-442 -107L-438 -96H-437L-433 -107M-423 -106H-430V-96H-423M-430 -101H-424');
    rect(paper, -465, -83, 47, 2);
    rect(paper, -465, -79, 47, 2);
    if (!i) {
      // Raked windshield, the driver's cap and the white-hot headlamp.
      path(mist, 'M-50 -113H-37L-16 -83L-50 -78Z');
      path(white, 'M-48 -91L-37 -109L-31 -100L-45 -82Z');
      disk(ink, -41, -93, 5);
      path(ink, 'M-47 -97L-48 -101L-31 -98L-38 -96ZM-37 -91L-39 -88L-28 -81L-49 -77L-47 -85Z');
      disk(shadow, -13, -62, 13);
      disk(sun, -11, -63, 10);
      disk(white, -8, -63, 7);
      rect(ink, -38, -41, 31, 8);
      rect(paper, -38, -42, 31, 3);
    }
    rect(blue, -462, -32, 296, 5);
    ctx.translate(-490, 0);
  }
  ctx.restore();
}
