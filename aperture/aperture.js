/* Aperture product page: theme + motion, the ASCII iris, the command list and
   an offline replica of the bot for the demo console. No dependencies. */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var root = document.documentElement;
  var reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  var DATA = window.APERTURE || { categories: [] };

  function store(key, value) { try { localStorage.setItem(key, value); } catch (e) {} }
  function read(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function rand(lo, hi) { return lo + Math.floor(Math.random() * (hi - lo + 1)); }
  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
  function num(n) { return Math.round(n).toLocaleString('en-US'); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  /** Escapes text, then applies the tiny bit of Markdown the bot uses: **bold** and `code`. */
  function md(s) {
    return esc(s)
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/^-# (.*)$/gm, '<span class="dim">$1</span>')
      .replace(/^&gt; (.*)$/gm, '<span class="quote">$1</span>')
      // Emoji are drawn in greyscale so the page stays monochrome.
      .replace(/(\p{Extended_Pictographic}️?)/gu, '<span class="emo">$1</span>');
  }

  /** "90m" or "1h30m" to "1 hour 30 minutes", like the bot's duration format. Null if unreadable. */
  var UNIT = { s: [1, 'second'], m: [60, 'minute'], h: [3600, 'hour'], d: [86400, 'day'], w: [604800, 'week'] };
  function parseDuration(raw) {
    var text = String(raw || '').replace(/\s+/g, '').toLowerCase();
    if (!/^(\d+[smhdw])+$/.test(text)) return null;
    var secs = 0;
    text.replace(/(\d+)([smhdw])/g, function (_, n, u) { secs += parseInt(n, 10) * UNIT[u][0]; return ''; });
    return secs > 0 ? secs : null;
  }
  function formatDuration(secs) {
    var parts = [];
    ['w', 'd', 'h', 'm', 's'].forEach(function (u) {
      var size = UNIT[u][0];
      if (parts.length < 2 && secs >= size) {
        var n = Math.floor(secs / size);
        secs -= n * size;
        parts.push(n + ' ' + UNIT[u][1] + (n === 1 ? '' : 's'));
      }
    });
    return parts.join(' ');
  }

  /* ---------- toast ---------- */
  var toastEl = $('[data-toast]');
  var toastT;
  function toast(text) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.classList.add('is-on');
    clearTimeout(toastT);
    toastT = setTimeout(function () { toastEl.classList.remove('is-on'); }, 2200);
  }

  /* ---------- theme ---------- */
  var themeBtn = $('[data-theme-toggle]');
  function paintTheme() {
    var light = root.getAttribute('data-theme') === 'light';
    $('[data-theme-label]').textContent = light ? 'dark' : 'light';
    themeBtn.setAttribute('aria-label', 'Switch to ' + (light ? 'dark' : 'light') + ' mode');
    var meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', light ? '#f2f2f2' : '#000000');
  }
  themeBtn.addEventListener('click', function () {
    var light = root.getAttribute('data-theme') !== 'light';
    var apply = function () {
      if (light) root.setAttribute('data-theme', 'light'); else root.removeAttribute('data-theme');
      store('ncgg:theme', light ? 'light' : 'dark');
      paintTheme();
    };
    if (document.startViewTransition && !reduceMQ.matches) document.startViewTransition(apply); else apply();
  });
  paintTheme();

  /* ---------- motion ---------- */
  var motionBtn = $('[data-motion]');
  var motionOn = read('ncgg:motion') !== 'off' && !reduceMQ.matches;
  function paintMotion() {
    motionBtn.setAttribute('aria-pressed', String(motionOn));
    motionBtn.setAttribute('aria-label', motionOn ? 'Pause animation' : 'Play animation');
    $('.motion__state', motionBtn).textContent = motionOn ? 'on' : 'off';
  }
  motionBtn.addEventListener('click', function () {
    motionOn = !motionOn;
    store('ncgg:motion', motionOn ? 'on' : 'off');
    paintMotion();
    iris.wake();
  });
  paintMotion();

  /* ---------- bar, nav and reveals ---------- */
  var bar = $('[data-bar]');
  function onScroll() { bar.classList.toggle('is-scrolled', window.scrollY > 8); }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  if ('IntersectionObserver' in window) {
    var revealIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-in'); revealIO.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    $$('[data-reveal]').forEach(function (el) { revealIO.observe(el); });

    var navLinks = $$('.bar__nav a[href^="#"]');
    var navIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        navLinks.forEach(function (a) { a.classList.toggle('is-current', a.getAttribute('href') === '#' + e.target.id); });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    navLinks.forEach(function (a) { var t = $(a.getAttribute('href')); if (t) navIO.observe(t); });
  } else {
    $$('[data-reveal]').forEach(function (el) { el.classList.add('is-in'); });
  }

  /* ---------- copy + tabs ---------- */
  $$('[data-copy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var pre = btn.parentElement.querySelector('pre');
      var text = pre.textContent.replace(/\s+#[^\n]*$/gm, '').trim();
      var done = function () {
        var label = btn.textContent;
        btn.textContent = 'copied';
        btn.classList.add('is-done');
        setTimeout(function () { btn.textContent = label; btn.classList.remove('is-done'); }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { toast('Copy failed. Select the text instead.'); });
      } else {
        toast('Copy isn’t available here. Select the text instead.');
      }
    });
  });

  var tabs = $$('[data-tab]');
  function selectTab(tab) {
    tabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.setAttribute('aria-pressed', String(on));
      t.tabIndex = on ? 0 : -1;
      $('#' + t.getAttribute('aria-controls')).hidden = !on;
    });
  }
  tabs.forEach(function (tab, i) {
    tab.tabIndex = tab.getAttribute('aria-selected') === 'true' ? 0 : -1;
    tab.addEventListener('click', function () { selectTab(tab); });
    tab.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      var next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      selectTab(next);
      next.focus();
    });
  });

  /* ======================================================================
     The iris: camera aperture blades drawn in ASCII glyphs. The opening
     follows the cursor; blades turn as it opens. Static under reduced motion.
     ====================================================================== */
  var iris = (function () {
    var fig = $('[data-iris]');
    var canvas = fig && $('canvas', fig);
    var readout = fig && $('[data-iris-read]', fig);
    if (!canvas) return { wake: function () {} };
    var ctx = canvas.getContext('2d');
    var RAMP = ' .:-=+*x%#@';
    var BLADES = 7;
    var cols = 0, rows = 0, cell = 0, dpr = 1, w = 0, h = 0;
    var open = 0.42, target = 0.42, spin = 0, t0 = performance.now(), last = 0, holdUntil = 0;
    var mouse = { x: 0, y: 0, in: false };
    var visible = true, raf = 0;
    var ink = '#ededed', dim = '#8a8a8a', accent = 'rgb(170,140,255)';

    function colours() {
      var cs = getComputedStyle(root);
      ink = cs.getPropertyValue('--fg').trim() || ink;
      dim = cs.getPropertyValue('--fg-3').trim() || dim;
      accent = cs.getPropertyValue('--accent').trim() || accent;
    }

    function size() {
      var rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = rect.width; h = rect.height;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      cols = w < 360 ? 38 : 52;
      cell = w / cols;
      rows = Math.floor(h / (cell * 1.12));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = '500 ' + (cell * 0.92).toFixed(2) + 'px "Azeret Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
    }

    function draw(now) {
      var t = (now - t0) / 1000;
      ctx.clearRect(0, 0, w, h);
      var cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.45;
      var hole = R * (0.08 + open * 0.8);
      var step = (Math.PI * 2) / BLADES;
      var rot = spin + open * 1.6;
      var rowH = h / rows;
      for (var j = 0; j < rows; j++) {
        var y = (j + 0.5) * rowH;
        for (var i = 0; i < cols; i++) {
          var x = (i + 0.5) * cell;
          var dx = x - cx, dy = y - cy;
          var r = Math.sqrt(dx * dx + dy * dy);
          if (r > R + cell * 0.6) continue;
          var a = Math.atan2(dy, dx);
          // Distance to the polygonal opening's edge, along this angle.
          var phi = ((a - rot) % step + step) % step - step / 2;
          var edge = hole * Math.cos(Math.PI / BLADES) / Math.cos(phi);
          var ch, alpha, col = ink;
          if (r > R - cell * 0.4) {
            ch = (i + j) % 2 ? 'o' : '·'; alpha = 0.55; col = dim;
          } else if (r < edge) {
            // The opening: a faint, slowly breathing glow.
            var g = 1 - r / Math.max(edge, 1);
            var wave = 0.5 + 0.5 * Math.sin(r * 0.06 - t * 2.2);
            var k = Math.floor((0.08 + 0.22 * g * wave) * (RAMP.length - 1));
            ch = RAMP.charAt(k); alpha = 0.6; col = dim;
            if (ch === ' ') continue;
          } else {
            // Blades: seams curve with the radius so they read as overlapping leaves.
            var twist = (r - edge) / R * 1.25;
            var s = ((a - rot + twist) % step + step) % step;
            var blade = Math.floor(((a - rot + twist) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) / step);
            var seam = s < 0.07 || s > step - 0.03;
            var shade = 0.35 + 0.4 * ((blade % 2) ? 0.55 : 1) * (1 - (r - edge) / (R - edge + 1) * 0.5);
            if (seam) {
              ch = '/'; alpha = 0.95;
            } else if (r - edge < cell * 1.1) {
              ch = '#'; alpha = 1; col = open > 0.75 ? accent : ink;
            } else {
              ch = RAMP.charAt(Math.max(2, Math.min(RAMP.length - 1, Math.floor(shade * (RAMP.length - 1)))));
              alpha = 0.45 + shade * 0.5;
            }
          }
          // Glyphs near the cursor brighten.
          if (mouse.in) {
            var mx = mouse.x - x, my = mouse.y - y;
            var md2 = mx * mx + my * my;
            if (md2 < 4200) alpha = Math.min(1, alpha + 0.35);
          }
          ctx.globalAlpha = alpha;
          ctx.fillStyle = col;
          ctx.fillText(ch, x, y);
        }
      }
      ctx.globalAlpha = 1;
      if (readout) {
        var f = (16 - open * 14.6).toFixed(1);
        readout.textContent = 'f/' + f + ' · ' + BLADES + ' blades';
      }
    }

    function frame(now) {
      raf = 0;
      var dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      if (!mouse.in && now > holdUntil) target = 0.42 + 0.22 * Math.sin((now - t0) / 2600);
      open += (target - open) * Math.min(1, dt * 4);
      spin += dt * 0.05;
      draw(now);
      if (motionOn && visible) raf = requestAnimationFrame(frame);
    }

    function wake() {
      if (!raf && motionOn && visible) { last = 0; raf = requestAnimationFrame(frame); }
      if (!motionOn) { open = 0.5; draw(performance.now()); }
    }

    function aim(e) {
      var rect = canvas.getBoundingClientRect();
      mouse.x = e.clientX - rect.left; mouse.y = e.clientY - rect.top; mouse.in = e.pointerType === 'mouse' || e.pointerType === 'pen';
      var d = Math.hypot(mouse.x - rect.width / 2, mouse.y - rect.height / 2) / (rect.width / 2);
      target = Math.max(0.05, Math.min(0.95, 1 - d));
      // A tap holds the opening for a moment before the idle breathing takes over again.
      if (!mouse.in) holdUntil = performance.now() + 2600;
      if (!motionOn) { open = target; draw(performance.now()); }
    }
    fig.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse' || e.pointerType === 'pen') aim(e); });
    fig.addEventListener('pointerdown', aim);
    fig.addEventListener('pointerleave', function () { mouse.in = false; });
    window.addEventListener('pointermove', function (e) {
      // Far away from the iris, the cursor still nudges it a little.
      if (mouse.in) return;
      var rect = canvas.getBoundingClientRect();
      var d = Math.hypot(e.clientX - (rect.left + rect.width / 2), e.clientY - (rect.top + rect.height / 2));
      target = Math.max(0.15, Math.min(0.7, 0.75 - d / 1600));
    }, { passive: true });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        wake();
      }).observe(fig);
    }
    var resizeT;
    window.addEventListener('resize', function () {
      clearTimeout(resizeT);
      resizeT = setTimeout(function () { size(); draw(performance.now()); }, 120);
    });
    new MutationObserver(function () { colours(); draw(performance.now()); })
      .observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    var start = function () { colours(); size(); draw(performance.now()); wake(); };
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(start); else start();
    return { wake: wake };
  })();

  /* ======================================================================
     The command list, generated from the bot's source.
     ====================================================================== */
  var MARKS = ['::', '!!', '[]', '{}', '/\\', '$$', '<>', '**', '++', '%%', '@@', '~~', '>_', '##'];
  var catsEl = $('[data-cats]');
  var findEl = $('[data-find]');
  var findCount = $('[data-find-count]');
  var allCommands = [];

  function usage(c) {
    if (c.menu) return '<i>right-click ›</i> ' + esc(c.n);
    var opts = (c.o || []).map(function (o) {
      var optional = o.slice(-1) === '?';
      return '<i>' + esc(optional ? '[' + o.slice(0, -1) + ']' : o + ':') + '</i>';
    });
    return '/' + esc(c.n) + (opts.length ? ' ' + opts.join(' ') : '');
  }

  if (catsEl) {
    DATA.categories.forEach(function (cat, i) {
      var id = 'cat-' + cat.name.toLowerCase();
      var el = document.createElement('div');
      el.className = 'cat';
      el.innerHTML =
        '<button class="cat__head" type="button" aria-expanded="false" aria-controls="' + id + '">' +
          '<span class="cat__name">' + esc(cat.name.toLowerCase()) + '</span>' +
          '<span class="cat__blurb">' + esc(cat.blurb) + '</span>' +
          '<span class="cat__meta"><span>' + cat.commands.length + '</span><span class="cat__mark" aria-hidden="true">' + MARKS[i % MARKS.length] + '</span></span>' +
        '</button>' +
        '<div class="cat__body" id="' + id + '"><div><ul class="cmds"></ul></div></div>';
      var list = $('.cmds', el);
      cat.commands.forEach(function (c) {
        var li = document.createElement('li');
        li.innerHTML = '<code>' + usage(c) + '</code><span>' + esc(c.d) + (c.s ? ' <span class="tag">staff</span>' : '') + '</span>';
        list.appendChild(li);
        allCommands.push({ li: li, cat: el, text: (c.n + ' ' + c.d + ' ' + cat.name).toLowerCase() });
      });
      var head = $('.cat__head', el);
      head.addEventListener('click', function () {
        var open = !el.classList.contains('is-open');
        el.classList.toggle('is-open', open);
        head.setAttribute('aria-expanded', String(open));
      });
      catsEl.appendChild(el);
    });

    var total = allCommands.length;
    $$('[data-stat="commands"]').forEach(function (el) { el.textContent = String(total); });
    $$('[data-stat="categories"]').forEach(function (el) { el.textContent = String(DATA.categories.length); });
    findCount.textContent = total + ' commands';

    findEl.addEventListener('input', function () {
      var q = findEl.value.trim().toLowerCase().replace(/^\//, '');
      var shown = 0;
      var catHits = new Map();
      allCommands.forEach(function (c) {
        var hit = !q || c.text.indexOf(q) !== -1;
        c.li.hidden = !hit;
        if (hit) { shown++; catHits.set(c.cat, true); }
      });
      $$('.cat', catsEl).forEach(function (el) {
        var has = catHits.has(el);
        el.hidden = !has;
        var open = !!q && has;
        el.classList.toggle('is-open', open);
        $('.cat__head', el).setAttribute('aria-expanded', String(open));
      });
      findCount.textContent = q ? (shown + (shown === 1 ? ' match' : ' matches')) : (total + ' commands');
    });
  }

  /* ======================================================================
     The demo: an offline replica of the bot's replies.
     ====================================================================== */
  var log = $('[data-log]');
  var input = $('#cmd');
  var form = $('[data-composer]');
  var suggestEl = $('[data-suggest]');
  var walletEl = $('[data-wallet]');
  if (!log || !input) return;

  var CUR = 'coins';
  var state = {
    wallet: 1000, bank: 0, points: 2350, daily: false, worked: 0,
    caseNo: 41, warns: {}, cases: [], afk: null, highlights: [], raid: 0,
    setup: {}
  };
  function paintWallet() { walletEl.textContent = num(state.wallet) + ' ' + CUR; }

  function findCommand(name) {
    for (var i = 0; i < DATA.categories.length; i++) {
      var list = DATA.categories[i].commands;
      for (var j = 0; j < list.length; j++) {
        if (!list[j].menu && list[j].n === name) return { cat: DATA.categories[i], cmd: list[j] };
      }
    }
    return null;
  }

  /* --- rendering ------------------------------------------------------- */
  var TONE_MARK = { info: '·', ok: '+', warn: '!', bad: '×' };

  function embedHTML(e) {
    var out = '';
    if (e.author) out += '<div class="embed__author"><i>' + esc(e.author.slice(0, 2)) + '</i>' + esc(e.author) + '</div>';
    if (e.title) out += '<div class="embed__title">' + md(e.title) + '</div>';
    if (e.desc) out += '<div class="embed__desc">' + (e.raw ? e.desc : md(e.desc)) + '</div>';
    if (e.pre) out += '<pre>' + esc(e.pre) + '</pre>';
    if (e.fields && e.fields.length) {
      out += '<dl class="embed__fields">' + e.fields.map(function (f) {
        return '<div' + (f.wide ? ' class="wide"' : '') + '><dt>' + md(f.n) + '</dt><dd>' + (f.raw ? f.v : md(f.v)) + '</dd></div>';
      }).join('') + '</dl>';
    }
    if (e.foot) out += '<div class="embed__foot">' + md(e.foot) + '</div>';
    return out;
  }

  function scrollDown() {
    log.scrollTo({ top: log.scrollHeight, behavior: reduceMQ.matches ? 'auto' : 'smooth' });
  }

  function clearEmpty() { var e = $('[data-empty]', log); if (e) e.remove(); }

  function addMessage(who, kind, bodyHTML) {
    clearEmpty();
    var el = document.createElement('div');
    el.className = 'msg' + (kind ? ' msg--' + kind : '');
    var face = kind === 'bot' ? 'ap' : (kind === 'note' ? '//' : who.replace(/[^a-z]/gi, '').slice(0, 2).toLowerCase());
    el.innerHTML =
      '<span class="msg__face" aria-hidden="true">' + esc(face) + '</span>' +
      '<div class="msg__who"><b>' + esc(who) + '</b>' + (kind === 'bot' ? '<span class="tag">bot</span>' : '') +
      '<span>' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + '</span></div>' +
      '<div class="msg__body">' + bodyHTML + '</div>';
    log.appendChild(el);
    while (log.children.length > 80) log.removeChild(log.firstElementChild);
    scrollDown();
    return el;
  }

  /** Posts a bot reply. Returns a handle to update it in place, like the bot editing its message. */
  function reply(e, opts) {
    opts = opts || {};
    var msg = addMessage(opts.as || 'aperture', 'bot',
      (opts.text ? '<div class="msg__text">' + md(opts.text) + '</div>' : '') +
      '<div class="embed" data-tone="' + (e.tone || 'info') + '"><span class="embed__mark" aria-hidden="true">' + TONE_MARK[e.tone || 'info'] + '</span>' + embedHTML(e) + '</div>' +
      '<div class="controls" hidden></div>');
    if (opts.private) {
      $('.msg__who', msg).insertAdjacentHTML('beforeend', '<span class="tag">only you can see this</span>');
    }
    var handle = {
      el: msg,
      update: function (next) {
        var em = $('.embed', msg);
        em.setAttribute('data-tone', next.tone || 'info');
        em.innerHTML = '<span class="embed__mark" aria-hidden="true">' + TONE_MARK[next.tone || 'info'] + '</span>' + embedHTML(next);
      },
      buttons: function (list, layout) {
        var box = $('.controls', msg);
        box.innerHTML = '';
        box.hidden = !list || !list.length;
        // A board game lays its buttons out in a grid, like rows of Discord buttons.
        box.classList.toggle('controls--grid', !!(layout && layout.grid));
        if (layout && layout.grid) box.style.setProperty('--cols', layout.grid);
        (list || []).forEach(function (b) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'act act--sm' + (b.wide ? ' act--wide' : '');
          btn.innerHTML = md(b.label);
          if (b.aria) btn.setAttribute('aria-label', b.aria);
          if (b.disabled) btn.disabled = true;
          if (b.pressed) btn.setAttribute('aria-pressed', 'true');
          btn.addEventListener('click', function () { b.on(btn); });
          box.appendChild(btn);
        });
        scrollDown();
      }
    };
    if (e.buttons) handle.buttons(e.buttons);
    return handle;
  }

  function say(text) { return addMessage('aperture', 'bot', '<div class="msg__text">' + md(text) + '</div>'); }

  function info(desc, extra) { return Object.assign({ tone: 'info', desc: desc }, extra || {}); }
  function ok(desc, extra) { return Object.assign({ tone: 'ok', desc: desc }, extra || {}); }
  function warnE(desc, extra) { return Object.assign({ tone: 'warn', desc: desc }, extra || {}); }
  function bad(desc, extra) { return Object.assign({ tone: 'bad', desc: desc }, extra || {}); }
  function errorReply(text) { reply(bad(text), { private: true }); }

  function later(ms, fn) { setTimeout(fn, reduceMQ.matches ? Math.min(ms, 400) : ms); }

  /* --- shared game helpers (same maths as the bot) ----------------------- */
  function takeBet(bet) {
    if (!(bet >= 1)) { errorReply('Bet at least **1 ' + CUR + '**.'); return false; }
    if (bet > state.wallet) {
      errorReply('You can’t cover that bet. Your wallet has **' + num(state.wallet) + ' ' + CUR + '**.');
      return false;
    }
    state.wallet -= bet; paintWallet();
    return true;
  }
  function payOut(amount) { if (amount > 0) { state.wallet += amount; paintWallet(); } }
  function finish(text, bet, payout) {
    var net = payout - bet;
    var line, tone;
    if (net === 0) { line = 'It’s a tie. Your bet is back.'; tone = 'info'; }
    else if (net > 0) { line = 'You won **' + num(net) + ' ' + CUR + '**.'; tone = 'ok'; }
    else { line = 'You lost **' + num(bet) + ' ' + CUR + '**.'; tone = 'bad'; }
    return { tone: tone, desc: text + '\n\n' + line, foot: 'Wallet ' + num(state.wallet) + ' ' + CUR };
  }
  function betArg(args) {
    var raw = (args.bet || '').replace(/,/g, '').trim().toLowerCase();
    if (raw === 'all') return state.wallet;
    if (raw === 'half') return Math.floor(state.wallet / 2);
    return parseInt(raw, 10);
  }

  /* --- levels ------------------------------------------------------------- */
  function pointsFor(level) { return 50 * level * (level + 1); }
  function levelFor(points) { var l = 0; while (pointsFor(l + 1) <= points) l++; return l; }
  function awardPoints() {
    var before = levelFor(state.points);
    state.points += rand(15, 25);
    var after = levelFor(state.points);
    if (after > before) {
      var reward = 0;
      for (var l = before + 1; l <= after; l++) reward += l * 50;
      state.wallet += reward; paintWallet();
      later(500, function () {
        reply({ tone: 'info', author: 'you', desc: 'Reached **level ' + after + '**\n+' + num(reward) + ' ' + CUR });
      });
    }
  }

  /* --- commands ----------------------------------------------------------- */
  var CMDS = {};
  function def(name, example, fn) { CMDS[name] = { example: example, run: fn }; }

  def('ping', '/ping', function () {
    reply(info('**Pong.** Gateway latency ' + rand(38, 64) + ' ms.'));
  });

  var ONLINE_SINCE = Date.now() - rand(3, 11) * 3600 * 1000;
  def('botinfo', '/botinfo', function () {
    var total = 0;
    DATA.categories.forEach(function (c) { total += c.commands.length; });
    var hours = Math.max(1, Math.round((Date.now() - ONLINE_SINCE) / 3600000));
    var h = reply({ tone: 'info', author: 'aperture',
      desc: 'An all-in-one Discord bot: moderation, raid protection, tickets, an economy with games, duels with friends, an RPG, levels, music and community tools. Open source and self-hosted.\n\nRun `/help` to see everything it can do.',
      fields: [
        { n: 'Version', v: '1.0.0' }, { n: 'Online since', v: hours + ' hours ago' }, { n: 'Latency', v: rand(38, 64) + ' ms' },
        { n: 'Servers', v: '1' }, { n: 'Members', v: '1,284' }, { n: 'Commands', v: num(total) }
      ],
      foot: 'Built in Rust with serenity and poise' });
    h.buttons([
      { label: 'Website', on: function () { toast('That’s this page.'); } },
      { label: 'Source code', on: function () { window.open('https://github.com/samncg/aperture', '_blank', 'noopener'); } },
      { label: 'Invite', on: function () { toast('Self-hosted: invite your own copy from the Developer Portal.'); } }
    ]);
  });

  var CAT_KEYS = DATA.categories.map(function (c) { return c.name; });
  def('help', '/help', function (args) {
    if (args.command) {
      var name = args.command.replace(/^\//, '').trim().toLowerCase();
      var hit = findCommand(name);
      if (!hit) { errorReply('There’s no command called `/' + name + '`. Run `/help` to browse them all.'); return; }
      var c = hit.cmd;
      var opts = (c.o || []).map(function (o) {
        var optional = o.slice(-1) === '?';
        return '`' + (optional ? o.slice(0, -1) : o) + '`' + (optional ? ' (optional)' : '');
      });
      var desc = c.d + (opts.length ? '\n\n**Options**\n' + opts.join('\n') : '') +
        '\n\n**Usage** `/' + c.n + (c.o || []).filter(function (o) { return o.slice(-1) !== '?'; }).map(function (o) { return ' ' + o + ':'; }).join('') + '`';
      reply({ tone: 'info', title: '/' + c.n, desc: desc, fields: [
        { n: 'Category', v: hit.cat.name }, { n: 'Who can use it', v: c.s ? 'Staff with the right permission' : 'Everyone' }
      ] }, { private: true });
      return;
    }
    var overview = function () {
      return { tone: 'info', title: 'Aperture · Help',
        desc: 'Pick a category below to see its commands, or look one up with `/help command:`.\nStaff can set up the server from one menu with `/setup`.\n\n' +
          DATA.categories.map(function (c) { return '**' + c.name + '** · ' + c.blurb; }).join('\n'),
        foot: 'Commands you don’t have permission for are hidden in Discord’s command list' };
    };
    var h = reply(overview(), { private: true });
    var show = function (name) {
      var cat = DATA.categories.filter(function (c) { return c.name === name; })[0];
      h.update({ tone: 'info', title: cat.name, desc: cat.commands.map(function (c) {
        return '`' + (c.menu ? 'Right-click › ' + c.n : '/' + c.n) + '` · ' + c.d;
      }).join('\n') });
      h.buttons(buttons(name));
    };
    var buttons = function (current) {
      return [{ label: 'overview', pressed: !current, on: function () { h.update(overview()); h.buttons(buttons(null)); } }]
        .concat(CAT_KEYS.map(function (k) {
          return { label: k.toLowerCase(), pressed: current === k, on: function () { show(k); } };
        }));
    };
    h.buttons(buttons(null));
  });

  var SETUP_ITEMS = [
    ['Logs', [['modlog', 'Mod log', '#mod-log'], ['messagelog', 'Message log', '#message-log'], ['memberlog', 'Member log', '#member-log']]],
    ['Members', [['welcome', 'Welcome messages', '#welcome'], ['goodbye', 'Goodbye messages', '#welcome'], ['autorole', 'Auto-role', '@Member'], ['levelups', 'Level-up channel', '#level-ups']]],
    ['Safety', [['raid', 'Raid protection', 'Guard'], ['appeals', 'Ban appeals', '#appeals']]],
    ['Community', [['starboard', 'Starboard', '#highlights'], ['suggestions', 'Suggestions', '#suggestions'], ['birthdays', 'Birthdays', '#general']]]
  ];
  def('setup', '/setup', function () {
    var selected = null, notice = '';
    var flat = [];
    SETUP_ITEMS.forEach(function (g) { g[1].forEach(function (it) { flat.push(it); }); });
    var render = function () {
      var done = flat.filter(function (it) { return state.setup[it[0]]; }).length;
      var desc = 'Pick something below to set it up. Changes save straight away.\n\n' + SETUP_ITEMS.map(function (g) {
        return '**' + g[0] + '**\n' + g[1].map(function (it) {
          return state.setup[it[0]] ? '✓ **' + it[1] + '** · ' + state.setup[it[0]] : '▫ ' + it[1] + ' · off';
        }).join('\n');
      }).join('\n\n');
      if (notice) desc += '\n\n' + notice;
      return { tone: notice ? 'ok' : 'info', title: 'Server setup', desc: desc,
        foot: done + ' of ' + flat.length + ' set up · More options in /config, /automod, /verification and /tickets' };
    };
    var h = reply(render(), { private: true });
    var buttons = function () {
      if (!selected) {
        return flat.map(function (it) {
          return { label: it[1].toLowerCase(), pressed: !!state.setup[it[0]], on: function () { selected = it; notice = ''; h.buttons(buttons()); } };
        });
      }
      var it = selected;
      var list = [{ label: 'use ' + it[2], on: function () {
        state.setup[it[0]] = it[2];
        notice = '**' + it[1] + '** is now set to ' + it[2] + '.';
        if (it[0] === 'raid') state.raid = 2;
        selected = null; h.update(render()); h.buttons(buttons());
      } }];
      if (state.setup[it[0]]) {
        list.push({ label: 'turn off', on: function () {
          delete state.setup[it[0]];
          notice = '**' + it[1] + '** is off.';
          selected = null; h.update(render()); h.buttons(buttons());
        } });
      }
      list.push({ label: 'back', on: function () { selected = null; h.buttons(buttons()); } });
      return list;
    };
    h.buttons(buttons());
  });

  var SUITS = ['♠', '♥', '♦', '♣'];
  function cardLabel(c) { return ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' })[c.rank] || String(c.rank); }
  function handValue(hand) {
    var total = hand.reduce(function (s, c) { return s + Math.min(c.rank, 10); }, 0);
    if (hand.some(function (c) { return c.rank === 1; }) && total + 10 <= 21) total += 10;
    return total;
  }
  function showHand(hand) { return hand.map(function (c) { return '`' + cardLabel(c) + SUITS[c.suit] + '`'; }).join(' '); }

  def('blackjack', '/blackjack bet:100', function (args) {
    var bet = betArg(args);
    if (!takeBet(bet)) return;
    var deck = [];
    for (var s = 0; s < 4; s++) for (var r = 1; r <= 13; r++) deck.push({ rank: r, suit: s });
    for (var i = deck.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = deck[i]; deck[i] = deck[j]; deck[j] = t; }
    var player = [deck.pop(), deck.pop()], dealer = [deck.pop(), deck.pop()];
    var doubled = false;
    var table = function (reveal) {
      var d = reveal ? '**Dealer** · ' + handValue(dealer) + '\n' + showHand(dealer)
        : '**Dealer** · ?\n' + showHand([dealer[0]]) + ' `??`';
      return '**You** · ' + handValue(player) + '\n' + showHand(player) + '\n\n' + d;
    };
    var h = reply({ tone: 'info', title: 'Blackjack', desc: table(false), foot: 'Bet ' + num(bet) + ' ' + CUR });
    var settle = function () {
      var p = handValue(player), payout;
      var natural = p === 21 && player.length === 2;
      var dealerNatural = handValue(dealer) === 21 && dealer.length === 2;
      if (p > 21) payout = 0;
      else if (natural && !dealerNatural) payout = Math.floor(bet * 5 / 2);
      else {
        while (handValue(dealer) < 17) dealer.push(deck.pop());
        var dv = handValue(dealer);
        payout = (dv > 21 || p > dv) ? bet * 2 : (p === dv ? bet : 0);
      }
      payOut(payout);
      var e = finish(table(true), bet, payout);
      e.title = 'Blackjack';
      h.update(e);
      h.buttons([]);
    };
    var controls = function () {
      return [
        { label: 'hit', on: function () {
          player.push(deck.pop());
          if (handValue(player) >= 21) settle();
          else { h.update({ tone: 'info', title: 'Blackjack', desc: table(false), foot: 'Bet ' + num(bet) + ' ' + CUR }); h.buttons(controls()); }
        } },
        { label: 'stand', on: settle },
        { label: 'double', disabled: player.length !== 2 || doubled || state.wallet < bet, on: function () {
          if (state.wallet < bet) return;
          state.wallet -= bet; paintWallet(); bet *= 2; doubled = true;
          player.push(deck.pop());
          settle();
        } }
      ];
    };
    if (handValue(player) === 21 || handValue(dealer) === 21) settle(); else h.buttons(controls());
  });

  var SLOTS = ['◆', '●', '▲', '■', '♣', '7'];
  def('slots', '/slots bet:50', function (args) {
    var bet = betArg(args);
    if (!takeBet(bet)) return;
    var reels = [rand(0, 5), rand(0, 5), rand(0, 5)];
    var a = reels[0], b = reels[1], c = reels[2];
    var payout = (a === b && b === c) ? (a === 5 ? bet * 20 : bet * 8) : ((a === b || b === c || a === c) ? Math.floor(bet * 3 / 2) : 0);
    var line = function (r) { return '`' + SLOTS[r[0]] + '`  `' + SLOTS[r[1]] + '`  `' + SLOTS[r[2]] + '`'; };
    var h = reply({ tone: 'info', desc: line([rand(0, 5), rand(0, 5), rand(0, 5)]), foot: 'Spinning…' });
    var spins = reduceMQ.matches || !motionOn ? 0 : 9;
    var n = 0;
    var tick = function () {
      if (n++ < spins) {
        h.update({ tone: 'info', desc: line([n > 3 ? a : rand(0, 5), n > 6 ? b : rand(0, 5), rand(0, 5)]), foot: 'Spinning…' });
        setTimeout(tick, 90 + n * 12);
        return;
      }
      payOut(payout);
      h.update(finish(line(reels), bet, payout));
    };
    tick();
  });

  def('coinflip', '/coinflip call:Heads bet:100', function (args) {
    var call = (args.call || 'heads').toLowerCase().indexOf('t') === 0 ? 'tails' : 'heads';
    var bet = betArg(args);
    if (!takeBet(bet)) return;
    var landed = Math.random() < 0.5 ? 'heads' : 'tails';
    var payout = landed === call ? bet * 2 : 0;
    payOut(payout);
    reply(finish('The coin landed on **' + landed + '**.', bet, payout));
  });

  def('dice', '/dice bet:100', function (args) {
    var bet = betArg(args);
    if (!takeBet(bet)) return;
    var you = [rand(1, 6), rand(1, 6)], bot = [rand(1, 6), rand(1, 6)];
    var yt = you[0] + you[1], bt = bot[0] + bot[1];
    var payout = yt > bt ? bet * 2 : (yt === bt ? bet : 0);
    payOut(payout);
    reply(finish('**You** rolled `' + you[0] + '` `' + you[1] + '` · ' + yt + '\n**Aperture** rolled `' + bot[0] + '` `' + bot[1] + '` · ' + bt, bet, payout));
  });

  var HANDS = { rock: '🪨', paper: '📄', scissors: '✂️' };
  function beats(a, b) { return (a === 'rock' && b === 'scissors') || (a === 'paper' && b === 'rock') || (a === 'scissors' && b === 'paper'); }
  def('rps', '/rps hand:Rock', function (args) {
    var play = function (hand, h) {
      var bot = pick(['rock', 'paper', 'scissors']);
      var text = '**You** ' + HANDS[hand] + ' ' + hand + '\n**Aperture** ' + HANDS[bot] + ' ' + bot;
      var e;
      if (args.bet) {
        var bet = betArg(args);
        if (!takeBet(bet)) return;
        var payout = hand === bot ? bet : (beats(hand, bot) ? bet * 2 : 0);
        payOut(payout);
        e = finish(text, bet, payout);
      } else {
        e = hand === bot ? info(text + '\n\nIt’s a tie.') : (beats(hand, bot) ? ok(text + '\n\nYou win.') : bad(text + '\n\nYou lose.'));
      }
      if (h) { h.update(e); h.buttons([]); } else reply(e);
    };
    var hand = (args.hand || '').toLowerCase();
    if (HANDS[hand]) { play(hand); return; }
    var h = reply(info('Pick your move.'));
    h.buttons(['rock', 'paper', 'scissors'].map(function (k) { return { label: HANDS[k] + ' ' + k, on: function () { play(k, h); } }; }));
  });

  function parseDice(s) {
    var m = String(s || '1d6').replace(/\s+/g, '').toLowerCase().match(/^(\d*)d(\d+)([+-]\d+)?$/);
    if (!m) return null;
    var count = m[1] ? parseInt(m[1], 10) : 1, sides = parseInt(m[2], 10), mod = m[3] ? parseInt(m[3], 10) : 0;
    if (count < 1 || count > 100 || sides < 2 || sides > 1000 || Math.abs(mod) > 10000) return null;
    return { count: count, sides: sides, mod: mod };
  }
  def('roll', '/roll dice:2d6', function (args) {
    var expr = args.dice || '1d6';
    var d = parseDice(expr);
    if (!d) { errorReply('I couldn’t read `' + expr + '`. Try something like `d20`, `2d6` or `4d8+2` (up to 100 dice with up to 1000 sides).'); return; }
    var rolls = [];
    for (var i = 0; i < d.count; i++) rolls.push(rand(1, d.sides));
    var total = rolls.reduce(function (a, b) { return a + b; }, 0) + d.mod;
    var shown = rolls.slice(0, 30).map(function (r) { return '`' + r + '`'; }).join(' ') + (rolls.length > 30 ? ' and ' + (rolls.length - 30) + ' more' : '');
    var mod = d.mod > 0 ? ' + ' + d.mod : (d.mod < 0 ? ' − ' + Math.abs(d.mod) : '');
    reply(info('🎲 ' + shown + mod + '\n\n**Total ' + num(total) + '**', { foot: d.count + 'd' + d.sides + (d.mod > 0 ? '+' + d.mod : (d.mod < 0 ? String(d.mod) : '')) }));
  });

  var BALL = ['It is certain.', 'Without a doubt.', 'Yes, definitely.', 'You may rely on it.', 'As I see it, yes.', 'Most likely.', 'Outlook good.', 'Yes.', 'Signs point to yes.', 'It is decidedly so.', 'Reply hazy, try again.', 'Ask again later.', 'Better not tell you now.', 'Cannot predict now.', 'Concentrate and ask again.', 'Don’t count on it.', 'My reply is no.', 'My sources say no.', 'Outlook not so good.', 'Very doubtful.'];
  def('8ball', '/8ball question:Is it friday yet?', function (args) {
    if (!args.question) { errorReply('Ask a yes-or-no question, like `/8ball question:Will it rain?`'); return; }
    reply(info('> ' + args.question + '\n\n🎱 **' + pick(BALL) + '**', { foot: 'Asked by you' }));
  });

  def('choose', '/choose options:pizza | tacos | sushi', function (args) {
    var raw = args.options || '';
    var parts = raw.split(raw.indexOf('|') !== -1 ? '|' : ',').map(function (s) { return s.trim(); }).filter(Boolean);
    if (parts.length < 2) { errorReply('Give me at least two options, separated by `|` or commas.'); return; }
    reply(info('I pick **' + pick(parts) + '**.', { foot: 'Chose from ' + parts.length + ' options' }));
  });

  def('daily', '/daily', function () {
    if (state.daily) { reply(warnE('You’ve already claimed today. Come back **in 23 hours**.'), { private: true }); return; }
    state.daily = true;
    state.wallet += 100; paintWallet();
    reply(ok('You claimed **100 ' + CUR + '**. Come back tomorrow to start a streak: each day adds 20, up to 300 a day.', { foot: 'Wallet ' + num(state.wallet) + ' ' + CUR }));
  });

  var SHIFTS = ['made copies for the whole office', 'sorted the mail', 'fixed the printer (again)', 'took meeting notes', 'organised the supply cupboard'];
  def('work', '/work', function () {
    if (state.worked >= 2) { reply(warnE('You’re tired. You can work again **in 58 minutes**.'), { private: true }); return; }
    state.worked++;
    var pay = rand(30, 60);
    state.wallet += pay; paintWallet();
    reply(ok('You ' + pick(SHIFTS) + ' and earned **' + pay + ' ' + CUR + '**.', { foot: 'Intern · shift ' + state.worked + ' · Barista unlocks after 10 shifts' }));
  });

  def('balance', '/balance', function () {
    reply({ tone: 'info', author: 'you', fields: [
      { n: 'Wallet', v: num(state.wallet) + ' ' + CUR }, { n: 'Bank', v: num(state.bank) + ' ' + CUR }, { n: 'Total', v: num(state.wallet + state.bank) + ' ' + CUR }
    ], foot: 'The bank earns 1% a day, up to 500 a day' });
  });

  function amountArg(raw, max) {
    raw = String(raw || '').replace(/,/g, '').trim().toLowerCase();
    if (raw === 'all') return max;
    if (raw === 'half') return Math.floor(max / 2);
    return parseInt(raw, 10);
  }
  def('deposit', '/deposit amount:all', function (args) {
    var n = amountArg(args.amount, state.wallet);
    if (!(n >= 1) || n > state.wallet) { errorReply('Your wallet has **' + num(state.wallet) + ' ' + CUR + '**.'); return; }
    state.wallet -= n; state.bank += n; paintWallet();
    reply(ok('Deposited **' + num(n) + ' ' + CUR + '**.', { foot: 'Wallet ' + num(state.wallet) + ' · Bank ' + num(state.bank) }));
  });
  def('withdraw', '/withdraw amount:half', function (args) {
    var n = amountArg(args.amount, state.bank);
    if (!(n >= 1) || n > state.bank) { errorReply('Your bank has **' + num(state.bank) + ' ' + CUR + '**.'); return; }
    state.bank -= n; state.wallet += n; paintWallet();
    reply(ok('Withdrew **' + num(n) + ' ' + CUR + '**.', { foot: 'Wallet ' + num(state.wallet) + ' · Bank ' + num(state.bank) }));
  });

  def('rank', '/rank', function () {
    var level = levelFor(state.points);
    var into = state.points - pointsFor(level), span = pointsFor(level + 1) - pointsFor(level);
    var width = 24, filled = Math.round(into / span * width);
    var pad = function (s, n) { s = String(s); while (s.length < n) s += ' '; return s; };
    var bar = new Array(filled + 1).join('▰') + new Array(width - filled + 1).join('▱');
    var inner = 40;
    var line = function (s) { return '│ ' + pad(s, inner) + ' │'; };
    var top = '┌' + new Array(inner + 3).join('─') + '┐';
    var bottom = '└' + new Array(inner + 3).join('─') + '┘';
    var right = function (l, r) { return l + new Array(Math.max(1, inner - l.length - r.length) + 1).join(' ') + r; };
    var card = [top,
      line(right('(yo)  you', 'rank #3')),
      line(right('      level ' + level, num(state.points) + ' points')),
      line(''),
      line(right(bar, num(into) + ' / ' + num(span))),
      bottom].join('\n');
    reply({ tone: 'info', pre: card, foot: 'The real bot draws this as an image with your avatar' });
  });

  def('poll', '/poll question:Movie night? options:Friday | Saturday | Sunday', function (args) {
    var q = args.question || 'Movie night?';
    var options = (args.options || 'Yes | No').split('|').map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 10);
    if (options.length < 2) { errorReply('A poll needs 2 to 10 answers, separated by `|`.'); return; }
    var votes = options.map(function () { return rand(0, 6); });
    var mine = -1, ended = false;
    var render = function () {
      var total = votes.reduce(function (a, b) { return a + b; }, 0);
      var lines = options.map(function (o, i) {
        var pct = total ? Math.round(votes[i] / total * 100) : 0;
        var filled = Math.round(pct / 10);
        return '<div class="bar-row"><span>' + esc(o) + (i === mine ? ' <span class="tag">your vote</span>' : '') + '</span><span>' + votes[i] + ' · ' + pct + '%</span></div>' +
          '<div class="meter">' + new Array(filled + 1).join('▰') + '<i>' + new Array(10 - filled + 1).join('▱') + '</i></div>';
      }).join('');
      return { tone: ended ? 'ok' : 'info', title: q, raw: true, desc: lines,
        foot: ended ? 'Poll ended · ' + total + ' votes' : total + ' votes · ends in 1 day · one vote each, you can change it' };
    };
    var h = reply(render());
    var buttons = function () {
      if (ended) return [];
      return options.map(function (o, i) {
        return { label: o.toLowerCase(), pressed: i === mine, on: function () {
          if (mine === i) return;
          if (mine >= 0) votes[mine]--;
          mine = i; votes[i]++;
          h.update(render()); h.buttons(buttons());
        } };
      }).concat([{ label: 'end now', on: function () { ended = true; h.update(render()); h.buttons([]); } }]);
    };
    h.buttons(buttons());
  });

  var NAMES = ['mika', 'jun', 'ari', 'noor', 'theo', 'lin', 'sasha', 'remy', 'kai', 'ivy', 'oto', 'bea'];
  def('giveaway start', '/giveaway start prize:Nitro duration:1d', function (args) {
    var prize = args.prize || 'Nitro';
    var winners = Math.max(1, Math.min(20, parseInt(args.winners, 10) || 1));
    var secs = parseDuration(args.duration || '1d');
    if (!secs) { errorReply('I couldn\u2019t read **' + args.duration + '** as a duration. Try something like `10m`, `2h` or `1d`.'); return; }
    var length = formatDuration(secs);
    // Other members of the demo server join while it runs; the count stays hidden until the end, like the bot.
    var entrants = NAMES.slice(0, rand(3, 6));
    var ended = false;
    var render = function (won) {
      if (won) {
        return { tone: 'info', title: prize, desc: 'Ended just now\n**Winners** ' + (won.length ? won.map(function (w) { return '@' + w; }).join(', ') : 'No valid entries') +
          '\n**Entries** ' + entrants.length + ' \u00b7 **Hosted by** @you', foot: 'Giveaway 7 \u00b7 Ended' };
      }
      return { tone: 'info', title: prize, desc: 'Ends in ' + length + '\n**Winners** ' + winners + ' \u00b7 **Hosted by** @you', foot: 'Giveaway 7 \u00b7 Press Enter to join' };
    };
    var h = reply(render());
    var timer = setInterval(function () {
      if (ended || entrants.length >= NAMES.length) { clearInterval(timer); return; }
      entrants.push(NAMES[entrants.length]);
    }, 1800);
    var buttons = function () {
      if (ended) return [{ label: 'ended', disabled: true, on: function () {} }];
      return [
        { label: 'enter', on: function () {
          var i = entrants.indexOf('you');
          if (i === -1) {
            entrants.push('you');
            reply(ok('You\u2019re entered. Winners are drawn in ' + length + '. Press Enter again to leave.'), { private: true });
          } else {
            entrants.splice(i, 1);
            reply(info('You left the giveaway.'), { private: true });
          }
        } },
        { label: 'end now', on: function () {
          ended = true; clearInterval(timer);
          var pool = entrants.slice(), won = [];
          while (won.length < winners && pool.length) won.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
          h.update(render(won)); h.buttons(buttons());
          later(300, function () {
            say('Congratulations: ' + won.map(function (w) { return '@' + w; }).join(', ') + '! You won **' + prize + '**.');
          });
        } }
      ];
    };
    h.buttons(buttons());
  });

  def('afk', '/afk reason:Grabbing boba', function (args) {
    var reason = (args.reason || 'Away').trim() || 'Away';
    state.afk = { reason: reason, since: Date.now() };
    reply(info('@you is now AFK: ' + reason + '\nAnyone who mentions you will see this. It turns off when you next send a message.'));
    later(1600, function () {
      if (!state.afk) return;
      addMessage('mika', 'mention', '<div class="msg__text">hey <b>@you</b>, are you coming to the match?</div>');
      later(600, function () {
        if (!state.afk) return;
        reply(info('**you** is AFK: ' + state.afk.reason + ' · just now'), { text: '' });
      });
    });
  });

  def('highlight add', '/highlight add word:aperture', function (args) {
    var word = (args.word || '').trim().toLowerCase();
    if (word.replace(/[^a-z0-9]/g, '').length < 2) { errorReply('Pick a word with at least two letters or numbers.'); return; }
    if (state.highlights.indexOf(word) !== -1) { errorReply('You already follow **' + word + '**.'); return; }
    state.highlights.push(word);
    reply(ok('You’ll get a DM when someone says **' + word + '** in a channel you can see, unless you’ve chatted there in the last 5 minutes.\nMake sure DMs from server members are on.'), { private: true });
    later(2200, function () {
      var line = 'has anyone tried ' + word + ' yet? looks neat';
      reply({ tone: 'info', author: 'jun', title: '“' + word + '” in #off-topic', desc: line, foot: 'Demo server · Stop with /highlight remove' },
        { as: 'aperture · dm', text: '' });
      var last = log.lastElementChild;
      $('.msg__who', last).insertAdjacentHTML('beforeend', '<span class="tag">direct message</span>');
    });
  });

  function caseFor(member, action, reason, duration) {
    state.caseNo++;
    state.cases.push({ id: state.caseNo, member: member, action: action, reason: reason, duration: duration, at: Date.now() });
    return state.caseNo;
  }
  function memberArg(args) { return (args.member || '@sam').replace(/^@?/, '@'); }

  def('warn', '/warn member:@sam reason:Spamming links', function (args) {
    var member = memberArg(args);
    if (!args.reason) { errorReply('Add a reason, like `/warn member:' + member + ' reason:Spamming`.'); return; }
    var id = caseFor(member, 'warn', args.reason);
    state.warns[member] = (state.warns[member] || 0) + 1;
    var count = state.warns[member];
    var text = '**' + member.slice(1) + '** was warned.\n**Reason** ' + args.reason +
      '\nThey now have ' + count + ' active warning' + (count === 1 ? '' : 's') + '.';
    // The demo server has one escalation rule (set with /escalation set): 3 warnings, 1 hour timeout.
    if (count === 3) {
      var id2 = caseFor(member, 'timeout', 'Reached 3 warnings', '1 hour');
      text += '\nThat reached a limit, so they were also **timed out for 1 hour** (case ' + id2 + ').';
    }
    reply(warnE(text, { foot: 'Case ' + id + ' · Notified by DM' }));
  });

  def('timeout', '/timeout member:@sam duration:1h reason:Kept spamming', function (args) {
    var member = memberArg(args);
    var dur = (args.duration || '1h').trim();
    var secs = parseDuration(dur);
    if (!secs) { errorReply('I couldn’t read **' + dur + '** as a duration. Try something like `10m`, `2h` or `1d`.'); return; }
    if (secs > 28 * 86400) { errorReply('Discord allows timeouts of up to **28 days**.'); return; }
    var text = formatDuration(secs);
    var id = caseFor(member, 'timeout', args.reason, text);
    reply(warnE('**' + member.slice(1) + '** was timed out for ' + text + '.' + (args.reason ? '\n**Reason** ' + args.reason : ''), { foot: 'Case ' + id + ' · Notified by DM' }));
  });

  def('history', '/history member:@sam', function (args) {
    var member = memberArg(args);
    var list = state.cases.filter(function (c) { return c.member === member; });
    if (!list.length) {
      reply(info('No moderation history. Clean record.', { author: member.slice(1) }), { private: true });
      return;
    }
    var label = { warn: 'Warn', timeout: 'Timeout' };
    var warns = list.filter(function (c) { return c.action === 'warn'; }).length;
    var plural = function (n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); };
    reply({ tone: 'info', author: member.slice(1),
      desc: plural(list.length, 'case') + ' · ' + plural(warns, 'active warning') + '\n\n' +
        list.slice().reverse().map(function (c) {
          return '`' + c.id + '` **' + label[c.action] + '** · ' + (c.reason || 'No reason given') + ' · just now';
        }).join('\n'),
      foot: 'Use /case view for the full details of a case' }, { private: true });
  });

  var RAID = { off: [0, 'Off', 'Raid protection is off.'], alert: [1, 'Alert', 'Staff are alerted in the mod log when a join spike is detected.'],
    guard: [2, 'Guard', 'Staff are alerted, and accounts younger than 7 days are kicked while a raid is active.'],
    lockdown: [3, 'Lockdown', 'Staff are alerted, everyone who joins during a raid is kicked, and accounts younger than a day are always kicked.'] };
  def('raid level', '/raid level level:Guard', function (args) {
    var key = String(args.level || 'guard').split(':')[0].trim().toLowerCase();
    var r = RAID[key];
    if (!r) { errorReply('Pick a level: Off, Alert, Guard or Lockdown.'); return; }
    state.raid = r[0];
    var text = 'Raid protection: **' + r[1] + '**.\n' + r[2];
    if (r[0] > 0 && !state.setup.modlog) text += '\n\nSet a mod log with `/config modlog` so you see raid alerts.';
    reply(ok(text), { private: true });
  });

  def('remind', '/remind when:10m what:Stretch', function (args) {
    var what = args.what || 'Stretch';
    var secs = parseDuration(args.when || '10m');
    if (!secs) { errorReply('I couldn’t read **' + args.when + '** as a time. Try something like `10m`, `2h` or `1d`.'); return; }
    reply(ok('I’ll remind you in ' + formatDuration(secs) + ': ' + what), { private: true });
    later(3500, function () {
      reply({ tone: 'info', title: 'Reminder', desc: what + '\n\n-# You set this just now' }, { text: '@you' });
      $('.msg__who', log.lastElementChild).insertAdjacentHTML('beforeend', '<span class="tag">sped up for the demo</span>');
    });
  });

  /* --- duels with friends (same rules and wording as /duel) ---------------- */
  var DUEL_GAMES = {
    tictactoe: { name: 'Tic-tac-toe', emoji: '⭕', bot: true },
    connect4: { name: 'Connect Four', emoji: '🔴', bot: true },
    rps: { name: 'Rock paper scissors', emoji: '✂️', bot: false },
    quickdraw: { name: 'Quick draw', emoji: '🤠', bot: false }
  };
  state.duels = {};

  /** Who a demo duel is against: Aperture itself, or a pretend friend who plays back. */
  function duelOpponent(game, args) {
    var raw = (args.opponent || '').replace(/[<>@]/g, '').trim().toLowerCase().split(/\s+/)[0];
    var name = (raw || 'sam').replace(/[^a-z0-9_.]/g, '').slice(0, 24) || 'sam';
    var g = DUEL_GAMES[game];
    if (name === 'you' || name === 'me') { errorReply('You can’t play against yourself. Pick a friend as the opponent.'); return null; }
    var bot = name === 'aperture';
    if (bot && !g.bot) { errorReply('I can’t play ' + g.name.toLowerCase() + '. Challenge a member instead.'); return null; }
    var bet = 0;
    if (args.bet) {
      if (bot) { errorReply('Bets are only for games between members. Play me just for fun.'); return null; }
      bet = betArg(args);
      if (!(bet >= 1)) { errorReply('Bet at least **1 ' + CUR + '**.'); return null; }
      if (bet > state.wallet) { errorReply('You can’t cover that bet. Your wallet has **' + num(state.wallet) + ' ' + CUR + '**.'); return null; }
    }
    return { bot: bot, name: bot ? 'Aperture' : name, bet: bet, game: game };
  }

  function duelTitle(game) { return DUEL_GAMES[game].emoji + ' ' + DUEL_GAMES[game].name; }
  function duelFoot(opp) {
    return (opp.bet ? num(opp.bet) + ' ' + CUR + ' each · winner takes ' + num(opp.bet * 2) + ' ' + CUR + ' · ' : '') + '90 seconds per move';
  }

  /** Sends the challenge. The pretend friend accepts a moment later; then start(handle) runs the game. */
  function duelChallenge(opp, rules, start) {
    var title = duelTitle(opp.game);
    if (opp.bot) { start(reply(info('', { title: title }))); return; }
    var stakes = opp.bet ? ' for **' + num(opp.bet) + ' ' + CUR + '** each. The winner takes **' + num(opp.bet * 2) + ' ' + CUR + '**' : '';
    var invite = function (status) {
      return info('**You** challenge **' + opp.name + '** to a game' + stakes + '.\n\n' + rules + '\n\n' + status, { title: title });
    };
    var cancelled = false;
    var h = reply(invite('@' + opp.name + ', accept or decline within 2 minutes.'), { text: '@' + opp.name });
    h.buttons([
      { label: 'accept', on: function () { errorReply('Waiting for your opponent to accept. Press Decline to cancel.'); } },
      { label: 'decline', on: function () { cancelled = true; h.update(invite('**You** cancelled the challenge.')); h.buttons([]); } }
    ]);
    later(rand(1300, 2200), function () {
      if (cancelled) return;
      if (opp.bet) {
        if (state.wallet < opp.bet) { h.update(invite('Cancelled: **you** can’t cover the bet anymore.')); h.buttons([]); return; }
        state.wallet -= opp.bet; paintWallet();
      }
      start(h);
    });
  }

  /** Pays out and records the result. winner: 0 you, 1 them, null a draw. Returns the bot's result line. */
  function duelSettle(opp, winner) {
    if (!opp.bot) {
      var r = state.duels[opp.game] || (state.duels[opp.game] = [0, 0, 0]);
      r[winner === null ? 2 : winner]++;
    }
    if (winner === null) {
      if (opp.bet) payOut(opp.bet);
      return opp.bet ? '🤝 It’s a draw. Both bets are returned.' : '🤝 It’s a draw.';
    }
    if (winner === 0 && opp.bet) payOut(opp.bet * 2);
    var who = winner === 0 ? '**You** win' : '**' + opp.name + '** wins';
    return '🏆 ' + who + (opp.bet ? (winner === 0 ? ' and take **' : ' and takes **') + num(opp.bet * 2) + ' ' + CUR + '**' : '') + '.';
  }

  var TTT_LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  function tttWinner(b) {
    for (var i = 0; i < TTT_LINES.length; i++) {
      var l = TTT_LINES[i];
      if (b[l[0]] && b[l[0]] === b[l[1]] && b[l[1]] === b[l[2]]) return { mark: b[l[0]], line: l };
    }
    return null;
  }
  function tttFull(b) { return b.every(function (c) { return c; }); }
  /** Best score for the player about to move: 1 win, 0 draw, -1 loss. */
  function tttScore(b, turn) {
    if (tttWinner(b)) return -1;
    if (tttFull(b)) return 0;
    var best = -2;
    for (var i = 0; i < 9; i++) {
      if (b[i]) continue;
      b[i] = turn; var s = -tttScore(b, 3 - turn); b[i] = 0;
      if (s > best) best = s;
    }
    return best;
  }
  /** Like the bot: a perfect move, except for a random one `casual` of the time. */
  function tttMove(b, me, casual) {
    var free = [];
    b.forEach(function (c, i) { if (!c) free.push(i); });
    if (Math.random() < casual) return pick(free);
    var best = -2, moves = [];
    free.forEach(function (i) {
      b[i] = me; var s = -tttScore(b, 3 - me); b[i] = 0;
      if (s > best) { best = s; moves = [i]; } else if (s === best) moves.push(i);
    });
    return pick(moves);
  }

  def('duel tictactoe', '/duel tictactoe opponent:@sam', function (args) {
    var opp = duelOpponent('tictactoe', args);
    if (!opp) return;
    duelChallenge(opp, 'Get three in a row. Whoever goes first is picked at random.', function (h) {
      var MARK = ['', '❌', '⭕'];
      var first = rand(0, 1);
      var markOf = function (seat) { return seat === first ? 1 : 2; };
      var names = ['you', opp.name];
      var board = [0, 0, 0, 0, 0, 0, 0, 0, 0];
      var turn = first, over = false;
      var vs = MARK[markOf(0)] + ' **you** vs ' + MARK[markOf(1)] + ' **' + opp.name + '**';
      var show = function (status, live, line) {
        h.update(info(vs + '\n\n' + status, { title: duelTitle('tictactoe'), foot: duelFoot(opp) }));
        var cells = board.map(function (c, i) {
          return {
            label: c ? MARK[c] : '\u00a0', pressed: !!(line && line.indexOf(i) !== -1),
            aria: 'Square ' + (i + 1) + ', ' + (c === 1 ? 'X' : (c === 2 ? 'O' : 'empty')),
            disabled: !live || !!c, on: function () { play(i); }
          };
        });
        if (live) cells.push({ label: 'resign', wide: true, on: function () { end(1, '**You** resigned.'); } });
        h.buttons(cells, { grid: 3 });
      };
      var end = function (winner, reason) {
        over = true;
        var w = tttWinner(board);
        show((reason ? reason + '\n' : '') + duelSettle(opp, winner), false, w && w.line);
      };
      var check = function () {
        var w = tttWinner(board);
        if (w) { end(w.mark === markOf(0) ? 0 : 1); return true; }
        if (tttFull(board)) { end(null); return true; }
        return false;
      };
      var prompt = function () {
        show(MARK[markOf(turn)] + ' **' + names[turn] + '**, your move.', true);
        if (turn !== 1) return;
        later(opp.bot ? 450 : rand(900, 1800), function () {
          if (over) return;
          board[tttMove(board, markOf(1), opp.bot ? 0.2 : 0.35)] = markOf(1);
          turn = 0;
          if (!check()) prompt();
        });
      };
      var play = function (i) {
        if (over) return;
        if (turn !== 0) { errorReply('It’s not your turn.'); return; }
        if (board[i]) { errorReply('That square is taken.'); return; }
        board[i] = markOf(0);
        turn = 1;
        if (!check()) prompt();
      };
      prompt();
    });
  });

  def('duel quickdraw', '/duel quickdraw opponent:@sam', function (args) {
    var opp = duelOpponent('quickdraw', args);
    if (!opp) return;
    duelChallenge(opp, 'When the signal appears, press **Draw!** first. Press it early and you lose.', function (h) {
      var vs = '**you** vs **' + opp.name + '**';
      var phase = 'wait', fired = 0, timers = [];
      var show = function (status, button) {
        h.update(info(vs + '\n\n' + status, { title: duelTitle('quickdraw'), foot: duelFoot(opp) }));
        h.buttons(button ? [{ label: 'draw!', pressed: phase === 'go', on: press }] : []);
      };
      var done = function (status) { phase = 'done'; timers.forEach(clearTimeout); show(status, false); };
      var press = function () {
        if (phase === 'wait') done('💨 **You** drew too early!\n' + duelSettle(opp, 1));
        else if (phase === 'go') done('🔫 **You** drew first, in ' + ((performance.now() - fired) / 1000).toFixed(2) + 's.\n' + duelSettle(opp, 0));
      };
      show('🌵 Hands on your holsters… wait for it.', true);
      // Real timing on purpose, even with reduced motion: reacting is the game.
      timers.push(setTimeout(function () {
        if (phase !== 'wait') return;
        phase = 'go';
        fired = performance.now();
        show('💥 **DRAW!**', true);
        var theirs = rand(240, 520);
        timers.push(setTimeout(function () {
          if (phase === 'go') done('🔫 **' + opp.name + '** drew first, in ' + (theirs / 1000).toFixed(2) + 's.\n' + duelSettle(opp, 1));
        }, theirs));
      }, rand(2500, 7000)));
    });
  });

  def('duel stats', '/duel stats', function () {
    var lines = [], wins = 0, played = 0;
    Object.keys(DUEL_GAMES).forEach(function (k) {
      var r = state.duels[k];
      if (!r) return;
      lines.push(DUEL_GAMES[k].emoji + ' **' + DUEL_GAMES[k].name + '** · ' + r[0] + ' W · ' + r[1] + ' L · ' + r[2] + ' D');
      wins += r[0]; played += r[0] + r[1] + r[2];
    });
    if (!lines.length) {
      reply(info('No duels yet. Challenge someone with `/duel tictactoe`, `/duel connect4`, `/duel rps` or `/duel quickdraw`.', { author: 'you' }));
      return;
    }
    reply(info(lines.join('\n'), { author: 'you', foot: played + ' game' + (played === 1 ? '' : 's') + ' · ' + Math.floor(wins * 100 / played) + '% won' }));
  });

  /* --- RPG (same classes, formulas and wording as /rpg) ------------------- */
  // The demo runs on a fast clock: stamina and health refill 15× quicker than in a server.
  var RPG_FAST = 15, MAX_STAMINA = 12, STAMINA_EVERY = 300 / RPG_FAST, FULL_HEAL = 6000 / RPG_FAST;
  var CLASSES = {
    warrior: { name: 'Warrior', emoji: '🛡️', base: [130, 10, 7], grow: [140, 20, 14], crit: 0.10, skill: ['Shield Bash', '🛡️', '1.5× damage, and the enemy loses its next attack'] },
    mage: { name: 'Mage', emoji: '🔮', base: [90, 14, 3], grow: [100, 28, 8], crit: 0.10, skill: ['Fireball', '🔥', '2.2× damage that ignores defense'] },
    rogue: { name: 'Rogue', emoji: '🗡️', base: [105, 12, 5], grow: [120, 24, 10], crit: 0.25, skill: ['Backstab', '🗡️', 'A guaranteed critical hit at 2.2×'] },
    cleric: { name: 'Cleric', emoji: '✨', base: [115, 10, 6], grow: [130, 20, 12], crit: 0.10, skill: ['Mend', '💚', 'Heal 35% of your health (20% for every hero in a boss fight)'] }
  };
  // key: [name, emoji, power, sell value]
  var ITEMS = {
    potion: ['Potion', '🧪', 40, 10], rusty_blade: ['Rusty Blade', '🔪', 3, 15], padded_vest: ['Padded Vest', '🧥', 2, 15],
    iron_sword: ['Iron Sword', '🗡️', 7, 100], leather_armor: ['Leather Armor', '🦺', 5, 100], tattered_hide: ['Tattered Hide', '🧶', 0, 8]
  };
  var ZONE = {
    name: 'Sunlit Meadow', emoji: '🌾', min: 1, about: 'Rolling grass and the odd angry critter. A good place to start.',
    monsters: [{ key: 'rat', name: 'Giant Rat', emoji: '🐀', hp: 80, atk: 90 }, { key: 'snake', name: 'Grass Snake', emoji: '🐍', hp: 100, atk: 100 }, { key: 'hornets', name: 'Hornet Swarm', emoji: '🐝', hp: 70, atk: 125 }],
    boss: { key: 'boar_king', name: 'Boar King', emoji: '🐗', hp: 260, atk: 125 },
    drops: ['iron_sword', 'leather_armor']
  };
  state.rpg = null;
  state.rpgBusy = false;

  function itemLabel(key) { return ITEMS[key][1] + ' ' + ITEMS[key][0]; }
  function rpgStats(c) {
    var k = CLASSES[c.cls];
    var grown = function (i) { return k.base[i] + Math.floor(k.grow[i] * (c.level - 1) / 10); };
    return { hp: grown(0), atk: grown(1) + (c.weapon ? ITEMS[c.weapon][2] : 0), def: grown(2) + (c.armor ? ITEMS[c.armor][2] : 0) };
  }
  function xpToNext(l) { return 20 * l * l + 80 * l; }
  function monsterXp(l) { return 15 + 3 * l + l * l; }
  function monsterCoins(l) { return 4 + 2 * l; }
  function monsterStats(m, level, heroes) {
    var party = 100 + 85 * (Math.max(1, heroes) - 1);
    return { hp: Math.floor(Math.floor((26 + 10 * level) * m.hp / 100) * party / 100), atk: Math.floor((70 + 22 * level) * m.atk / 1000), def: 1 + level };
  }
  function rpgDamage(atk, def, mult) {
    atk = Math.max(1, atk); def = Math.max(0, def);
    return Math.max(1, Math.round(atk * atk / (atk + def) * mult * (0.85 + 0.3 * Math.random())));
  }
  function rpgHit(atk, def, mult, crit) {
    var c = Math.random() < crit;
    return [rpgDamage(atk, def, c ? mult * 1.75 : mult), c];
  }
  function meter(cur, total) {
    var filled = total > 0 ? Math.round(Math.max(0, Math.min(cur, total)) / total * 10) : 0;
    return new Array(filled + 1).join('▰') + new Array(10 - filled + 1).join('▱');
  }
  function hpBar(hp, max) { return '❤️ ' + meter(hp, max) + ' ' + num(Math.max(0, hp)) + '/' + num(max); }
  function inSecs(s) { s = Math.max(1, Math.ceil(s)); return 'in ' + s + ' second' + (s === 1 ? '' : 's'); }
  function nowS() { return Date.now() / 1000; }
  function rpgRefresh(c) {
    var now = nowS(), max = rpgStats(c).hp;
    c.hp = Math.min(max, c.hp + Math.floor(Math.max(0, now - c.hpAt) * max / FULL_HEAL));
    c.hpAt = now;
    if (c.stamina >= MAX_STAMINA) { c.staminaAt = now; return; }
    var gained = Math.floor((now - c.staminaAt) / STAMINA_EVERY);
    c.stamina = Math.min(MAX_STAMINA, c.stamina + gained);
    c.staminaAt = c.stamina >= MAX_STAMINA ? now : c.staminaAt + gained * STAMINA_EVERY;
  }
  function logText(log, keep) { return log.slice(-keep).map(function (l) { return '> ' + l; }).join('\n'); }

  /** The character, refreshed; or an error reply and null. */
  function rpgChar(fighting) {
    var c = state.rpg;
    if (!c) { errorReply('You don’t have a character yet. Create one with `/rpg start`.'); return null; }
    if (fighting && state.rpgBusy) { errorReply('You’re in the middle of a fight. Finish it first.'); return null; }
    rpgRefresh(c);
    return c;
  }
  function readyToFight(c, cost) {
    var max = rpgStats(c).hp;
    if (c.hp * 100 < max * 25) {
      errorReply('You’re too hurt to fight (' + c.hp + '/' + max + ' ❤️). You’ll be ready ' + inSecs((max * 25 / 100 - c.hp) * FULL_HEAL / max) +
        ', or drink a potion with `/rpg use`.');
      return false;
    }
    if (c.stamina < cost) {
      var wait = STAMINA_EVERY - (nowS() - c.staminaAt) % STAMINA_EVERY + (cost - c.stamina - 1) * STAMINA_EVERY;
      errorReply('You need **' + cost + '** ⚡ stamina and have **' + c.stamina + '**. You’ll have enough ' + inSecs(wait) + ', or drink a 🍵 Stamina Tonic.');
      return false;
    }
    return true;
  }
  function newQuest(c) {
    var m = pick(ZONE.monsters);
    c.quest = { key: m.key, goal: rand(3, 6), progress: 0 };
  }
  function questReward(goal) { return [goal * monsterXp(ZONE.min + 2) * 2, goal * monsterCoins(ZONE.min + 2) * 3]; }
  function addItem(c, key, n) { c.bag[key] = (c.bag[key] || 0) + n; }
  /** Hands out rewards; returns the lines describing them, with any level-up. */
  function grant(c, xp, coins, items) {
    var gains = [], lines = [];
    if (xp > 0) gains.push('**+' + num(xp) + ' XP**');
    if (coins > 0) { payOut(coins); gains.push('**+' + num(coins) + ' ' + CUR + '**'); }
    (items || []).forEach(function (it) { addItem(c, it[0], it[1]); gains.push(itemLabel(it[0]) + ' ×' + it[1]); });
    if (gains.length) lines.push(gains.join(' · '));
    var before = c.level;
    c.xp += xp;
    while (c.level < 50 && c.xp >= xpToNext(c.level)) { c.xp -= xpToNext(c.level); c.level++; }
    if (c.level > before) {
      var s = rpgStats(c);
      c.hp = s.hp;
      lines.push('⬆️ **Level ' + c.level + '!** Health refilled. ❤️ ' + s.hp + ' · ⚔️ ' + s.atk + ' · 🛡️ ' + s.def);
    }
    return lines;
  }
  function knockOut(c) {
    var lost = Math.floor(c.xp / 10);
    c.xp -= lost; c.deaths++;
    c.hp = Math.max(1, Math.floor(rpgStats(c).hp * 30 / 100));
    return lost;
  }

  def('rpg start', '/rpg start class:Warrior', function (args) {
    var key = (args['class'] || '').toLowerCase().replace(/[^a-z]/g, ' ').trim().split(' ')[0];
    if (!CLASSES[key]) {
      errorReply('Pick a class: `Warrior`, `Mage`, `Rogue` or `Cleric`. In Discord they appear as a list.');
      return;
    }
    if (state.rpg) { errorReply('You already have a character. See it with `/rpg profile`, or start over with `/rpg retire`.'); return; }
    var c = { cls: key, level: 1, xp: 0, stamina: MAX_STAMINA, staminaAt: nowS(), hpAt: nowS(), weapon: 'rusty_blade', armor: 'padded_vest',
      bag: { potion: 3 }, kills: 0, bosses: 0, deaths: 0, cleared: 0, since: new Date() };
    var s = rpgStats(c);
    c.hp = s.hp;
    newQuest(c);
    state.rpg = c;
    var k = CLASSES[key];
    reply(ok('**' + k.emoji + ' ' + k.name + '** · Level 1\n❤️ ' + s.hp + ' · ⚔️ ' + s.atk + ' · 🛡️ ' + s.def +
      '\n\n**Skill · ' + k.skill[1] + ' ' + k.skill[0] + '**\n' + k.skill[2] +
      '\n\n**Starter kit** 🔪 Rusty Blade · 🧥 Padded Vest · 🧪 Potion ×3' +
      '\n\nYour journey starts in ' + ZONE.emoji + ' **' + ZONE.name + '**. ' + ZONE.about +
      '\n\n**Next steps**\n`/rpg explore` · find monsters, treasure and trouble\n`/rpg quest` · today’s quest\n`/rpg boss` · fight the zone boss with friends to unlock the next zone',
      { title: 'Your adventure begins', author: 'you' }));
  });

  def('rpg profile', '/rpg profile', function () {
    var c = rpgChar(false);
    if (!c) return;
    var k = CLASSES[c.cls], s = rpgStats(c);
    var gear = function (key) { return key ? itemLabel(key) + ' (+' + ITEMS[key][2] + (key === c.weapon ? ' attack)' : ' defense)') : 'Nothing'; };
    var stamina = c.stamina >= MAX_STAMINA ? '⚡ ' + c.stamina + '/' + MAX_STAMINA + ' · full'
      : '⚡ ' + c.stamina + '/' + MAX_STAMINA + ' · +1 ' + inSecs(STAMINA_EVERY - (nowS() - c.staminaAt) % STAMINA_EVERY);
    var xp = '✨ ' + meter(c.xp, xpToNext(c.level)) + ' ' + num(c.xp) + '/' + num(xpToNext(c.level)) + ' XP';
    reply({
      tone: 'info', author: 'you', title: k.emoji + ' ' + k.name + ' · Level ' + c.level,
      desc: hpBar(c.hp, s.hp) + '\n' + stamina + '\n' + xp,
      fields: [
        { n: '⚔️ Attack', v: String(s.atk) }, { n: '🛡️ Defense', v: String(s.def) }, { n: '📍 Zone', v: ZONE.emoji + ' ' + ZONE.name },
        { n: 'Weapon', v: gear(c.weapon) }, { n: 'Armor', v: gear(c.armor) }, { n: 'Skill', v: k.skill[1] + ' ' + k.skill[0] }
      ],
      foot: c.kills + ' monster' + (c.kills === 1 ? '' : 's') + ' defeated · ' + c.bosses + ' boss' + (c.bosses === 1 ? '' : 'es') + ' · ' +
        c.deaths + ' knockout' + (c.deaths === 1 ? '' : 's') + ' · adventuring since ' + c.since.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    });
  });

  def('rpg quest', '/rpg quest', function () {
    var c = rpgChar(false);
    if (!c) return;
    var m = ZONE.monsters.filter(function (x) { return x.key === c.quest.key; })[0];
    var q = c.quest, reward = questReward(q.goal);
    var text = q.progress >= q.goal
      ? '✅ Done for today: you defeated ' + q.goal + ' ' + m.emoji + ' **' + m.name + '**.\nA new quest arrives tomorrow.'
      : 'Defeat **' + q.goal + '** ' + m.emoji + ' **' + m.name + '** in ' + ZONE.emoji + ' ' + ZONE.name + '.\n' + meter(q.progress, q.goal) + ' ' + q.progress + '/' + q.goal +
        '\n\n**Reward** ' + num(reward[0]) + ' XP · ' + num(reward[1]) + ' ' + CUR + '\nA new quest arrives tomorrow.';
    reply(info(text, { title: '📜 Today’s quest' }));
  });

  def('rpg inventory', '/rpg inventory', function () {
    var c = rpgChar(false);
    if (!c) return;
    var gear = function (key) { return key ? itemLabel(key) + ' (+' + ITEMS[key][2] + (key === c.weapon ? ' attack)' : ' defense)') : 'Nothing'; };
    var worth = 0;
    var lines = Object.keys(c.bag).sort().filter(function (k) { return c.bag[k] > 0; }).map(function (k) {
      worth += ITEMS[k][3] * c.bag[k];
      var weapon = k === 'rusty_blade' || k === 'iron_sword';
      var effect = k === 'potion' ? 'Restores 40% health' : (k === 'tattered_hide' ? 'Sell it for coins' : '+' + ITEMS[k][2] + (weapon ? ' attack' : ' defense'));
      return itemLabel(k) + ' ×' + c.bag[k] + ' · ' + effect;
    });
    reply(info('**Weapon** ' + gear(c.weapon) + '\n**Armor** ' + gear(c.armor) + '\n\n' + (lines.length ? lines.join('\n') : 'Your bag is empty.'),
      { author: 'you', title: '🎒 Inventory', foot: 'Sells for ' + num(worth) + ' ' + CUR + ' · /rpg use, /rpg equip, /rpg sell' }));
  });

  def('rpg use', '/rpg use item:Potion', function () {
    var c = rpgChar(true);
    if (!c) return;
    var max = rpgStats(c).hp;
    if (c.hp >= max) { errorReply('You’re already at full health.'); return; }
    if (!c.bag.potion) { errorReply('You don’t have a 🧪 Potion. Buy one with `/rpg buy`.'); return; }
    var before = c.hp;
    c.bag.potion--;
    c.hp = Math.min(max, c.hp + Math.floor(max * 40 / 100));
    reply(ok('You drink the 🧪 Potion. ❤️ ' + before + ' → ' + c.hp));
  });

  var TREASURE = ['You spot a mossy chest half-buried under a tree root.', 'A glint catches your eye: someone’s lost purse.', 'Behind a loose rock, a small stash of coins.', 'You find a battered chest. The lock gives way with a kick.'];
  var SUPPLIES = ['An abandoned camp. Its owner left supplies behind.', 'A friendly traveler shares what they can spare.', 'You find a satchel snagged on a branch.'];
  var TRAPS = ['A hidden snare yanks you off your feet.', 'The ground gives way and you tumble into a pit.', 'A swarm of something small and bitey finds you first.'];
  var SHRINES = ['You find a quiet shrine. Resting there, your wounds close.', 'A warm spring bubbles up from the rocks. You soak for a while.'];

  def('rpg explore', '/rpg explore', function () {
    var c = rpgChar(true);
    if (!c || !readyToFight(c, 1)) return;
    c.stamina--;
    var level = Math.max(ZONE.min, Math.min(ZONE.min + 4, c.level + rand(-1, 1)));
    var title = ZONE.emoji + ' ' + ZONE.name;
    var foot = function () { return '⚡ ' + c.stamina + '/' + MAX_STAMINA + ' stamina'; };
    var roll = rand(0, 99), e, lines;
    if (roll <= 61) { rpgFight(c, pick(ZONE.monsters), level); return; }
    if (roll <= 75) {
      lines = grant(c, Math.floor(monsterXp(level) / 2), monsterCoins(level) * 3 + rand(0, level * 2), Math.random() < 0.3 ? [['potion', 1]] : []);
      e = ok('💰 ' + pick(TREASURE) + '\n\n' + lines.join('\n'));
    } else if (roll <= 85) {
      lines = grant(c, Math.floor(monsterXp(level) / 3), 0, [['potion', 1]]);
      e = ok('🎒 ' + pick(SUPPLIES) + '\n\n' + lines.join('\n'));
    } else if (roll <= 93) {
      var max = rpgStats(c).hp;
      var hurt = Math.max(0, Math.min(c.hp - 1, Math.floor(max * rand(10, 20) / 100)));
      c.hp -= hurt;
      e = warnE('🪤 ' + pick(TRAPS) + '\n\nYou lose **' + hurt + '** health.\n' + hpBar(c.hp, max));
    } else {
      c.hp = Math.min(rpgStats(c).hp, c.hp + Math.floor(rpgStats(c).hp * 30 / 100));
      lines = grant(c, Math.floor(monsterXp(level) / 2), 0, []);
      e = ok('⛩️ ' + pick(SHRINES) + '\n\n' + hpBar(c.hp, rpgStats(c).hp) + '\n' + lines.join('\n'));
    }
    e.title = title;
    e.foot = foot();
    reply(e);
  });

  /** A solo fight, turn by turn with buttons, like /rpg explore in a server. */
  function rpgFight(c, m, level) {
    state.rpgBusy = true;
    var k = CLASSES[c.cls], me = rpgStats(c), foe = monsterStats(m, level, 1);
    var foeHp = foe.hp, hp = c.hp, cooldown = 0, over = false;
    var log = ['A wild ' + m.emoji + ' **' + m.name + '** appears!'];
    var title = ZONE.emoji + ' ' + ZONE.name;
    var header = function () { return m.emoji + ' **' + m.name + '** · Lv ' + level + '\n' + hpBar(foeHp, foe.hp); };
    var mine = function () { return k.emoji + ' **you** · Lv ' + c.level + '\n' + hpBar(hp, me.hp); };
    var h = reply(info('', { title: title }));
    var render = function () {
      h.update(info(header() + '\n\n' + mine() + '\n\n' + logText(log, 4), { title: title, foot: '⚡ ' + c.stamina + '/' + MAX_STAMINA + ' stamina · 60 seconds per turn' }));
      var potions = c.bag.potion || 0;
      h.buttons([
        { label: '⚔️ attack', on: function () { act('attack'); } },
        { label: k.skill[1] + ' ' + k.skill[0].toLowerCase() + (cooldown ? ' (' + cooldown + ')' : ''), disabled: cooldown > 0, on: function () { act('skill'); } },
        { label: potions ? '🧪 potion ×' + potions : '🧪 no potions', disabled: !potions || hp >= me.hp, on: function () { act('potion'); } },
        { label: '🏃 flee', on: function () { act('flee'); } }
      ]);
    };
    var finish = function (outcome) {
      over = true;
      state.rpgBusy = false;
      c.hp = Math.max(0, hp);
      c.hpAt = nowS();
      var e;
      if (outcome === 'won') {
        var xp = monsterXp(level), coins = monsterCoins(level) + rand(0, level), items = [], extra = [];
        if (Math.random() < 0.45) items.push(['tattered_hide', rand(1, 2)]);
        c.kills++;
        var q = c.quest;
        if (q.key === m.key && q.progress < q.goal) {
          q.progress++;
          if (q.progress === q.goal) {
            var r = questReward(q.goal);
            xp += r[0]; coins += r[1];
            extra.push('📜 **Quest complete!** Bonus ' + num(r[0]) + ' XP and ' + num(r[1]) + ' ' + CUR + ' included.');
          } else extra.push('📜 Quest ' + q.progress + '/' + q.goal);
        }
        var lines = grant(c, xp, coins, items);
        log.push('🏆 The ' + m.name + ' is defeated!');
        e = ok(header() + '\n\n' + k.emoji + ' **you**\n' + hpBar(c.hp, rpgStats(c).hp) + '\n\n' + logText(log, 3) + '\n\n' + lines.join('\n') +
          extra.map(function (l) { return '\n' + l; }).join(''));
      } else if (outcome === 'lost') {
        var lost = knockOut(c);
        e = bad(header() + '\n\n' + logText(log, 3) + '\n\n💀 The ' + m.name + ' knocked you out. You wake up back at camp with 30% health' +
          (lost > 0 ? ' and ' + num(lost) + ' XP fewer' : '') + '.');
      } else {
        e = info(header() + '\n\n' + mine() + '\n\n' + logText(log, 3));
      }
      e.title = title;
      e.foot = '⚡ ' + c.stamina + '/' + MAX_STAMINA + ' stamina';
      h.update(e);
      h.buttons([]);
    };
    var act = function (action) {
      if (over) return;
      var stunned = false;
      if (action === 'skill' && cooldown === 0) {
        var dmg;
        if (c.cls === 'warrior') { dmg = rpgDamage(me.atk, foe.def, 1.5); foeHp -= dmg; stunned = true; log.push('🛡️ You use **Shield Bash** for **' + dmg + '**. The ' + m.name + ' is stunned!'); }
        else if (c.cls === 'mage') { dmg = rpgDamage(me.atk, 0, 2.2); foeHp -= dmg; log.push('🔥 You cast **Fireball** for **' + dmg + '**!'); }
        else if (c.cls === 'rogue') { dmg = rpgDamage(me.atk, foe.def, 2.2); foeHp -= dmg; log.push('🗡️ You land a **Backstab** for **' + dmg + '**. Critical!'); }
        else { var healed = Math.min(Math.floor(me.hp * 35 / 100), me.hp - hp); hp += healed; log.push('💚 You cast **Mend** and heal **' + healed + '**.'); }
        cooldown = 3;
      } else if (action === 'potion') {
        if (c.bag.potion) {
          c.bag.potion--;
          var heal = Math.min(Math.floor(me.hp * 40 / 100), me.hp - hp);
          hp += heal;
          log.push('🧪 You drink a Potion and heal **' + heal + '**.');
        } else log.push('You reach for a potion, but your bag is empty.');
      } else if (action === 'flee') {
        if (Math.random() < 0.6) { log.push('🏃 You get away safely.'); finish('fled'); return; }
        log.push('🏃 You try to run, but can’t get away!');
      } else {
        var hit = rpgHit(me.atk, foe.def, 1, k.crit);
        foeHp -= hit[0];
        log.push('⚔️ You hit the ' + m.name + ' for **' + hit[0] + '**.' + (hit[1] ? ' Critical!' : ''));
      }
      if (foeHp <= 0) { foeHp = 0; finish('won'); return; }
      if (stunned) log.push('💫 The ' + m.name + ' is too dazed to attack.');
      else {
        var back = rpgHit(foe.atk, me.def, 1, 0.05);
        hp -= back[0];
        log.push(m.emoji + ' The ' + m.name + ' hits you for **' + back[0] + '**.' + (back[1] ? ' Ouch, a critical!' : ''));
      }
      cooldown = Math.max(0, cooldown - 1);
      if (hp <= 0) { finish('lost'); return; }
      render();
    };
    render();
  }

  def('rpg boss', '/rpg boss', function () {
    var c = rpgChar(true);
    if (!c || !readyToFight(c, 3)) return;
    state.rpgBusy = true;
    var boss = ZONE.boss, level = ZONE.min + 5;
    var title = ZONE.emoji + ' ' + ZONE.name + ' · Boss';
    // Two demo friends answer the call. Their levels are made up, like everything here.
    var hero = function (name, cls, lvl, weapon, armor, char) {
      var ch = char || { cls: cls, level: lvl, weapon: weapon, armor: armor };
      var s = rpgStats(ch);
      return { name: name, c: ch, k: CLASSES[ch.cls], s: s, hp: char ? char.hp : s.hp, cd: 0, choice: null };
    };
    var heroes = [hero('you', null, 0, null, null, c)];
    var FRIENDS = [hero('sam', 'cleric', 7, 'rusty_blade', 'leather_armor'), hero('alex', 'rogue', 8, 'iron_sword', 'padded_vest')];
    var started = false, timers = [];
    var h = reply(info('', { title: title }));
    var lobby = function () {
      if (started) return;
      h.update(info('**You** are gathering a party to fight the ' + boss.emoji + ' **' + boss.name + '** in ' + ZONE.emoji + ' ' + ZONE.name + '.\n\n' +
        'Press **Join** to fight alongside them. Up to 5 heroes; each spends 3 ⚡ stamina. The boss gets tougher with every hero.\n\n**Party**\n' +
        heroes.map(function (x) { return x.k.emoji + ' **' + x.name + '** · Lv ' + x.c.level; }).join('\n') +
        '\n\nThe fight starts in 60 seconds, or when you press **Start**.', { title: title }));
      h.buttons([
        { label: '⚔️ join', on: function () { errorReply('You’re already in the party.'); } },
        { label: '🚪 leave', on: function () { errorReply('You’re leading this fight. Wait for it to start, or let the lobby run out.'); } },
        { label: '▶️ start', on: fight }
      ]);
    };
    lobby();
    FRIENDS.forEach(function (f, i) {
      timers.push(setTimeout(function () { if (!started) { heroes.push(f); lobby(); } }, (reduceMQ.matches ? 300 : 1400) * (i + 1)));
    });
    timers.push(setTimeout(function () { fight(); }, 60000));

    var foe, foeHp, round = 1, log = [], roundTimer = null;
    var standing = function () { return heroes.filter(function (x) { return x.hp > 0; }); };
    var says = function (x, mine, theirs) { return x === heroes[0] ? '**You** ' + mine : '**' + x.name + '** ' + theirs; };
    var render = function (live) {
      h.update(info(boss.emoji + ' **' + boss.name + '** · Lv ' + level + '\n' + hpBar(foeHp, foe.hp) + '\n\n' +
        heroes.map(function (x) {
          var status = x.hp <= 0 ? ' · 💀 knocked out' : (x.choice ? ' · ✅ ready' : '');
          return x.k.emoji + ' **' + x.name + '** · Lv ' + x.c.level + status + '\n' + hpBar(x.hp, x.s.hp);
        }).join('\n') + '\n\n' + logText(log, 6) + '\n\nEveryone, choose your move.',
      { title: title, foot: 'Round ' + round + ' of 20 · 30 seconds to choose · unchosen heroes guard' }));
      if (!live) return;
      var you = heroes[0];
      var choose = function (a) {
        if (you.hp <= 0) { errorReply('You’re knocked out. Your friends will have to finish this.'); return; }
        if (a === 'skill' && you.cd > 0) { errorReply(you.k.skill[0] + ' is ready in ' + you.cd + ' round' + (you.cd === 1 ? '' : 's') + '.'); return; }
        if (a === 'potion' && !c.bag.potion) { errorReply('You don’t have any potions.'); return; }
        you.choice = a;
        render(true);
        maybeResolve();
      };
      h.buttons([
        { label: '⚔️ attack', on: function () { choose('attack'); } },
        { label: '✨ skill', on: function () { choose('skill'); } },
        { label: '🧪 potion', on: function () { choose('potion'); } },
        { label: '🛡️ guard', on: function () { choose('guard'); } }
      ]);
    };
    function fight() {
      if (started) return;
      started = true;
      timers.forEach(clearTimeout);
      c.stamina = Math.max(0, c.stamina - 3);
      foe = monsterStats(boss, level, heroes.length);
      foeHp = foe.hp;
      log = ['The ' + boss.emoji + ' **' + boss.name + '** rises to meet ' + (heroes.length === 1 ? 'you' : heroes.length + ' heroes') + '!'];
      startRound();
    }
    function startRound() {
      heroes.forEach(function (x) { x.choice = null; });
      render(true);
      // The demo friends pick sensible moves after a moment.
      var thisRound = round;
      heroes.slice(1).forEach(function (f) {
        if (f.hp <= 0) return;
        later(rand(600, 2200), function () {
          if (round !== thisRound || f.choice || !roundTimer) return;
          var hurt = standing().some(function (x) { return x.hp * 2 < x.s.hp; });
          f.choice = f.cd === 0 && (f.c.cls !== 'cleric' || hurt) ? 'skill' : 'attack';
          render(true);
          maybeResolve();
        });
      });
      roundTimer = setTimeout(resolve, 30000);
    }
    function maybeResolve() {
      if (standing().every(function (x) { return x.choice; })) resolve();
    }
    function resolve() {
      if (!roundTimer) return;
      clearTimeout(roundTimer);
      roundTimer = null;
      var stunned = false;
      heroes.forEach(function (x) {
        x.guard = false;
        if (x.hp <= 0) return;
        var choice = x.choice || 'guard';
        if (choice === 'attack') {
          var hit = rpgHit(x.s.atk, foe.def, 1, x.k.crit);
          foeHp -= hit[0];
          log.push('⚔️ ' + says(x, 'hit', 'hits') + ' for **' + hit[0] + '**.' + (hit[1] ? ' Critical!' : ''));
        } else if (choice === 'skill') {
          x.cd = 3;
          var dmg;
          if (x.c.cls === 'cleric') log.push('💚 ' + says(x, 'cast', 'casts') + ' **Mend** on the party.');
          else if (x.c.cls === 'warrior') { dmg = rpgDamage(x.s.atk, foe.def, 1.5); foeHp -= dmg; stunned = true; log.push('🛡️ ' + says(x, 'use', 'uses') + ' **Shield Bash** for **' + dmg + '**. The ' + boss.name + ' is stunned!'); }
          else if (x.c.cls === 'mage') { dmg = rpgDamage(x.s.atk, 0, 2.2); foeHp -= dmg; log.push('🔥 ' + says(x, 'cast', 'casts') + ' **Fireball** for **' + dmg + '**!'); }
          else { dmg = rpgDamage(x.s.atk, foe.def, 2.2); foeHp -= dmg; log.push('🗡️ ' + says(x, 'land', 'lands') + ' a **Backstab** for **' + dmg + '**. Critical!'); }
        } else if (choice === 'potion' && x === heroes[0] && c.bag.potion) {
          c.bag.potion--;
          var heal = Math.min(Math.floor(x.s.hp * 40 / 100), x.s.hp - x.hp);
          x.hp += heal;
          log.push('🧪 ' + says(x, 'drink', 'drinks') + ' a Potion (+' + heal + ').');
        } else {
          x.guard = true;
          log.push('🛡️ ' + says(x, 'guard', 'guards') + '.');
        }
      });
      var menders = standing().filter(function (x) { return x.c.cls === 'cleric' && x.choice === 'skill'; }).length;
      if (menders) standing().forEach(function (x) { x.hp = Math.min(x.s.hp, x.hp + Math.floor(x.s.hp * 20 * menders / 100)); });
      if (foeHp <= 0) { foeHp = 0; return end('won'); }
      if (stunned) log.push('💫 The ' + boss.name + ' is stunned and can’t attack!');
      else if (round % 4 === 0) {
        log.push('💥 The ' + boss.name + ' unleashes a sweeping attack!');
        standing().forEach(function (x) {
          var d = rpgHit(foe.atk, x.s.def, 0.6 * (x.guard ? 0.5 : 1), 0)[0];
          x.hp -= d;
          log.push(boss.emoji + ' ' + says(x, 'take', 'takes') + ' **' + d + '**.');
        });
      } else {
        var t = pick(standing());
        var hit2 = rpgHit(foe.atk, t.s.def, t.guard ? 0.5 : 1, 0.08);
        t.hp -= hit2[0];
        log.push(boss.emoji + ' The ' + boss.name + ' strikes **' + (t === heroes[0] ? 'you' : t.name) + '** for **' + hit2[0] + '**.' + (hit2[1] ? ' Critical!' : ''));
      }
      heroes.forEach(function (x) {
        if (x.hp <= 0 && !x.out) { x.hp = 0; x.out = true; log.push('💀 ' + says(x, 'are', 'is') + ' knocked out!'); }
        x.cd = Math.max(0, x.cd - 1);
      });
      if (!standing().length) return end('lost');
      if (round >= 20) return end('timeout');
      round++;
      startRound();
    }
    function end(outcome) {
      state.rpgBusy = false;
      var you = heroes[0];
      c.hp = Math.max(0, you.hp);
      c.hpAt = nowS();
      var top = boss.emoji + ' **' + boss.name + '** · Lv ' + level + '\n' + hpBar(foeHp, foe.hp) + '\n\n' + logText(log, 4) + '\n\n';
      var e;
      if (outcome === 'won') {
        var xp = monsterXp(level) * 8, coins = monsterCoins(level) * 10;
        var items = [['tattered_hide', 3]], drop = Math.random() < 0.25 ? pick(ZONE.drops) : null;
        if (drop) items.push([drop, 1]);
        if (c.hp <= 0) c.hp = Math.max(1, Math.floor(rpgStats(c).hp * 30 / 100));
        c.bosses++; c.kills++;
        var lines = [];
        var gained = grant(c, xp, coins + rand(0, level * 3), items);
        var up = gained.filter(function (l) { return l.indexOf('⬆️') === 0; })[0];
        if (up) lines.push(up);
        if (drop) lines.push('🎁 **You** found ' + itemLabel(drop) + '!');
        if (!c.cleared) {
          c.cleared = 1;
          lines.push('🗺️ **You** unlocked 🌲 **Whispering Woods** (level 5+). Go there with `/rpg travel`.');
        }
        e = ok(top + '🏆 **Victory!** Every hero gets **+' + num(xp) + ' XP**, about **' + num(coins) + ' ' + CUR + '** and 🧶 Tattered Hide ×3.' +
          lines.map(function (l) { return '\n' + l; }).join(''));
      } else if (outcome === 'lost') {
        knockOut(c);
        e = bad(top + '💀 **Defeat.** The ' + boss.name + ' was too strong this time. Everyone wakes up at camp with 30% health and a little less XP. Bring friends, potions or better gear.');
      } else {
        if (c.hp <= 0) c.hp = Math.max(1, Math.floor(rpgStats(c).hp * 30 / 100));
        e = warnE(top + '⏳ After 20 rounds the ' + boss.name + ' retreats into the shadows. Try again with a stronger party.');
      }
      e.title = title;
      h.update(e);
      h.buttons([]);
    }
  });

  /* --- input handling ---------------------------------------------------- */
  var NAMES_SORTED = Object.keys(CMDS).sort(function (a, b) { return b.length - a.length; });

  function parse(text) {
    text = text.trim();
    if (text.charAt(0) !== '/') return null;
    var body = text.slice(1);
    var lower = body.toLowerCase();
    var name = null;
    for (var i = 0; i < NAMES_SORTED.length; i++) {
      var n = NAMES_SORTED[i];
      if (lower === n || lower.indexOf(n + ' ') === 0) { name = n; break; }
    }
    var args = {};
    if (name) {
      var rest = body.slice(name.length);
      var re = /([a-z_]+):/gi, match, marks = [];
      while ((match = re.exec(rest))) marks.push({ key: match[1].toLowerCase(), start: match.index, end: re.lastIndex });
      marks.forEach(function (m, idx) {
        var stop = idx + 1 < marks.length ? marks[idx + 1].start : rest.length;
        args[m.key] = rest.slice(m.end, stop).trim();
      });
    }
    return { name: name, raw: body, args: args };
  }

  function run(text) {
    text = text.trim();
    if (!text) return;
    var p = parse(text);
    // Echo the command like Discord shows a used slash command.
    var shown = p && p.name
      ? '<span class="msg__cmd">used <b>/' + esc(p.name) + '</b>' + Object.keys(p.args).map(function (k) { return ' <i>' + esc(k) + ':</i>' + esc(p.args[k]); }).join('') + '</span>'
      : '<div class="msg__text">' + esc(text) + '</div>';
    addMessage('you', '', shown);

    if (!p) {
      // A plain message: like the bot, this is what ends AFK and earns points.
      if (state.afk) {
        var away = Math.max(1, Math.round((Date.now() - state.afk.since) / 1000));
        state.afk = null;
        later(250, function () { reply(info('Welcome back, @you. Your AFK is off. You were away for ' + away + ' second' + (away === 1 ? '' : 's') + '.')); });
      }
      awardPoints();
      if (!state.noted) {
        state.noted = true;
        later(450, function () {
          addMessage('demo', 'note', '<div class="msg__text">Messages earn 15–25 level points, at most once a minute in a real server (every message here). Commands start with <kbd>/</kbd>.</div>');
        });
      }
      return;
    }
    if (!p.name) {
      var first = p.raw.split(/\s+/);
      var word = (first[0] || '').toLowerCase();
      var real = findCommand(first.slice(0, 2).join(' ').toLowerCase()) || findCommand(word);
      var group = [];
      DATA.categories.forEach(function (c) {
        c.commands.forEach(function (cmd) { if (!cmd.menu && cmd.n.indexOf(word + ' ') === 0) group.push(cmd.n); });
      });
      later(250, function () {
        if (real) {
          reply(info('`/' + real.cmd.n + '` is a real command (' + real.cat.name + '): ' + real.cmd.d + '\nIt isn’t part of this demo. Try `/help command:' + real.cmd.n + '` for its options.'), { private: true });
        } else if (group.length) {
          var playable = group.filter(function (n) { return CMDS[n]; });
          reply(info('`/' + word + '` has ' + group.length + ' subcommands: ' + group.map(function (n) { return '`/' + n + '`'; }).join(', ') +
            (playable.length ? '\nIn this demo, try `' + CMDS[playable[0]].example + '`.' : '')), { private: true });
        } else {
          errorReply('There’s no command called `/' + word + '`. Run `/help` to browse them all.');
        }
      });
      return;
    }
    later(320, function () { CMDS[p.name].run(p.args); });
  }

  /* --- autocomplete ------------------------------------------------------- */
  var sugIndex = -1, sugItems = [];
  function describe(name) { var hit = findCommand(name); return hit ? hit.cmd.d : ''; }
  function closeSuggest() { suggestEl.hidden = true; input.setAttribute('aria-expanded', 'false'); sugIndex = -1; input.removeAttribute('aria-activedescendant'); }
  function openSuggest() {
    var v = input.value.replace(/^\/{2,}/, '/');
    if (v !== input.value) input.value = v;
    if (v === '') v = '/';
    if (v.charAt(0) !== '/' || v.indexOf(':') !== -1) { closeSuggest(); return; }
    var q = v.slice(1).toLowerCase();
    sugItems = Object.keys(CMDS).filter(function (n) { return n.indexOf(q) === 0 || (q.length > 1 && n.indexOf(q) !== -1); }).sort();
    if (!sugItems.length || (sugItems.length === 1 && sugItems[0] === q)) { closeSuggest(); return; }
    suggestEl.innerHTML = sugItems.map(function (n, i) {
      return '<li id="sug-' + i + '" role="option" aria-selected="false" data-i="' + i + '"><b>/' + esc(n) + '</b><span>' + esc(describe(n)) + '</span></li>';
    }).join('');
    suggestEl.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    sugIndex = -1;
  }
  function highlightSug(i) {
    sugIndex = (i + sugItems.length) % sugItems.length;
    $$('li', suggestEl).forEach(function (li, j) { li.setAttribute('aria-selected', String(j === sugIndex)); });
    var active = $('#sug-' + sugIndex);
    input.setAttribute('aria-activedescendant', 'sug-' + sugIndex);
    if (active) active.scrollIntoView({ block: 'nearest' });
  }
  function choose(i) {
    var name = sugItems[i];
    input.value = CMDS[name].example;
    closeSuggest();
    input.focus();
    var colon = input.value.indexOf(':');
    if (colon !== -1) input.setSelectionRange(colon + 1, input.value.length);
  }
  input.addEventListener('input', openSuggest);
  input.addEventListener('focus', function () { if (!input.value) openSuggest(); });
  input.addEventListener('blur', function () { setTimeout(closeSuggest, 150); });
  input.addEventListener('keydown', function (e) {
    if (suggestEl.hidden) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); highlightSug(sugIndex + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); highlightSug(sugIndex - 1); }
    else if ((e.key === 'Enter' || e.key === 'Tab') && sugIndex >= 0) { e.preventDefault(); choose(sugIndex); }
    else if (e.key === 'Tab' && sugItems.length) { e.preventDefault(); choose(0); }
    else if (e.key === 'Escape') { closeSuggest(); }
  });
  suggestEl.addEventListener('mousedown', function (e) {
    var li = e.target.closest('li');
    if (li) { e.preventDefault(); choose(parseInt(li.getAttribute('data-i'), 10)); }
  });
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var v = input.value;
    if (!v.trim() || v.trim() === '/') return;
    run(v);
    input.value = '';
    closeSuggest();
  });
  $$('[data-run]').forEach(function (btn) {
    btn.addEventListener('click', function () { run(btn.getAttribute('data-run')); });
  });
  $('[data-clear]').addEventListener('click', function () {
    log.innerHTML = '<div class="console__empty" data-empty>cleared. type <kbd>/</kbd> to start again</div>';
  });
  // Typing "/" anywhere (outside fields) jumps to the demo composer.
  document.addEventListener('keydown', function (e) {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    e.preventDefault();
    input.focus();
    input.value = '/';
    openSuggest();
  });
  paintWallet();
})();
