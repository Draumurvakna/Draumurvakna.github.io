/* 雨窗小展（amayado）主题脚本：日夜切换、导航、进场、页面过渡、搜索、文章目录与阅读进度、加密文章、浏览量、友链头像。扉页雨滴在 rain.js。 */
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

  /* ---- 页面之间：点开一篇文章，它的标题和图版从原来的位置移到文章页上 ----
     用浏览器自带的跨页视图过渡（Chrome、Edge 126 起，Safari 18.2 起），其他浏览器照常跳转；
     系统设置了「减少动态效果」时，样式表不开启过渡。文章页的标题和封面在样式表里起好了名字，
     这里在离开页面时，给被点开的那一篇（首页卡片、归档条目、搜索结果、文末相邻文章）的标题和图版
     起同样的名字，浏览器就把两边连起来。其余情况只做整页的淡出淡入。 */
  var vtSet = [];
  var vtClear = function () {
    vtSet.forEach(function (el) { el.style.viewTransitionName = ''; });
    vtSet = [];
  };
  var vtPath = function (u) {
    try {
      var x = new URL(u, location.href);
      return x.origin === location.origin ? decodeURI(x.pathname).replace(/index\.html$/, '') : '';
    } catch (e) { return ''; }
  };
  var vtName = function (el, name) {
    if (!el) return;
    el.style.viewTransitionName = name;
    vtSet.push(el);
  };
  window.addEventListener('pageswap', function (e) {
    if (!e.viewTransition) return;
    vtClear();
    // 文章页自己的标题和封面先不参加，免得和下面的相邻文章重名
    vtName($('.post-title'), 'none');
    vtName($('.post-cover .plate'), 'none');
    var to = e.activation && e.activation.entry ? vtPath(e.activation.entry.url) : '';
    if (!to) return;
    var card = null;
    $$('.work, .row, .res').some(function (el) {
      var a = el.matches('a[href]') ? el : $('a[href]', el);
      if (a && vtPath(a.href) === to) card = el;
      return !!card;
    });
    if (!card) return;
    [[$('.lbl-title, .row-title, .res-title', card), 'aw-title'], [$('.plate, .res-thumb', card), 'aw-plate']].forEach(function (x) {
      var r = x[0] && x[0].getBoundingClientRect();
      if (r && r.width && r.bottom > 0 && r.top < window.innerHeight) vtName(x[0], x[1]);
    });
  });
  // 页面从往返缓存里恢复时，清掉临时起的名字
  window.addEventListener('pageshow', function (e) { if (e.persisted) vtClear(); });

  /* ---- 搜索：按原文逐字匹配标题、正文、摘要与标签 ----
     索引由构建脚本生成在 assets/search/：先查索引里每个字、每两个相邻的字出现在哪些正文块，
     再打开候选的正文块核对原文。中文按原文逐字比对，西文按词首比对；全角、下标按半角算。 */
  var qi = $('#q');
  if (qi) {
    var list = $('#res-list'), num = $('#res-num'), lab = $('#res-label');
    var sroot = qi.getAttribute('data-index') || base + 'assets/search/';
    var sver = qi.getAttribute('data-v') || '';
    var PAGE = 20;
    var CJK_RUN = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]+|[a-z0-9\u00c0-\u024f]+/g;
    var IS_CJK = /^[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]/;
    var seq = 0;
    var files = {};
    var load = function (p, kind) {
      if (!files[p]) {
        files[p] = fetch(sroot + p + (sver ? '?v=' + sver : '')).then(function (r) {
          if (!r.ok) throw new Error(r.status);
          return kind === 'text' ? r.text() : r.json();
        });
        files[p].catch(function () { delete files[p]; });
      }
      return files[p];
    };
    // 和构建脚本一致：逐字兼容规范化再转小写；m 记下规范化后每个位置对应原文的位置，用来标出原文
    var nf = function (str) {
      var s = '', m = [];
      for (var i = 0; i < str.length; i++) {
        var c = str.charCodeAt(i), ch = str.charAt(i);
        if (c >= 0xd800 && c < 0xdc00 && i + 1 < str.length) ch = str.substr(i, 2);
        var n = c < 128 ? ch.toLowerCase() : ch.normalize('NFKC').toLowerCase();
        for (var j = 0; j < n.length; j++) m.push(i);
        s += n;
        i += ch.length - 1;
      }
      m.push(str.length);
      return { s: s, m: m };
    };
    var hash = function (s) {
      var x = 0x811c9dc5;
      for (var i = 0; i < s.length; i++) {
        x ^= s.charCodeAt(i);
        x = Math.imul(x, 0x01000193) >>> 0;
      }
      return x;
    };
    var ids = function (str) {
      var out = [], prev = 0;
      if (str) str.split(',').forEach(function (d) { prev += parseInt(d, 36); out.push(prev); });
      return out;
    };
    var inter = function (a, b) {
      var out = [], i = 0, j = 0;
      while (i < a.length && j < b.length) {
        if (a[i] === b[j]) { out.push(a[i]); i++; j++; } else if (a[i] < b[j]) i++; else j++;
      }
      return out;
    };
    var metaP = null;
    var loadMeta = function () {
      if (!metaP) {
        metaP = load('meta.json').then(function (m) {
          m.posts.forEach(function (p) {
            p._t = nf(p.t).s;
            p._a = nf(p.a || '').s;
            p._g = (p.g || []).map(function (g) { return nf(g).s; });
          });
          return m;
        });
        metaP.catch(function () { metaP = null; });
      }
      return metaP;
    };
    // 查询词：引号里的整段算一个词，其余按空格分开；去掉词两头的标点。
    // terms 是规范化后用来比对的词，shows 是同一个词在输入框里的原样，显示给读者
    var parse = function (raw) {
      var terms = [], shows = [];
      raw.replace(/["“”「」『』]([^"“”「」『』]+)["“”「」『』]|(\S+)/g, function (w, a, b) {
        var src = (a || b).replace(/\s+/g, ' ').trim();
        var n = nf(src), i0 = 0, i1 = n.s.length;
        if (!a) {
          var lead = n.s.match(/^[\p{P}\p{S}\s]+/u), tail = n.s.match(/[\p{P}\p{S}\s]+$/u);
          if (lead) i0 = lead[0].length;
          if (tail) i1 = Math.max(i0, n.s.length - tail[0].length);
        }
        var t = n.s.slice(i0, i1).replace(/\s+/g, ' ').trim();
        if (t && terms.indexOf(t) < 0) { terms.push(t); shows.push(src.slice(n.m[i0], n.m[i1]).trim() || t); }
        return w;
      });
      return { terms: terms, shows: shows };
    };
    // 一个词要查的索引键：汉字取每两个相邻的字（单字取字本身），西文取词，最后一个词按前缀找
    var keysOf = function (t) {
      var ks = [];
      t.replace(CJK_RUN, function (r, off) {
        if (IS_CJK.test(r)) {
          if (r.length === 1) ks.push({ c: r });
          for (var j = 0; j + 1 < r.length; j++) ks.push({ c: r.substr(j, 2) });
        } else {
          ks.push({ w: r, prefix: off + r.length === t.length });
        }
        return r;
      });
      return ks;
    };
    var postings = function (k, chunks) {
      if (k.c !== undefined) {
        return load('c/' + (hash(k.c) % chunks) + '.json').then(function (o) { return ids(o[k.c]); });
      }
      return load('w/' + k.w.codePointAt(0).toString(36) + '.json').then(function (o) {
        if (!k.prefix) return ids(o[k.w]);
        var acc = [];
        Object.keys(o).forEach(function (w) { if (w.lastIndexOf(k.w, 0) === 0) acc = acc.concat(ids(o[w])); });
        return acc.sort(function (a, b) { return a - b; }).filter(function (x, i, a) { return !i || a[i - 1] !== x; });
      }).catch(function () { return []; });
    };
    var term = function (t, chunks) {
      var ks = keysOf(t);
      return Promise.all(ks.map(function (k) { return postings(k, chunks); })).then(function (ls) {
        var blocks = ls.length ? ls.reduce(inter) : [];
        var byPost = {};
        blocks.forEach(function (id) {
          var n = Math.floor(id / 1024);
          (byPost[n] || (byPost[n] = [])).push(id);
        });
        // 只有一个索引键、而且就是整个词时，索引命中就是原文命中，不必再核对
        return { t: t, sure: ks.length === 1 && (ks[0].c === t || ks[0].w === t), byPost: byPost };
      });
    };
    var blockOf = function (id) {
      return load('b/' + Math.floor(id / 1024) + '-' + (id % 1024) + '.txt', 'text').then(function (raw) {
        return { id: id, raw: raw, n: nf(raw) };
      });
    };
    // 依次打开候选块，找到真正含有这个词的一块
    var verify = function (blocks, t) {
      var i = 0;
      var next = function () {
        if (i >= blocks.length) return Promise.resolve(null);
        return blockOf(blocks[i++]).then(function (b) { return b.n.s.indexOf(t) >= 0 ? b : next(); });
      };
      return next();
    };
    var marked = function (text, terms) {
      var n = nf(text), hits = [];
      terms.forEach(function (t) {
        for (var i = n.s.indexOf(t); i >= 0; i = n.s.indexOf(t, i + t.length)) hits.push([n.m[i], n.m[i + t.length]]);
      });
      if (!hits.length) return esc(text);
      hits.sort(function (a, b) { return a[0] - b[0] || b[1] - a[1]; });
      var out = '', pos = 0;
      hits.forEach(function (h) {
        if (h[1] <= pos) return;
        var s = Math.max(h[0], pos);
        out += esc(text.slice(pos, s)) + '<mark>' + esc(text.slice(s, h[1])) + '</mark>';
        pos = h[1];
      });
      return out + esc(text.slice(pos));
    };
    // 摘录：词第一次出现处前后各取一段，换行处换成空格
    var excerpt = function (b, terms) {
      var at = -1, len = 0;
      terms.forEach(function (t) {
        var i = b.n.s.indexOf(t);
        if (i >= 0 && (at < 0 || i < at)) { at = i; len = t.length; }
      });
      if (at < 0) return '';
      var raw = b.raw, a = b.n.m[at], e = b.n.m[at + len];
      var start = Math.max(0, a - 40), end = Math.min(raw.length, e + 70);
      if (start > 0 && /[\udc00-\udfff]/.test(raw.charAt(start))) start--;
      if (end < raw.length && /[\ud800-\udbff]/.test(raw.charAt(end - 1))) end++;
      return (start > 0 ? '…' : '') + marked(raw.slice(start, end).replace(/\n/g, ' '), terms) + (end < raw.length ? '…' : '');
    };
    var item = function (x, terms) {
      var p = x.p;
      return '<li><a class="res" href="' + esc(p.u) + '"><div><p class="lbl-top">' +
        '<span class="lbl-no">No. ' + esc(p.n) + '</span>' +
        (p.c ? '<span>' + esc(p.c) + '</span>' : '') + (p.d ? '<span>' + esc(p.d) + '</span>' : '') +
        (p.l ? '<span>已加密</span>' : '') +
        '</p><h3 class="res-title">' + marked(p.t, terms) + '</h3><p class="res-ex">' + (x.ex || '') + '</p></div>' +
        (p.i ? '<div class="res-thumb"><img loading="lazy" src="' + esc(p.i) + '" alt=""></div>'
          : '<div class="res-thumb is-empty">No. ' + esc(p.n) + '</div>') +
        '</a></li>';
    };
    // 给要显示的结果配摘录：正文里有就从正文摘，只在摘要里有就用摘要
    var withExcerpts = function (xs, terms) {
      return Promise.all(xs.map(function (x) {
        if (x.ex !== undefined) return x;
        var pick = x.block ? Promise.resolve(x.block) : x.firstBlocks.length ? verify(x.firstBlocks, x.firstTerm) : Promise.resolve(null);
        return pick.then(function (b) {
          x.ex = b ? excerpt(b, terms) : '';
          if (!x.ex && x.p.a) x.ex = marked(x.p.a, terms);
          return x;
        }, function () { x.ex = x.p.a ? marked(x.p.a, terms) : ''; return x; });
      }));
    };
    var shown = null;
    var paint = function (terms, shows, hits) {
      num.textContent = hits.length;
      lab.textContent = (shows.length > 1 ? '篇同时包含「' : '篇包含「') + shows.join('」「') + '」';
      var page = hits.slice(0, shown.count);
      list.innerHTML = page.map(function (x) { return item(x, terms); }).join('') +
        (hits.length > page.length ? '<li class="res-more"><button type="button">再看 ' + Math.min(PAGE, hits.length - page.length) + ' 篇</button></li>' : '');
      if (!hits.length) {
        var longCn = terms.some(function (t) { return /[\u3400-\u9fff]{4,}/.test(t); });
        list.innerHTML = '<li class="res-empty">没有找到包含「' + esc(shows.join('」「')) + '」的文章。' +
          (longCn ? '中文按原文逐字查找，词比较长时，可以用空格分成几个词再试。' : '换个说法，或者用空格分成几个词再试。') + '</li>';
      }
    };
    var run = function () {
      var raw = qi.value.trim();
      var my = ++seq;
      try { history.replaceState(null, '', location.pathname + (raw ? '?q=' + encodeURIComponent(raw) : '')); } catch (e) {}
      var parsed = parse(raw), terms = parsed.terms, shows = parsed.shows;
      if (!terms.length) {
        num.textContent = '0';
        lab.textContent = '输入关键词开始';
        list.innerHTML = '';
        return;
      }
      lab.textContent = '正在查找…';
      loadMeta().then(function (meta) {
        return Promise.all(terms.map(function (t) { return term(t, meta.chunks); })).then(function (infos) {
          if (my !== seq) return null;
          var cand = [];
          meta.posts.forEach(function (p, order) {
            var x = { p: p, order: order, score: 0, need: [], block: null, firstBlocks: [], firstTerm: '' };
            for (var k = 0; k < infos.length; k++) {
              var I = infos[k], t = I.t;
              var bl = I.byPost[p.n] || [];
              var inT = p._t.indexOf(t) >= 0, inA = p._a.indexOf(t) >= 0;
              var tagEq = p._g.indexOf(t) >= 0, inG = tagEq || p._g.some(function (g) { return g.indexOf(t) >= 0; });
              if (!inT && !inA && !inG && !bl.length) return;
              if (bl.length && !I.sure && !inT && !inA && !inG) x.need.push({ t: t, blocks: bl });
              if (bl.length && !x.firstBlocks.length) { x.firstBlocks = bl; x.firstTerm = t; }
              x.score += (inT ? 60 : 0) + (tagEq ? 30 : inG ? 15 : 0) + (inA ? 10 : 0) + (bl.length ? 12 * Math.log(1 + bl.length) / Math.LN2 : 0);
            }
            cand.push(x);
          });
          cand.sort(function (a, b) { return b.score - a.score || a.order - b.order; });
          // 需要核对的文章逐篇打开候选块；同时最多开四篇
          var todo = cand.filter(function (x) { return x.need.length; });
          var check = function (x) {
            return x.need.reduce(function (pr, nd) {
              return pr.then(function (ok) {
                if (!ok) return false;
                return verify(nd.blocks, nd.t).then(function (b) {
                  if (b && !x.block && nd.t === x.firstTerm) x.block = b;
                  return !!b;
                });
              });
            }, Promise.resolve(true)).then(function (ok) { x.ok = ok; }, function () { x.ok = false; });
          };
          var i = 0;
          var worker = function () {
            if (my !== seq || i >= todo.length) return Promise.resolve();
            return check(todo[i++]).then(worker);
          };
          return Promise.all([worker(), worker(), worker(), worker()]).then(function () {
            if (my !== seq) return null;
            var hits = cand.filter(function (x) { return !x.need.length || x.ok; });
            shown = { terms: terms, shows: shows, hits: hits, count: PAGE };
            return withExcerpts(hits.slice(0, PAGE), terms).then(function () {
              if (my === seq) paint(terms, shows, hits);
            });
          });
        });
      }).catch(function () {
        if (my === seq) list.innerHTML = '<li class="res-empty">搜索索引没有加载出来，请检查网络后再试。</li>';
      });
    };
    list.addEventListener('click', function (e) {
      var btn = e.target.closest && e.target.closest('.res-more button');
      if (!btn || !shown) return;
      var my = seq, from = shown.count;
      btn.disabled = true;
      withExcerpts(shown.hits.slice(from, from + PAGE), shown.terms).then(function () {
        if (my !== seq) return;
        shown.count = from + PAGE;
        paint(shown.terms, shown.shows, shown.hits);
      });
    });
    var timer = null;
    qi.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(run, 200); });
    qi.addEventListener('keydown', function (e) { if (e.key === 'Enter') { clearTimeout(timer); run(); } });
    $$('[data-q]').forEach(function (b) {
      b.addEventListener('click', function () { qi.value = b.getAttribute('data-q'); run(); qi.focus(); });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && document.activeElement !== qi) { e.preventDefault(); qi.focus(); }
    });
    loadMeta().catch(function () {});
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

  /* ---- 浏览量：Vercount 公共计数，只把这一页的网址（不带 ? 和 # 后面的部分，末尾的 index.html 也去掉）发过去，
     不记 Cookie，所以不统计访客数。只在正式网址上计数，本机预览和自动化浏览器不计。
     没取到数字时页脚不显示，展签上保留「—」。 */
  var vApi = root.getAttribute('data-views-api');
  var vHost = root.getAttribute('data-views-host');
  var vShow = function (d) {
    // 数字齐了才显示，缺一个就都不显示
    var outs = $$('[data-views-out]');
    var nums = outs.map(function (el) { return d ? Number(d[el.getAttribute('data-views-out')]) : NaN; });
    if (!outs.length || !nums.every(function (n) { return isFinite(n) && n >= 0; })) return;
    outs.forEach(function (el, i) {
      el.textContent = nums[i].toLocaleString('en-US');
      el.classList.add('is-on');
    });
    $$('[data-views-show]').forEach(function (el) { el.hidden = false; });
  };
  if (vApi && vHost && location.host === vHost && !navigator.webdriver && window.fetch) {
    var vCtl = window.AbortController ? new AbortController() : null;
    var vTimer = setTimeout(function () { if (vCtl) vCtl.abort(); }, 6000);
    fetch(vApi, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: location.origin + location.pathname.replace(/\/index\.html$/, '/'), isNewUv: false }),
      credentials: 'omit',
      signal: vCtl ? vCtl.signal : undefined
    }).then(function (r) {
      return r.ok ? r.json() : null;
    }).then(function (j) {
      vShow(j && j.status === 'success' && j.data);
    }).catch(function () {}).then(function () { clearTimeout(vTimer); });
  }

  /* ---- 友链：头像取对方网站上的图片。加载不了时显示站名的第一个字；
     很小的图标（多是像素画）按整数倍放大，保持清晰 ---- */
  $$('.fr-face img').forEach(function (img) {
    var face = img.parentNode;
    var done = function () {
      var w = img.naturalWidth;
      if (!w) { face.classList.add('is-broken'); return; }
      if (w <= 48) {
        var dpr = window.devicePixelRatio || 1;
        var k = Math.max(1, Math.round(face.clientWidth * 0.6 * dpr / w));
        img.style.width = (w * k / dpr) + 'px';
        img.style.height = (img.naturalHeight * k / dpr) + 'px';
        face.classList.add('is-tiny');
      }
      face.classList.add('is-ready');
    };
    if (img.complete) done();
    else {
      img.addEventListener('load', done);
      img.addEventListener('error', done);
    }
  });
})();
