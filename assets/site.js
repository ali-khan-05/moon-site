(function () {
  'use strict';
  var root = document.documentElement;
  root.classList.add('js');
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  var TAU = Math.PI * 2;

  /* ---------- The sky: crisp stars and shooting stars ---------- */

  // The app's own star colours.
  var TINTS = ['255,255,255', '220,230,255', '201,219,255', '255,241,214', '255,227,196', '255,217,230', '214,255,244'];
  var live = layer(), sky = layer(); // each goes in at the back, so the still sky is last
  var ground = sky.getContext('2d'), air = live.getContext('2d');
  var W, H, D, stars = [], shooters = [], nextShot = 1400, last = 0, paused = false, frame = 0;

  function layer() {
    var c = document.createElement('canvas');
    c.className = 'sky';
    c.setAttribute('aria-hidden', 'true');
    document.body.insertBefore(c, document.body.firstChild);
    return c;
  }

  // The same sky on every visit.
  function seeded(a) {
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function paintGround() {
    // Drawn per pixel with a little noise, so the soft light never shows rings.
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var g = c.getContext('2d'), img = g.createImageData(W, H), px = img.data, i = 0;
    var cx = W * (W > 896 ? 0.68 : 0.5), cy = H * 0.3, rx = Math.max(W * 0.62, 420), ry = H * 0.85;
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++, i += 4) {
      var dx = (x - cx) / rx, dy = (y - cy) / ry, f = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy));
      f = f * f * (3 - 2 * f);
      var n = Math.random();
      px[i] = 10 + 13 * f + n; px[i + 1] = 11 + 15 * f + n; px[i + 2] = 14 + 21 * f + n; px[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    ground.imageSmoothingEnabled = false;
    ground.drawImage(c, 0, 0, W * D, H * D);
  }

  function star(ctx, s, alpha) {
    ctx.fillStyle = 'rgba(' + s.tint + ',' + alpha + ')';
    if (s.r < 0.75) {
      // Small stars sit exactly on the pixel grid, so they stay sharp points.
      var side = Math.max(1, Math.round(s.r * 2 * D));
      ctx.fillRect(Math.round(s.x * D), Math.round(s.y * D), side, side);
      return;
    }
    var x = s.x * D, y = s.y * D, r = s.r * D;
    if (s.glint) {
      var halo = ctx.createRadialGradient(x, y, 0, x, y, r * 6);
      halo.addColorStop(0, 'rgba(' + s.tint + ',' + alpha * 0.4 + ')');
      halo.addColorStop(0.35, 'rgba(' + s.tint + ',' + alpha * 0.1 + ')');
      halo.addColorStop(1, 'rgba(' + s.tint + ',0)');
      ctx.fillStyle = halo;
      ctx.fillRect(x - r * 6, y - r * 6, r * 12, r * 12);
      ctx.fillStyle = 'rgba(' + s.tint + ',' + alpha + ')';
    }
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    if (s.glint) {
      var l = s.glint * D * (0.6 + 0.4 * alpha), w = 0.6 * D;
      ctx.fillStyle = 'rgba(' + s.tint + ',' + alpha * 0.7 + ')';
      ctx.beginPath();
      ctx.moveTo(x - l, y); ctx.lineTo(x, y - w); ctx.lineTo(x + l, y); ctx.lineTo(x, y + w);
      ctx.moveTo(x, y - l); ctx.lineTo(x + w, y); ctx.lineTo(x, y + l); ctx.lineTo(x - w, y);
      ctx.fill();
    }
  }

  function build() {
    W = window.innerWidth; H = window.innerHeight; D = Math.min(window.devicePixelRatio || 1, 3);
    [sky, live].forEach(function (c) { c.width = W * D; c.height = H * D; });
    paintGround();
    stars = [];
    var rand = seeded(0x4d6f6f6e), count = Math.round(W * H / 1050);
    for (var i = 0; i < count; i++) {
      var x = rand() * W, y = rand() * H, tint = rand(), m = rand(), a = rand(), t = rand();
      // Two in five gather along a loose band across the sky.
      if (i % 5 < 2) y = H * (0.78 - 0.62 * x / W) + (rand() + rand() + rand() - 1.5) * H * 0.3;
      var s = { x: x, y: y, tint: TINTS[tint < 0.62 ? 0 : 1 + Math.floor((tint - 0.62) / 0.38 * 6)] };
      if (m < 0.8) { s.r = 0.5; star(ground, s, 0.1 + 0.36 * a * a); }
      else if (m < 0.94) { s.r = 0.8; s.bright = 0.35 + 0.45 * a; s.seen = 1; stars.push(s); }
      else {
        s.r = m < 0.984 ? 1.05 : 1.45;
        s.glint = m < 0.984 ? 0 : 7 + 8 * a;
        s.bright = 0.7 + 0.3 * a; s.period = 3100 + 4000 * t; s.phase = a * TAU; s.seen = 1;
        stars.push(s);
      }
    }
    moved = true;
    paintAir(performance.now());
  }

  function shoot(delay) {
    var angle = (16 + Math.random() * 18) * Math.PI / 180;
    shooters.push({
      x: W * (Math.random() * 0.75 - 0.1), y: H * Math.random() * 0.5,
      dx: Math.cos(angle), dy: Math.sin(angle),
      tail: 130 + Math.random() * 110, travel: Math.min(W, 900) * (0.5 + Math.random() * 0.3),
      born: performance.now() + (delay || 0), life: 1500 + Math.random() * 700,
      tint: TINTS[[1, 3, 6, 0][Math.floor(Math.random() * 4)]]
    });
  }

  // Stars fade out behind words, so none is ever mistaken for a full stop.
  var words = [], moved = true, first = true, range = document.createRange();
  function findWords() {
    words = [];
    document.querySelectorAll('h1,h2,h3,p,li,dt,dd,summary,.pill,.soft,.top a,.foot a,.habits .name,.habits .detail,.week li,.cells,.months span,.legend').forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > H || !r.height) return;
      if (el.matches('.cells,.legend')) { words.push(r); return; }
      range.selectNodeContents(el);
      [].push.apply(words, range.getClientRects());
    });
  }
  function behindWords(s) {
    var pad = 4 + (s.glint || 0);
    return words.some(function (r) {
      return s.x > r.left - pad && s.x < r.right + pad && s.y > r.top - pad / 2 && s.y < r.bottom + pad / 2;
    });
  }
  window.addEventListener('scroll', function () { moved = true; if (calm.matches || paused) paintAir(0); }, { passive: true });
  document.addEventListener('toggle', function () { moved = true; if (calm.matches || paused) paintAir(0); }, true);
  if (document.fonts) document.fonts.ready.then(function () { moved = true; if (calm.matches) paintAir(0); });

  function paintAir(now) {
    air.clearRect(0, 0, live.width, live.height);
    if (moved) { findWords(); moved = false; }
    var ease = first || calm.matches || paused ? 1 : 0.22;
    first = false;
    stars.forEach(function (s) {
      s.seen += ((behindWords(s) ? 0 : 1) - s.seen) * ease;
      if (s.seen < 0.02) return;
      var k = !s.period ? 1 : calm.matches ? 0.7 : 0.5 + 0.5 * Math.sin(now / s.period * TAU + s.phase);
      star(air, s, s.seen * s.bright * (0.45 + 0.55 * k));
    });
    shooters = shooters.filter(function (s) { return now < s.born + s.life; });
    shooters.forEach(function (s) {
      var u = (now - s.born) / s.life;
      if (u < 0) return;
      var gone = 1 - Math.pow(1 - u, 2.2);
      var a = Math.min(1, u / 0.15, (1 - u) / 0.35), tail = s.tail * Math.min(1, u / 0.25);
      var hx = (s.x + s.dx * s.travel * gone) * D, hy = (s.y + s.dy * s.travel * gone) * D;
      var tx = hx - s.dx * tail * D, ty = hy - s.dy * tail * D, w = 0.9 * D;
      var g = air.createLinearGradient(tx, ty, hx, hy);
      g.addColorStop(0, 'rgba(' + s.tint + ',0)');
      g.addColorStop(0.7, 'rgba(' + s.tint + ',' + a * 0.45 + ')');
      g.addColorStop(1, 'rgba(255,255,255,' + a + ')');
      air.fillStyle = g;
      air.beginPath();
      air.moveTo(tx, ty); air.lineTo(hx + s.dy * w, hy - s.dx * w); air.lineTo(hx - s.dy * w, hy + s.dx * w);
      air.fill();
      air.fillStyle = 'rgba(255,255,255,' + a + ')';
      air.beginPath(); air.arc(hx, hy, 1.2 * D, 0, TAU); air.fill();
    });
  }

  function run(now) {
    frame = requestAnimationFrame(run);
    // Twinkling is slow, so it needs few frames; a shooting star gets them all.
    if (!shooters.length && now - last < 60) return;
    nextShot -= Math.min(now - last, 100);
    last = now;
    if (nextShot <= 0) { shoot(); nextShot = 3500 + Math.random() * 5000; }
    paintAir(now);
  }
  function play() {
    cancelAnimationFrame(frame);
    if (calm.matches || paused || document.hidden) { shooters = []; paintAir(0); return; }
    last = performance.now();
    frame = requestAnimationFrame(run);
  }

  build(); play();
  var resizing;
  window.addEventListener('resize', function () {
    // Phones resize as the address bar slides away; the sky need not follow.
    if (window.innerWidth === W && Math.abs(window.innerHeight - H) < 140) return;
    clearTimeout(resizing); resizing = setTimeout(build, 120);
  });
  document.addEventListener('visibilitychange', play);
  calm.addEventListener('change', play);

  var toggle = document.querySelector('.still');
  if (toggle) {
    toggle.hidden = false;
    toggle.addEventListener('click', function () {
      paused = !paused;
      toggle.textContent = paused ? 'Play star animation' : 'Pause star animation';
      play();
    });
  }

  /* ---------- Tonight: log a habit and the moon fills ---------- */

  var demo = document.querySelector('.tonight');
  if (!demo) return;
  var box = demo.querySelector('.moonbox'), phase = demo.querySelector('.phase');
  var count = demo.querySelector('.count'), detail = demo.querySelector('.status .detail');
  var spelled = ['no', 'one', 'two', 'three', 'four', 'five'];

  // The app's moon shadow (lib/terminator), run by the browser at screen density.
  var SHADE = [
    'precision highp float;uniform float f,px;uniform vec2 size;',
    'const float R=100.,REACH=.6981317,PEAK=.32,SOFT=.1570796;',
    'void main(){',
    ' vec2 p=(gl_FragCoord.xy/size*2.-1.)*R;p.y=-p.y;',
    ' float edge=clamp((R-length(p))/px+.5,0.,1.);if(edge<=0.){gl_FragColor=vec4(0.);return;}',
    ' float ball=sqrt(max(1.-dot(p,p)/(R*R),0.));',
    ' float seen=.11*mix(.5,1.,ball);',
    ' vec4 unlit=mix(vec4(.0314,.0353,.051,1.),vec4(.0706,.0824,.1098,1.),ball)*(1.-seen);',
    ' unlit.rgb+=(fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;',
    ' if(f<=0.){gl_FragColor=unlit*edge;return;}',
    ' float t=asin(clamp(2.*f-1.,-1.,1.)),st=sin(t),w=sqrt(max(R*R-p.y*p.y,.0001));',
    ' float slope=st*p.y/w,across=(p.x-st*w)/sqrt(1.+slope*slope);',
    ' float shadow=f>=1.?0.:clamp(across/px+.5,0.,1.);',
    ' float lon=asin(clamp(p.x/w,-1.,1.)),k=clamp(1.-(t-lon)/REACH,0.,1.);',
    ' float s=clamp((1.-f)/.15,0.,1.),strength=s*s*(3.-2.*s);',
    ' float b=clamp(1.-(t-lon)/SOFT,0.,1.),band=b*b,dim=PEAK*k*k;',
    ' gl_FragColor=unlit*mix((dim+(1.-dim)*band)*strength,1.,shadow)*edge;}'
  ].join('\n');

  var draw = (function () {
    var c = document.createElement('canvas'), g = c.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
    var plain = box.querySelector('path');
    var fallback = function (f) { plain.setAttribute('d', dark(f, 100)); };
    if (!g) return fallback;
    var p = g.createProgram();
    [[g.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'], [g.FRAGMENT_SHADER, SHADE]].forEach(function (s) {
      var h = g.createShader(s[0]); g.shaderSource(h, s[1]); g.compileShader(h); g.attachShader(p, h);
    });
    g.linkProgram(p);
    if (!g.getProgramParameter(p, g.LINK_STATUS)) return fallback;
    g.useProgram(p);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    var a = g.getAttribLocation(p, 'a');
    g.enableVertexAttribArray(a); g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0);
    var uf = g.getUniformLocation(p, 'f'), upx = g.getUniformLocation(p, 'px'), us = g.getUniformLocation(p, 'size');
    box.appendChild(c);
    box.classList.add('gpu');
    c.addEventListener('webglcontextlost', function () { box.classList.remove('gpu'); c.remove(); draw = fallback; draw(shown); });
    return function (f) {
      var n = Math.round(box.clientWidth * (window.devicePixelRatio || 1));
      if (c.width !== n) { c.width = c.height = n; g.viewport(0, 0, n, n); }
      g.uniform1f(uf, f); g.uniform1f(upx, 200 / n); g.uniform2f(us, n, n);
      g.drawArrays(g.TRIANGLES, 0, 3);
    };
  })();

  // The unlit part of a moon that fills from the left.
  function dark(f, r) {
    if (f >= 1) return 'M0 0';
    var x = Math.abs(1 - 2 * f) * r;
    return 'M' + r + ' 0A' + r + ' ' + r + ' 0 0 1 ' + r + ' ' + 2 * r + 'A' + x + ' ' + r + ' 0 0 ' + (f < 0.5 ? 1 : 0) + ' ' + r + ' 0Z';
  }

  // The app's glide: a spring that carries its speed when you press again.
  var from = 0.7, to = 0.7, speed = 0, t0 = 0, gliding, OMEGA = 0.007, shown = 0.7;
  function at(t) {
    var a = from - to, b = speed + OMEGA * a, e = Math.exp(-OMEGA * t);
    return { f: to + (a + b * t) * e, v: (b - OMEGA * (a + b * t)) * e };
  }
  function glide(target) {
    var now = performance.now(), here = gliding ? at(now - t0) : { f: to, v: 0 };
    cancelAnimationFrame(gliding);
    from = here.f; speed = here.v; to = target; t0 = now;
    if (calm.matches) { gliding = 0; shown = to; draw(to); return; }
    (function step() {
      var t = performance.now() - t0;
      if (t > 1200) { gliding = 0; shown = to; draw(to); return; }
      shown = Math.min(1, Math.max(0, at(t).f));
      draw(shown);
      gliding = requestAnimationFrame(step);
    })();
  }

  var habits = [].map.call(demo.querySelectorAll('.habits button'), function (b) {
    return {
      el: b, target: +b.dataset.target, step: +b.dataset.step, done: +b.dataset.done, unit: b.dataset.unit,
      line: b.querySelector('.detail'), verb: b.querySelector('.verb'),
      moon: b.querySelector('.small-dark'), segments: b.querySelectorAll('.ring path')
    };
  });

  function update(byHand) {
    var sum = 0, done = 0;
    habits.forEach(function (h) {
      var ratio = h.done / h.target, full = ratio >= 1;
      sum += ratio; done += full;
      h.line.textContent = h.done + ' of ' + h.target + ' ' + h.unit;
      h.verb.textContent = full ? 'Clear' : 'Log';
      h.moon.setAttribute('d', dark(ratio, 14));
      h.el.classList.toggle('done', full);
      [].forEach.call(h.segments, function (s, i) { s.classList.toggle('on', i < h.done / h.step); });
    });
    var f = sum / habits.length, left = habits.length - done, pct = Math.round(f * 100);
    if (left && pct === 100) pct = 99;
    phase.textContent = f <= 0 ? 'New moon' : !left ? 'Full moon' : f < 0.48 ? 'Waxing crescent' : f < 0.52 ? 'First quarter' : 'Waxing gibbous';
    count.textContent = done + ' of ' + habits.length + ' complete';
    detail.textContent = left ? pct + '% of tonight · ' + spelled[left] + (left === 1 ? ' habit' : ' habits') + ' to full moon' : 'Nothing left tonight';
    box.querySelector('img').alt = 'The moon, ' + pct + '% lit';
    if (!byHand) { draw(f); return; }
    glide(f);
    // A full moon brings the night out, as it does in the app.
    if (!left && !calm.matches && !paused) { shoot(500); shoot(1100); shoot(1900); }
  }

  habits.forEach(function (h) {
    h.el.addEventListener('click', function () {
      h.done = h.done >= h.target ? 0 : Math.min(h.target, h.done + h.step);
      update(true);
    });
  });
  update(false);
  if ('ResizeObserver' in window) new ResizeObserver(function () { draw(shown); }).observe(box);
})();
