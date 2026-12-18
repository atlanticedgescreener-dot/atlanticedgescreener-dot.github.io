import { esc, n2, inr, whole, sgn, tone, hhmm, link, sparkline, treemap, legend, donut, table, candles } from './components.js';
import { analyse } from '../engine/market.js';
import { vwap } from '../engine/indicators.js';
import { STRATEGIES, scan, evaluate, grade } from '../engine/strategies.js';
import { riskPlan } from '../engine/risk.js';
import { CSV_HEAD } from '../data/providers.js';

const page = (title, text, body, right = '') => `<div class="head page"><div><h1>${title}</h1>${text ? `<p class="muted">${text}</p>` : ''}</div>${right}</div>${body}`;
const card = (title, body, right = '') => `<section class="card"><div class="head"><h2>${title}</h2>${right}</div>${body}</section>`;
const opts = (list, now) => list.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(now) ? 'selected' : ''}>${esc(t)}</option>`; }).join('');
const star = (st, s) => `<button class="star" data-watch="${esc(s)}" aria-pressed="${st.watch.includes(s)}" aria-label="Watch ${esc(s)}" style="background:none;border-color:transparent;color:var(--warn)">${st.watch.includes(s) ? '★' : '☆'}</button>`;
const sym = s => `<a href="${link(s.symbol)}"><b>${esc(s.symbol)}</b></a>`;
const col = (key, label, get, cell, left) => ({ key, label, get, cell, left });

const C = {
  symbol: col('symbol', 'Stock', s => s.symbol, sym, true), name: col('name', 'Company', s => s.name, s => esc(s.name), true), sector: col('sector', 'Sector', s => s.sector, s => esc(s.sector), true),
  ltp: col('ltp', 'Price', s => s.ltp, s => inr(s.ltp)), change: col('change', 'Change', s => s.change, s => `<span class="${tone(s.change)}">${sgn(s.change)}</span>`), pct: col('pct', '% Change', s => s.pct, s => `<span class="${tone(s.pct)}">${sgn(s.pct, '%')}</span>`),
  volume: col('volume', 'Volume', s => s.volume, s => whole(s.volume)), relVol: col('relVol', 'Rel. volume', s => s.relVol, s => n2(s.relVol))
};
const star$ = st => ({ key: 'w', label: '<span aria-label="Watchlist">☆</span>', cell: s => star(st, s.symbol) });
const movers = (snap, up, n) => [...snap.stocks].filter(s => up ? s.pct > 0 : s.pct < 0).sort((a, b) => up ? b.pct - a.pct : a.pct - b.pct).slice(0, n);
const members = (snap, ds, st, name) => name === 'Watchlist' ? st.watch.map(x => snap.bySymbol.get(x)).filter(Boolean) : name === 'All stocks' ? snap.stocks : (ds.members.get(name) ?? []).map(x => snap.bySymbol.get(x)).filter(Boolean);
const mapNames = (snap, st) => [...snap.indices.map(i => i.name), 'All stocks', ...(st.watch.length ? ['Watchlist'] : [])];
const pickMap = (snap, st) => mapNames(snap, st).includes(st.map.index) ? st.map.index : mapNames(snap, st)[0];

const sectorCols = [
  col('name', 'Sector', s => s.name, s => `<a href="#/sector/${encodeURIComponent(s.name)}">${esc(s.name)}</a>`, true), col('adv', 'Up', s => s.adv, s => `<span class="up">${s.adv}</span>`), col('dec', 'Down', s => s.dec, s => `<span class="down">${s.dec}</span>`), col('neu', 'Flat', s => s.neu, s => s.neu),
  col('strength', 'Strength', s => s.strength, s => `<div class="row" style="flex-wrap:nowrap;justify-content:flex-end"><div class="bar"><i class="${s.strength < 50 ? 'weak' : ''}" style="width:${s.strength}%"></i></div>${s.strength.toFixed(0)}%</div>`)
];
const avgCol = col('avg', 'Average move', s => s.avg, s => `<span class="${tone(s.avg)}">${sgn(s.avg, '%')}</span>`);
const indexCols = [col('name', 'Index proxy', s => s.name, s => `<a href="#/heatmap" data-map="${esc(s.name)}">${esc(s.name)}</a>`, true), col('value', 'Value', s => s.value, s => n2(s.value)), col('change', 'Change', s => s.change, s => `<span class="${tone(s.change)}">${sgn(s.change)}</span>`), C.pct];
const kpi = (label, value, sub, t, spark, href) => `<a class="card kpi" href="${href}"><span class="small">${label}</span><b>${value}</b><span class="small ${t}">${sub}</span>${spark}</a>`;
const noNews = '<p class="empty">No news source is connected, so nothing is shown. Headlines will appear here once a licensed feed is added.</p>';
const proxyNote = 'Index values are equal-weighted proxies that start from 10,000 each day. They are not official index levels.';

function kpis(snap) {
  const b = snap.breadth, top = ['NIFTY 50', 'SENSEX', 'NIFTY BANK', 'NIFTY IT'].map(n => snap.indices.find(i => i.name === n)).filter(Boolean);
  const share = n => b.total ? (n / b.total * 100).toFixed(0) + '% of stocks' : '';
  return `<div class="kpis">${top.map(i => kpi(i.name + ' proxy', n2(i.value), `${i.pct > 0 ? '▲' : i.pct < 0 ? '▼' : ''} ${n2(Math.abs(i.change))} (${n2(Math.abs(i.pct))}%)`, tone(i.pct), sparkline(i.series, tone(i.pct)), '#/overview')).join('')}
  ${kpi('ADVANCES', b.adv, share(b.adv), 'up', '', '#/gainers')}${kpi('DECLINES', b.dec, share(b.dec), 'down', '', '#/losers')}</div>`;
}

export const PAGES = {
  dashboard({ snap, ds, st }) {
    const idx = pickMap(snap, st), list = members(snap, ds, st, idx), small = [C.symbol, C.ltp, C.change, C.pct], all = h => `<a class="small" href="#/${h}">View all</a>`;
    return `<h1 class="skip">Dashboard</h1>${kpis(snap)}
    <div class="g2">${card('Market Heatmap', treemap(list) + `<div class="head" style="margin:10px 0 0">${legend()}<span class="small muted">${list.length} stocks. Larger tiles have more traded value</span></div>`, `<div class="row"><select data-set="map.index" aria-label="Heatmap index">${opts(mapNames(snap, st), idx)}</select><a class="btn" href="#/heatmap">Full view</a></div>`)}
    ${card('Top Gainers', table('dg', small, movers(snap, true, 7), st.sort.dg, 'No stock is up.'), all('gainers'))}${card('Top Losers', table('dl', small, movers(snap, false, 7), st.sort.dl, 'No stock is down.'), all('losers'))}</div>
    <div class="g3">${card('Sector Breadth', `<div class="breadth">${donut(snap.breadth)}${table('ds', sectorCols, snap.sectors.slice(0, 7), st.sort.ds)}</div>`, all('sectors'))}
    ${card('Indices', table('di', indexCols, snap.indices, st.sort.di), all('overview'))}${card('Market News', noNews)}</div>
    <p class="small muted" style="margin-top:12px">${proxyNote}</p>`;
  },

  overview({ snap, st }) {
    const t = snap.trend, b = snap.breadth, gap = [C.symbol, col('gap', 'Opening gap', s => s.gap, s => `<span class="${tone(s.gap)}">${sgn(s.gap, '%')}</span>`), col('pdh', 'PDH', s => s.pdh, s => n2(s.pdh)), col('pdl', 'PDL', s => s.pdl, s => n2(s.pdl)), C.ltp, col('pos', 'Position', s => s.ltp > s.pdh ? 2 : s.ltp < s.pdl ? 0 : 1, s => s.ltp > s.pdh ? '<span class="up">Above PDH</span>' : s.ltp < s.pdl ? '<span class="down">Below PDL</span>' : 'Inside')];
    return page('Market Overview', proxyNote, `${kpis(snap)}<div class="stack"><div class="cols">
      ${card(`Market trend: <span class="${t.label === 'Bullish' ? 'up' : t.label === 'Bearish' ? 'down' : ''}">${t.label}</span>`, `<ul class="checks">${t.rules.map(r => `<li><b class="${tone(r.vote)}">${r.vote > 0 ? 'Up' : r.vote < 0 ? 'Down' : 'Flat'}</b><span>${esc(r.name)}</span><span>${esc(r.value)}</span></li>`).join('')}</ul><p class="small muted">Two of the three rules must agree. Otherwise the market is called sideways.</p>`)}
      ${card('Breadth', `<div class="breadth">${donut(b)}<div class="stats"><div><span>Advance / decline ratio</span><b>${b.dec ? n2(b.adv / b.dec) : '–'}</b></div><div><span>Above previous day high</span><b>${snap.stocks.filter(s => s.ltp > s.pdh).length}</b></div><div><span>Below previous day low</span><b>${snap.stocks.filter(s => s.ltp < s.pdl).length}</b></div><div><span>No usable data</span><b>${snap.missing.length}</b></div></div></div>`)}
      ${card('Indices', table('oi', indexCols, snap.indices, st.sort.oi))}
      ${card('India VIX and FII/DII', '<p class="empty">Not shown. No reliable source for these is connected.</p>')}</div>
      ${card('Opening gaps and previous day levels', table('og', gap, snap.stocks, st.sort.og ?? { key: 'gap', dir: -1 }))}</div>`);
  },

  heatmap({ snap, ds, st }) {
    const idx = pickMap(snap, st), m = st.map;
    return page('Market Heatmap', 'Select a stock to open its chart.', card(esc(idx), treemap(members(snap, ds, st, idx), { tall: true, days: +m.days, sort: m.sort, query: m.q }) + `<div style="margin-top:10px">${legend()}</div>`,
      `<div class="row"><select data-set="map.index" aria-label="Index">${opts(mapNames(snap, st), idx)}</select><select data-set="map.days" aria-label="Period">${opts([[0, 'Today'], [5, '5 days'], [21, '1 month'], [63, '3 months']], m.days)}</select><select data-set="map.sort" aria-label="Arrange by">${opts([['size', 'Sized by traded value'], ['change', 'Sorted by change']], m.sort)}</select><input type="search" data-set="map.q" value="${esc(m.q)}" placeholder="Find a stock" aria-label="Find a stock in the heatmap"></div>`));
  },
  gainers: x => moversPage(x, true), losers: x => moversPage(x, false),

  sectors({ snap, st, arg }) {
    const one = arg && snap.sectorMap.get(arg);
    if (arg) return one ? page(esc(one.name), `${one.adv} up, ${one.dec} down, ${one.neu} flat. Average move ${sgn(one.avg, '%')}.`, card('Stocks', table('ss', [star$(st), C.symbol, C.name, C.ltp, C.change, C.pct, C.volume, C.relVol], snap.stocks.filter(s => s.sector === one.name), st.sort.ss ?? { key: 'pct', dir: -1 })), '<a class="btn" href="#/sectors">All sectors</a>') : page('Sector not found', '', '<a class="btn" href="#/sectors">All sectors</a>');
    return page('Sector Analysis', 'Strength is the share of a sector\'s stocks that are up. Flat stocks count in the total.', `<div class="cols">${card('Sector ranking', table('sa', [...sectorCols, avgCol], snap.sectors, st.sort.sa ?? { key: 'avg', dir: -1 }))}${card('All stocks', donut(snap.breadth))}</div>`);
  },

  screener({ snap, st }) {
    const id = STRATEGIES[st.scan.id] ? st.scan.id : 'momentum', S = STRATEGIES[id], c = st.cfg[id], blocked = snap.mode === 'daily' && S.intraday, f = st.scan;
    const all = blocked ? [] : scan(id, snap, c), rows = all.filter(r => (!f.side || r.sign === +f.side) && (!f.sector || r.stock.sector === f.sector) && (!f.q || (r.stock.symbol + ' ' + r.stock.name).toLowerCase().includes(f.q.toLowerCase())));
    const w = c2 => ({ ...c2, get: r => c2.get(r.stock), cell: r => c2.cell(r.stock) });
    const cols = [{ key: 'w', label: '☆', cell: r => star(st, r.stock.symbol) }, w(C.symbol), w(C.name), col('dir', 'Side', r => r.sign, r => `<span class="tag ${tone(r.sign)}">${r.sign > 0 ? 'Bullish' : 'Bearish'}</span>`), col('score', 'Score', r => r.score.total, r => `<b>${r.score.total}</b> <span class="muted">${grade(r.score.total)}</span>`), w(C.ltp), w(C.pct),
      col('entry', 'Entry', r => r.entry, r => n2(r.entry)), col('stop', 'Stop-loss', r => r.stop, r => n2(r.stop)), col('t1', 'Target 1', r => r.t1, r => n2(r.t1)), col('t2', 'Target 2', r => r.t2, r => n2(r.t2)), col('rr', 'Risk/reward', r => r.rr, r => '1:' + r.rr),
      w(C.volume), w(C.relVol), col('rsi', 'RSI', r => r.a.rsi, r => n2(r.a.rsi)), col('vwap', 'VWAP', r => r.stock.vwap, r => n2(r.stock.vwap)), ...[9, 21, 50, 200].map(n => col('e' + n, 'EMA ' + n, r => r.a.ema[n], r => n2(r.a.ema[n]))),
      col('time', 'Signal', r => r.time, r => r.tf === '1d' ? 'Last daily close' : hhmm(r.time) + ' IST'), { key: 'y', label: 'Details', cell: r => `<a href="${link(r.stock.symbol)}" style="color:var(--blue)" data-why="${id}">Why?</a>` }];
    const pages = Math.max(1, Math.ceil(rows.length / 25)), p = Math.min(f.page, pages - 1), order = st.sort.sc ?? { key: 'score', dir: -1 }, oc = cols.find(k => k.key === order.key) ?? cols[4];
    const sorted = [...rows].sort((a, b) => { const x = oc.get(a), y = oc.get(b); return (x == null || y == null ? (x == null) - (y == null) : (typeof x === 'string' ? x.localeCompare(y) : x - y) * order.dir); }).slice(p * 25, p * 25 + 25);
    const none = blocked ? 'This scanner needs 5-minute candles. The imported file only has daily candles.' : all.length ? 'No setup matches the side, sector or search you chose.' : 'No stock meets every condition right now. That is a valid result: the scanner does not force trades. Try another time or loosen a setting.';
    return page('Stock Screener', 'A setup appears only when every condition passes and the score reaches your minimum. The score ranks how many rules agree. It is not a probability of profit.',
      `<div class="tabs">${Object.entries(STRATEGIES).map(([k, v]) => `<button data-scan="${k}" aria-pressed="${k === id}">${v.name}</button>`).join('')}</div><div class="stack">
      ${card(S.title, `<p class="muted" style="margin:-4px 0 12px">${S.about}</p><div class="fields">${S.fields.map(k => field(k, c[k.key])).join('')}</div>`, '<button data-act="resetCfg">Reset settings</button>')}
      ${card(`${rows.length} ${rows.length === 1 ? 'setup' : 'setups'}`, table('sc', cols, sorted, order, none) + (pages > 1 ? `<div class="row" style="margin-top:10px"><button data-page="${p - 1}" ${p ? '' : 'disabled'}>Previous</button><span>Page ${p + 1} of ${pages}</span><button data-page="${p + 1}" ${p < pages - 1 ? '' : 'disabled'}>Next</button></div>` : ''),
      `<div class="row"><select data-set="scan.side" aria-label="Side">${opts([['', 'Both sides'], ['1', 'Bullish'], ['-1', 'Bearish']], f.side)}</select><select data-set="scan.sector" aria-label="Sector">${opts([['', 'All sectors'], ...snap.sectors.map(s => [s.name, s.name])], f.sector)}</select><input type="search" data-set="scan.q" value="${esc(f.q)}" placeholder="Find in results" aria-label="Find in results"></div>`)}</div>`);
  },

  stock({ snap, st, arg }) {
    const s = snap.bySymbol.get(arg);
    if (!s) return page('No data for this stock', `${esc(arg)} has no usable candles at this time.`, '<a class="btn" href="#/dashboard">Back to dashboard</a>');
    const daily = snap.mode === 'daily', tf = daily ? '1d' : st.tf, a = analyse(snap, s, tf), id = st.scan.id, S = STRATEGIES[id], stat = (l, v) => `<div><span>${l}</span><b>${v}</b></div>`;
    const check = sign => {
      const r = evaluate(id, snap, s, sign, st.cfg[id]);
      if (r.error) return card(sign > 0 ? 'Bullish check' : 'Bearish check', `<p class="empty">${r.error}</p>`);
      return card(`${sign > 0 ? 'Bullish' : 'Bearish'} check: ${r.qualified ? 'qualifies' : 'does not qualify'}`, `<ul class="checks">${r.conditions.map(c => `<li><b class="${c.pass ? 'up' : 'down'}">${c.pass ? 'Pass' : 'Fail'}</b><span>${esc(c.name)}</span><span class="muted">${esc(c.detail)}</span></li>`).join('')}</ul>
        <h3 style="margin:14px 0 4px">Score ${r.score.total} of 100, minimum ${st.cfg[id].minScore}</h3><ul class="checks">${r.score.parts.map(p => `<li><b>${p.points}</b><span>${p.name}</span><span class="muted">of ${p.max}</span></li>`).join('')}</ul>
        ${r.qualified ? `<p>Entry ${n2(r.entry)}, stop ${n2(r.stop)}, targets ${n2(r.t1)} and ${n2(r.t2)}</p><a class="btn" style="margin-top:8px" href="#/risk" data-risk="${r.entry},${r.stop},${r.t2}">Size this trade</a>` : ''}`);
    };
    return page(`${esc(s.symbol)} ${star(st, s.symbol)}`, `${esc(s.name)}, ${esc(s.sector)}`, `<div class="stack">
      ${card('Price chart', candles(a, tf === '5m' ? vwap(a.bars) : null, tf === '1d' ? [] : [{ name: 'PDH', v: s.pdh }, { name: 'PDL', v: s.pdl }]), daily ? '' : `<div class="row">${['5m', '15m', '1d'].map(t => `<button data-tf="${t}" aria-pressed="${t === tf}">${t === '1d' ? 'Daily' : t}</button>`).join('')}</div>`)}
      <section class="card"><div class="stats">${stat('Volume', whole(s.volume))}${stat('Relative volume', n2(s.relVol))}${stat('VWAP', n2(s.vwap))}${stat('RSI 14', n2(a.rsi))}${stat('ATR 14', n2(a.atr))}${stat('Previous day high', n2(s.pdh))}${stat('Previous day low', n2(s.pdl))}${[9, 20, 50, 200].map(n => stat('EMA ' + n, n2(a.ema[n]))).join('')}</div></section>
      <div class="head" style="margin:0"><h2>Why it does or doesn't qualify</h2><select data-set="scan.id" aria-label="Scanner">${opts(Object.entries(STRATEGIES).map(([k, v]) => [k, v.title]), id)}</select></div><div class="cols">${check(1)}${check(-1)}</div></div>`,
      `<div style="text-align:right"><b style="font-size:1.5rem">${inr(s.ltp)}</b><div class="${tone(s.pct)}">${sgn(s.change)} (${sgn(s.pct, '%')})</div></div>`);
  },

  risk({ st }) {
    const r = st.risk, p = riskPlan(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v === '' ? NaN : +v]))), box = (k, l) => `<label>${l}<input type="number" step="any" min="0" data-set="risk.${k}" value="${esc(r[k])}"></label>`, stat = (l, v) => `<div><span>${l}</span><b>${v}</b></div>`;
    return page('Risk Calculator', 'Works out how many shares keep a loss within your limit. It never places an order.', `<div class="cols">${card('Your trade', `<div class="fields">${box('capital', 'Capital (₹)')}${box('riskPct', 'Risk per trade %')}${box('entry', 'Entry price')}${box('stop', 'Stop-loss price')}${box('target', 'Target price')}</div>
      <p class="small muted" style="margin:14px 0 6px">Set the target from the stop distance</p><div class="row">${[1, 1.5, 2].map(x => `<button data-rr="${x}">1:${x}</button>`).join('')}</div>`)}
      ${card('Result', p.error ? `<p class="empty">${p.error}</p>` : `<div class="stats">${stat('Direction', p.side)}${stat('Quantity', whole(p.quantity))}${stat('Maximum risk', inr(p.budget))}${stat('Loss at stop', inr(p.loss))}${stat('Position value', inr(p.value))}${stat('Reward at target', inr(p.reward))}${stat('Risk/reward', '1:' + n2(p.rr))}</div>
      <p class="small muted" style="margin-top:12px">${p.quantity === 0 ? 'The risk limit or capital is too small for even one share. ' : ''}${p.capped ? 'Quantity is limited by your capital, not by your risk limit. ' : ''}Excludes brokerage, taxes and slippage. F&amp;O contracts trade in lots, so round down to a full lot.</p>`)}</div>`);
  },

  watchlist({ snap, st }) {
    const rows = st.watch.map(x => snap.bySymbol.get(x)).filter(Boolean), gone = st.watch.filter(x => !snap.bySymbol.has(x));
    return page('Watchlist', 'Saved in this browser only.', card(`${st.watch.length} ${st.watch.length === 1 ? 'stock' : 'stocks'}`, table('wl', [star$(st), C.symbol, C.name, C.sector, C.ltp, C.change, C.pct, C.relVol], rows, st.sort.wl, 'No stocks to show yet. Select the ☆ beside any stock to add it.') + (gone.length ? `<p class="small muted">No data in this dataset for: ${gone.map(g => `${esc(g)} ${star(st, g)}`).join(' ')}</p>` : '')));
  },
  news: () => page('Market News', '', card('Headlines', noNews)),

  data({ ds, snap, st }) {
    return page('Market Data', 'The screener runs on simulated candles until you import your own.', `<div class="cols">
      ${card('Current source', `<div class="stats"><div><span>Source</span><b>${esc(ds.label)}</b></div><div><span>Session</span><b>${ds.demo ? 'Simulated day' : new Date(ds.session).toISOString().slice(0, 10)}</b></div><div><span>Stocks loaded</span><b>${ds.stocks.length}</b></div><div><span>Left out (no fresh data)</span><b>${snap.missing.length}</b></div></div>
        ${ds.errors?.length ? `<p class="down" style="margin-top:12px">${ds.errors.length} rows skipped. First few:</p><ul class="small">${ds.errors.slice(0, 5).map(e => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}${ds.demo ? '' : '<button data-act="demo" style="margin-top:12px">Back to demo data</button>'}`)}
      ${card('Import a CSV', `<p>Your file is read inside this browser and is not uploaded. It is cleared when you close or reload the page.</p><pre>${CSV_HEAD.join(',')}\nINFY,1d,2026-10-01,...\nINFY,5m,2026-10-05 09:15,...</pre>
        <ul class="small muted"><li>Times are IST, and mark the start of each candle.</li><li>Use 5m for intraday scans and 1d for daily scans. A file can hold both.</li><li>EMA 200 needs 200 candles. The 52-week scan needs 240 days.</li><li>Use data you have permission to use. For teaching, check SEBI's 30-day lag rule.</li></ul>
        <div class="row"><label class="btn primary">Choose CSV file<input type="file" accept=".csv,text/csv" id="csv" style="position:absolute;opacity:0;width:1px"></label><button data-act="template">Download template</button></div>${st.error ? `<p class="down" role="alert" style="margin-top:10px">${esc(st.error)}</p>` : ''}`)}</div>`);
  },

  status() {
    const rows = [['Options analytics', 'A licensed option-chain feed'], ['Financials', 'A licensed fundamentals source'], ['Market news, VIX, FII/DII', 'A permitted news and data source'], ['Backtesting', 'Historical candles. This is the next milestone'], ['Student login, My Account, Admin Panel', 'A backend server, database and Google OAuth'], ['Learning Centre', 'Login, plus your lessons'], ['Telegram alerts', 'A backend server and bot, after the SEBI question is settled'], ['FYERS and Angel One', 'A backend server and provider approval']];
    return page('Build Status', 'These parts of the plan are not built yet, so they are not in the menu.', card('What each part needs', `<div class="scroll"><table><thead><tr><th>Part</th><th class="l">Needs</th></tr></thead><tbody>${rows.map(r => `<tr><td>${r[0]}</td><td class="l" style="white-space:normal">${r[1]}</td></tr>`).join('')}</tbody></table></div>`));
  }
};

function moversPage({ snap, st }, up) {
  const id = up ? 'mg' : 'ml', q = st.find.toLowerCase(), rows = movers(snap, up, 9999).filter(s => !q || (s.symbol + ' ' + s.name + ' ' + s.sector).toLowerCase().includes(q));
  return page(up ? 'Top Gainers' : 'Top Losers', '', card(`${rows.length} stocks`, table(id, [star$(st), C.symbol, C.name, C.sector, C.ltp, C.change, C.pct, C.volume, C.relVol], rows, st.sort[id], 'No stocks match.'), `<input type="search" data-set="find" value="${esc(st.find)}" placeholder="Search stock or sector" aria-label="Search stock or sector">`));
}
function field(f, v) {
  if (f.type === 'check') return `<label class="check"><input type="checkbox" data-cfg="${f.key}" ${v ? 'checked' : ''}>${f.label}</label>`;
  if (f.type === 'select') return `<label>${f.label}<select data-cfg="${f.key}">${opts(f.options.map(o => [o, { '1d': 'Daily', any: 'Any', none: 'Not used' }[o] ?? o]), v)}</select></label>`;
  return `<label>${f.label}<input type="number" min="0" step="${f.step}" data-cfg="${f.key}" value="${esc(v)}"></label>`;
}
