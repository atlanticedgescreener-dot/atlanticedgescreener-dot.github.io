// Position size from a fixed share of capital. The stop must sit on the losing side of entry.
export function riskPlan({ capital, riskPct, entry, stop, target }) {
  if (![capital, riskPct, entry, stop, target].every(v => Number.isFinite(v) && v > 0)) return { error: 'Enter a number above zero in every box.' };
  if (riskPct > 100) return { error: 'Risk cannot be more than 100% of capital.' };
  if (entry === stop) return { error: 'Entry and stop-loss cannot be the same.' };
  const long = entry > stop;
  if (long ? target <= entry : target >= entry) return { error: `For a ${long ? 'long' : 'short'} trade the target must be ${long ? 'above' : 'below'} the entry.` };
  const perShare = Math.abs(entry - stop), budget = capital * riskPct / 100;
  const byRisk = Math.floor(budget / perShare + 1e-9), byCapital = Math.floor(capital / entry + 1e-9), quantity = Math.min(byRisk, byCapital);
  return { side: long ? 'Long' : 'Short', budget, quantity, capped: byCapital < byRisk, value: quantity * entry, loss: quantity * perShare,
    reward: quantity * Math.abs(target - entry), rr: Math.abs(target - entry) / perShare };
}
