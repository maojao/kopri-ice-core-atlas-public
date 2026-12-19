// Small SVG charts drawn in the page: a series chart for numeric tables, a season-by-site
// dot matrix, stacked year columns and a bar list. No libraries. Labels go in with
// textContent, never as HTML.
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const COLORS = {
    series: '#007f87',
    firn: '#2a9bc4',
    blue: '#d07f32',
    published: '#148a6b',
    abstract: '#8a63d2',
    grid: '#e3ebf1',
    axis: '#9fb1bf',
    text: '#51677b',
    ink: '#142a3c'
  };

  function el(tag, attrs, parent) {
    const node = document.createElementNS(NS, tag);
    for (const [key, value] of Object.entries(attrs || {})) if (value !== undefined && value !== null) node.setAttribute(key, value);
    if (parent) parent.append(node);
    return node;
  }
  function text(parent, x, y, value, attrs) {
    const node = el('text', { x, y, ...attrs }, parent);
    node.textContent = value;
    return node;
  }

  function number(value) {
    const cleaned = String(value ?? '').trim().replace(/\u2212/g, '-');
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(cleaned)) return NaN;
    return Number(cleaned);
  }

  // Ticks at 1, 2 or 5 × 10ⁿ inside [min, max].
  function niceTicks(min, max, count) {
    if (!(max > min)) return { values: [min], digits: 0 };
    const raw = (max - min) / count;
    const magnitude = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 5, 10].find((m) => raw / magnitude <= m * 1.25) * magnitude;
    const values = [];
    for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) values.push(Math.abs(v) < step * 1e-9 ? 0 : Number(v.toPrecision(12)));
    return { values, digits: Math.max(0, -Math.floor(Math.log10(step) + 1e-9)) };
  }
  const yearLike = (label) => /연도|연대|year|\bCE\b|\bAD\b|\bBP\b/i.test(label || '');
  function formatter(label, digits) {
    return new Intl.NumberFormat('ko-KR', digits === undefined
      ? { maximumSignificantDigits: 4, useGrouping: !yearLike(label) }
      : { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: !yearLike(label) });
  }
  function span(values, padShare = 0.05) {
    let lo = Math.min(...values), hi = Math.max(...values);
    if (lo === hi) { lo -= Math.abs(lo) * 0.05 || 1; hi += Math.abs(hi) * 0.05 || 1; }
    const pad = (hi - lo) * padShare;
    return [lo - pad, hi + pad];
  }

  // One tooltip per chart host; values lead, names follow.
  function tooltip(host) {
    let tip = host.querySelector(':scope > .viz-tip');
    if (!tip) { tip = document.createElement('div'); tip.className = 'viz-tip'; tip.hidden = true; host.append(tip); }
    return {
      show(lines, x, y) {
        tip.replaceChildren(...lines.map(([value, label]) => {
          const row = document.createElement('div');
          const strong = document.createElement('strong'); strong.textContent = value;
          const small = document.createElement('span'); small.textContent = label;
          row.append(strong, small);
          return row;
        }));
        tip.hidden = false;
        const box = host.getBoundingClientRect();
        const w = tip.offsetWidth, h = tip.offsetHeight;
        tip.style.left = Math.max(4, Math.min(box.width - w - 4, x + 12)) + 'px';
        tip.style.top = Math.max(4, y - h - 10 < 0 ? y + 14 : y - h - 10) + 'px';
      },
      hide() { tip.hidden = true; }
    };
  }

  function sizeOf(host, fallback) {
    return Math.max(240, Math.round(host.clientWidth || fallback || 320));
  }

  // A numeric table drawn as a line (x only rises or falls) or as points.
  // A short depth profile (≤ 400 points) is drawn with depth downward, as cores are logged.
  function seriesChart(host, { columns, rows, x, y, label, height, onOpen }) {
    const xLabel = columns[x], yLabel = columns[y];
    const points = rows.flatMap((row, i) => {
      const a = number(row[x]), b = number(row[y]);
      return Number.isFinite(a) && Number.isFinite(b) ? [{ a, b, i }] : [];
    });
    host.replaceChildren();
    if (points.length < 2) return null;
    let up = true, down = true;
    for (let k = 1; k < points.length; k++) { if (points[k].a < points[k - 1].a) up = false; if (points[k].a > points[k - 1].a) down = false; }
    // Only an ordering variable (time, age, depth, distance, sample number) is joined by a line.
    const ordering = /연도|연대|year|\bCE\b|\bBP\b|\bka\b|깊이|depth|거리|distance|번호|시간|time/i.test(xLabel);
    const asLine = ordering && (up || down) && points.length >= 3;
    const depthDown = /깊이|depth/i.test(xLabel) && points.length <= 400;
    const width = sizeOf(host);
    const H = height || (depthDown ? 230 : 170);
    const m = depthDown ? { l: 46, r: 14, t: 30, b: 14 } : { l: 46, r: 14, t: 26, b: 30 };
    const pw = width - m.l - m.r, ph = H - m.t - m.b;
    // In a depth-down chart the value runs across and depth runs down.
    const across = depthDown ? { label: yLabel, key: 'b' } : { label: xLabel, key: 'a' };
    const along = depthDown ? { label: xLabel, key: 'a' } : { label: yLabel, key: 'b' };
    const [ax0, ax1] = span(points.map((p) => p[across.key]), depthDown ? 0.06 : 0.02);
    const [ay0, ay1] = span(points.map((p) => p[along.key]), depthDown ? 0.03 : 0.08);
    const px = (v) => m.l + (v - ax0) / (ax1 - ax0) * pw;
    const py = depthDown ? (v) => m.t + (v - ay0) / (ay1 - ay0) * ph : (v) => m.t + (ay1 - v) / (ay1 - ay0) * ph;

    const svg = el('svg', { viewBox: `0 0 ${width} ${H}`, width, height: H, class: 'viz-svg', role: 'img',
      'aria-label': (label ? label + ': ' : '') + yLabel + ' 대 ' + xLabel + ', 관측 ' + points.length + '개' });
    const xt = niceTicks(ax0, ax1, Math.max(3, Math.min(6, Math.floor(pw / 70))));
    const yt = niceTicks(ay0, ay1, Math.max(3, Math.min(6, Math.floor(ph / 34))));
    const fx = formatter(across.label, xt.digits), fy = formatter(along.label, yt.digits);
    const grid = el('g', { class: 'viz-grid' }, svg);
    for (const v of yt.values) {
      const yy = py(v);
      el('line', { x1: m.l, x2: m.l + pw, y1: yy, y2: yy, stroke: COLORS.grid }, grid);
      text(grid, m.l - 6, yy + 4, fy.format(v), { 'text-anchor': 'end', class: 'viz-tick' });
    }
    const axisY = depthDown ? m.t : m.t + ph;
    el('line', { x1: m.l, x2: m.l + pw, y1: axisY, y2: axisY, stroke: COLORS.axis }, grid);
    for (const v of xt.values) {
      const xx = px(v);
      el('line', { x1: xx, x2: xx, y1: axisY, y2: axisY + (depthDown ? -4 : 4), stroke: COLORS.axis }, grid);
      text(grid, xx, depthDown ? axisY - 7 : axisY + 15, fx.format(v), { 'text-anchor': 'middle', class: 'viz-tick' });
    }
    // Axis names: the value axis above the plot (depth-down) or below it; the other at top left.
    if (depthDown) {
      text(svg, m.l + pw, 11, across.label + ' →', { 'text-anchor': 'end', class: 'viz-axis-name' });
      text(svg, 4, 11, '↓ ' + along.label, { class: 'viz-axis-name' });
    } else {
      text(svg, m.l + pw, H - 2, across.label + ' →', { 'text-anchor': 'end', class: 'viz-axis-name' });
      text(svg, 4, 11, '↑ ' + along.label, { class: 'viz-axis-name' });
    }

    const plot = el('g', {}, svg);
    if (asLine) {
      let d = '';
      points.forEach((p, k) => {
        const joined = k && p.i === points[k - 1].i + 1;
        d += (joined ? 'L' : 'M') + px(p[across.key]).toFixed(1) + ',' + py(p[along.key]).toFixed(1);
      });
      el('path', { d, fill: 'none', stroke: COLORS.series, 'stroke-width': 1.8, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, plot);
      if (points.length <= 60) for (const p of points) el('circle', { cx: px(p[across.key]), cy: py(p[along.key]), r: 2.6, fill: COLORS.series, stroke: '#fff', 'stroke-width': 1 }, plot);
    } else {
      const r = points.length > 300 ? 2 : 3.5;
      for (const p of points) el('circle', { cx: px(p[across.key]), cy: py(p[along.key]), r, fill: COLORS.series, 'fill-opacity': points.length > 300 ? 0.55 : 0.85, stroke: '#fff', 'stroke-width': 1 }, plot);
    }

    // Hover: the nearest point along the series axis (lines) or in the plane (points).
    const hover = el('g', { class: 'viz-hover', visibility: 'hidden' }, svg);
    const guide = el('line', { stroke: COLORS.axis, 'stroke-width': 1 }, hover);
    const dot = el('circle', { r: 4.5, fill: COLORS.series, stroke: '#fff', 'stroke-width': 2 }, hover);
    const hit = el('rect', { x: m.l, y: m.t, width: pw, height: ph, fill: 'transparent', class: onOpen ? 'viz-hit is-link' : 'viz-hit' }, svg);
    host.append(svg);
    const tip = tooltip(host);
    const fxFull = formatter(xLabel), fyFull = formatter(yLabel);
    hit.addEventListener('pointermove', (event) => {
      const box = svg.getBoundingClientRect();
      const mx = (event.clientX - box.left) * (width / box.width), my = (event.clientY - box.top) * (H / box.height);
      let best = null, bestD = Infinity;
      for (const p of points) {
        const dx = px(p[across.key]) - mx, dy = py(p[along.key]) - my;
        const dist = asLine ? (depthDown ? Math.abs(dy) : Math.abs(dx)) : dx * dx + dy * dy;
        if (dist < bestD) { bestD = dist; best = p; }
      }
      if (!best) return;
      const cx = px(best[across.key]), cy = py(best[along.key]);
      hover.setAttribute('visibility', 'visible');
      if (depthDown) { guide.setAttribute('x1', m.l); guide.setAttribute('x2', m.l + pw); guide.setAttribute('y1', cy); guide.setAttribute('y2', cy); }
      else { guide.setAttribute('x1', cx); guide.setAttribute('x2', cx); guide.setAttribute('y1', m.t); guide.setAttribute('y2', m.t + ph); }
      dot.setAttribute('cx', cx); dot.setAttribute('cy', cy);
      tip.show([[fyFull.format(best.b), yLabel], [fxFull.format(best.a), xLabel]], cx * box.width / width, cy * box.height / H);
    });
    hit.addEventListener('pointerleave', () => { hover.setAttribute('visibility', 'hidden'); tip.hide(); });
    if (onOpen) hit.addEventListener('click', onOpen);
    return { points: points.length, line: asLine, depthDown };
  }

  // Seasons across, sites down (grouped), a dot per site and season sized by the sample count.
  function seasonMatrix(host, { seasons, groups, cells, onSelect }) {
    host.replaceChildren();
    const rows = groups.flatMap((g) => [{ header: g.label }, ...g.sites.map((s) => ({ site: s }))]);
    const width = sizeOf(host, 640);
    const labelW = Math.min(170, Math.max(120, width * 0.3));
    const m = { l: labelW, r: 12, t: 30, b: 8 };
    const rowH = 22;
    const H = m.t + rows.length * rowH + m.b;
    const colW = (width - m.l - m.r) / seasons.length;
    const svg = el('svg', { viewBox: `0 0 ${width} ${H}`, width, height: H, class: 'viz-svg', role: 'img',
      'aria-label': '시즌별 채취 지점: ' + seasons.length + '개 시즌, ' + cells.length + '개 지점·시즌 조합' });
    const short = (s) => s.replace(/^20/, '');
    const used = new Set(cells.map((c) => c.season));
    const every = Math.max(1, Math.ceil(40 / colW));
    seasons.forEach((s, k) => {
      const cx = m.l + colW * (k + 0.5);
      el('line', { x1: cx, x2: cx, y1: m.t - 6, y2: H - m.b, stroke: used.has(s) ? COLORS.grid : '#f1f5f8' }, svg);
      if (k % every === 0 || (every === 1)) text(svg, cx, m.t - 12, colW < 52 ? short(s) : s, { 'text-anchor': 'middle', class: used.has(s) ? 'viz-tick' : 'viz-tick viz-tick-empty' });
    });
    const maxN = Math.max(...cells.map((c) => c.n));
    const radius = (n) => 3.5 + 6.5 * Math.sqrt(n / maxN);
    const tip = tooltip(host);
    rows.forEach((row, k) => {
      const cy = m.t + rowH * (k + 0.5);
      if (row.header) { text(svg, 4, cy + 4, row.header, { class: 'viz-group-name' }); return; }
      el('line', { x1: m.l, x2: width - m.r, y1: cy, y2: cy, stroke: COLORS.grid, 'stroke-dasharray': '1 3' }, svg);
      text(svg, 14, cy + 4, row.site.name, { class: 'viz-row-name' });
      for (const cell of cells.filter((c) => c.site === row.site.id)) {
        const cx = m.l + colW * (seasons.indexOf(cell.season) + 0.5);
        const color = row.site.class === 'blue' ? COLORS.blue : COLORS.firn;
        const a = el('a', { href: cell.href, class: 'viz-dot-link', 'aria-label': row.site.name + ' ' + cell.season + ' 시료 ' + cell.n + '건' }, svg);
        el('circle', { cx, cy, r: Math.max(radius(cell.n) + 6, 11), fill: 'transparent' }, a);
        el('circle', { cx, cy, r: radius(cell.n), fill: color, stroke: '#fff', 'stroke-width': 2, class: 'viz-dot' }, a);
        const show = () => {
          const box = svg.getBoundingClientRect();
          tip.show([[cell.n + '건', '시료 기록'], [row.site.name, cell.season]], cx * box.width / width, cy * box.height / H);
        };
        a.addEventListener('pointerenter', show); a.addEventListener('focus', show);
        a.addEventListener('pointerleave', tip.hide); a.addEventListener('blur', tip.hide);
      }
    });
    host.append(svg);
  }

  // Columns per year, stacked by series, rounded only at the top.
  const yearName = (y) => typeof y === 'number' ? y + '년' : y === '이전' ? '2009년 이전' : String(y);
  function yearColumns(host, { years, series }) {
    host.replaceChildren();
    const width = sizeOf(host, 640);
    const H = 190;
    const m = { l: 32, r: 8, t: 14, b: 26 };
    const pw = width - m.l - m.r, ph = H - m.t - m.b;
    const totals = years.map((_, k) => series.reduce((s, sr) => s + sr.values[k], 0));
    const yt = niceTicks(0, Math.max(...totals), 4);
    const top = Math.max(...yt.values, Math.max(...totals));
    const band = pw / years.length;
    const bw = Math.max(3, Math.min(22, band - 3));
    const py = (v) => m.t + ph - v / top * ph;
    const svg = el('svg', { viewBox: `0 0 ${width} ${H}`, width, height: H, class: 'viz-svg', role: 'img',
      'aria-label': '연도별 연구성과 수: ' + yearName(years[0]) + '부터 ' + yearName(years[years.length - 1]) + '까지' });
    for (const v of yt.values) {
      el('line', { x1: m.l, x2: m.l + pw, y1: py(v), y2: py(v), stroke: v ? COLORS.grid : COLORS.axis }, svg);
      text(svg, m.l - 6, py(v) + 4, String(v), { 'text-anchor': 'end', class: 'viz-tick' });
    }
    const every = Math.ceil(years.length / Math.max(4, Math.floor(pw / 46)));
    const tip = tooltip(host);
    years.forEach((year, k) => {
      const x = m.l + band * k + (band - bw) / 2;
      if (k % every === 0 || k === years.length - 1) text(svg, x + bw / 2, H - 8, String(year), { 'text-anchor': 'middle', class: 'viz-tick' });
      let base = 0;
      const g = el('g', { class: 'viz-column', tabindex: totals[k] ? 0 : null, role: totals[k] ? 'img' : null,
        'aria-label': totals[k] ? yearName(year) + ': ' + series.map((s) => s.label + ' ' + s.values[k] + '건').join(', ') : null }, svg);
      const stack = series.filter((s) => s.values[k] > 0);
      stack.forEach((s, j) => {
        const y0 = py(base), y1 = py(base + s.values[k]);
        base += s.values[k];
        const topRounded = j === stack.length - 1;
        const h = Math.max(1, y0 - y1 - (j ? 2 : 0));
        const y = y1;
        const r = topRounded ? Math.min(4, bw / 2, h) : 0;
        const d = `M${x},${y + h}V${y + r}` + (r ? `Q${x},${y} ${x + r},${y}H${x + bw - r}Q${x + bw},${y} ${x + bw},${y + r}` : `H${x + bw}`) + `V${y + h}Z`;
        el('path', { d, fill: s.color }, g);
      });
      if (totals[k]) {
        el('rect', { x: m.l + band * k, y: m.t, width: band, height: ph, fill: 'transparent' }, g);
        const show = () => {
          const box = svg.getBoundingClientRect();
          tip.show([[totals[k] + '건', yearName(year)], ...series.filter((s) => s.values[k]).map((s) => [s.values[k] + '건', s.label])],
            (x + bw / 2) * box.width / width, py(totals[k]) * box.height / H);
        };
        g.addEventListener('pointerenter', show); g.addEventListener('focus', show);
        g.addEventListener('pointerleave', tip.hide); g.addEventListener('blur', tip.hide);
      }
    });
    host.append(svg);
  }

  // A sorted bar list in HTML: name, bar, value at the bar's end. Each row links.
  function barList(host, items, { unit = '' } = {}) {
    const max = Math.max(...items.map((i) => i.value));
    host.replaceChildren();
    const list = document.createElement('div');
    list.className = 'viz-bars';
    for (const item of items) {
      const row = document.createElement('a');
      row.className = 'viz-bar-row';
      row.href = item.href;
      row.title = item.title || '';
      const name = document.createElement('span'); name.className = 'viz-bar-name'; name.textContent = item.label;
      const track = document.createElement('span'); track.className = 'viz-bar-track';
      const bar = document.createElement('span'); bar.className = 'viz-bar'; bar.style.width = Math.max(1.2, item.value / max * 82) + '%';
      bar.style.background = item.color;
      const value = document.createElement('span'); value.className = 'viz-bar-value'; value.textContent = item.display + unit;
      track.append(bar, value);
      row.append(name, track);
      list.append(row);
    }
    host.append(list);
  }

  window.AtlasViz = { COLORS, number, niceTicks, seriesChart, seasonMatrix, yearColumns, barList };
})();
