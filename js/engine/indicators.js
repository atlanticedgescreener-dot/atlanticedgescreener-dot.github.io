// Pure indicator maths. Every function returns null where there is not enough history.
export const MIN = 60000, DAY = 86400000;
export const dayOf = t => Math.floor(t / DAY);
export const minuteOf = t => Math.floor((t % DAY) / MIN);
export const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;

// Seeded with the simple average of the first n values.
export function ema(values, n) {
  const out = new Array(values.length).fill(null);
  if (values.length < n) return out;
  let e = mean(values.slice(0, n));
  out[n - 1] = e;
  for (let i = n; i < values.length; i++) out[i] = e = e + (values[i] - e) * 2 / (n + 1);
  return out;
}

// Wilder's RSI.
export function rsi(values, n = 14) {
  const out = new Array(values.length).fill(null);
  if (values.length <= n) return out;
  let gain = 0, loss = 0;
  const value = () => gain + loss === 0 ? 50 : 100 * gain / (gain + loss);
  for (let i = 1; i < values.length; i++) {
    const d = values[i] - values[i - 1], g = Math.max(d, 0), l = Math.max(-d, 0);
    if (i <= n) { gain += g / n; loss += l / n; }
    else { gain = (gain * (n - 1) + g) / n; loss = (loss * (n - 1) + l) / n; }
    if (i >= n) out[i] = value();
  }
  return out;
}

// Wilder's average true range; returns the latest value.
export function atr(bars, n = 14) {
  if (bars.length <= n) return null;
  let a = 0;
  for (let i = 1; i < bars.length; i++) {
    const p = bars[i - 1].c, tr = Math.max(bars[i].h - bars[i].l, Math.abs(bars[i].h - p), Math.abs(bars[i].l - p));
    a = i <= n ? a + tr / n : (a * (n - 1) + tr) / n;
  }
  return a;
}

// Cumulative VWAP that restarts each day.
export function vwap(bars) {
  let day = null, pv = 0, vol = 0;
  return bars.map(b => {
    if (dayOf(b.t) !== day) { day = dayOf(b.t); pv = vol = 0; }
    pv += (b.h + b.l + b.c) / 3 * b.v; vol += b.v;
    return vol ? pv / vol : null;
  });
}

export function merge(bars) {
  return { t: bars[0].t, o: bars[0].o, h: Math.max(...bars.map(b => b.h)), l: Math.min(...bars.map(b => b.l)),
    c: bars[bars.length - 1].c, v: bars.reduce((s, b) => s + b.v, 0) };
}

// Groups 5-minute bars into buckets counted from 9:15. Drops any bucket still open at asOf.
export function aggregate(bars, minutes, asOf = Infinity) {
  const groups = new Map();
  for (const b of bars) {
    const start = dayOf(b.t) * DAY + (555 + Math.floor((minuteOf(b.t) - 555) / minutes) * minutes) * MIN;
    if (!groups.has(start)) groups.set(start, []);
    groups.get(start).push(b);
  }
  return [...groups].filter(([t]) => t + minutes * MIN <= asOf).map(([t, g]) => ({ ...merge(g), t }));
}

export function toDaily(bars) {
  const groups = new Map();
  for (const b of bars) { const d = dayOf(b.t); if (!groups.has(d)) groups.set(d, []); groups.get(d).push(b); }
  return [...groups].map(([d, g]) => ({ ...merge(g), t: d * DAY }));
}
