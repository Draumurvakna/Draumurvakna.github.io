/* 雨窗小展（amayado）主题脚本：日夜切换、导航、进场、归档封面预览、搜索、文章目录与阅读进度、加密文章。 */
(function () {
  'use strict';
  var root = document.documentElement;
  var base = root.getAttribute('data-root') || '/';
  var store = null;
  try { store = window.localStorage; } catch (e) {}
  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---- 日夜：手动选过就记住，没选过跟随系统 ---- */
  $$('[data-theme-toggle]').forEach(function (b) {
    b.addEventListener('click', function () {
      var t = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', t);
      try { if (store) store.setItem('aw-theme', t); } catch (e) {}
    });
  });
  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var follow = function (e) {
      var saved = null;
      try { saved = store && store.getItem('aw-theme'); } catch (err) {}
      if (!saved) root.setAttribute('data-theme', e.matches ? 'dark' : 'light');
    };
    if (mq.addEventListener) mq.addEventListener('change', follow);
    else if (mq.addListener) mq.addListener(follow);
  }

  /* ---- 导航：滚动后起雾 ---- */
  var nav = $('.nav');
  function onNavScroll() { if (nav) nav.classList.toggle('is-scrolled', window.scrollY > 10); }
  window.addEventListener('scroll', onNavScroll, { passive: true });
  onNavScroll();

  /* ---- 手机菜单 ---- */
  var sheet = $('.nav-sheet');
  $$('[data-menu]').forEach(function (b) {
    b.addEventListener('click', function () { if (sheet) sheet.classList.toggle('is-open'); });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && sheet) sheet.classList.toggle('is-open', false);
  });

  /* ---- 进场：作品缓慢浮现 ---- */
  var rv = $$('.reveal');
  if ('IntersectionObserver' in window && !root.hasAttribute('data-static')) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
    rv.forEach(function (el) { io.observe(el); });
  } else {
    rv.forEach(function (el) { el.classList.add('is-in'); });
  }
  // ?static 是截图和打印用的静态模式：不等滚动，图片一次加载完
  if (root.hasAttribute('data-static')) {
    $$('img').forEach(function (img) { img.loading = 'eager'; img.decoding = 'sync'; });
  }

  /* ---- 归档：电脑上鼠标停在标题上，显示封面 ---- */
  var years = $('#years');
  if (years && window.matchMedia && window.matchMedia('(hover: hover)').matches) {
    var peek = document.createElement('div');
    peek.className = 'peek';
    peek.setAttribute('aria-hidden', 'true');
    peek.innerHTML = '<img alt="">';
    document.body.appendChild(peek);
    var pimg = peek.firstChild;
    years.addEventListener('mouseover', function (e) {
      var a = e.target.closest('.row');
      if (!a || !a.getAttribute('data-cover') || window.innerWidth < 1100) { peek.classList.toggle('is-on', false); return; }
      if (pimg.getAttribute('src') !== a.getAttribute('data-cover')) pimg.src = a.getAttribute('data-cover');
      peek.classList.add('is-on');
    });
    years.addEventListener('mouseleave', function () { peek.classList.toggle('is-on', false); });
    document.addEventListener('mousemove', function (e) {
      peek.style.left = e.clientX + 'px';
      peek.style.top = e.clientY + 'px';
    }, { passive: true });
  }

  /* ---- 搜索：Pagefind 检索标题、正文、摘要与标签 ---- */
  var qi = $('#q');
  if (qi) {
    var list = $('#res-list'), num = $('#res-num'), lab = $('#res-label');
    var pf = null;
    var seq = 0;
    var loadPf = function () {
      if (!pf) {
        pf = import(base + 'pagefind/pagefind.js').then(function (m) {
          return Promise.resolve(m.options ? m.options({ excerptLength: 40 }) : null).then(function () { return m; });
        });
      }
      return pf;
    };
    var mark = function (text, kw) {
      var t = esc(text);
      kw.split(/\s+/).filter(Boolean).forEach(function (k) {
        var re = new RegExp(esc(k).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
        t = t.replace(re, function (m) { return '<mark>' + m + '</mark>'; });
      });
      return t;
    };
    var render = function (kw, items, count) {
      num.textContent = count;
      lab.textContent = kw ? '篇与「' + kw + '」有关' : '输入关键词开始';
      list.innerHTML = items.map(function (d) {
        var m = d.meta || {};
        var title = m.title || d.url;
        return '<li><a class="res" href="' + esc(d.url) + '"><div><p class="lbl-top">' +
          (m.no ? '<span class="lbl-no">No. ' + esc(m.no) + '</span>' : '') +
          (m.cat ? '<span>' + esc(m.cat) + '</span>' : '') + (m.date ? '<span>' + esc(m.date) + '</span>' : '') +
          '</p><h3 class="res-title">' + mark(title, kw) + '</h3><p class="res-ex">' + (d.excerpt || '') + '</p></div>' +
          (m.image ? '<div class="res-thumb"><img loading="lazy" src="' + esc(m.image) + '" alt=""></div>'
            : '<div class="res-thumb is-empty">' + (m.no ? 'No. ' + esc(m.no) : '') + '</div>') +
          '</a></li>';
      }).join('') || (kw ? '<li class="res-empty">没有找到相关文章，换个关键词试试。</li>' : '');
    };
    var run = function () {
      var kw = qi.value.trim();
      var my = ++seq;
      if (!kw) { render('', [], 0); return; }
      loadPf().then(function (m) {
        return m.search(kw);
      }).then(function (r) {
        if (my !== seq || !r) return null;
        return Promise.all(r.results.slice(0, 30).map(function (x) { return x.data(); })).then(function (ds) {
          if (my === seq) render(kw, ds, r.results.length);
        });
      }).catch(function () {
        if (my === seq) list.innerHTML = '<li class="res-empty">搜索索引还没有加载出来，请稍后再试。</li>';
      });
    };
    var timer = null;
    qi.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(run, 160); });
    $$('[data-q]').forEach(function (b) {
      b.addEventListener('click', function () { qi.value = b.getAttribute('data-q'); run(); qi.focus(); });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && document.activeElement !== qi) { e.preventDefault(); qi.focus(); }
    });
    var q0 = null;
    try { q0 = new URLSearchParams(location.search).get('q'); } catch (e) {}
    if (q0) { qi.value = q0; run(); }
  }

  /* ---- 文章页：目录高亮、阅读进度、书页上的「第几节」 ---- */
  var prose = $('.prose[data-toc]');
  var tocEl = $('.toc');
  var fab = $('.toc-fab');
  var cnNum = function (n) {
    var d = '〇一二三四五六七八九';
    if (n < 10) return d[n];
    return (n >= 20 ? d[Math.floor(n / 10)] : '') + '十' + (n % 10 ? d[n % 10] : '');
  };
  // hexo-toc 把锚点放在标题里的 span 上
  var targetOf = function (h) {
    return h.id ? h : h.querySelector('[id]');
  };
  // 节的层级：出现两次以上的最高一级标题，和构建时生成的目录一致
  var topLevel = function () {
    for (var l = 1; l <= 3; l++) { if ($$('h' + l, prose).length >= 2) return l; }
    return 2;
  };
  // 加密文章解密后才有小标题，这时在页面上补出目录
  var buildToc = function () {
    if (!prose || !tocEl) return;
    var listEl = $('.toc-list', tocEl);
    if (!listEl || listEl.children.length) return;
    var top = topLevel();
    var hs = $$('h' + top + ', h' + (top + 1), prose).filter(targetOf);
    if (hs.length < 2) return;
    var html = '', open = false, sub = false;
    hs.forEach(function (h) {
      var a = '<a href="#' + esc(targetOf(h).id) + '">' + esc(h.textContent.trim()) + '</a>';
      if (h.tagName === 'H' + top) {
        if (sub) { html += '</ol>'; sub = false; }
        if (open) html += '</li>';
        html += '<li>' + a; open = true;
      } else {
        if (!open) { html += '<li>'; open = true; }
        if (!sub) { html += '<ol>'; sub = true; }
        html += '<li>' + a + '</li>';
      }
    });
    if (sub) html += '</ol>';
    if (open) html += '</li>';
    listEl.innerHTML = html;
    tocEl.hidden = false;
    if (fab) fab.hidden = false;
    var rh0 = $('#running-sec');
    if (rh0) rh0.textContent = '第一节';
  };
  var tracking = false;
  var track = function () {
    var listEl = tocEl && $('.toc-list', tocEl);
    var links = listEl ? $$('a[href^="#"]', listEl) : [];
    if (!prose || tracking || !links.length) return;
    tracking = true;
    var map = {};
    links.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
    var heads = $$('h1, h2, h3, h4', prose).filter(function (h) { var t = targetOf(h); return t && map[t.id]; });
    var isTop = function (h) { return map[targetOf(h).id].parentNode.parentNode === listEl; };
    var tops = heads.filter(isTop);
    var rh = $('#running-sec');
    var ringBar = $('.toc-ring .bar'), ringTxt = $('.toc-ring span');
    var lastId = null;
    var setActive = function (h) {
      var id = targetOf(h).id;
      if (id === lastId) return;
      lastId = id;
      links.forEach(function (a) { a.classList.toggle('is-active', false); });
      $$('li.is-open', listEl).forEach(function (li) { li.classList.toggle('is-open', false); });
      var a = map[id];
      a.classList.add('is-active');
      var li = a.parentNode;
      while (li && li.parentNode !== listEl) li = li.parentNode;
      if (li) li.classList.add('is-open');
      var topH = h;
      for (var i = heads.indexOf(h); i >= 0; i--) { if (isTop(heads[i])) { topH = heads[i]; break; } }
      if (rh && isTop(topH)) rh.textContent = '第' + cnNum(tops.indexOf(topH) + 1) + '节';
    };
    var onS = function () {
      var y = 150, cur = heads[0];
      heads.forEach(function (hd) { if (hd.getBoundingClientRect().top <= y) cur = hd; });
      if (cur) setActive(cur);
      var r = prose.getBoundingClientRect();
      var start = 96;
      var total = Math.max(1, r.height - window.innerHeight + start);
      var p = Math.min(1, Math.max(0, (start - r.top) / total));
      if (ringBar) ringBar.style.strokeDashoffset = String(100 - p * 100);
      if (ringTxt) ringTxt.textContent = Math.round(p * 100);
    };
    window.addEventListener('scroll', onS, { passive: true });
    window.addEventListener('resize', onS);
    onS();
    links.forEach(function (a) {
      a.addEventListener('click', function () { if (window.innerWidth < 1100 && tocEl) tocEl.classList.toggle('is-open', false); });
    });
  };
  if (fab && tocEl) fab.addEventListener('click', function () { tocEl.classList.toggle('is-open'); });
  track();

  /* ---- 加密文章：补一个「开启」按钮；解密后恢复正文排版 ---- */
  var pass = document.getElementById('hbePass');
  if (pass) {
    pass.setAttribute('placeholder', '密码');
    pass.setAttribute('autocomplete', 'current-password');
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'aw-unlock';
    btn.textContent = '开启';
    pass.insertAdjacentElement('afterend', btn);
    btn.addEventListener('click', function () {
      var ev = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true });
      try { Object.defineProperty(ev, 'keyCode', { get: function () { return 13; } }); } catch (e) {}
      pass.dispatchEvent(ev);
    });
  }
  window.addEventListener('hexo-blog-decrypt', function () {
    var lay = $('.post-layout.is-locked');
    if (lay) lay.classList.toggle('is-locked', false);
    var again = $('#hexo-blog-encrypt .hbe-button');
    if (again) again.textContent = '重新加密';
    buildToc();
    track();
  });
})();
