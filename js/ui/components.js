import { periodChange } from '../engine/market.js';

export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const n2 = v => v == null || !Number.isFinite(v) ? '–' : v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const inr = v => v == null ? '–' : '₹' + n2(v);
export const whole = v => v == null ? '–' : Math.round(v).toLocaleString('en-IN');
export const sgn = (v, unit = '') => v == null ? '–' : (v > 0 ? '+' : '') + n2(v) + unit;
export const tone = v => v > 0 ? 'up' : v < 0 ? 'down' : 'muted';
export const hhmm = t => new Date(t).toISOString().slice(11, 16);
export const link = s => `#/stock/${encodeURIComponent(s)}`;

const ICONS = {
  home: 'M3 11 12 4l9 7M5 10v10h14V10M10 20v-6h4v6', overview: 'M4 20V10M10 20V4M16 20v-8M21 20H2', grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', up: 'm3 17 6-6 4 4 8-8M15 7h6v6', down: 'm3 7 6 6 4-4 8 8M15 17h6v-6',
  pie: 'M12 3a9 9 0 1 0 9 9h-9zM16 3.5A9 9 0 0 1 20.5 8H16z', filter: 'M3 5h18l-7 8v6l-4 2v-8z', calc: 'M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01', news: 'M4 5h16v14H4zM8 9h8M8 13h8', star: 'm12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.500l6.100-.9z', data: 'M4 6c0-4 16-4 16 0v12c0 4-16 4-16 0zM4 6c0 4 16 4 16 0M4 12c0 4 16 4 16 0', road: 'M5 12h14M13 6l6 6-6 6', menu: 'M4 7h16M4 12h16M4 17h16', sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500 19 19M19 5l-1.500 1.500M6.500 17.500 5 19', next: 'm5 5 9 7-9 7zM18 5v14'
};
export const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n]}"/></svg>`;

export function sparkline(v, t) {
  if (!v || v.length < 2) return '<div class="spark"></div>';
  const lo = Math.min(...v), hi = Math.max(...v), r = hi - lo || 1, p = v.map((y, i) => `${(i / (v.length - 1) * 200).toFixed(1)},${(37 - (y - lo) / r * 34).toFixed(1)}`).join(' ');
  return `<svg class="spark ${t}" viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden="true"><polyline points="${p}" fill="none" stroke="currentColor" stroke-width="1.600" vector-effect="non-scaling-stroke"/></svg>`;
}

const SHADES = [[2, '#16853f'], [1, '#17703a'], [.05, '#1b5535'], [-.05, '#4a5663'], [-1, '#7a3035'], [-2, '#a32f2f']];
const shade = p => p == null ? '#4a5663' : p > .05 ? (SHADES.find(([l]) => p >= l) ?? SHADES[2])[1] : p >= -.05 ? '#4a5663' : p > -1 ? '#7a3035' : p > -2 ? '#a32f2f' : '#c22d2b';
export const legend = () => `<div class="legend" aria-label="Colour scale">${[['-2%', -2], ['-1%', -1], ['0%', 0], ['+1%', 1], ['+2%', 2]].map(([t, v]) => `<span style="background:${shade(v)}">${t}</span>`).join('')}</div>`;

// Squarified treemap in percentage units; the aspect value keeps tiles close to square on screen.
function layout(items, W) {
  const H = 100, total = items.reduce((s, i) => s + i.w, 0), out = []; let x = 0, y = 0, w = W, h = H, i = 0;
  const areas = items.map(k => ({ ...k, a: k.w / total * W * H }));
  while (i < areas.length) {
    const side = Math.min(w, h); let row = [], sum = 0, best = Infinity;
    while (i + row.length < areas.length) {
      const k = areas[i + row.length], s = sum + k.a, all = [...row, k], worst = Math.max(...all.map(q => { const d = s / side, e = q.a / d; return Math.max(d / e, e / d); }));
      if (row.length && worst > best) break;
      row = all; sum = s; best = worst;
    }
    const d = sum / side; let o = 0;
    for (const k of row) { const e = k.a / d; out.push(w >= h ? { ...k, x, y: y + o, w: d, h: e } : { ...k, x: x + o, y, w: e, h: d }); o += e; }
    if (w >= h) { x += d; w -= d; } else { y += d; h -= d; }
    i += row.length;
  }
  return out.map(k => ({ ...k, x: k.x / W * 100, w: k.w / W * 100 }));
}
export function treemap(stocks, { tall = false, days = 0, sort = 'size', query = '' } = {}) {
  if (!stocks.length) return '<p class="empty">No stocks to show.</p>';
  let items = stocks.map(s => ({ s, p: periodChange(s, days), w: Math.pow(s.value, .25) || 1 }));
  items.sort(sort === 'change' ? (a, b) => (b.p ?? -99) - (a.p ?? -99) : (a, b) => b.w - a.w);
  if (sort === 'change') items = items.map(i => ({ ...i, w: 1 }));
  const q = query.toUpperCase(), aspect = innerWidth < 640 ? 50 : tall ? 130 : 85;
  return `<div class="map ${tall ? 'tall' : ''}">${layout(items, aspect).map(({ s, p, x, y, w, h }) => `<a class="tile ${w * h > 260 ? 'big' : ''} ${q && !(s.symbol + s.name).toUpperCase().includes(q) ? 'dim' : ''}" href="${link(s.symbol)}" title="${esc(s.name)} ${sgn(p, '%')}" style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%;width:${w.toFixed(2)}%;height:${h.toFixed(2)}%;background:${shade(p)}"><b style="font-size:min(.9rem,${Math.round(145 / Math.max(6, s.symbol.length))}cqw)">${esc(s.symbol)}</b><span>${sgn(p, '%')}</span></a>`).join('')}</div>`;
}

export function donut(b) {
  const C = 2 * Math.PI * 42; let off = 0;
  const arc = (n, c) => { const len = b.total ? n / b.total * C : 0, s = `<circle cx="60" cy="60" r="42" fill="none" stroke="${c}" stroke-width="14" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 60 60)"/>`; off += len; return s; };
  return `<svg class="donut" viewBox="0 0 120 120" role="img" aria-label="${b.adv} advancing, ${b.dec} declining, ${b.neu} neutral">${arc(b.adv, 'var(--up)')}${arc(b.dec, 'var(--down)')}${arc(b.neu, 'var(--muted)')}<text x="60" y="60" font-size="18" font-weight="600">${b.strength.toFixed(0)}%</text><text x="60" y="75" font-size="10">advancing</text></svg>`;
}

// Columns: {key, label, get, cell, left}. Sorting is handled in main.js through data-sort.
export function table(id, cols, rows, sort, empty = 'Nothing to show.') {
  if (!rows.length) return `<p class="empty">${empty}</p>`;
  const col = sort && cols.find(c => c.key === sort.key);
  const list = col ? [...rows].sort((a, b) => { const x = col.get(a), y = col.get(b); if (x == null || y == null) return (x == null) - (y == null); return (typeof x === 'string' ? x.localeCompare(y) : x - y) * sort.dir; }) : rows;
  const head = cols.map(c => `<th class="${c.left ? 'l' : ''}" ${sort?.key === c.key ? `aria-sort="${sort.dir > 0 ? 'ascending' : 'descending'}"` : ''}>${c.get ? `<button data-sort="${id}:${c.key}">${c.label}${sort?.key === c.key ? (sort.dir > 0 ? ' ▲' : ' ▼') : ''}</button>` : c.label}</th>`).join('');
  return `<div class="scroll" tabindex="0" role="region" aria-label="Table"><table><thead><tr>${head}</tr></thead><tbody>${list.map(r => `<tr>${cols.map(c => `<td class="${c.left ? 'l' : ''}">${c.cell(r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

export function candles(a, vwapLine, levels = []) {
  const N = Math.min(80, a.bars.length), from = a.bars.length - N, bars = a.bars.slice(from);
  if (N < 2) return '<p class="empty">Not enough candles for a chart.</p>';
  const W = 900, H = 340, R = 66, VH = 50, PH = H - VH - 18, lv = levels.filter(l => l.v != null);
  const mid = bars[N - 1].c, span = Math.max(...bars.map(b => b.h)) - Math.min(...bars.map(b => b.l)), shown = lv.filter(l => Math.abs(l.v - mid) < span * 1.3);
  const lo = Math.min(...bars.map(b => b.l), ...shown.map(l => l.v)), hi = Math.max(...bars.map(b => b.h), ...shown.map(l => l.v)), mv = Math.max(...bars.map(b => b.v)) || 1;
  const step = (W - R) / N, X = i => (i + .5) * step, Y = v => 8 + (hi - v) / (hi - lo || 1) * (PH - 8);
  const line = (vals, c) => { const p = vals.map((v, i) => v == null || v < lo || v > hi ? null : `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).filter(Boolean); return p.length > 1 ? `<polyline points="${p.join(' ')}" fill="none" stroke="${c}" stroke-width="1.500"/>` : ''; };
  const body = bars.map((b, i) => { const c = b.c >= b.o ? 'var(--up)' : 'var(--down)', x = X(i), y = Y(Math.max(b.o, b.c)); return `<path d="M${x} ${Y(b.h)}V${Y(b.l)}" stroke="${c}"/><rect x="${x - step * .34}" y="${y}" width="${step * .68}" height="${Math.max(1, Math.abs(Y(b.o) - Y(b.c)))}" fill="${c}"/><rect x="${x - step * .34}" y="${H - 14 - b.v / mv * VH}" width="${step * .68}" height="${b.v / mv * VH}" fill="${c}" opacity=".35"/>`; }).join('');
  const grid = [0, 1, 2, 3].map(i => lo + (hi - lo) * i / 3).map(v => `<path d="M0 ${Y(v)}H${W - R}" stroke="var(--line)"/><text x="${W - R + 6}" y="${Y(v) + 4}">${n2(v)}</text>`).join('');
  const marks = shown.map(l => `<path d="M0 ${Y(l.v)}H${W - R}" stroke="var(--muted)" stroke-dasharray="5 4"/><text x="4" y="${Y(l.v) - 4}">${l.name}</text>`).join('');
  return `<div class="scroll"><svg class="chart" style="min-width:560px" viewBox="0 0 ${W} ${H}" role="img" aria-label="Candlestick chart, last ${N} candles">${grid}${marks}${body}${line(a.lines[20].slice(from), '#e0a526')}${line(a.lines[50].slice(from), '#4a9bff')}${vwapLine ? line(vwapLine.slice(-N), '#c07be8') : ''}</svg></div>
  <p class="small muted">Last ${N} candles. <span style="color:#c98c10">EMA 20</span>, <span style="color:var(--blue)">EMA 50</span>${vwapLine ? ', <span style="color:#b068dc">VWAP</span>' : ''}</p>`;
}
