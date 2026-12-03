/* Multi-view Berkshire letters page: regroups the static paragraphs in #bk-src. */
(function () {
  'use strict';
  var src = document.getElementById('bk-src');
  var app = document.getElementById('bk-app');
  if (!src || !app) return;
  var meta = JSON.parse(document.getElementById('bk-meta').textContent);
  var LEVEL = { B: '逐年微调', C: '同一观点' };
  var VIEWS = [['topic', '主题'], ['year', '年份'], ['evo', '观点演变'], ['ent', '公司/人物']];

  var units = [].map.call(src.querySelectorAll('.bk-u'), function (el, i) {
    var d = el.dataset;
    return {
      i: i, id: el.id, y: +d.y, label: d.l, t: d.t, t2: d.u || '', e: d.e ? d.e.split(' ').map(Number) : [],
      g: d.g === undefined ? -1 : +d.g, by: d.by || '', href: d.h || '',
      ps: [].map.call(el.querySelectorAll('p'), function (p) { return p.innerHTML.replace(/<br\/?>/g, '\n').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'); })
    };
  });
  units.forEach(function (u) { u.text = u.ps.join('\n'); u.low = u.text.toLowerCase(); });
  src.remove();

  var subName = {}, topOf = {};
  meta.topics.forEach(function (t) { Object.keys(t.subs).forEach(function (s) { subName[s] = t.subs[s]; topOf[s] = t; }); });
  var groups = meta.groups.map(function (g, i) {
    var m = units.filter(function (u) { return u.g === i; });
    m.sort(function (a, b) { return a.y - b.y || a.i - b.i; });
    var rep = m.filter(function (u) { return g.rep && u.id === 'b' + g.rep; })[0] ||
      m.reduce(function (a, b) { return b.text.length >= a.text.length ? b : a; });
    return { i: i, name: g.name, level: g.level, m: m, rep: rep };
  });

  var st = { v: 'topic', t: meta.topics[0].id, s: '', e: 0, l: '', dup: 'fold', q: '' };
  function readHash() {
    if (!/^#v=/.test(location.hash)) return;
    location.hash.slice(1).split('&').forEach(function (kv) {
      var p = kv.split('=');
      if (p[0] in st) try { st[p[0]] = p[0] === 'e' ? +p[1] || 0 : decodeURIComponent(p[1] || ''); } catch (x) { /* malformed hash */ }
    });
    if (!VIEWS.some(function (v) { return v[0] === st.v; })) st.v = 'topic';
    if (st.t && !meta.topics.some(function (t) { return t.id === st.t; })) st.t = meta.topics[0].id;
    if (st.s && (!subName[st.s] || topOf[st.s].id !== st.t)) st.s = '';
    if (!meta.entities[st.e]) st.e = 0;
  }
  function writeHash() {
    var keys = { topic: ['t', 's', 'dup'], year: [], evo: ['l', 't'], ent: ['e', 'dup'] }[st.v];
    var out = ['v=' + st.v];
    keys.concat(['q']).forEach(function (k) { if (st[k] !== '' && !(k === 'dup' && st.dup === 'fold')) out.push(k + '=' + encodeURIComponent(st[k])); });
    history.replaceState(null, '', '#' + out.join('&'));
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function button(text, count, on, fn, attr) {
    var b = el('button', '', text);
    b.type = 'button';
    if (count !== null && count !== undefined) b.appendChild(el('small', '', String(count)));
    b.setAttribute(attr || 'aria-pressed', on ? 'true' : 'false');
    b.addEventListener('click', fn);
    return b;
  }

  /* text with search hits and/or changed characters highlighted */
  function paint(node, text, changed) {
    var q = st.q.trim().toLowerCase(), n = text.length, kind = new Array(n);
    var i, j;
    if (changed) for (i = 0; i < n; i++) if (changed[i]) kind[i] = 'bk-d';
    if (q) {
      var low = text.toLowerCase();
      for (i = low.indexOf(q); i >= 0; i = low.indexOf(q, i + q.length)) for (j = i; j < i + q.length; j++) kind[j] = 'hit';
    }
    for (i = 0; i < n; i = j) {
      for (j = i + 1; j < n && kind[j] === kind[i]; j++);
      var part = text.slice(i, j);
      if (!kind[i]) { node.appendChild(document.createTextNode(part)); continue; }
      node.appendChild(el('mark', kind[i] === 'hit' ? '' : kind[i], part));
    }
  }
  function paras(box, u, changed) {
    var off = 0;
    u.ps.forEach(function (t) {
      var p = el('p');
      paint(p, t, changed ? changed.slice(off, off + t.length) : null);
      off += t.length + 1;
      box.appendChild(p);
    });
  }
  /* which characters of b are not shared (in order) with a */
  function diff(a, b) {
    var n = a.length, m = b.length, w = m + 1, L = new Uint16Array((n + 1) * w), i, j;
    for (i = n - 1; i >= 0; i--) for (j = m - 1; j >= 0; j--) {
      L[i * w + j] = a[i] === b[j] ? L[(i + 1) * w + j + 1] + 1 : Math.max(L[(i + 1) * w + j], L[i * w + j + 1]);
    }
    var out = new Array(m).fill(true);
    i = j = 0;
    while (i < n && j < m) {
      if (a[i] === b[j]) { out[j] = false; i++; j++; }
      else if (L[(i + 1) * w + j] >= L[i * w + j + 1]) i++; else j++;
    }
    /* stray one-character matches between changes are noise */
    for (j = 0; j < m; j++) if (!out[j]) {
      for (i = j; i < m && !out[i]; i++);
      if (i - j < 2 && j > 0 && i < m) for (; j < i; j++) out[j] = true; else j = i;
    }
    return out;
  }

  function metaLine(u, opt) {
    var m = el('div', 'bk-m');
    m.appendChild(el('b', '', u.label));
    if (u.by && !/芒格/.test(u.label)) m.appendChild(el('span', '', u.by + '语'));
    if (u.href) {
      var a = el('a', '', '查看全文');
      a.href = u.href;
      a.target = '_blank';
      a.rel = 'noopener';
      m.appendChild(a);
    }
    [u.t, u.t2].forEach(function (s, k) {
      if (!s || !subName[s] || (opt.noTopic && !k)) return;
      var b = el('button', '', subName[s]);
      b.type = 'button';
      b.title = topOf[s].name + ' › ' + subName[s];
      b.addEventListener('click', function () { go({ v: 'topic', t: topOf[s].id, s: s, q: '' }); });
      m.appendChild(b);
    });
    return m;
  }
  function others(u) {
    return groups[u.g].m.filter(function (x) { return x !== u; });
  }
  function panel(u) {
    var g = groups[u.g], box = el('div', 'bk-panel');
    var head = el('div', 'bk-note', LEVEL[g.level] + '：' + g.name + (g.level === 'C' ? '' : '（高亮处是与上面一段不同的字句）'));
    box.appendChild(head);
    others(u).forEach(function (x) {
      var v = el('div', 'bk-v');
      paras(v, x, g.level === 'C' ? null : diff(u.text, x.text));
      v.appendChild(metaLine(x, {}));
      box.appendChild(v);
    });
    return box;
  }
  function card(u, opt) {
    var c = el('div', 'bk-u');
    c.id = u.id;
    paras(c, u);
    var m = metaLine(u, opt);
    if (u.g >= 0) {
      var list = others(u), open = null;
      var label = '另有 ' + list.length + ' 处：' + list.map(function (x) { return x.label; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).join('、');
      var b = el('button', 'bk-more', label + ' ▾');
      b.type = 'button';
      b.setAttribute('aria-expanded', 'false');
      b.addEventListener('click', function () {
        if (open) { open.remove(); open = null; } else { open = panel(u); c.appendChild(open); }
        b.textContent = label + (open ? ' ▴' : ' ▾');
        b.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      m.appendChild(b);
    }
    c.appendChild(m);
    return c;
  }

  function match(u) {
    var q = st.q.trim().toLowerCase();
    return !q || u.low.indexOf(q) >= 0;
  }
  function fold(list) {
    if (st.dup === 'only') return list.filter(function (u) { return u.g >= 0; });
    if (st.dup !== 'fold' || st.q.trim()) return list;
    var keep = {};
    list.forEach(function (u) {
      if (u.g < 0) return;
      var k = keep[u.g], rep = groups[u.g].rep;
      if (!k || (k !== rep && (u === rep || u.text.length >= k.text.length))) keep[u.g] = u;
    });
    return list.filter(function (u) { return u.g < 0 || keep[u.g] === u; });
  }
  function np(list) { return list.reduce(function (n, u) { return n + u.ps.length; }, 0); }

  var bar = el('div', 'bk-bar'), tabs = el('div', 'bk-tabs'), tools = el('div', 'bk-tools');
  tabs.setAttribute('role', 'tablist');
  var search = el('input');
  search.type = 'search';
  search.placeholder = '搜索全部摘录';
  search.setAttribute('aria-label', '搜索全部摘录');
  var dup = el('select');
  dup.setAttribute('aria-label', '重复内容');
  [['fold', '重复：折叠'], ['all', '重复：全部展开'], ['only', '只看有重复的']]
    .forEach(function (o) { var x = el('option', '', o[1]); x.value = o[0]; dup.appendChild(x); });
  tools.appendChild(search); tools.appendChild(dup);
  bar.appendChild(tabs); bar.appendChild(tools);
  var nav = el('div'), count = el('div', 'bk-count'), list = el('div');
  count.setAttribute('aria-live', 'polite');
  app.appendChild(bar); app.appendChild(nav); app.appendChild(count); app.appendChild(list);

  var timer;
  search.addEventListener('input', function () {
    clearTimeout(timer);
    timer = setTimeout(function () { st.q = search.value; if (st.q.trim() && st.v === 'topic') st.t = st.s = ''; render(); }, 180);
  });
  dup.addEventListener('change', function () { go({ dup: dup.value }); });

  function go(change) {
    Object.keys(change).forEach(function (k) { st[k] = change[k]; });
    render();
    var top = app.getBoundingClientRect().top;
    if (top < 0) window.scrollBy(0, top);
  }
  function chips(cls) { var c = el('div', 'bk-chips' + (cls ? ' ' + cls : '')); nav.appendChild(c); return c; }
  function cards(items, opt) { items.forEach(function (u) { list.appendChild(card(u, opt)); }); }
  function heading(cls, text, n) { var h = el('div', cls, text); if (n !== undefined) h.appendChild(el('small', '', n + ' 段')); list.appendChild(h); return h; }

  var draw = {
    topic: function (hit) {
      var searching = st.q.trim() !== '', row = chips();
      row.appendChild(button('全部', np(hit), !st.t, function () { go({ t: '', s: '' }); }));
      meta.topics.forEach(function (t) {
        var n = np(hit.filter(function (u) { return topOf[u.t] === t; }));
        if (n || st.t === t.id) row.appendChild(button(t.name, n, st.t === t.id, function () { go({ t: t.id, s: '' }); }));
      });
      var cur = meta.topics.filter(function (t) { return t.id === st.t; })[0];
      if (cur) {
        var sub = chips('bk-sub');
        Object.keys(cur.subs).forEach(function (s) {
          var n = np(hit.filter(function (u) { return u.t === s; }));
          if (n || st.s === s) sub.appendChild(button(cur.subs[s], n, st.s === s, function () { go({ s: st.s === s ? '' : s }); }));
        });
      }
      var all = hit.filter(function (u) { return (!cur || topOf[u.t] === cur) && (!st.s || u.t === st.s); }), pool = fold(all);
      (cur ? [cur] : meta.topics).forEach(function (t) {
        if (!cur && !pool.some(function (u) { return topOf[u.t] === t; })) return;
        if (!cur) heading('bk-h', t.name);
        Object.keys(t.subs).forEach(function (s) {
          var m = pool.filter(function (u) { return u.t === s; });
          if (!m.length) return;
          heading('bk-h2', t.subs[s]);
          cards(m, { noTopic: true });
        });
      });
      folded = np(all) - np(pool);
      if (searching && cur && !pool.length && hit.length) count.dataset.hint = '其他主题里还有 ' + np(hit) + ' 段匹配';
      return np(pool);
    },
    year: function (hit) {
      var row = chips(), last = '';
      hit.forEach(function (u) {
        if (u.label !== last) {
          last = u.label;
          var m = hit.filter(function (x) { return x.label === u.label; });
          var h = heading('bk-h bk-year', u.label, np(m));
          row.appendChild(button(u.label, null, false, function () { h.scrollIntoView(); }));
        }
        list.appendChild(card(u, {}));
      });
      return np(hit);
    },
    evo: function (hit) {
      var ok = {};
      hit.forEach(function (u) { if (u.g >= 0) ok[u.g] = true; });
      var gs = groups.filter(function (g) { return ok[g.i]; }), row = chips();
      row.appendChild(button('全部', gs.length, !LEVEL[st.l], function () { go({ l: '' }); }));
      ['B', 'C'].forEach(function (l) {
        row.appendChild(button(LEVEL[l], gs.filter(function (g) { return g.level === l; }).length, st.l === l, function () { go({ l: st.l === l ? '' : l }); }));
      });
      gs = gs.filter(function (g) { return !LEVEL[st.l] || g.level === st.l; });
      var shown = 0;
      meta.topics.forEach(function (t) {
        var mine = gs.filter(function (g) { return topOf[g.rep.t] === t; });
        if (!mine.length) return;
        list.appendChild(el('div', 'bk-h', t.name)).appendChild(el('small', '', mine.length + ' 个观点'));
        mine.forEach(function (g) {
          shown++;
          var d = el('details', 'bk-g'), s = el('summary'), done = false;
          s.appendChild(el('span', '', g.name));
          var ys = g.m.map(function (u) { return u.y; }), a = ys[0], z = ys[ys.length - 1];
          s.appendChild(el('em', '', LEVEL[g.level] + ' · ' + g.m.length + ' 处 · ' + (a === z ? a : a + '–' + z)));
          d.appendChild(s);
          d.addEventListener('toggle', function () {
            if (done || !d.open) return;
            done = true;
            if (g.level !== 'C') d.appendChild(el('div', 'bk-note', '高亮处是与上一版不同的字句'));
            var line = el('div', 'bk-line');
            g.m.forEach(function (u, k) {
              var v = el('div', 'bk-v');
              v.appendChild(metaLine(u, {}));
              paras(v, u, g.level !== 'C' && k ? diff(g.m[k - 1].text, u.text) : null);
              line.appendChild(v);
            });
            d.appendChild(line);
          });
          if (st.q.trim()) d.open = true;
          list.appendChild(d);
        });
      });
      count.dataset.hint = shown + ' 个反复出现的观点';
      return shown;
    },
    ent: function (hit) {
      var row = chips();
      meta.entities.map(function (n, i) { return [n, i, np(units.filter(function (u) { return u.e.indexOf(i) >= 0; }))]; })
        .sort(function (a, b) { return b[2] - a[2]; })
        .forEach(function (x) {
          var n = np(hit.filter(function (u) { return u.e.indexOf(x[1]) >= 0; }));
          if (n || st.e === x[1]) row.appendChild(button(x[0], n, st.e === x[1], function () { go({ e: x[1] }); }));
        });
      var all = hit.filter(function (u) { return u.e.indexOf(st.e) >= 0; }), pool = fold(all);
      folded = np(all) - np(pool);
      heading('bk-h', meta.entities[st.e]);
      cards(pool, {});
      return np(pool);
    }
  };

  var folded = 0;
  function render() {
    folded = 0;
    tabs.textContent = '';
    VIEWS.forEach(function (v) {
      var b = button(v[1], null, st.v === v[0], function () { go({ v: v[0] }); }, 'aria-selected');
      b.setAttribute('role', 'tab');
      tabs.appendChild(b);
    });
    dup.value = st.dup;
    if (document.activeElement !== search) search.value = st.q;
    search.placeholder = st.v === 'ent' ? '在当前公司/人物中搜索' : '搜索全部摘录';
    dup.style.display = st.v === 'topic' || st.v === 'ent' ? '' : 'none';
    nav.textContent = list.textContent = '';
    delete count.dataset.hint;
    var hit = units.filter(match), n = draw[st.v](hit);
    count.textContent = count.dataset.hint || ('显示 ' + n + ' 段' + (folded ? (st.dup === 'only' ? '，其余 ' + folded + ' 段没有重复' : '，另有 ' + folded + ' 段折叠在相近的段落下面') : ''));
    if (!n) list.appendChild(el('div', 'bk-empty', '没有符合条件的内容'));
    writeHash();
  }

  readHash();
  app.hidden = false;
  render();
  window.addEventListener('hashchange', function () { readHash(); render(); });
})();
