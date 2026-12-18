import { demoDataset, csvDataset, CSV_HEAD } from './data/providers.js';
import { INDICES } from './data/universe.js';
import { MIN, minuteOf, dayOf } from './engine/indicators.js';
import { buildSnapshot } from './engine/market.js';
import { STRATEGIES, defaults } from './engine/strategies.js';
import { PAGES } from './ui/pages.js';
import { esc, icon, hhmm, link } from './ui/components.js';

const $ = id => document.getElementById(id), KEY = 'atlantic-edge-app-v1';
const NAV = [['dashboard', 'Dashboard', 'home'], ['overview', 'Market Overview', 'overview'], ['heatmap', 'Heatmap', 'grid'], ['gainers', 'Top Gainers', 'up'], ['losers', 'Top Losers', 'down'], ['sectors', 'Sector Analysis', 'pie'], ['screener', 'Stock Screener', 'filter'], ['risk', 'Risk Calculator', 'calc'], ['news', 'Market News', 'news'], ['watchlist', 'Watchlist', 'star'], ['data', 'Market Data', 'data'], ['status', 'Build Status', 'road']];

const st = { theme: 'dark', clock: 625, watch: [], tf: '5m', find: '', error: '', sort: {}, map: { index: 'NIFTY 50', days: 0, sort: 'size', q: '' }, scan: { id: 'momentum', side: '', sector: '', q: '', page: 0 },
  risk: { capital: 100000, riskPct: 1, entry: 500, stop: 490, target: 520 }, cfg: Object.fromEntries(Object.keys(STRATEGIES).map(id => [id, defaults(id)])) };
try {
  const s = JSON.parse(localStorage.getItem(KEY)) || {};
  if (['dark', 'light'].includes(s.theme)) st.theme = s.theme;
  if (Array.isArray(s.watch)) st.watch = s.watch.filter(x => typeof x === 'string');
  if (s.risk) for (const k in st.risk) if (s.risk[k] != null) st.risk[k] = s.risk[k];
  for (const id in st.cfg) for (const f of STRATEGIES[id].fields) { const v = s.cfg?.[id]?.[f.key]; if (typeof v === typeof f.def || (f.type === 'select' && f.options.includes(v))) st.cfg[id][f.key] = v; }
} catch { /* unreadable settings: keep defaults */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ theme: st.theme, watch: st.watch, risk: st.risk, cfg: st.cfg })); } catch { toast('This browser could not save your settings.'); } };
let timer; const toast = m => { $('toast').textContent = m; clearTimeout(timer); timer = setTimeout(() => $('toast').textContent = '', 4000); };

let ds, snap;
function load(next) {
  ds = next; ds.members = new Map(INDICES.map(i => [i.name, i.symbols]));
  const marks = ds.mode === 'intraday' ? [...new Set(ds.stocks.flatMap(s => s.m5.filter(b => dayOf(b.t) === dayOf(ds.session)).map(b => minuteOf(b.t) + 5)))].sort((a, b) => a - b) : [];
  ds.times = marks; st.clock = ds.demo ? 625 : marks[marks.length - 1] ?? 0; refresh();
}
function refresh() {
  snap = buildSnapshot(ds, ds.session + st.clock * MIN);
  $('searchList').innerHTML = [...snap.stocks.map(s => `<option value="${esc(s.symbol)}">${esc(s.name)}</option>`), ...snap.indices.map(i => `<option value="${esc(i.name)}">Index</option>`), ...snap.sectors.map(s => `<option value="${esc(s.name)}">Sector</option>`)].join('');
}
const route = () => { const [p, a] = location.hash.replace(/^#\/?/, '').split('/'); let arg = ''; try { arg = decodeURIComponent(a || ''); } catch { /* bad link */ } return { name: p === 'sector' ? 'sectors' : PAGES[p] ? p : 'dashboard', arg }; };

function render() {
  const r = route(), i = ds.times.indexOf(st.clock), when = ds.mode === 'daily' ? 'daily close' : hhmm(snap.asOf) + ' IST', date = ds.demo ? 'Simulated day' : new Date(ds.session).toISOString().slice(0, 10);
  document.documentElement.dataset.theme = st.theme;
  $('nav').innerHTML = NAV.map(([id, label, ic]) => `<a href="#/${id}" ${r.name === id ? 'aria-current="page"' : ''}>${icon(ic)}${label}</a>`).join('');
  $('tools').innerHTML = `${ds.times.length ? `<select data-set="clock" aria-label="Time shown">${ds.times.map(t => `<option value="${t}" ${t === st.clock ? 'selected' : ''}>${hhmm(t * MIN)}</option>`).join('')}</select><button class="icon" data-act="next" title="Next 5 minutes" aria-label="Move forward one candle" ${i >= ds.times.length - 1 ? 'disabled' : ''}>${icon('next')}</button>` : ''}<button class="icon" data-act="theme" title="Light or dark" aria-label="Switch between light and dark">${icon('sun')}</button><span class="mode">${esc(ds.label)}</span>`;
  $('banner').innerHTML = ds.demo ? 'All prices and setups are simulated. Real company names are used only as labels. <a href="#/data">Import your own data</a>' : `Historical data you imported, not live. Last updated ${esc(date)}, ${when}. For study, not investment advice.`;
  $('session').innerHTML = `<b>${ds.demo ? 'Demo replay' : 'Historical data'}</b><div class="small muted">${esc(date)}, ${when}</div>`;
  try { $('main').innerHTML = PAGES[r.name]({ snap, ds, st, arg: r.arg }); }
  catch (e) { console.error(e); $('main').innerHTML = '<div class="card empty"><p>This page could not be shown.</p><button data-act="demo" style="margin-top:10px">Go back to demo data</button></div>'; }
  document.title = `${NAV.find(n => n[0] === r.name)?.[1] ?? r.arg} | Atlantic Edge`;
}
// Redraws while keeping the focused control, its cursor and table scroll positions.
function redraw() {
  const a = document.activeElement, attr = a && [...a.attributes].find(x => x.name.startsWith('data-')), sel = attr && `[${attr.name}="${CSS.escape(attr.value)}"]`, pos = a?.type === 'search' ? a.selectionStart : null;
  const left = [...document.querySelectorAll('#main .scroll')].map(e => e.scrollLeft), tabs = document.querySelector('.tabs')?.scrollLeft;
  render();
  document.querySelectorAll('#main .scroll').forEach((e, i) => e.scrollLeft = left[i] || 0);
  if (tabs) document.querySelector('.tabs')?.scrollTo(tabs, 0);
  const b = sel && document.querySelector(sel); if (b) { b.focus({ preventScroll: true }); if (pos != null) b.setSelectionRange(pos, pos); }
}
const menu = open => { $('sidebar').classList.toggle('open', open); $('shade').hidden = !open; $('menu').setAttribute('aria-expanded', open); };

const ACTIONS = {
  next() { st.clock = ds.times[ds.times.indexOf(st.clock) + 1] ?? st.clock; refresh(); }, theme() { st.theme = st.theme === 'dark' ? 'light' : 'dark'; save(); },
  resetCfg() { st.cfg[st.scan.id] = defaults(st.scan.id); save(); toast('Settings reset.'); }, demo() { st.error = ''; load(demoDataset()); },
  template() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([CSV_HEAD.join(',') + '\r\n'], { type: 'text/csv' })); a.download = 'atlantic-edge-template.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
};
document.addEventListener('click', e => {
  const t = e.target.closest('[data-act],[data-watch],[data-sort],[data-scan],[data-page],[data-tf],[data-rr],[data-map],[data-why],[data-risk],[data-skip]'); if (!t) return;
  const d = t.dataset;
  if ('skip' in d) { e.preventDefault(); return $('main').focus(); }
  if (d.map) { st.map.index = d.map; return; } // these are links: set state, then let them navigate
  if (d.why) { st.scan.id = d.why; return; }
  if (d.risk) { const [entry, stop, target] = d.risk.split(',').map(v => +(+v).toFixed(2)); Object.assign(st.risk, { entry, stop, target }); save(); return; }
  if (d.act) ACTIONS[d.act]();
  if (d.watch) { st.watch = st.watch.includes(d.watch) ? st.watch.filter(x => x !== d.watch) : [...st.watch, d.watch]; save(); }
  if (d.sort) { const [id, key] = d.sort.split(':'), o = st.sort[id]; st.sort[id] = { key, dir: o?.key === key ? -o.dir : ['symbol', 'name', 'sector'].includes(key) ? 1 : -1 }; }
  if (d.scan) { st.scan.id = d.scan; st.scan.page = 0; }
  if (d.page) st.scan.page = +d.page;
  if (d.tf) st.tf = d.tf;
  if (d.rr) { const e1 = +st.risk.entry, s1 = +st.risk.stop; if (e1 > 0 && s1 > 0 && e1 !== s1) st.risk.target = +(e1 + (e1 - s1) * d.rr).toFixed(2); else toast('Enter an entry and a stop-loss first.'); save(); }
  redraw();
});
function change(e) {
  const t = e.target, d = t.dataset;
  if (d.set) { const [a, b] = d.set.split('.'); if (b) st[a][b] = t.value; else st[a] = a === 'clock' ? +t.value : t.value; if (a === 'clock') refresh(); if (a === 'scan') st.scan.page = 0; if (a === 'risk') save(); redraw(); }
  if (d.cfg) {
    const f = STRATEGIES[st.scan.id].fields.find(x => x.key === d.cfg), v = f.type === 'check' ? t.checked : f.type === 'select' ? f.options.find(o => String(o) === t.value) : t.value === '' ? f.def : +t.value;
    if (f.type === 'number' && !(v >= 0)) return toast('Enter zero or a positive number.');
    st.cfg[st.scan.id][f.key] = v; st.scan.page = 0; save(); redraw();
  }
}
document.addEventListener('input', e => { if (e.target.type === 'search' && e.target.dataset.set) change(e); });
document.addEventListener('change', async e => {
  if (e.target.id !== 'csv') { if (e.target.type !== 'search') change(e); return; }
  const file = e.target.files[0]; if (!file) return;
  toast('Reading file...');
  try { const next = csvDataset(await file.text()); st.error = ''; load(next); toast(`Loaded ${next.rows} candles for ${next.stocks.length} stocks.`); } catch (x) { st.error = x.message; toast('The file was not loaded.'); }
  render();
});
$('search').addEventListener('submit', e => {
  e.preventDefault(); const q = $('searchBox').value.trim().toUpperCase(); if (!q) return;
  const idx = snap.indices.find(i => i.name === q), sec = snap.sectors.find(s => s.name.toUpperCase() === q), hit = snap.bySymbol.get(q) ?? snap.stocks.find(s => s.symbol.startsWith(q)) ?? snap.stocks.find(s => s.name.toUpperCase().includes(q));
  if (idx) { st.map.index = idx.name; location.hash = '#/heatmap'; render(); } else if (sec) location.hash = `#/sector/${encodeURIComponent(sec.name)}`; else if (hit) location.hash = link(hit.symbol); else return toast(`Nothing found for "${$('searchBox').value.trim()}".`);
  $('searchBox').value = '';
});
$('menu').innerHTML = icon('menu'); $('menu').onclick = () => menu(true); $('shade').onclick = () => menu(false);
document.addEventListener('keydown', e => { if (e.key === 'Escape') menu(false); });
addEventListener('hashchange', () => { menu(false); render(); scrollTo(0, 0); });

try { load(demoDataset()); render(); } catch (e) { console.error(e); $('main').innerHTML = '<p class="card empty">Market data could not be loaded. Reload the page to try again.</p>'; }
