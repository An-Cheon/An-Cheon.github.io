/* Berkshire year-end stock holdings: overview + zoomable stacked area (plain SVG, no library). */
(function () {
  'use strict';
  var app = document.getElementById('bh-app');
  var dataEl = document.getElementById('bh-data');
  if (!app || !dataEl) return;
  var D = JSON.parse(dataEl.textContent);
  var EV = JSON.parse(document.getElementById('bh-events').textContent);
  var NS = 'http://www.w3.org/2000/svg';
  var Y = D.years, NY = Y.length, CO = D.companies, NC = CO.length;
  var Y0 = Y[0], Y1 = Y[NY - 1];

  // Main companies (ever 8%+ of the portfolio) keep one fixed colour and one fixed place at the
  // bottom of the stack. Each range shows its TOP_N largest holdings; smaller names that make the
  // cut take a spare colour and sit above the main ones. Everything else is one grey layer on top.
  var KEY = [['GEICO', '#499894'], ['华盛顿邮报', '#b6992d'], ['通用食品', '#ffbe7d'], ['雷诺兹', '#8cd17d'],
    ['大都会/ABC', '#d4a6c8'], ['可口可乐', '#e15759'], ['吉列', '#9c755f'], ['美国运通', '#76b7b2'],
    ['富国银行', '#edc948'], ['宝洁', '#ff9da7'], ['IBM', '#a0cbe8'], ['苹果', '#59a14f'],
    ['美国银行', '#4e79a7'], ['雪佛龙', '#f28e2b'], ['日本五大商社', '#b07aa1']];
  var SPARE = ['#6a63b0', '#c9c3e6', '#b8457f', '#f3c6da', '#2b7a5b', '#c3e3b5', '#84463a', '#e8cdb0',
    '#8c9a35', '#e2e69a', '#2fa3bf', '#c4e6ea', '#3d4f78', '#d9805a', '#a08fd0'];
  var TOP_N = 12, OTHER = '其他持股', GREY = 'var(--bh-rest)';
  var fixed = {}, order = {}, spareOf = {};
  KEY.forEach(function (k, j) { fixed[k[0]] = k[1]; order[k[0]] = j; });
  CO.forEach(function (c, k) {
    if (c.n in order) return;
    var f = 0; while (f < NY && !(D.mv[f][k] > 0)) f++;
    order[c.n] = 100 + f + k / 1000;
  });
  function rgb(hex) { var n = parseInt(hex.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }
  function dist(p, q) { // redmean colour distance
    var a = rgb(p), b = rgb(q), r = (a[0] + b[0]) / 2, x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2];
    return Math.sqrt((2 + r / 256) * x * x + 4 * y * y + (2 + (255 - r) / 256) * z * z);
  }
  // build the stack for a list of company indexes
  function stack(list) {
    var m = { n: [], c: [], v: null, cum: null };
    list = list.slice().sort(function (p, q) { return order[CO[p].n] - order[CO[q].n]; });
    list.forEach(function (k) { m.n.push(CO[k].n); m.c.push(fixed[CO[k].n] || spareOf[CO[k].n]); });
    m.n.push(OTHER); m.c.push(GREY);
    m.v = Y.map(function (_, i) {
      var v = list.map(function (k) { return D.mv[i][k]; });
      var t = v.reduce(function (a, b) { return a + b; }, 0);
      v.push(Math.max(0, D.total[i] - t));
      return v;
    });
    m.cum = m.v.map(function (v) { var t = 0; return v.map(function (x) { return (t += x); }); });
    return m;
  }
  var keyList = [];
  CO.forEach(function (c, k) { if (fixed[c.n]) keyList.push(k); });
  var BASE = stack(keyList);
  var SN, SC, SV, cum, NSR, color;
  function pick(a, b) {
    var ia = a - Y0, ib = b - Y0;
    var w = CO.map(function (_, k) { var t = 0; for (var i = ia; i <= ib; i++) t += D.mv[i][k] / D.total[i]; return t; });
    var cover = function (l) { return l.reduce(function (t, k) { return t + w[k]; }, 0); };
    var list = CO.map(function (_, k) { return k; }).filter(function (k) { return w[k] > 0; })
      .sort(function (p, q) { return w[q] - w[p]; }).slice(0, TOP_N);
    if (cover(keyList) >= cover(list)) list = keyList; // long ranges: the fixed set already explains more
    // names still on screen keep their colour; newcomers take the free one furthest from the rest
    var on = {}, used = [];
    list.forEach(function (k) { on[CO[k].n] = 1; });
    Object.keys(spareOf).forEach(function (n) { if (!on[n]) delete spareOf[n]; });
    list.forEach(function (k) { var c = fixed[CO[k].n] || spareOf[CO[k].n]; if (c) used.push(c); });
    list.slice().sort(function (p, q) { return order[CO[p].n] - order[CO[q].n]; }).forEach(function (k) {
      var n = CO[k].n;
      if (fixed[n] || spareOf[n]) return;
      var best = null, bd = -1;
      SPARE.forEach(function (c) {
        if (used.indexOf(c) >= 0) return;
        var d = Math.min.apply(null, used.map(function (u) { return dist(c, u); }).concat([999]));
        if (d > bd) { bd = d; best = c; }
      });
      spareOf[n] = best; used.push(best);
    });
    var m = stack(list);
    SN = m.n; SC = m.c; SV = m.v; cum = m.cum; NSR = SN.length;
    color = {};
    CO.forEach(function (c) { color[c.n] = on[c.n] ? (fixed[c.n] || spareOf[c.n]) : GREY; });
    if (state.focus && SN.indexOf(state.focus) < 0) state.focus = null;
  }
  var idx = function (y) { return y - Y0; };

  var state = { a: 1977, b: 2024, hov: null, focus: null };
  pick(state.a, state.b);

  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function h(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function fmt(v) {
    if (v >= 100) return '$' + Math.round(v) + 'B';
    if (v >= 1) return '$' + v.toFixed(1) + 'B';
    return '$' + Math.round(v * 1000) + 'M';
  }
  function css(name) { return getComputedStyle(document.body).getPropertyValue(name).trim(); }
  function niceMax(v) {
    var p = Math.pow(10, Math.floor(Math.log10(v))), m = v / p;
    var n = m <= 1 ? 1 : m <= 1.5 ? 1.5 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 3 ? 3 : m <= 4 ? 4 : m <= 5 ? 5 : m <= 6 ? 6 : m <= 8 ? 8 : 10;
    return n * p;
  }
  function lum(hex) {
    var n = parseInt(hex.slice(1), 16);
    return (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255;
  }
  function act(c, y) { var a = D.act[c]; return a && a[y]; }
  function pct(a) { return a[1] === null ? '' : (a[1] > 0 ? '+' : '') + a[1] + '%'; }

  // ---------- layout ----------
  var legend = h('div', 'bh-legend', app);
  var bar = h('div', 'bh-bar', app);
  var presets = [['全部', 1977, 2024], ['早期 1977–86', 1977, 1986], ['可口可乐登场 1986–97', 1986, 1997], ['金融股为主 1997–2015', 1997, 2015], ['苹果时代 2016–24', 2016, 2024]];
  var pbtn = presets.map(function (p) {
    var b = h('button', '', bar, p[0]);
    b.type = 'button';
    b.onclick = function () { setRange(p[1], p[2]); };
    return b;
  });
  var rangeLabel = h('span', 'bh-range', bar);
  var keys = h('span', 'bh-keys', bar);
  keys.innerHTML = '<span><i class="bh-line"></i>股票持仓总市值</span>';
  var ro = h('div', 'bh-readout', app);
  var main = el('svg', { class: 'bh-main', role: 'img', 'aria-label': '所选年份的伯克希尔股票持仓市值，按公司堆叠' }, app);
  h('div', 'bh-ovl', app, '全景（拖动方框选择年份，拖边缘调整范围）');
  var ov = el('svg', { class: 'bh-ov', role: 'img', 'aria-label': '1977–2024 年股票持仓总市值全景' }, app);
  var note = h('p', 'bh-note', app);
  note.textContent = '每一层是一家公司的年末市值，各层相加等于当年股票持仓总市值（黑线），纵轴随所选年份自动缩放。' +
    '所选时段里平均占比最大的 12 家各用一种颜色（看全部年份时为曾占组合 8% 以上的 15 家），换时段后自动重选；其余公司与信中只给合计的“其他”并为灰色一层，逐年明细里可查。可口可乐、苹果等主要公司颜色固定，小持仓的颜色会随时段变化。上方读数里的 ▲▼ 是当年加仓、减仓，判断方法见文末数据说明。' +
    '1987–1994 年的股东信只列大额持仓、没有合计，灰底标出。2022 年起股东信不再列表，改用 SEC 13F（不含按权益法核算的卡夫亨氏）；' +
    '日本五大商社不在 13F 内，2023–2024 年取自股东信，2022 年无数据；比亚迪在香港上市，2022 年起未计入。';

  // ---------- legend ----------
  function drawLegend() {
    legend.innerHTML = '';
    var ia = idx(state.a), ib = idx(state.b);
    SN.forEach(function (n, k) {
      var on = false;
      for (var i = ia; i <= ib; i++) if (SV[i][k] > 0) { on = true; break; }
      var b = h('button', '', legend);
      b.type = 'button';
      b.setAttribute('aria-pressed', state.focus === n ? 'true' : 'false');
      h('i', 'bh-sw', b).style.background = SC[k];
      h('span', '', b, n);
      if (!on || (state.focus && state.focus !== n)) b.classList.add('bh-dim');
      b.onclick = function () { state.focus = state.focus === n ? null : n; drawLegend(); drawMain(); };
    });
  }

  // ---------- main chart ----------
  var M = { l: 54, r: 14, t: 34, b: 26 };
  var geo = null;
  function drawMain() {
    var W = main.clientWidth || app.clientWidth, H = W < 560 ? 360 : 440, side = W >= 560;
    M.r = side ? 132 : 14; // room for the name column
    main.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    main.setAttribute('height', H);
    main.innerHTML = '';
    var a = state.a, b = state.b, ia = idx(a), ib = idx(b);
    var mx = 0;
    for (var i = ia; i <= ib; i++) mx = Math.max(mx, D.total[i]);
    var ymax = niceMax(mx * 1.04);
    var x = function (y) { return M.l + (y - a) / (b - a) * (W - M.l - M.r); };
    var yy = function (v) { return H - M.b - v / ymax * (H - M.t - M.b); };
    geo = { x: x, y: yy, W: W, H: H };
    var ink = css('--text-muted-color') || '#888', bg = css('--main-bg') || '#fff', line = css('--main-border-color') || '#ddd';
    var head = css('--heading-color') || css('--text-color') || '#222';

    var g0 = el('g', {}, main);
    // partial-data band and source divider
    var p0 = Math.max(a, 1987), p1 = Math.min(b, 1994);
    if (p0 <= p1) {
      var xa = Math.max(M.l, x(p0 - 0.5)), xb = Math.min(W - M.r, x(p1 + 0.5));
      el('rect', { x: xa, y: M.t, width: xb - xa, height: H - M.t - M.b, class: 'bh-partial' }, g0);
      if (xb - xa > 70) el('text', { x: (xa + xb) / 2, y: H - M.b - 8, class: 'bh-tiny', 'text-anchor': 'middle' }, g0).textContent = '仅含大额持仓';
    }
    // grid
    for (var t = 0; t <= 4; t++) {
      var v = ymax * t / 4, py = yy(v);
      el('line', { x1: M.l, x2: W - M.r, y1: py, y2: py, class: 'bh-grid' }, g0);
      el('text', { x: M.l - 6, y: py + 4, class: 'bh-tick', 'text-anchor': 'end' }, g0).textContent = v === 0 ? '0' : fmt(v);
    }
    var span = b - a, step = span <= 8 ? 1 : span <= 20 ? 2 : span <= 30 ? 5 : 10;
    for (var yr = a; yr <= b; yr++) {
      if (yr % step) continue;
      el('text', { x: x(yr), y: H - M.b + 17, class: 'bh-tick', 'text-anchor': 'middle' }, g0).textContent = yr;
    }
    el('line', { x1: M.l, x2: W - M.r, y1: H - M.b, y2: H - M.b, class: 'bh-axis' }, g0);

    // layers, separated by a thin gap of page colour
    var g = el('g', {}, main);
    for (var k = 0; k < NSR; k++) {
      var any = false;
      for (i = ia; i <= ib; i++) if (SV[i][k] > 0) { any = true; break; }
      if (!any) continue;
      var top = [], bot = [];
      for (i = ia; i <= ib; i++) {
        top.push(x(Y[i]).toFixed(1) + ',' + yy(cum[i][k]).toFixed(1));
        bot.unshift(x(Y[i]).toFixed(1) + ',' + yy(k ? cum[i][k - 1] : 0).toFixed(1));
      }
      var dim = state.focus && SN[k] !== state.focus;
      el('polygon', { points: top.concat(bot).join(' '), fill: SC[k], stroke: bg, 'stroke-width': 1, 'stroke-linejoin': 'round', opacity: dim ? 0.2 : 1 }, g);
    }
    // total line
    var tp = [];
    for (i = ia; i <= ib; i++) tp.push(x(Y[i]).toFixed(1) + ',' + yy(D.total[i]).toFixed(1));
    el('polyline', { points: tp.join(' '), fill: 'none', stroke: head, 'stroke-width': 1.5, 'stroke-linejoin': 'round', opacity: 0.85 }, main);

    // names: one column on the right, level with each layer in the last year of the range;
    // holdings already sold by then (and every name on narrow screens) are labelled inside the layer
    var lg = el('g', { class: 'bh-labels' }, main), placed = [];
    var atEnd = function (k) { return side && SV[ib][k] > ymax * 1e-4; };
    if (side) {
      var GAP = 16, blocks = [];
      for (k = NSR - 1; k >= 0; k--) { // top to bottom; crowded neighbours merge into evenly spaced blocks
        if (!atEnd(k)) continue;
        var mid = (yy(cum[ib][k]) + yy(k ? cum[ib][k - 1] : 0)) / 2;
        blocks.push({ ks: [k], ys: [mid], y: mid });
        while (blocks.length > 1) {
          var B = blocks[blocks.length - 1], A = blocks[blocks.length - 2];
          if (B.y - (B.ks.length - 1) * GAP / 2 - (A.y + (A.ks.length - 1) * GAP / 2) >= GAP) break;
          A.ks = A.ks.concat(B.ks); A.ys = A.ys.concat(B.ys); blocks.pop();
          A.y = A.ys.reduce(function (p, q) { return p + q; }, 0) / A.ys.length;
          var half = (A.ks.length - 1) * GAP / 2;
          A.y = Math.max(M.t + half, Math.min(H - M.b - 6 - half, A.y));
        }
      }
      var rx = W - M.r;
      blocks.forEach(function (B) {
        B.ks.forEach(function (k, j) {
          var ly = B.y + (j - (B.ks.length - 1) / 2) * GAP, n = SN[k];
          var t = el('g', { class: 'bh-side', opacity: state.focus && state.focus !== n ? 0.3 : 1 }, lg);
          el('path', { d: 'M' + (rx + 3) + ',' + B.ys[j].toFixed(1) + 'L' + (rx + 15) + ',' + ly.toFixed(1) + 'H' + (rx + 20), stroke: SC[k], fill: 'none', 'stroke-width': 1.5 }, t);
          el('text', { x: rx + 24, y: ly + 4 }, t).textContent = n;
          t.addEventListener('click', function () { state.focus = state.focus === n ? null : n; drawLegend(); drawMain(); });
        });
      });
    }
    for (k = 0; k < NSR; k++) {
      if (atEnd(k)) continue;
      if (state.focus && SN[k] !== state.focus) continue;
      // find the spot where the layer is tallest across the whole width of the name
      var name = SN[k], tw = name.replace(/[ -~]/g, '').length * 12 + name.replace(/[^ -~]/g, '').length * 7 + 4;
      var bh = 0, cx = 0, cy = 0;
      for (var lx = M.l + tw / 2 + 4; lx <= W - M.r - tw / 2 - 4; lx += 6) {
        var hi = -1e9, lo = 1e9;
        for (var q = -2; q <= 2; q++) {
          var f = (lx + q * tw / 4 - M.l) / (W - M.l - M.r) * (b - a), j = Math.min(ib - 1, ia + Math.floor(f)), u = f - (j - ia);
          hi = Math.max(hi, yy(cum[j][k] * (1 - u) + cum[j + 1][k] * u));
          lo = Math.min(lo, k ? yy(cum[j][k - 1] * (1 - u) + cum[j + 1][k - 1] * u) : yy(0));
        }
        if (lo - hi > bh) { bh = lo - hi; cx = lx; cy = (lo + hi) / 2; }
      }
      if (bh < 13) continue;
      var box = [cx - tw / 2, cy - 8, cx + tw / 2, cy + 8];
      if (placed.some(function (p) { return box[0] < p[2] && box[2] > p[0] && box[1] < p[3] && box[3] > p[1]; })) continue;
      placed.push(box);
      var dark = k === NSR - 1 ? null : lum(SC[k]) > 0.62;
      el('text', { x: cx, y: cy + 4, 'text-anchor': 'middle', class: 'bh-lab' + (k === NSR - 1 ? ' bh-lab-o' : ''), fill: dark === null ? '' : dark ? '#1f2328' : '#fff' }, lg).textContent = name;
    }

    // source divider + events
    if (a <= 2021 && b >= 2022) {
      var qx = x(2021.5);
      el('line', { x1: qx, x2: qx, y1: M.t, y2: H - M.b, class: 'bh-div' }, main);
      el('text', { x: qx - 4, y: M.t + 12, class: 'bh-tiny', 'text-anchor': 'end' }, main).textContent = '股东信';
      el('text', { x: qx + 4, y: M.t + 12, class: 'bh-tiny' }, main).textContent = '13F';
    }
    var eg = el('g', {}, main), lastX = -99;
    EV.forEach(function (e, n) {
      if (e.y < a || e.y > b) return;
      var ex = x(e.y);
      if (ex - lastX < 21) return;
      lastX = ex;
      el('line', { x1: ex, x2: ex, y1: 22, y2: yy(D.total[idx(e.y)]) - 2, class: 'bh-evl' }, eg);
      var c = el('g', { class: 'bh-ev', tabindex: 0 }, eg);
      el('circle', { cx: ex, cy: 12, r: 9 }, c);
      el('text', { x: ex, y: 16, 'text-anchor': 'middle' }, c).textContent = n + 1;
      el('title', {}, c).textContent = e.y + ' ' + e.t;
      c.addEventListener('click', function () { var r = document.getElementById('bh-ev-' + (n + 1)); if (r) r.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
    });

    // hover
    var cross = el('line', { y1: M.t, y2: H - M.b, class: 'bh-cross', visibility: 'hidden' }, main);
    var hit = el('rect', { x: M.l, y: M.t, width: W - M.l - M.r, height: H - M.t - M.b, fill: 'transparent' }, main);
    function move(ev) {
      var r = main.getBoundingClientRect(), px = (ev.clientX - r.left) * W / r.width;
      var yv = Math.round(a + (px - M.l) / (W - M.l - M.r) * (b - a));
      yv = Math.max(a, Math.min(b, yv));
      cross.setAttribute('x1', x(yv)); cross.setAttribute('x2', x(yv)); cross.setAttribute('visibility', 'visible');
      if (yv !== state.hov) { state.hov = yv; readout(yv); }
    }
    hit.addEventListener('pointermove', move);
    hit.addEventListener('pointerdown', move);
    hit.addEventListener('pointerleave', function () { cross.setAttribute('visibility', 'hidden'); state.hov = null; readout(b); });
    rangeLabel.textContent = a + '–' + b;
    pbtn.forEach(function (bt, j) { bt.setAttribute('aria-pressed', presets[j][1] === a && presets[j][2] === b ? 'true' : 'false'); });
  }

  // ---------- readout ----------
  function readout(yv) {
    var i = idx(yv), T = D.total[i];
    var rows = [];
    for (var k = 0; k < NC; k++) if (D.mv[i][k] > 0) rows.push(k);
    rows.sort(function (p, q) { return D.mv[i][q] - D.mv[i][p]; });
    var html = '<div class="bh-ro-h"><b>' + yv + '</b><span>合计 <b>' + fmt(T) + '</b>' + (D.partial[i] ? '（仅大额持仓）' : '') +
      '</span><span class="bh-src">' + (D.src[i] === '13F' ? '来源：13F' : '来源：<a href="' + D.url[i] + '">' + yv + ' 股东信</a>') + '</span></div><div class="bh-ro-l">';
    var top = app.clientWidth < 560 ? 8 : 12;
    rows.slice(0, top).forEach(function (k) {
      var ac = act(CO[k].n, yv), tag = '';
      if (ac) tag = ac[0] === 'add' ? ' <em>▲' + pct(ac) + '</em>' : ac[0] === 'cut' ? ' <em>▼' + pct(ac) + '</em>' : ac[0] === 'new' ? ' <em>新进</em>' : '';
      html += '<span><i style="background:' + color[CO[k].n] + '"></i>' + CO[k].n + ' ' + fmt(D.mv[i][k]) + ' · ' + Math.round(D.mv[i][k] / T * 100) + '%' + tag + '</span>';
    });
    html += '</div>';
    var others = [];
    rows.slice(top).forEach(function (k) { var ac = act(CO[k].n, yv); others.push(CO[k].n + (!ac ? '' : ac[0] === 'add' ? ' ▲' : ac[0] === 'cut' ? ' ▼' : ac[0] === 'new' ? ' 新进' : '')); });
    var gone = CO.filter(function (c) { var ac = act(c.n, yv); return ac && ac[0] === 'exit'; }).map(function (c) { return c.n; });
    if (others.length || gone.length) html += '<div class="bh-ro-x">' + (others.length ? '另有 ' + others.length + ' 家：' + others.join('、') + '　' : '') + (gone.length ? '退出持仓表：' + gone.join('、') : '') + '</div>';
    ro.innerHTML = html;
  }

  // ---------- overview + brush ----------
  var OM = { l: 54, r: 14, t: 6, b: 20 }, og = null;
  function drawOverview() {
    var W = ov.clientWidth || app.clientWidth, H = 96;
    ov.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    ov.setAttribute('height', H);
    ov.innerHTML = '';
    var mx = niceMax(Math.max.apply(null, D.total));
    var x = function (y) { return OM.l + (y - Y0) / (Y1 - Y0) * (W - OM.l - OM.r); };
    var yy = function (v) { return H - OM.b - v / mx * (H - OM.t - OM.b); };
    og = { x: x, W: W, H: H };
    var bg = css('--main-bg') || '#fff';
    var acc = Y.map(function () { return 0; });
    BASE.n.forEach(function (n, k) {
      var top = [], bot = [];
      Y.forEach(function (yv, i) {
        bot.unshift(x(yv).toFixed(1) + ',' + yy(acc[i]).toFixed(1));
        acc[i] += BASE.v[i][k];
        top.push(x(yv).toFixed(1) + ',' + yy(acc[i]).toFixed(1));
      });
      el('polygon', { points: top.concat(bot).join(' '), fill: BASE.c[k], stroke: bg, 'stroke-width': 0.5 }, ov);
    });
    for (var yr = 1980; yr <= Y1; yr += 10) el('text', { x: x(yr), y: H - 5, class: 'bh-tick', 'text-anchor': 'middle' }, ov).textContent = yr;
    el('text', { x: OM.l - 6, y: yy(mx) + 9, class: 'bh-tick', 'text-anchor': 'end' }, ov).textContent = fmt(mx);
    el('line', { x1: OM.l, x2: W - OM.r, y1: H - OM.b, y2: H - OM.b, class: 'bh-axis' }, ov);
    // shade outside selection, brush
    og.l = el('rect', { y: OM.t, height: H - OM.t - OM.b, class: 'bh-out' }, ov);
    og.r = el('rect', { y: OM.t, height: H - OM.t - OM.b, class: 'bh-out' }, ov);
    og.br = el('rect', { y: OM.t, height: H - OM.t - OM.b, class: 'bh-brush' }, ov);
    og.h1 = el('rect', { y: OM.t + 14, height: H - OM.t - OM.b - 28, width: 8, rx: 3, class: 'bh-handle' }, ov);
    og.h2 = el('rect', { y: OM.t + 14, height: H - OM.t - OM.b - 28, width: 8, rx: 3, class: 'bh-handle' }, ov);
    placeBrush();
  }
  function placeBrush() {
    var x = og.x, xa = x(state.a - 0.5 < Y0 ? Y0 : state.a - 0.5), xb = x(state.b + 0.5 > Y1 ? Y1 : state.b + 0.5);
    og.l.setAttribute('x', OM.l); og.l.setAttribute('width', Math.max(0, xa - OM.l));
    og.r.setAttribute('x', xb); og.r.setAttribute('width', Math.max(0, og.W - OM.r - xb));
    og.br.setAttribute('x', xa); og.br.setAttribute('width', xb - xa);
    og.h1.setAttribute('x', xa - 4); og.h2.setAttribute('x', xb - 4);
  }
  function yearAt(ev) {
    var r = ov.getBoundingClientRect(), px = (ev.clientX - r.left) * og.W / r.width;
    return Y0 + (px - OM.l) / (og.W - OM.l - OM.r) * (Y1 - Y0);
  }
  var drag = null;
  ov.addEventListener('pointerdown', function (ev) {
    var yv = yearAt(ev), tol = (Y1 - Y0) * 10 / (og.W - OM.l - OM.r);
    if (Math.abs(yv - (state.a - 0.5)) < tol) drag = { m: 'a' };
    else if (Math.abs(yv - (state.b + 0.5)) < tol) drag = { m: 'b' };
    else if (yv > state.a - 0.5 && yv < state.b + 0.5) drag = { m: 'move', o: yv, a: state.a, b: state.b };
    else drag = { m: 'new', o: Math.round(yv) };
    ov.setPointerCapture(ev.pointerId);
    ev.preventDefault();
  });
  ov.addEventListener('pointermove', function (ev) {
    if (!drag) return;
    var yv = yearAt(ev), a = state.a, b = state.b;
    if (drag.m === 'a') a = Math.min(Math.round(yv + 0.5), b - 2);
    else if (drag.m === 'b') b = Math.max(Math.round(yv - 0.5), a + 2);
    else if (drag.m === 'move') { var d = Math.round(yv - drag.o); a = drag.a + d; b = drag.b + d; if (a < Y0) { b += Y0 - a; a = Y0; } if (b > Y1) { a -= b - Y1; b = Y1; } }
    else { var c = Math.round(yv); a = Math.min(c, drag.o); b = Math.max(c, drag.o); if (b - a < 2) return; }
    setRange(a, b, true);
  });
  ['pointerup', 'pointercancel'].forEach(function (t) { ov.addEventListener(t, function () { if (!drag) return; drag = null; pick(state.a, state.b); drawLegend(); drawMain(); readout(state.b); }); });

  function setRange(a, b, fromBrush) {
    a = Math.max(Y0, Math.min(a, Y1 - 2)); b = Math.min(Y1, Math.max(b, a + 2));
    if (a === state.a && b === state.b && fromBrush) return;
    state.a = a; state.b = b;
    if (!fromBrush) pick(a, b); // while dragging keep the same companies; re-pick on release
    placeBrush();
    drawLegend();
    drawMain();
    readout(state.hov !== null && state.hov >= a && state.hov <= b ? state.hov : b);
  }

  // ---------- events and yearly table ----------
  var evBox = document.getElementById('bh-events-list');
  if (evBox) {
    var ol = h('ol', 'bh-evlist', evBox);
    EV.forEach(function (e, n) {
      var li = h('li', '', ol); li.id = 'bh-ev-' + (n + 1);
      var btn = h('button', 'bh-evy', li, String(e.y)); btn.type = 'button';
      btn.onclick = function () { setRange(Math.max(Y0, e.y - 6), Math.min(Y1, e.y + 6)); app.scrollIntoView({ behavior: 'smooth' }); };
      h('span', '', li, e.t);
    });
  }
  var tbBox = document.getElementById('bh-table');
  if (tbBox) {
    Y.slice().reverse().forEach(function (yv) {
      var i = idx(yv), d = h('details', '', tbBox), s = h('summary', '', d);
      s.textContent = yv + '　' + fmt(D.total[i]) + (D.partial[i] ? '（仅大额持仓）' : '') + (D.src[i] === '13F' ? '　13F' : '');
      var t = h('table', '', d), tb = h('tbody', '', t), rows = [];
      for (var k = 0; k < NC; k++) if (D.mv[i][k] > 0) rows.push(k);
      rows.sort(function (p, q) { return D.mv[i][q] - D.mv[i][p]; });
      rows.forEach(function (k) {
        var tr = h('tr', '', tb), ac = act(CO[k].n, yv);
        h('td', '', tr, CO[k].n);
        h('td', 'bh-num', tr, fmt(D.mv[i][k]));
        h('td', 'bh-num', tr, (D.mv[i][k] / D.total[i] * 100).toFixed(1) + '%');
        h('td', 'bh-num', tr, D.sh[i][k] ? D.sh[i][k].toLocaleString('en-US') : '—');
        h('td', '', tr, ac ? (ac[0] === 'add' ? '▲ 加仓 ' + pct(ac) : ac[0] === 'cut' ? '▼ 减仓 ' + pct(ac) : ac[0] === 'new' ? '新进' : '') : '');
      });
      var rs = D.total[i] - D.mv[i].reduce(function (p, q) { return p + q; }, 0);
      if (rs > 0.0005) { var tr = h('tr', '', tb); h('td', '', tr, '表中“其他”及未列明'); h('td', 'bh-num', tr, fmt(rs)); h('td', 'bh-num', tr, (rs / D.total[i] * 100).toFixed(1) + '%'); h('td', '', tr, ''); h('td', '', tr, ''); }
    });
  }

  // reserve the tallest year's readout so the chart below never moves
  function sizeReadout() {
    ro.style.minHeight = '';
    var mx = 0;
    Y.forEach(function (yv) { readout(yv); mx = Math.max(mx, ro.getBoundingClientRect().height); });
    ro.style.minHeight = Math.ceil(mx) + 'px';
    readout(state.hov || state.b);
  }
  function all() { drawLegend(); drawOverview(); drawMain(); sizeReadout(); }
  all();
  var rt = null;
  window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { drawOverview(); drawMain(); sizeReadout(); }, 120); });
  new MutationObserver(function () { setTimeout(all, 30); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-bs-theme', 'data-mode'] });
})();
