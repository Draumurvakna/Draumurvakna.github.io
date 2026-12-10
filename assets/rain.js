/* 雨窗小展（amayado）首页扉页的雨滴。
   几颗水珠落在玻璃上，停一会儿，顺着玻璃滑下来，身后留下细小的水点，水点慢慢干掉。
   画在照片上层的 canvas 里。水珠像一枚小小的广角透镜：里面是身后一大片景物倒过来的影像，
   边缘一圈细暗线、下沿最重，左上沿一道细亮弧，和照片里原有的水珠一个样子。
   系统设置了「减少动态效果」时不播放；照片不在屏幕上、页面切到后台时暂停。
   地址带 ?static 时（截图用）只画一帧静止的画面。 */
(function () {
  'use strict';
  var plate = document.querySelector('.hero-plate');
  var img = plate && plate.querySelector('img');
  if (!img || !window.requestAnimationFrame) return;
  var motion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  if (motion && motion.matches) return;
  var cv = document.createElement('canvas');
  var ctx = cv.getContext && cv.getContext('2d');
  if (!ctx || typeof ctx.ellipse !== 'function') return;
  cv.className = 'hero-rain';
  cv.setAttribute('aria-hidden', 'true');
  plate.insertBefore(cv, img.nextSibling);

  var still = document.documentElement.hasAttribute('data-static');
  var bg = document.createElement('canvas');
  var bgx = bg.getContext('2d');
  var W = 0, H = 0, cssW = 0, unit = 4, ready = false, running = false, visible = true, last = 0, nextDrop = 0, stillT = 0;
  var drops = [], dots = [];
  var rand = function (a, b) { return a + Math.random() * (b - a); };

  // 底图：按照片的 object-fit: cover 和 object-position 画到同样大小，水珠里取的就是它后面那块照片
  var paintBg = function () {
    if (!img.naturalWidth || !W) return;
    var pos = (window.getComputedStyle(img).objectPosition || '50% 50%').split(' ');
    var px = parseFloat(pos[0]) / 100, py = parseFloat(pos[1] || pos[0]) / 100;
    if (!(px >= 0 && px <= 1)) px = 0.5;
    if (!(py >= 0 && py <= 1)) py = 0.5;
    var s = Math.max(W / img.naturalWidth, H / img.naturalHeight);
    var dw = img.naturalWidth * s, dh = img.naturalHeight * s;
    bgx.clearRect(0, 0, W, H);
    bgx.drawImage(img, (W - dw) * px, (H - dh) * py, dw, dh);
    ready = true;
  };

  var size = function () {
    var w = plate.clientWidth, h = plate.clientHeight;
    if (!w || !h) return false;
    var dpr = Math.min(window.devicePixelRatio || 1, w < 760 ? 2 : 1.5);
    var nw = Math.round(w * dpr), nh = Math.round(h * dpr);
    if (nw !== W || nh !== H) {
      var fx = W ? nw / W : 1, fy = H ? nh / H : 1;
      drops.concat(dots).forEach(function (d) { d.x *= fx; d.y *= fy; d.r *= fx; d.R *= fx; });
      W = cv.width = bg.width = nw;
      H = cv.height = bg.height = nh;
    }
    // 水珠的基准半径：照片宽 1200 左右时约 6 像素，手机上约 3 像素，和照片里的水珠差不多大
    unit = Math.max(3.2, Math.min(w, h * 2.6) / 190) * dpr;
    cssW = w;
    paintBg();
    return true;
  };

  var maxDrops = function () { return cssW < 760 ? 5 : 10; };          // 手机上少一些

  var addDrop = function (t, full) {
    if (drops.length >= maxDrops()) return;
    var R = unit * rand(0.85, 1.8);
    drops.push({
      x: rand(0.03, 0.97) * W, y: rand(0.04, 0.5) * H,
      r: R, R: R, v: 0, vx: 0, trav: 0, gap: R, sk: rand(-0.18, 0.18), ax: rand(0.86, 1.14), drift: rand(-0.12, 0.12),
      born: full ? -Infinity : t, moving: false, rest: t + rand(900, 4500)
    });
  };

  var step = function (t, dt) {
    var s = dt / 1000;
    if (t >= nextDrop) { addDrop(t); nextDrop = t + rand(700, 1800); }
    for (var i = drops.length - 1; i >= 0; i--) {
      var d = drops[i];
      if (!d.moving && t >= d.rest) { d.moving = true; d.v = 0; }
      if (d.moving) {
        var top = unit * 3 + d.r * 9;                                    // 越大滑得越快
        d.v = Math.min(top, d.v + top * s * 1.8);
        d.vx = (d.vx + rand(-1, 1) * unit * 14 * s) * 0.9;              // 左右轻轻摆动，路线略斜
        var dy = d.v * s;
        d.y += dy;
        d.x += (d.vx + d.drift * d.v) * s;
        d.trav += dy;
        if (d.trav > d.gap) {                                            // 身后隔一段留下一个小水点，自己小一点
          d.trav = 0;
          d.gap = d.r * rand(0.9, 2.8);
          if (Math.random() < 0.8) {
            dots.push({ x: d.x + rand(-0.35, 0.35) * d.r, y: d.y - d.r * rand(1, 1.5), r: d.r * rand(0.1, 0.3), R: 0, born: t, life: rand(2600, 6500) });
          }
          d.r = d.R = d.r * 0.986;
        }
        // 偶尔被玻璃挂住，停一停再走；太小的就停住不动了
        if (Math.random() < s * (d.r < unit * 0.8 ? 0.9 : 0.35)) { d.moving = false; d.rest = t + rand(400, 2600); }
        if (d.r < unit * 0.5) { d.moving = false; d.rest = Infinity; d.dry = d.dry || t; }
      }
      if (d.dry && t - d.dry > 3000) d.gone = true;
      if (d.gone || d.y - d.r * 2 > H) drops.splice(i, 1);
    }
    // 滑动的水珠碰上别的水珠，并成一颗（面积相加）
    for (var a = 0; a < drops.length; a++) {
      var p = drops[a];
      if (!p.moving) continue;
      for (var b = drops.length - 1; b >= 0; b--) {
        if (b === a) continue;
        var q = drops[b], ex = q.x - p.x, ey = q.y - p.y, rr = (p.r + q.r) * 0.85;
        if (ex * ex + ey * ey < rr * rr) {
          p.r = p.R = Math.min(unit * 2.6, Math.sqrt(p.r * p.r + q.r * q.r));
          drops.splice(b, 1);
          if (b < a) a--;
        }
      }
    }
    for (var j = dots.length - 1; j >= 0; j--) {
      if (t - dots[j].born > dots[j].life) dots.splice(j, 1);
    }
  };

  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };

  // 水珠的轮廓：下半是椭圆，上半收窄；滑动时上端拉出尖尾，sk 让尖尾稍稍偏向一边
  var shape = function (x, y, rx, ry, tail, sk) {
    var k = 0.5523, tip = ry + tail, pin = k * (1 - Math.min(0.7, tail / ry) * 0.6), tx = x + sk * rx;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI, false);
    ctx.bezierCurveTo(x - rx, y - tip * k, tx - rx * pin, y - tip, tx, y - tip);
    ctx.bezierCurveTo(tx + rx * pin, y - tip, x + rx, y - tip * k, x + rx, y);
    ctx.closePath();
  };

  // 一颗水珠
  var bead = function (x, y, rx, ry, tail, sk, alpha) {
    if (rx < 0.8 || alpha <= 0) return;
    var bw = rx * 2, bh = ry * 2 + tail, by = y - ry - tail, cy = by + bh / 2;
    ctx.save();
    ctx.globalAlpha = alpha;
    shape(x, y, rx, ry, tail, sk);
    ctx.clip();
    // 透过水珠看到的：身后大约半张照片高的一片景物，上下左右颠倒
    var sh = Math.min(H, Math.max(bh * 8, H * 0.5)), sw = Math.min(W, sh * bw / bh);
    ctx.translate(x, cy);
    ctx.scale(-1, -1);
    ctx.drawImage(bg, clamp(x - sw / 2, 0, W - sw), clamp(cy - sh / 2, 0, H - sh), sw, sh, -bw / 2, -bh / 2, bw, bh);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // 稍微提亮：照片里的水珠都映着阴天的天光
    ctx.fillStyle = 'rgba(236,243,250,.16)';
    ctx.fillRect(x - rx, by, bw, bh);
    // 边缘一圈细暗线，下沿最重；线有一半在 clip 外，只留里侧
    var g = ctx.createLinearGradient(0, by, 0, y + ry);
    g.addColorStop(0, 'rgba(10,20,32,.12)');
    g.addColorStop(1, 'rgba(10,20,32,.6)');
    ctx.strokeStyle = g;
    ctx.lineWidth = Math.max(1.4, rx * 0.3);
    shape(x, y, rx, ry, tail, sk);
    ctx.stroke();
    ctx.restore();
    // 左上沿一道细亮弧
    if (rx < 2) return;
    ctx.save();
    ctx.globalAlpha = alpha * 0.85;
    ctx.strokeStyle = 'rgba(255,255,255,.9)';
    ctx.lineWidth = Math.max(0.8, rx * 0.12);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(x, y - tail * 0.2, rx * 0.62, ry * 0.62, 0, Math.PI * 1.1, Math.PI * 1.45);
    ctx.stroke();
    ctx.restore();
  };

  // 滑过后留下的小水点：一点亮、下沿一点暗
  var dot = function (x, y, r, alpha) {
    if (r < 0.5 || alpha <= 0) return;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(10,20,32,.32)';
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.25, r, r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(236,243,250,.72)';
    ctx.beginPath();
    ctx.ellipse(x, y - r * 0.15, r * 0.75, r * 0.75, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  };

  var draw = function (t) {
    ctx.clearRect(0, 0, W, H);
    dots.forEach(function (o) {
      var left = 1 - (t - o.born) / o.life;
      dot(o.x, o.y, o.r * (0.6 + 0.4 * left), Math.min(1, left * 2) * 0.85);
    });
    drops.forEach(function (d) {
      var tail = d.moving ? d.r * Math.min(1.3, d.v / (unit * 12)) : 0;   // 滑得越快，尖尾越长
      var fade = d.dry ? Math.max(0, 1 - (t - d.dry) / 3000) : Math.min(1, (t - d.born) / 250);
      var ax = d.moving ? 1 : d.ax;                                       // 停着的水珠扁圆不一，滑起来就圆了
      bead(d.x, d.y, d.r * ax, d.r * (d.moving ? 0.94 : 1.06) / ax, tail, d.sk, fade);
    });
  };

  var frame = function (t) {
    if (!running) return;
    window.requestAnimationFrame(frame);
    if (t - last < 32) return;                                           // 约每秒 30 帧，够用也省电
    var dt = Math.min(100, t - last);
    last = t;
    step(t, dt);
    draw(t);
  };
  var start = function () {
    if (running || !ready || !visible || document.hidden || still) return;
    running = true;
    last = window.performance.now();
    window.requestAnimationFrame(frame);
  };
  var stop = function () { running = false; };

  var init = function () {
    if (ready || !size()) return;
    var t = window.performance.now();
    for (var i = 0; i < 5; i++) addDrop(t, true);
    nextDrop = t + 1500;
    if (still) {
      // 截图用：先在心里走几秒，让画面上有滑动中的水珠和水点，再画这一帧
      for (var k = 0; k < 160; k++) step(t + k * 40, 40);
      stillT = t + 160 * 40;
      draw(stillT);
      return;
    }
    start();
  };

  // 尺寸变了重新铺底图；改尺寸会清空画布，静止画面要重画。一开始量不到尺寸的，等量得到再开始
  var resized = function () {
    if (!ready) { if (img.complete && img.naturalWidth) init(); return; }
    size();
    if (still) draw(stillT);
  };
  if (img.complete && img.naturalWidth) init();
  img.addEventListener('load', function () { if (ready) paintBg(); else init(); });   // srcset 换了更大的图时重画底图
  if (window.ResizeObserver) {
    new window.ResizeObserver(resized).observe(plate);
  } else {
    window.addEventListener('resize', resized);
  }
  if (window.IntersectionObserver) {
    new window.IntersectionObserver(function (es) {
      visible = es[es.length - 1].isIntersecting;
      if (visible) start(); else stop();
    }).observe(plate);
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else start(); });
  if (motion && motion.addEventListener) {
    motion.addEventListener('change', function (e) {
      if (!e.matches) return;
      stop();
      if (cv.parentNode) cv.parentNode.removeChild(cv);
    });
  }
})();
