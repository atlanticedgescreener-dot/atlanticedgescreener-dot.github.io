import { MIN, minuteOf, mean } from './indicators.js';
import { analyse } from './market.js';

const num = (key, label, def, step = 1) => ({ key, label, def, step, type: 'number' });
const pick = (key, label, def, options) => ({ key, label, def, options, type: 'select' });
const flag = (key, label, def) => ({ key, label, def, type: 'check' });
const TF = def => pick('tf', 'Timeframe', def, ['5m', '15m', '1d']);
const EMAS = [9, 20, 21, 50, 55, 200];
const COMMON = [num('minScore', 'Minimum score', 60, 5), num('stopAtr', 'Stop (x ATR)', 1.5, .1), num('t1', 'Target 1 (R)', 1, .5), num('t2', 'Target 2 (R)', 2, .5)];

const ok = v => v != null && Number.isFinite(v);
const f2 = v => ok(v) ? v.toFixed(2) : 'no data';
const avgVol = (bars, n) => bars.length > n ? mean(bars.slice(-n - 1, -1).map(b => b.v)) : null;

// sign is +1 for bullish and -1 for bearish, so one rule covers both sides.
const beyond = (sign, a, b) => ok(a) && ok(b) && (a - b) * sign > 0;
function level20(a, sign) {
  if (a.bars.length < 21) return null;
  const w = a.bars.slice(-21, -1);
  return sign > 0 ? Math.max(...w.map(b => b.h)) : Math.min(...w.map(b => b.l));
}
const cond = (name, pass, detail) => ({ name, pass: !!pass, detail });
const word = sign => sign > 0 ? 'above' : 'below';

const ema = (x, n) => cond(`Close ${word(x.sign)} EMA ${n}`, beyond(x.sign, x.a.last.c, x.a.ema[n]), `${f2(x.a.last.c)} against ${f2(x.a.ema[n])}`);
const relVol = (x, min) => cond(`Relative volume at least ${min}`, ok(x.s.relVol) && x.s.relVol >= min, f2(x.s.relVol));
const volPrev = (x, n, k = 1) => { const v = avgVol(x.a.bars, n); return cond(`Volume above ${k === 1 ? '' : k + ' x '}average of previous ${n} candles`, ok(v) && x.a.last.v > v * k, ok(v) && v ? `${(x.a.last.v / v).toFixed(2)} x` : 'no data'); };
const newLevel = x => { const l = level20(x.a, x.sign); return cond(`Close ${word(x.sign)} the previous 20-candle ${x.sign > 0 ? 'high' : 'low'}`, beyond(x.sign, x.a.last.c, l), `${f2(x.a.last.c)} against ${f2(l)}`); };

export const STRATEGIES = {
  opening: { name: 'Intraday', title: 'Opening market confirmation', intraday: true, about: 'A sector leads at the open and still leads at 9:20. The stock has moved enough, but not too far. The earliest signal is 9:25.',
    fields: [pick('tf', 'Timeframe', '5m', ['5m']), num('minMove', 'Minimum move %', 2, .25), num('maxMove', 'Maximum move %', 3, .25), num('topN', 'Leading sectors', 3), num('breadth', 'Sector breadth %', 60, 5)],
    test(x) {
      const { s, sign, c, snap } = x, rank = k => snap.sectors.filter(z => z.total >= 3 && ok(z[k])).sort((a, b) => (b[k] - a[k]) * sign).slice(0, c.topN).some(z => z.name === s.sector && z[k] * sign > 0);
      const sec = snap.sectorMap.get(s.sector), side = sec.total ? (sign > 0 ? sec.adv : sec.dec) / sec.total * 100 : 0, two = s.today.slice(0, 2), whole = two.length === 2 && minuteOf(two[0].t) === 555 && minuteOf(two[1].t) === 560;
      return [cond('First two 5-minute candles have closed', whole, whole ? 'Closed' : 'Waiting for 9:25'),
        cond(`Sector in the ${sign > 0 ? 'top' : 'bottom'} ${c.topN} at the open`, rank('openMove'), `${s.sector}, ${f2(sec.openMove)}%`),
        cond(`Sector still in the ${sign > 0 ? 'top' : 'bottom'} ${c.topN} at 9:20`, rank('firstMove'), `${s.sector}, ${f2(sec.firstMove)}%`),
        cond(`Sector breadth at least ${c.breadth}%`, side >= c.breadth, side.toFixed(0) + '%'),
        cond(`Move between ${c.minMove}% and ${c.maxMove}%`, s.pct * sign >= c.minMove && s.pct * sign <= c.maxMove, f2(s.pct) + '%'),
        cond(`First two candles both ${sign > 0 ? 'green' : 'red'}`, whole && two.every(b => (b.c - b.o) * sign > 0), whole ? two.map(b => b.c > b.o ? 'green' : b.c < b.o ? 'red' : 'flat').join(', ') : 'no data')];
    } },
  swing: { name: 'Swing', title: 'Swing trading', about: 'Price is on the right side of EMA 20, 50 and 200, with a breakout or a pullback. The daily timeframe uses completed days.',
    fields: [pick('tf', 'Timeframe', '1d', ['15m', '1d']), num('relVol', 'Relative volume', 1.2, .1), num('maxExt', 'Maximum % from EMA 20', 5, .5)],
    test(x) {
      const { a, sign, c } = x, e = a.ema[20], lvl = level20(a, sign), out = beyond(sign, a.last.c, lvl);
      const touched = ok(e) && a.bars.slice(-3).some(b => sign > 0 ? b.l <= e * 1.005 : b.h >= e * .995), back = touched && beyond(sign, a.last.c, e);
      const ext = ok(e) ? (a.last.c / e - 1) * 100 * sign : null, v = x.c.tf === '1d' ? avgVol(a.bars, 20) : null, rv = x.c.tf === '1d' ? (v ? a.last.v / v : null) : x.s.relVol;
      return [ema(x, 20), ema(x, 50), ema(x, 200), cond(`Relative volume at least ${c.relVol}`, ok(rv) && rv >= c.relVol, f2(rv)),
        cond('Breakout of 20 candles, or pullback to EMA 20', out || back, out ? 'Breakout' : back ? 'Pullback' : 'Neither'),
        cond(`Within ${c.maxExt}% of EMA 20`, ok(ext) && ext <= c.maxExt, f2(ext) + '%')];
    } },
  breakout: { name: 'Breakout', title: 'Previous day high / low breakout', intraday: true, about: 'A 5-minute close beyond the previous day high or low, with a three-day trend and volume behind it.',
    fields: [pick('tf', 'Timeframe', '5m', ['5m']), num('maxExt', 'Maximum extension %', 1.5, .25), flag('trend', 'Need three-day trend', true), flag('fresh', 'Fresh breakout only', false)],
    test(x) {
      const { s, a, sign, c } = x, lvl = sign > 0 ? s.pdh : s.pdl, name = sign > 0 ? 'PDH' : 'PDL', ext = (a.last.c / lvl - 1) * 100 * sign, d = s.daily.slice(-3).map(b => b.c);
      const list = [cond(`5-minute close ${word(sign)} ${name}`, beyond(sign, a.last.c, lvl), `${f2(a.last.c)} against ${f2(lvl)}`),
        cond(`Within ${c.maxExt}% of ${name}`, ext <= c.maxExt, f2(ext) + '%'), volPrev(x, 5)];
      if (c.trend) list.push(cond(`Three daily closes ${sign > 0 ? 'rising' : 'falling'}`, d.length === 3 && beyond(sign, d[1], d[0]) && beyond(sign, d[2], d[1]), d.map(f2).join(', ')));
      if (c.fresh) list.push(cond('Previous candle had not broken out', a.prev && !beyond(sign, a.prev.c, lvl), f2(a.prev?.c)));
      return list;
    } },
  volume: { name: 'Volume breakout', title: 'Volume breakout', about: 'A 20-candle breakout on unusually high volume.', fields: [TF('5m'), num('mult', 'Volume multiple', 2, .25)],
    test: x => [newLevel(x), volPrev(x, 20, x.c.mult)] },
  ema: { name: 'EMA', title: 'EMA trend', about: 'Fast EMA and price are both on the same side of the slower averages, on a closed candle.',
    fields: [TF('5m'), pick('fast', 'Fast EMA', 9, EMAS), pick('slow', 'Slow EMA', 21, EMAS), pick('trendEma', 'Trend EMA', 50, EMAS), flag('vol', 'Need volume above average', false)],
    test(x) {
      const { a, c, sign } = x, list = [cond(`EMA ${c.fast} ${word(sign)} EMA ${c.slow}`, beyond(sign, a.ema[c.fast], a.ema[c.slow]), `${f2(a.ema[c.fast])} against ${f2(a.ema[c.slow])}`), ema(x, c.trendEma)];
      return c.vol ? [...list, volPrev(x, 20)] : list;
    } },
  vwap: { name: 'VWAP', title: 'VWAP events', intraday: true, about: 'Price has just crossed VWAP, or touched it and turned away.',
    fields: [pick('tf', 'Timeframe', '5m', ['5m']), pick('event', 'Event', 'any', ['any', 'reclaim', 'breakout', 'rejection']), num('relVol', 'Relative volume', 1, .1)],
    test(x) {
      const e = vwapEvent(x.s, x.sign), names = { reclaim: x.sign > 0 ? 'VWAP reclaim' : 'VWAP lost again', breakout: x.sign > 0 ? 'VWAP breakout' : 'VWAP breakdown', rejection: x.sign > 0 ? 'Held VWAP as support' : 'VWAP rejection' };
      return [cond(`Close ${word(x.sign)} VWAP`, beyond(x.sign, x.s.ltp, x.s.vwap), `${f2(x.s.ltp)} against ${f2(x.s.vwap)}`),
        cond(x.c.event === 'any' ? 'VWAP event on this candle' : `Event: ${x.c.event}`, e && (x.c.event === 'any' || e === x.c.event), e ? names[e] : 'None'), relVol(x, x.c.relVol)];
    } },
  momentum: { name: 'Momentum', title: 'Momentum', about: 'A strong move where volume, sector, averages, RSI and a breakout all agree.',
    fields: [TF('5m'), num('minMove', 'Minimum move %', 1.5, .25), num('relVol', 'Relative volume', 1.5, .1), num('rsi', 'RSI (bullish)', 60)],
    test(x) {
      const { s, a, c, sign, snap } = x, sec = snap.sectorMap.get(s.sector), e = a.ema, r = sign > 0 ? c.rsi : 100 - c.rsi;
      return [cond(`Move at least ${c.minMove}%`, s.pct * sign >= c.minMove, f2(s.pct) + '%'), relVol(x, c.relVol), cond('Sector moving the same way', sec.avg * sign > 0, f2(sec.avg) + '%'),
        cond('EMA 9, 21 and 50 in order', beyond(sign, e[9], e[21]) && beyond(sign, e[21], e[50]), [9, 21, 50].map(n => f2(e[n])).join(', ')),
        cond(`RSI ${sign > 0 ? 'at least' : 'at most'} ${r}`, ok(a.rsi) && (a.rsi - r) * sign >= 0, f2(a.rsi)), brokeOut(x)];
    } },
  year: { name: '52-week', title: '52-week high / low', about: 'Price is at, or close to, its highest or lowest level of the last 250 trading days.', fields: [pick('tf', 'Timeframe', '1d', ['1d']), num('near', 'Within %', 2, .5)],
    test(x) {
      const d = (x.snap.mode === 'daily' ? x.s.daily.slice(0, -1) : x.s.daily).slice(-250), enough = d.length >= 240;
      const lvl = enough ? (x.sign > 0 ? Math.max(...d.map(b => b.h)) : Math.min(...d.map(b => b.l))) : null, gap = enough ? (1 - x.s.ltp / lvl) * 100 * x.sign : null;
      return [cond(`Within ${x.c.near}% of the 52-week ${x.sign > 0 ? 'high' : 'low'}`, ok(gap) && gap <= x.c.near, enough ? `${f2(x.s.ltp)} against ${f2(lvl)}` : 'Needs 240 days of history')];
    } },
  custom: { name: 'Custom', title: 'Custom scan', about: 'Choose your own conditions. Bearish results use the mirrored rule.',
    fields: [TF('5m'), num('minMove', 'Minimum move %', 0, .25), num('relVol', 'Relative volume', 0, .1), num('rsiMin', 'RSI from (bullish)', 0), num('rsiMax', 'RSI to (bullish)', 100), pick('side', 'Right side of EMA', 'none', ['none', ...EMAS]), flag('vwap', 'Right side of VWAP', false), flag('brk', 'Need a breakout', false)],
    test(x) {
      const { s, a, c, sign } = x, r = ok(a.rsi) ? (sign > 0 ? a.rsi : 100 - a.rsi) : null;
      const list = [cond(`Move at least ${c.minMove}%`, s.pct * sign >= c.minMove, f2(s.pct) + '%')];
      if (c.relVol > 0) list.push(relVol(x, c.relVol));
      if (c.rsiMin > 0 || c.rsiMax < 100) list.push(cond('RSI in range', ok(r) && r >= c.rsiMin && r <= c.rsiMax, f2(a.rsi)));
      if (c.side !== 'none') list.push(ema(x, c.side));
      if (c.vwap) list.push(cond(`Price ${word(sign)} VWAP`, beyond(sign, s.ltp, s.vwap), f2(s.vwap)));
      if (c.brk) list.push(brokeOut(x));
      return list;
    } }
};
for (const s of Object.values(STRATEGIES)) s.fields = [...s.fields, ...COMMON];
export const defaults = id => Object.fromEntries(STRATEGIES[id].fields.map(f => [f.key, f.def]));

function brokeOut(x) {
  const lvl = x.sign > 0 ? x.s.pdh : x.s.pdl, day = x.c.tf !== '1d' && beyond(x.sign, x.a.last.c, lvl), n = newLevel(x);
  return cond('Breakout of previous day or 20 candles', day || n.pass, day ? (x.sign > 0 ? 'Above PDH' : 'Below PDL') : n.pass ? '20 candles' : 'None');
}

// What the last closed candle did at VWAP. Each candle is compared with VWAP as it stood then.
export function vwapEvent(s, sign) {
  let pv = 0, v = 0;
  const p = s.today.map(b => { pv += (b.h + b.l + b.c) / 3 * b.v; v += b.v; const w = v ? pv / v : b.c; return { b, w, side: Math.sign(b.c - w) }; });
  const n = p.length - 1;
  if (n < 1 || p[n].side !== sign) return null;
  if (p[n - 1].side !== sign) return p.slice(0, n - 1).some(x => x.side === sign) ? 'reclaim' : 'breakout';
  return (sign > 0 ? p[n].b.l <= p[n].w : p[n].b.h >= p[n].w) ? 'rejection' : null;
}

export function score(x) {
  const { s, a, sign, snap, c } = x, sec = snap.sectorMap.get(s.sector), l = a.last, range = l.h - l.l;
  const side = sec.total ? (sign > 0 ? sec.adv : sec.dec) / sec.total : 0, fast = c.fast ?? 9, slow = c.slow ?? 21;
  const near = range ? (sign > 0 ? l.h - l.c : l.c - l.l) / range : 1;
  const parts = [
    ['Trend alignment', 20, (beyond(sign, l.c, a.ema[50]) ? 10 : 0) + (beyond(sign, a.ema[50], a.ema[200]) ? 10 : 0)],
    ['EMA confirmation', 15, beyond(sign, a.ema[fast], a.ema[slow]) ? 15 : 0],
    ['Relative volume', 15, s.relVol >= 1.5 ? 15 : s.relVol >= 1 ? 8 : 0],
    ['Sector strength', 15, (sec.avg * sign > 0 ? 8 : 0) + (side >= .6 ? 7 : 0)],
    ['Price breakout', 15, brokeOut(x).pass ? 15 : 0],
    ['VWAP confirmation', 10, beyond(sign, s.ltp, s.vwap) ? 10 : 0],
    ['Candle confirmation', 10, (l.c - l.o) * sign > 0 && near <= .4 ? 10 : 0]
  ].map(([name, max, points]) => ({ name, max, points }));
  return { parts, total: parts.reduce((t, p) => t + p.points, 0) };
}
export const grade = n => n >= 90 ? 'Very strong' : n >= 75 ? 'Strong' : n >= 60 ? 'Moderate' : 'Not qualified';

export function evaluate(id, snap, s, sign, config) {
  const strategy = STRATEGIES[id], c = { ...defaults(id), ...config };
  if (snap.mode === 'daily') { if (strategy.intraday) return { error: 'This scanner needs 5-minute candles.' }; c.tf = '1d'; }
  const a = analyse(snap, s, c.tf);
  if (!a.last) return { error: 'Not enough candles.' };
  const x = { snap, s, a, sign, c }, conditions = strategy.test(x), sc = score(x), entry = s.ltp;
  const risk = a.atr ? a.atr * c.stopAtr : null, stop = risk > 0 ? entry - sign * risk : null, plan = stop > 0;
  return { stock: s, a, sign, conditions, score: sc, entry, stop: plan ? stop : null, t1: plan ? entry + sign * risk * c.t1 : null, t2: plan ? entry + sign * risk * c.t2 : null, rr: c.t2,
    time: c.tf === '1d' ? a.last.t : a.last.t + (c.tf === '15m' ? 15 : 5) * MIN, tf: c.tf, qualified: plan && conditions.every(k => k.pass) && sc.total >= c.minScore };
}

export function scan(id, snap, config) {
  const out = [];
  for (const s of snap.stocks) for (const sign of [1, -1]) { const r = evaluate(id, snap, s, sign, config); if (r.qualified) out.push(r); }
  return out.sort((a, b) => b.score.total - a.score.total || Math.abs(b.stock.pct) - Math.abs(a.stock.pct));
}
