// The river. The three painted layers share a waterline at y = 0, and a
// unit on a layer corresponds to 1/1000 of the opening picture height.
// Painting the sub-pixel detail once lets the river reflect the same scene
// as the air, with a separate viewing ray and level of detail for each.
window.createBoston = function createBoston({ gl, quad }) {
  let seed = 6472;
  const random = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
  const pick = array => array[Math.floor(random() * array.length)];

  function paint(width, height, density, artist) {
    density = Math.min(density, gl.getParameter(gl.MAX_TEXTURE_SIZE) / width);
    const source = document.createElement('canvas');
    source.width = width * density;
    source.height = height * density;
    const ctx = source.getContext('2d');
    // The texture is uploaded upside down so that both axes increase in
    // the same directions as the world coordinates in the shader.
    ctx.scale(density, density);
    ctx.translate(width / 2, 0);

    function rect(x, y, w, h, color) {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    }
    function oval(x, y, w, h, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    function path(points, color, lineWidth) {
      ctx.beginPath();
      for (const [x, y] of points) ctx.lineTo(x, y);
      if (lineWidth) {
        ctx.strokeStyle = color;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
      } else {
        ctx.fillStyle = color;
        ctx.fill();
      }
    }
    function ramp(x, y, w, h, ...colors) {
      const gradient = ctx.createLinearGradient(x, y, x + w, y + h);
      colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
      return gradient;
    }
    artist({ ctx, rect, oval, path, ramp });
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    source.width = 0;
    return tex;
  }

  function skyline({ rect, oval, path, ramp }) {
    // Several banks of light and shadow, with the highest buildings and
    // their equipment drawn individually above the haze.
    function block(x, w, h, color, glass = false) {
      const left = x - w / 2;
      const right = x + w / 2;
      const side = x < 0 ? 1 : -1;
      const face = x + w * .5 * side;
      const depth = (.12 + random() * .22) * w;
      rect(left, 0, w, h, ramp(0, 0, 0, h, '#bc6955', color, color));
      rect(left, h - 3, w, 3, '#241a3240');
      rect(x - .24 * w, h, w * (.26 + random() * .3), 2 + random() * 6, color);
      if (random() < .5) rect(x + .1 * w, h, 1.2, random() * 16 + 3, color);
      const step = 4.1 + random() * 2;
      if (glass) {
        for (let k = left + 1; k < right - 1; k += 3.8) {
          rect(k, 0, 1.1, h, '#ffe6c92d');
          if (random() < .5) rect(k + 1, 0, 2, h, '#0a122b27');
        }
      }
      for (let y = h - 6; y > 18; y -= step) {
        if (random() < .1) continue;
        rect(left, y, w, 2, glass ? '#13132e37' : '#13132e5a');
        for (let k = left + 2; k < right - 3; k += 4.9) {
          const lit = random();
          if (lit < .11) rect(k, y, 2.8, 1.6, lit < .009 ? '#ffd299' : '#e999706e');
          if (lit > .78) rect(k, y - 1, 2.2, 3, '#00092328');
        }
      }
      rect(face, 0, -side * depth, h, ramp(0, 0, 0, h, '#c05e487a', '#ff995332', '#ffc18478'));
      rect(face, 0, -side * 1.35, h, '#ffbf84a0');
      rect(face - side * depth, 0, -side * 1.6, h, '#1b122c60');
      for (let y = h - 6; y > 30; y -= step) rect(face, y, -side * depth, 1, '#75394996');
    }
    for (let x = -1560; x < 1560; x += 28) {
      const h = Math.min(114 + random() * 119, 78 + Math.abs(x) * .7);
      block(x, 31 + random() * 32, h, pick(['#bd7064', '#c07465', '#dc8c63']));
    }
    for (let x = -1540; x < 1540; x += 35 + random() * 24) {
      const h = Math.min(95 + random() * 114, 67 + Math.abs(x) * .58);
      block(x, 42 + random() * 42, h, pick(['#8b5057', '#884e50', '#99575d']));
    }

    // The Prudential mast and mechanical crown.
    block(-524, 77, 313, '#3e3048', true);
    rect(-563, 286, 79, 16, '#31263b');
    rect(-563, 300, 79, 1.8, '#e6a279');
    rect(-553, 313, 57, 8, '#543444');
    for (let k = -551; k <= -495; k += 4.2) rect(k, 321, 1.2, random() * 9 + 1, '#563947');
    for (let i = 0; i < 3; ++i) rect(-527 + i * .95, 319, 5 - i * 1.9, 25 + 19 * i, '#4a3445');
    rect(-525, 381, 1.2, 18, '#604551');
    oval(-524, 399, 1.5, 1.5, '#ff5834');

    // The angled faces of the Hancock tower.
    path([[-381, 0], [-381, 334], [-314, 364], [-285, 354], [-285, 0]],
      ramp(0, 100, 0, 350, '#925258', '#473756', '#4c4260'));
    path([[-314, 0], [-314, 364], [-285, 354], [-285, 0]],
      ramp(0, 0, 0, 360, '#ab6258', '#cc7254', '#f5a569'));
    for (let x = -380; x < -285; x += 2.8) {
      const h = x < -314 ? (334 + (x + 381) * .447) : (364 - (x + 314) * .345);
      rect(x, 0, .7, h, '#16153593');
    }
    for (let y = 104; y < 333; y += 3.75) {
      const slope = (y - 16) / 318;
      path([[-381, y], [-314, y + slope * 30], [-285, y + slope * 20]], '#37223e9e', .69);
    }
    rect(-315, 0, 1.6, 363, '#ffb775');
    rect(-358, 0, 2.2, 343, '#32243b');
    block(-188, 55, 216, '#794659');
    block(-164, 32, 226, '#744052');
    block(-161, 23, 235, '#744052');
    path([[-167, 232], [-161, 253], [-154, 232]], '#723850');
    rect(-161, 248, 1, 24, '#6b3246');
    block(161, 67, 192, '#78455a');
    block(225, 48, 237, '#83515b', true);
    block(279, 79, 276, '#523748', true);
    block(283, 64, 288, '#523748', true);
    block(341, 62, 248, '#543448');
    block(359, 34, 302, '#643f54', true);
    block(390, 77, 250, '#62384e');
    block(445, 66, 264, '#59344e');
    block(541, 86, 317, '#44334a');
    block(541, 76, 324, '#42314b');
    for (let i = 0; i < 5; ++i) rect(515 + i * 12, 320, 1.6, 16 + random() * 26, '#523448');
    block(625, 71, 232, '#4d374d', true);
    for (let x = -1550; x < 1550; x += 35 + random() * 22) {
      const h = Math.min(82 + random() * 112, 61 + Math.abs(x) * .51);
      block(x, 30 + random() * 57, h, pick(['#603341', '#693c4b', '#462a43', '#623144']));
    }
    rect(-1550, 0, 3100, 159, ramp(0, 0, 0, 159, '#994537', '#e47c414f', '#ffa96100'));
    // The Esplanade, reduced to a broken edge of leaves and amber lamps.
    for (let x = -1550; x < 1550; x += 8) {
      const h = 20 + random() * 12;
      oval(x, h - 8, 9 + random() * 8, 7, '#472333');
      for (let i = 0; i < 8; ++i) {
        const k = random() * 16 - 8;
        oval(x + k, h - k * k * .06 + random() * 4, 4.1, 1.2 + 3 * random(), '#472333');
      }
    }
    rect(-1550, 0, 3100, 17, '#311b2a');
    for (let x = -1540; x < 1540; x += 41) {
      rect(x, 16, .8, 9, '#241629');
      oval(x, 25, 1.15, 1, '#ffbb6c');
      rect(x - 1, 15, 2.5, 1, '#ffbe7f63');
    }
  }

  function bridge({ ctx, rect, oval, path, ramp }) {
    const iron = '#1a1321';
    const trim = '#834236';
    // The upper chord is pitched very slightly to give the girders a
    // shallow camber. Vertical ties and rivets follow its projection.
    const piers = [-1710, -1230, -755, -280, 280, 755, 1230, 1710];
    for (let j = 1; j < piers.length; ++j) {
      const c = (piers[j - 1] + piers[j]) * .5;
      const r = (piers[j] - piers[j - 1]) * .5;
      const arc = s => 22 + 81 * Math.pow(Math.max(.001, 1 - s * s), .74);
      const chord = [];
      for (let k = -100; k <= 100; k++) chord.push([c + r * k / 100, arc(k / 100)]);
      path(chord, iron, 15);
      path(chord.map(([x, y]) => [x, y - 5]), '#3a2130', 2);
      path(chord.map(([x, y]) => [x, y + 6]), '#713528', 1.2);
      for (let i = -18; i < 18; i++) {
        const x = c + i * r / 18;
        const y = arc(i / 18);
        const w = r / 18;
        rect(x - 2, y + 3, 4, 113 - y, iron);
        rect(x - .5, y + 6, 1, 109 - y, '#63362c');
        path([[x, y + 6], [x + w, 115], [x + w, arc((i + 1) / 18) + 4], [x, 115]], iron, 1.8);
        oval(x, y, 1.1, 1.1, '#834937');
        oval(x + w / 2, arc((i + .5) / 18), 1.1, 1.1, '#834937');
      }
    }
    rect(-1550, 111, 3100, 18, iron);
    rect(-1550, 114, 3100, 4.8, '#2a1622');
    rect(-1550, 115, 3100, .7, trim);
    rect(-1550, 126, 3100, 1, '#82442f');
    for (let x = -1520; x < 1550; x += 6) {
      rect(x, 129, 1, 8, iron);
      if ((x + 1520) % 24 === 0) {
        rect(x - 1, 127, 2.7, 11, iron);
        rect(x - 1, 111, 2.5, 11, '#0d101e');
      }
    }
    rect(-1550, 136, 3100, 1.6, '#361a25');
    for (let x = -1524; x < 1550; x += 128) {
      rect(x - 1.25, 127, 2.5, 70, iron);
      rect(x - 2.3, 130, 4.6, 13, iron);
      path([[x - 11, 198], [x - 7, 194], [x, 191], [x + 7, 194], [x + 11, 198]], iron, 1.5);
      for (const s of [-1, 1]) {
        oval(x + s * 10, 201, 3.1, 4.2, '#ffd088');
        oval(x + s * 10, 198, 3.6, 1.35, '#2f1921');
        oval(x + s * 10, 205, 3.8, 1.2, '#482321');
      }
    }

    // Bevelled stone piers and the Longfellow's salt-and-pepper towers.
    for (const x of piers) {
      ctx.save();
      ctx.translate(x, 0);
      ctx.scale(x < 0 ? 1 : -1, 1);
      const stoneFace = ramp(-40, 0, 76, 0, '#151421', '#34212d', '#211624', '#613032', '#bc623b');
      path([[-48, -4], [-36, 58], [36, 58], [48, -4]], stoneFace);
      rect(-40, 54, 80, 6, iron);
      rect(-36, 59, 72, 7, stoneFace);
      path([[-42, 65], [-31, 111], [31, 111], [42, 65]], stoneFace);
      if (Math.abs(x) === 280) {
        rect(-35, 107, 70, 33, stoneFace);
        rect(-38, 121, 76, 8, iron);
        rect(-39, 128, 78, 2, '#5d322c');
        rect(-35, 138, 70, 6, '#1c131f');
        for (const k of [-14, 14]) {
          ctx.save();
          ctx.translate(k, 0);
          const spire = ramp(-16, 0, 32, 0, '#191521', '#4c2931', '#321d29', '#683230', '#dd8141');
          path([[-16, 142], [-13, 209], [13, 209], [16, 142]], spire);
          for (let y = 146; y < 207; y += 5.5) rect(-13, y, 26, .7, '#231422d0');
          rect(-14, 196, 28, 3, iron);
          rect(-15, 204, 30, 3, iron);
          rect(-13, 207, 26, 22, spire);
          for (let w = -9; w <= 9; w += 6) {
            rect(w - 1.6, 211, 3.2, 11, '#211521');
            oval(w, 222, 1.6, 2, '#211521');
          }
          oval(0, 228, 13.4, 11.5, spire);
          rect(-15, 226, 30, 3, iron);
          oval(0, 241, 2.7, 3.5, iron);
          ctx.restore();
        }
      }
      for (let y = 4; y < 112; y += 8) {
        const r = (y < 60 ? 48 : 43) - (y % 60) * .19;
        rect(-r, y, r * 2, 1.4, '#160f1faa');
        for (let k = -r + random() * 18; k < r; k += 19) rect(k, y, .9, 7, '#140d1e9a');
      }
      // Shallow relief on the centre of each granite pier.
      oval(0, 88, 10, 10, '#221827');
      oval(1.6, 88, 9.4, 9.4, '#754432');
      oval(1, 88, 8.8, 8.8, '#3e2530');
      rect(.5, 84, 1.1, 11, '#975038');
      path([[1.8, 86], [1.8, 93], [6.5, 86]], '#754132');
      path([[-5.6, 86], [0, 94], [0, 86]], '#6c392d');
      path([[-6, 85], [7, 85], [4, 82.5], [-4, 82.5]], '#a05434');
      rect(-47, 9, 94, 3, '#120e1b');
      ctx.restore();
    }
  }

  function cars({ ctx, rect, oval, path, ramp }) {
    ctx.translate(-864, 0);
    for (let i = 0; i < 6; i++) {
      rect(0, 10, 292, 5, '#161321');
      for (let x = 31; x < 260; x += 202) {
        rect(x - 12, 3, 36, 9, '#13101d');
        oval(x, 5, 5.2, 5.2, '#191421');
        oval(x + 17, 5, 5.2, 5.2, '#191421');
      }
      rect(75, 4, 132, 13, '#281526');
      path([[4, 10], [4, 50], [8, 55], [18, 57], [268, 57], [279, 54], [283, 50], [283, 10]],
        ramp(0, 10, 0, 47, '#750d17', '#ed1b18', '#e72018', '#f93414', '#99101b'));
      for (let x = 48; x < 275; x += 48) {
        rect(x, 12, .8, 34, '#710a172b');
        rect(x + .8, 12, .65, 34, '#ffd89734');
        rect(x - 5.2, 15, 10.4, 3.6, '#7f0c1a46');
      }
      rect(4, 13, 279, 1, '#ff9050');
      rect(5, 46, 277, 3, '#ff7038');
      rect(5, 49, 277, 3, '#51232f');
      path([[7, 52], [13, 57], [270, 57], [282, 52]], ramp(0, 52, 0, 5, '#4c3544', '#b86c54', '#ffc285'));
      for (const x of [45, 193]) {
        rect(x, 57, 53, 3.8, '#49303a');
        rect(x + 4, 61, 45, .9, '#ffc386');
      }
      for (let x = 24; x <= 264; x += 48) {
        const door = x === 168 || x === 264;
        if (door) {
          rect(x - 14, 12, 28, 35, '#4e2531');
          rect(x - 13, 13, 26, 33, '#bf5942');
        }
        rect(x - 14, 27, 28, 19, '#3f1b27');
        rect(x - 12.8, 29, 25.6, 15.6, '#ffb976');
        for (let k = -12; k < 12; k += 12) {
          rect(x + k, 29.6, 11.2, 14.7, ramp(0, 29, 0, 16, '#5f3442', '#ff9555', '#ffe595'));
          if (random() < .63) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(x + k, 29.6, 11.2, 14.7);
            ctx.clip();
            const w = x + k + 3.3 + random() * 4.5;
            const head = 33 + random() * 5;
            const lean = random() * 2 - 1;
            const coat = pick(['#391f2b', '#643433', '#422131', '#552337']);
            oval(w + lean, head, 2.1 + random() * .4, 2.9, coat);
            rect(w - 1.3, 29.7, 2.9, head - 30, coat);
            oval(w, 30, 4.1, head - 31, coat);
            ctx.restore();
          }
          rect(x + k, 42.4, 11.2, 1.8, '#ffe8a5');
          path([[x+k, 37], [x+k, 42], [x+k+5.5, 42]], '#ffdd8e76');
        }
        rect(x - .7, door ? 12 : 29, 1.4, door ? 34 : 16, '#552329');
      }
      rect(4, 10, 2, 41, '#7d1b22');
      rect(7, 24, 273, 1.25, '#da361f');
      rect(9, 9, 269, 2.3, '#86201f');
      oval(6, 20, 2.7, 2, '#ffd69b');
      ctx.translate(288, 0);
    }
  }

  const fragment = `#version 300 es
    precision highp float;
    in vec2 uv;
    out vec4 fragColor;
    uniform float time, aspect, pixel, detail;
    uniform sampler2D city, span, rail;

    const vec3 night = vec3(.003, .009, .025);
    const vec3 flame = vec3(1., .48, .115);
    const vec3 ice = vec3(.065, .52, 1.);
    float sat(float x) { return clamp(x, 0., 1.); }
    float sq(float x) { return x * x; }
    float bell(float x) { return exp(-x * x); }
    float between(float a, float b) { return smoothstep(a, b, time); }

    // Value noise, with no clocks or state between frames.
    float hash(vec2 p) {
      vec3 q = fract(p.xyx * vec3(.1031, .11369, .13787));
      q += dot(q, q.yzx + 19.19);
      return fract((q.x + q.y) * q.z);
    }
    float noise(vec2 p) {
      vec2 a = floor(p), f = fract(p);
      f = f * f * (3. - 2. * f);
      return mix(mix(hash(a), hash(a + vec2(1., 0.)), f.x),
                 mix(hash(a + vec2(0., 1.)), hash(a + 1.), f.x), f.y);
    }

    vec3 dawn(vec2 ray, vec2 sun, float water) {
      float height = sat(ray.y * 1.83);
      vec3 sky = mix(vec3(1., .50, .165), vec3(.986, .566, .33), smoothstep(.02, .45, height));
      sky = mix(sky, vec3(.42, .345, .523), smoothstep(.29, .95, height));
      sky = mix(sky, vec3(.16, .234, .43), smoothstep(.69, 1.22, height));
      vec2 q = ray * vec2(4., 38.) + vec2(time * .018, 3.);
      float fog = noise(q * .4);
      q.y += fog * 1.6 + sin(ray.x * 6.) * .39;
      float cloud = .48 * noise(q) + .27 * noise(q * 2.45 - 9.83) + .149 * noise(q * 5.7);
      if (water < .5 && detail > .5) cloud += .064 * noise(q * 13.) + .036 * noise(q * 30.);
      float thin = smoothstep(.46, .67, cloud);
      vec3 silver = mix(vec3(1., .73, .45), vec3(.985, .48, .34), height);
      vec3 bank = mix(silver, vec3(.27, .184, .344), smoothstep(.52, .9, cloud) * height);
      sky = mix(sky, bank, thin * (.30 + fog * .56));
      vec2 delta = ray - sun;
      float d = length(delta);
      sky *= 1. - .26 * smoothstep(.14, 1.25, abs(delta.x));
      sky += vec3(.51, .32, .035) * exp(-3.3 * d);
      sky += vec3(.42, .33, .115) * exp(-13. * d);
      float disk = 1. - smoothstep(.0472, .0472 + pixel * 1.25 + water * .004, d);
      return mix(sky, vec3(1.86, 1.52, .91) + .35 * (1. - d / .047), disk);
    }

    // Each plane is independent of the ray distortion. Sampling an explicit
    // mip level avoids derivative spikes on the moving waterline.
    vec4 layer(sampler2D tex, vec2 xy, vec2 size, float lod) {
      vec2 st = xy / size + vec2(.5, 0.);
      vec4 c = textureLod(tex, st, max(0., lod));
      c.a *= step(0., st.y) * step(st.y, 1.);
      return c;
    }

    float beat(float dt, float width) {
      return bell(dt / (dt < 0. ? width * .64 : width));
    }
    float windowPass() {
      return .96 * beat(time - .18, .052) + .81 * beat(time - .48, .067)
           + 1.05 * beat(time - .78, .058);
    }

    vec3 panorama(vec2 ray, float water, float scale, float cameraX,
                  float height, float travel, float portrait) {
      float distanceToRail = max(.035, 1. - travel);
      vec2 sun = vec2(-.003, .242);
      vec3 c = dawn(ray, sun, water);
      ray.x *= 1. + portrait * .385;
      float side = ray.x * distanceToRail + cameraX;
      vec2 b = vec2(side, ray.y * distanceToRail + height);
      float lod = log2(2000. * pixel / scale);
      vec2 cityRay = ray * (1. - travel * .162) + vec2(cameraX, height) * .162;
      cityRay.x *= 1. + .35 * portrait;
      vec4 buildings = layer(city, cityRay, vec2(3.1, .42), lod + 1.85 * water);
      float haze = exp(-3.6 * abs(ray.x)) * (.19 + .28 * bell((ray.y - .19) * 16.));
      buildings.rgb += vec3(1., .484, .065) * haze;
      c = mix(c, buildings.rgb, buildings.a);

      // A second set of ribs and a darker soffit reveal the bridge's
      // thickness as the film moves into the space underneath it.
      lod += log2(distanceToRail) + water * 1.65;
      vec2 back = b + ray * .124;
      vec4 farRib = layer(span, back, vec2(3.1, .25), lod);
      float ceiling = smoothstep(.112, .113, back.y) * (1. - smoothstep(.128, .129, b.y));
      // Intersect the viewer's ray with the underside, where diagonal
      // braces connect the two banks of trusses.
      float soffit = (.112 - height) / max(.002, ray.y);
      float u = soffit * ray.x + cameraX;
      vec2 girder = abs(fract(vec2(u * 23., (soffit - distanceToRail) * 29.) + .5) - .5);
      float braces = .5 + .5 * cos((u + 1.35 * soffit) * 265.);
      vec3 underside = vec3(.068, .038, .066) + vec3(.08, .028, .014) * sq(sq(braces));
      underside *= .36 + .62 * smoothstep(.022, .115, min(girder.x, girder.y));
      c = mix(c, farRib.rgb * vec3(.85, .72, .71), farRib.a * (1. - smoothstep(.126, .129, back.y)));
      c = mix(c, underside, ceiling);
      float trainX = .012 + .160 * (time - .78) - .024;
      vec2 carRay = b + ray * .019 - vec2(trainX + .864, .127);
      vec4 car = layer(rail, carRay, vec2(1.728, .067), lod - .18);
      car.a *= step(-.864, carRay.x) * step(carRay.x, .864);
      float flash = windowPass();
      vec2 window = b - vec2(.012, .161);
      car.rgb += vec3(1.35, 1.04, .43) * flash * bell(length(window * vec2(87., 125.)));
      c = mix(c, car.rgb, car.a);

      vec4 steel = layer(span, b, vec2(3.1, .25), lod);
      c = mix(c, steel.rgb, steel.a);
      c += flame * .64 * flash * exp(-length(window * vec2(54., 78.)));
      c += vec3(.36, .116, .027) * exp(-10. * length(ray - sun));
      return c;
    }

    // Project the ripple field onto the horizontal water plane. Foreshortening
    // controls the upper frequency limit so the far bank resolves into haze.
    vec3 waves(vec2 p, float height, float travel) {
      float sine = max(.035, -p.y);
      float range = height / sine;
      float footprint = 56. * pixel * range / sine;
      float approach = between(1.28, 1.96);
      vec2 a = vec2(p.x * range, range + travel);
      vec2 k = a * vec2(28., 56.);
      // A band of fine capillary waves seen at a grazing angle.
      vec2 ripples = vec2(p.x * 27., 61. * log(.165 - min(0., p.y)) + travel * 32.);
      float weave = noise(ripples * .33 + time * .18) - .5;
      ripples.y += 2.5 * weave;
      float terracing = noise(ripples) - .5 + .62 * (noise(ripples * 1.83 + time * .13) - .5);
      float speed = time * .27;
      float grade = sat((-p.y - .01) * 5.4);
      float swell = noise(k * .31 + vec2(3., speed));
      float chop = noise(k * .68 + vec2(.7 * speed, 4.6)) - .5;
      k.y += 2.8 * swell + chop;
      float r = noise(k - vec2(.3 * speed, speed)) - .5;
      float s = noise(k * 2.45 + vec2(speed, r + speed)) - .5;
      float u = noise(k * 5.72 + vec2(.5 * speed, s - speed)) - .5;
      float v = noise(k * 11.3 - speed) - .5;
      r *= 1. - smoothstep(.27, .95, footprint);
      s *= 1. - smoothstep(.27, .95, footprint * 2.45);
      u *= 1. - smoothstep(.27, .95, footprint * 5.72);
      v *= 1. - smoothstep(.27, .95, footprint * 11.3);
      float broad = (swell - .5) * .55 + chop * .72 + r;
      float fine = s * .61 + u * .28 * grade + v * .18 * grade * detail;
      broad = mix(broad, terracing * 1.3, .32);
      fine = mix(fine, terracing, .48 * (1. - approach));
      return vec3(broad + fine, chop + s + u * .61, broad - fine) * smoothstep(.002, .105, -p.y);
    }

    // The hook is three strokes on one ridge. The blue return travels along
    // the reverse face of the same fold, peeling away as the lens submerges.
    float line(vec2 p, vec2 a, vec2 b) {
      vec2 d = b - a;
      float k = sat(dot(p - a, d) / dot(d, d));
      return length(p - a - d * k);
    }
    vec3 extraBeat(vec2 p, float portrait, float separation) {
      float echo = beat(time - 1.08, .127);
      float flash = windowPass() + 1.2 * echo;
      float chase = between(1.06, 1.63);
      float size = (.047 + .061 * chase + .13 * between(1.63, 2.44)) * (1. - .32 * portrait);
      p.x += size * (.072 * sin(time * 22.) + .025 * cos(time * 37.)) * (1. - chase);
      p /= size;
      p.y += (.021 * sin(12. * p.x - time * 5.) + .011 * sin(25. * p.x + time * 3.));
      float spread = pixel * .59 / size + .015;
      vec2 elbow = vec2(.28, .044);
      vec2 turn = vec2(-.19, -.082);
      float d1 = line(p, vec2(-1., -.077), elbow);
      float d2 = line(p, elbow, turn);
      float d3 = line(p, turn, vec2(.78, -.012));
      float d = min(d1, min(d2, d3));
      float knot = exp(-length(p * vec2(3.9, 10.)));
      float streak = (bell(d / spread) + .19 * bell(d / .107)) * bell(p.x * 1.66);
      vec3 gold = mix(flame, vec3(1., .9, .59), streak * .64 + .3 * knot);
      vec3 light = (gold * streak * 1.88 + vec3(1.25, .92, .43) * knot) * (flash + .84 * chase);
      light += flame * (flash + .17 * chase) * .95 * exp(-length(p * vec2(1.85, 4.4)));
      p.y += (.30 + .06 * chase) + separation * 1.9;
      float echoLine = bell((p.y - p.x * .092) / (.027 + spread));
      light += ice * (echoLine + .24 * bell(p.y * 5.)) * bell(p.x * 1.72) *
               (1.48 * beat(time - 1.134, .132) + chase);
      return light;
    }

    void main() {
      vec2 p = (uv - .5) * vec2(aspect, 1.);
      float portrait = 1. - smoothstep(.53, 1.42, aspect);
      float scale = 1. - .157 * portrait;
      float slow = between(0., 1.45);
      float rush = between(1.05, 2.22);
      float dive = between(1.37, 1.96);
      float skim = between(1.62, 2.03);
      float under = between(1.89, 2.23);
      float split = between(2.01, 2.5);
      float cameraX = .023 * slow - .019 * dive;
      float travel = .074 * slow + .99 * pow(rush, 1.91);
      float height = .045 - .009 * slow - .032 * between(1.19, 1.99);
      float horizon = -.031 + .022 * slow + .055 * between(1.18, 1.91);
      float glintY = -.196 + .018 * between(0., 1.26) + .138 * between(1.20, 1.90)
                   + .182 * between(1.80, 2.48) + .070 * between(2.10, 2.50);
      float glintX = mix((.012 - cameraX) * scale / (1. + portrait * .385), -.02 * aspect, dive);
      float x = p.x - glintX;
      float curl = (.038 * sin(5.4 * x + .9) + .015 * sin(12. * x - time * 3.5)
                  + .008 * sin(20. * x - time * 8.)) * smoothstep(0., .22, abs(x));
      float crest = glintY + skim * curl;
      float surface = mix(horizon, crest, skim);
      vec2 ray = vec2(p.x, p.y - surface) / scale;
      float water = 1. - smoothstep(-pixel, pixel, p.y - surface);
      vec3 w = waves(ray, max(.014, height), travel * .47);
      vec2 reflected = ray;
      reflected.x += .038 * w.y * (1. - .69 * skim);
      reflected.y = max(.0, abs(ray.y) + w.x * (.092 + abs(ray.y) * .195) * (1. - .71 * skim));
      vec2 clearSky = vec2(p.x, p.y - mix(horizon, glintY - .06, skim)) / scale;
      vec2 look = mix(clearSky, reflected, water);
      vec3 c = panorama(look, water, scale, cameraX, height, travel, portrait);

      if (water > 0.) {
        float depth = -ray.y;
        vec3 tint = mix(vec3(.63, .50, .61), vec3(.077, .221, .47), dive);
        c *= mix(vec3(1.), tint, water);
        c += water * vec3(.026, .018, .061) * (1. + w.z);
        float streak = bell((p.x + w.y * .043) / (.027 + abs(depth) * .18));
        // The water absorbs more light as the angle of incidence steepens.
        float slope = smoothstep(-.19, .46, w.x - .16 * w.y);
        c *= 1. - water * smoothstep(.047, .41, depth) * (.41 + slope * .31);
        c += vec3(.023, .024, .051) * slope;
        float spark = smoothstep(.33, .69, w.x + .22 * w.z + .093 * streak);
        float edge = bell((w.x - .33) * 12.) * sat(w.z + .25);
        c += water * streak * (flame * (.164 + .48 * edge) + vec3(1.35, .905, .39) * spark)
             * (1. - .91 * dive);
        c += ice * (.065 + .17 * edge) * water * dive;
      }

      float d = p.y - crest;
      // The front face of the selected ridge reflects the dark iron above
      // the river. Preserve a sliver of darkness around the four glints.
      float ridgeY = d - .004 * sin(35. * x - time * 3.1) - .0021 * sin(65. * x + time);
      float shadow = bell((ridgeY + .006 + w.y * .008) / .024) * bell(x / .125);
      shadow *= .94 + .22 * w.x;
      c *= 1. - shadow * .98 * (1. - skim);
      c += flame * bell((ridgeY - .002) / .0016) * .42 * bell(x / .076) * (1. - skim);
      float ridge = d + (w.y * .0034 + .009 * sin(x * 14. - time * 4.)) * skim;
      float bow = .47 * split * (1. - .54 * portrait);
      float arc = d - bow * x * x;
      float blueArc = d + .39 * split + .64 * bow * x * x;
      if (skim > 0.) {
        // The last polished face of the crest briefly magnifies the
        // reflection. Different normals stretch its roof and its base.
        float localY = -ridge * 2.32 + .005 * w.y;
        vec2 miniature = vec2(x * 1.49 + .008 * w.z + .191, localY);
        vec2 train = miniature - vec2(.160 * (time - .78) - .012 + .864, .127);
        vec4 car = layer(rail, train, vec2(1.728, .067), 2.43);
        car.a *= step(-.864, train.x) * step(train.x, .864);
        float glint = bell((time - 1.91) / .106) * bell((x - .064) * 4.9);
        c = mix(c, car.rgb * vec3(.97, .82, .87), car.a * glint);
        c += flame * glint * .58 * bell((ridge + .05) * 308.);
        c += ice * skim * .47 * bell((ridge + .023) * 136.) * bell(x * 2.6);
      }
      float keep = 1. - smoothstep(.0, .85, under * 1.14 + .22 * abs(p.y) - .20 * bell(d * 6.));
      c = mix(night, c, keep);
      if (skim > 0.) {
        // Distinct optical paths in the polished surface and its underside.
        // The fine capillaries travel faster than the larger rolling crest.
        vec2 weave = vec2(x * 13. + time * 1.2, time * 4.);
        float grain = noise(weave) - .5;
        float eddy = noise(weave * 4.7 + 4.) - .5;
        float turn = smoothstep(-.26, .35, grain + .38 * eddy);
        arc += grain * .006 + eddy * .002;
        float depth = blueArc + .016 - grain * .012;
        float line1 = bell(arc * (250. + eddy * 80.));
        float line2 = bell(depth * 206.);
        float filament = bell((arc - .009 - grain * .022) * 520.);
        float caustic = bell((depth + .018 + grain * .026) * 405.);
        vec3 gold = flame * (turn * .83 + .24) * (line1 + .23 * bell(arc * 52.));
        vec3 blue = ice * (.83 - turn * .59) * (line2 + .32 * bell(depth * 28.));
        gold += vec3(1., .74, .34) * (.155 * filament + line1 * .26 * turn);
        blue += vec3(.28, .69, 1.) * (.24 * caustic + line2 * .19 * turn);
        c += skim * (gold + blue);
      }
      c += extraBeat(vec2(x, d), portrait, split);
      float end = between(2.025, 2.5);
      float leave = smoothstep(0., 1., end + sin(end * 3.14159) * (.29 * abs(x) + .48 * abs(d)));
      c = mix(c, night, leave);
      c *= 1. - .225 * smoothstep(.28, .76, length((uv - .5) * vec2(.94, 1.1))) * (1. - end);
      fragColor = vec4(c, 1.);
    }`;

  const shader = quad(fragment);
  const uniforms = {};
  for (const name of ['time', 'aspect', 'pixel', 'detail', 'city', 'span', 'rail']) {
    uniforms[name] = gl.getUniformLocation(shader, name);
  }
  const textures = [
    paint(3100, 420, 2, skyline),
    paint(3100, 250, 2, bridge),
    paint(1728, 67, 3, cars),
  ];
  gl.useProgram(shader);
  gl.uniform1i(uniforms.city, 0);
  gl.uniform1i(uniforms.span, 1);
  gl.uniform1i(uniforms.rail, 2);
  return function drawBoston(t, aspect, quality) {
    gl.useProgram(shader);
    gl.uniform1f(uniforms.time, t);
    gl.uniform1f(uniforms.aspect, aspect);
    gl.uniform1f(uniforms.pixel, 1 / gl.drawingBufferHeight);
    gl.uniform1f(uniforms.detail, quality);
    for (let i = 0; i < textures.length; ++i) {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, textures[i]);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
};
