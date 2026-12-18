import { MIN, DAY, dayOf, minuteOf, toDaily } from '../engine/indicators.js';
import { UNIVERSE } from './universe.js';

// ---------- Demo: simulated candles, repeatable, starting from made-up prices ----------
function random(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const tick = v => Math.round(v * 20) / 20;

export function demoDataset(seed = 22) {
  const rnd = random(seed), normal = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const days = []; // weekdays ending on an arbitrary Wednesday
  for (let d = dayOf(Date.UTC(2020, 0, 1)); days.length < 260; d--) if (![0, 6].includes(new Date(d * DAY).getUTCDay())) days.unshift(d);
  const lean = Object.fromEntries([...new Set(UNIVERSE.map(u => u.sector))].map(s => [s, normal() * .9]));
  const stocks = UNIVERSE.map(u => {
    let price = 100 + rnd() * 900;
    const trend = lean[u.sector] * .0006 + normal() * .0012, base = 4000 + rnd() * 40000, daily = [], m5 = [];
    days.forEach((d, i) => {
      const last = i === days.length - 1;
      if (i < days.length - 10) {
        const o = price * (1 + normal() * .004), c = o * (1 + trend + normal() * .013), w = () => Math.abs(normal()) * .005;
        daily.push({ t: d * DAY, o: tick(o), h: tick(Math.max(o, c) * (1 + w())), l: tick(Math.min(o, c) * (1 - w())), c: tick(c), v: Math.round(base * 75 * (.6 + rnd() * .9)) });
        price = c; return;
      }
      const aim = last ? lean[u.sector] * .011 + normal() * .009 + .002 : trend * 2 + normal() * .011, busy = last ? .7 + Math.abs(aim) * 55 + rnd() * .4 : .7 + rnd() * .6;
      price *= 1 + aim * .35;
      for (let k = 0; k < 75; k++) {
        const o = price, c = o * (1 + aim * .65 * (k < 15 ? 3 : .5) / 75 + normal() * .0013), w = () => Math.abs(normal()) * .0007;
        const shape = 1 + 1.6 * Math.exp(-k / 6) + .9 * Math.exp(-(74 - k) / 8), spike = rnd() < .03 ? 2.5 : 1;
        m5.push({ t: d * DAY + (555 + k * 5) * MIN, o: tick(o), h: tick(Math.max(o, c) * (1 + w())), l: tick(Math.min(o, c) * (1 - w())), c: tick(c), v: Math.round(base * shape * busy * spike * (.6 + rnd() * .8)) });
        price = c;
      }
    });
    return { ...u, m5, daily: [...daily, ...toDaily(m5)] };
  });
  return { label: 'DEMO MODE', mode: 'intraday', demo: true, session: days[days.length - 1] * DAY, stocks };
}

// ---------- CSV: symbol,timeframe,time,open,high,low,close,volume ----------
export const CSV_HEAD = ['symbol', 'timeframe', 'time', 'open', 'high', 'low', 'close', 'volume'];
export function csvDataset(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim()), split = l => l.split(',').map(x => x.trim().replace(/^"|"$/g, ''));
  const head = split(lines.shift() || '').map(h => h.toLowerCase()), lost = CSV_HEAD.filter(h => !head.includes(h));
  if (lost.length) throw new Error(`The first row is missing these headings: ${lost.join(', ')}.`);
  const known = new Map(UNIVERSE.map(u => [u.symbol, u])), map = new Map(), errors = []; let rows = 0;
  lines.forEach((line, i) => {
    const cells = split(line), r = Object.fromEntries(head.map((h, k) => [h, cells[k] ?? ''])), symbol = r.symbol.toUpperCase();
    const m = /^(\d{4})-(\d\d)-(\d\d)(?:[ T](\d\d):(\d\d)(?::\d\d)?)?$/.exec(r.time), [o, h, l, c, v] = ['open', 'high', 'low', 'close', 'volume'].map(k => r[k] === '' ? NaN : Number(r[k]));
    const bad = why => errors.push(`Row ${i + 2}: ${why}`);
    if (!/^[A-Z0-9&_-]{1,20}$/.test(symbol)) return bad('symbol not recognised');
    if (!['5m', '1d'].includes(r.timeframe)) return bad('timeframe must be 5m or 1d');
    if (!m || (r.timeframe === '5m' && !m[4])) return bad('time must look like 2026-10-05 09:15 (IST)');
    const day = Date.UTC(+m[1], m[2] - 1, +m[3]);
    if (new Date(day).getUTCDate() !== +m[3]) return bad('date does not exist');
    if (![o, h, l, c, v].every(Number.isFinite) || l <= 0 || v < 0 || h < Math.max(o, c, l) || l > Math.min(o, c)) return bad('prices or volume are not valid');
    const t = r.timeframe === '1d' ? day : day + (+m[4] * 60 + +m[5]) * MIN, mins = minuteOf(t);
    if (r.timeframe === '5m' && (mins < 555 || mins > 925 || mins % 5)) return bad('5m candles must start between 09:15 and 15:25, on a 5-minute mark');
    if (!map.has(symbol)) map.set(symbol, { m5: new Map(), daily: new Map() });
    map.get(symbol)[r.timeframe === '5m' ? 'm5' : 'daily'].set(t, { t, o, h, l, c, v }); rows++;
  });
  if (!rows) throw new Error('No valid rows. ' + (errors[0] || ''));
  const sort = m => [...m.values()].sort((a, b) => a.t - b.t);
  const stocks = [...map].map(([symbol, d]) => {
    const m5 = sort(d.m5), daily = new Map(toDaily(m5).map(b => [b.t, b])); // supplied daily candles win over built ones
    for (const b of d.daily.values()) daily.set(b.t, b);
    return { symbol, name: known.get(symbol)?.name ?? symbol, sector: known.get(symbol)?.sector ?? 'Unclassified', m5, daily: sort(daily) };
  });
  const mode = stocks.some(s => s.m5.length) ? 'intraday' : 'daily', last = Math.max(...stocks.map(s => { const a = mode === 'intraday' ? s.m5 : s.daily; return a.length ? a[a.length - 1].t : 0; }));
  return { label: 'IMPORTED DATA', mode, demo: false, session: dayOf(last) * DAY, stocks, errors, rows };
}
