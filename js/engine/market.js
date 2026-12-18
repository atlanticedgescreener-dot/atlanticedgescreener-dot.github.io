import { MIN, DAY, dayOf, minuteOf, mean, ema, rsi, atr, vwap, aggregate } from './indicators.js';
import { INDICES } from '../data/universe.js';

export const FLAT = 0.05; // moves within +/-0.05% count as neutral
const pct = (a, b) => (a / b - 1) * 100;

export function breadth(stocks) {
  const adv = stocks.filter(s => s.pct > FLAT).length, dec = stocks.filter(s => s.pct < -FLAT).length, total = stocks.length;
  return { adv, dec, neu: total - adv - dec, total, strength: total ? adv / total * 100 : 0, avg: mean(stocks.map(s => s.pct)) ?? 0 };
}

// Everything known at time asOf. Candles that have not closed by then are never read.
export function buildSnapshot(ds, asOf) {
  const stocks = [], missing = [];
  for (const s of ds.stocks) {
    const q = ds.mode === 'daily' ? dailyQuote(s, ds.session) : intradayQuote(s, asOf);
    if (q) stocks.push({ symbol: s.symbol, name: s.name, sector: s.sector, ...q }); else missing.push(s.symbol);
  }
  const bySymbol = new Map(stocks.map(s => [s.symbol, s]));
  const groups = new Map();
  for (const s of stocks) { if (!groups.has(s.sector)) groups.set(s.sector, []); groups.get(s.sector).push(s); }
  const sectors = [...groups].map(([name, list]) => ({ name, ...breadth(list), openMove: move(list, 0), firstMove: move(list, 1) }))
    .sort((a, b) => b.avg - a.avg);
  const indices = INDICES.map(i => indexProxy(i.name, i.symbols.map(x => bySymbol.get(x)).filter(Boolean), i.symbols.length)).filter(i => i.count);
  const snap = { mode: ds.mode, asOf, stocks, bySymbol, missing, sectors, sectorMap: new Map(sectors.map(s => [s.name, s])), indices, breadth: breadth(stocks), cache: new Map() };
  snap.trend = marketTrend(snap);
  return snap;
}

// Average move from the previous close at the open (0) or at the first candle's close (1).
function move(list, at) {
  const v = list.filter(s => s.today?.length && minuteOf(s.today[0].t) === 555).map(s => pct(at ? s.today[0].c : s.today[0].o, s.prevClose));
  return v.length ? mean(v) : null;
}

function intradayQuote(s, asOf) {
  const day = dayOf(asOf), bars = s.m5.filter(b => b.t + 5 * MIN <= asOf), today = bars.filter(b => dayOf(b.t) === day);
  const daily = s.daily.filter(b => dayOf(b.t) < day), prev = daily[daily.length - 1], last = today[today.length - 1];
  if (!last || !prev || last.t + 10 * MIN < asOf) return null; // nothing today, no previous close, or stale
  const volume = today.reduce((x, b) => x + b.v, 0), cutoff = minuteOf(last.t), past = new Map();
  for (const b of bars) if (dayOf(b.t) < day && minuteOf(b.t) <= cutoff) past.set(dayOf(b.t), (past.get(dayOf(b.t)) || 0) + b.v);
  const normal = mean([...past.values()].slice(-5));
  const vw = vwap(today);
  return quote(last.c, prev, daily, volume, normal ? volume / normal : null, { bars, today, vwap: vw[vw.length - 1], open: today[0].o, time: last.t + 5 * MIN });
}

function dailyQuote(s, session) {
  const all = s.daily, last = all[all.length - 1], prev = all[all.length - 2];
  if (!last || !prev || dayOf(last.t) !== dayOf(session)) return null;
  const normal = mean(all.slice(-21, -1).map(b => b.v));
  return quote(last.c, prev, all, last.v, normal ? last.v / normal : null, { bars: [], today: [], vwap: null, open: last.o, time: last.t });
}

function quote(ltp, prev, daily, volume, relVol, rest) {
  return { ltp, prevClose: prev.c, change: ltp - prev.c, pct: pct(ltp, prev.c), gap: pct(rest.open, prev.c), pdh: prev.h, pdl: prev.l,
    volume, relVol, value: ltp * volume, daily, ...rest };
}

// Equal-weighted average of member moves, based at 10,000 at the previous close.
function indexProxy(name, members, expected) {
  const at = new Map();
  for (const s of members) for (const b of s.today) { if (!at.has(b.t)) at.set(b.t, []); at.get(b.t).push(pct(b.c, s.prevClose)); }
  const series = [...at].sort((a, b) => a[0] - b[0]).map(([, v]) => 10000 * (1 + mean(v) / 100));
  const p = mean(members.map(s => s.pct)) ?? 0;
  return { name, count: members.length, expected, pct: p, value: 10000 * (1 + p / 100), change: p * 100, series };
}

// Three votes; two in the same direction decide the label.
export function marketTrend(snap) {
  const n = snap.indices[0], b = snap.breadth, avg = n?.series.length ? mean(n.series) : null;
  const vote = (x, up, down) => x == null ? 0 : x >= up ? 1 : x <= down ? -1 : 0;
  const rules = [
    { name: 'Breadth: at least 60% of stocks on one side', value: `${b.adv} up, ${b.dec} down`, vote: b.total && b.adv / b.total >= .6 ? 1 : b.total && b.dec / b.total >= .6 ? -1 : 0 },
    { name: `${n?.name ?? 'Index'} proxy moved at least 0.25%`, value: n ? n.pct.toFixed(2) + '%' : 'No data', vote: vote(n?.pct, .25, -.25) },
    { name: `${n?.name ?? 'Index'} proxy at least 0.05% from its session average`, value: avg ? pct(n.value, avg).toFixed(2) + '%' : 'No intraday data', vote: avg ? vote(pct(n.value, avg), .05, -.05) : 0 }
  ];
  const up = rules.filter(r => r.vote > 0).length, down = rules.filter(r => r.vote < 0).length;
  return { label: up >= 2 ? 'Bullish' : down >= 2 ? 'Bearish' : 'Sideways', rules };
}

// Indicators for one stock on one timeframe: '5m', '15m' or '1d'.
export function analyse(snap, s, tf) {
  const key = s.symbol + tf;
  if (snap.cache.has(key)) return snap.cache.get(key);
  const bars = tf === '1d' ? s.daily : tf === '15m' ? aggregate(s.bars, 15, snap.asOf) : s.bars;
  const closes = bars.map(b => b.c), emas = {}, lines = {};
  for (const n of [9, 20, 21, 50, 55, 200]) { lines[n] = ema(closes, n); emas[n] = lines[n][bars.length - 1] ?? null; }
  const r = rsi(closes);
  const out = { tf, bars, last: bars[bars.length - 1], prev: bars[bars.length - 2], ema: emas, lines, rsi: r[r.length - 1] ?? null, atr: atr(bars) };
  snap.cache.set(key, out);
  return out;
}

export function periodChange(s, days) {
  if (days === 0) return s.pct;
  const done = s.daily.filter(b => dayOf(b.t) < dayOf(s.time)), base = done[done.length - days];
  return base ? pct(s.ltp, base.c) : null;
}
