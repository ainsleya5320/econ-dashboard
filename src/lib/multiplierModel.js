// ============================================================================
// COMPUTE MULTIPLIERS: the arithmetic (AI Economy → Compute → Efficiency:
// add or replace?). A "compute multiplier" is an efficiency gain: the same
// work from 1/m of the compute. Whether it shrinks or grows the demand for
// chips depends on two numbers, and this file is the one place they meet.
//   m   the multiplier: tokens served per unit of compute rise m times
//   s   pass-through: the share of that gain that reaches the token price.
//       s = 1 the price falls by the full 1/m (the gain goes to users);
//       s = 0 the price does not move (the lab keeps it as margin)
//   e   elasticity: token use rises e% for each 1% the price falls
// Then, with everything else held still:
//   price    = m^(−s)
//   tokens   = m^(s·e)
//   chips    = tokens ÷ m = m^(s·e − 1)      ← the whole question
//   revenue  = price × tokens = m^(s·(e − 1))
//   serving cost per token = 1/m, so a gross margin g becomes 1 − (1−g)·m^(s−1)
// Break-even: chips are unchanged when s·e = 1. Above it a multiplier adds to
// the demand for chips; below it the multiplier replaces chips.
// This covers compute that serves customers. Compute spent on research is not
// sold by the token and is outside the equation (see `freed`).
// Used by server/computeMultipliers.js and src/tabs/ai/ComputeMultipliers.jsx.
// ============================================================================
const ok = v => typeof v === 'number' && Number.isFinite(v)

// what an m-times multiplier does at elasticity e and pass-through s; `margin` is the serving gross margin before it
export function effect({ m, e, s, margin = null }) {
  if (!ok(m) || m <= 0 || !ok(e) || !ok(s)) return null
  const price = m ** -s, tokens = m ** (s * e), chips = tokens / m, revenue = price * tokens
  return {
    exponent: s * e - 1, price, tokens, chips, revenue,
    cost: chips,                                             // the serving bill moves with the chips
    margin: ok(margin) ? 1 - (1 - margin) * m ** (s - 1) : null,
    reads: Math.abs(s * e - 1) < 0.05 ? 'even' : s * e > 1 ? 'adds' : 'replaces',
  }
}

// the elasticity at which chips are unchanged, for a given pass-through
export const breakEven = s => (ok(s) && s > 0 ? 1 / s : Infinity)

// elasticity between two points: how many % volume rose per 1% the price fell. Null when the price barely moved,
// because a ratio over a move that small is noise (the default floor is 5%).
export function arcElasticity(q0, q1, p0, p1, floor = 0.05) {
  if (![q0, q1, p0, p1].every(v => ok(v) && v > 0)) return null
  if (Math.abs(p1 / p0 - 1) < floor) return null
  return Math.log(q1 / q0) / -Math.log(p1 / p0)
}

// pass-through from two ratios (after ÷ before): the price, and the cost of serving one token.
// Both must have fallen. 1 means the price fell as far as the cost did.
export function passThrough(priceRatio, costRatio) {
  if (!ok(priceRatio) || !ok(costRatio) || priceRatio <= 0 || costRatio <= 0 || costRatio >= 1) return null
  return Math.log(priceRatio) / Math.log(costRatio)
}

// Serving chips freed by a multiplier, as a share of the lab's whole compute, when serving is `servingShare` of it.
// Negative means serving needs more than before.
export const freed = (chips, servingShare) => (ok(chips) && ok(servingShare) ? servingShare * (1 - chips) : null)

// cases for the what-if; `now` is { e, s } read from the data where it exists
export function presets(now = {}) {
  const e = ok(now.e) ? now.e : 1.2, s = ok(now.s) ? now.s : 0.35
  return [
    { id: 'pitch', label: 'The lab keeps it', m: 10, e, s: 0.1, note: 'multipliers stack and stay proprietary: the price barely moves' },
    { id: 'lab', label: 'The lab as measured', m: 10, e, s, note: 'pass-through as read from the lab\'s own filing' },
    { id: 'diffuse', label: 'It diffuses', m: 10, e, s: 1, note: 'rivals and open-weight models match it: the whole gain reaches the price' },
    { id: 'jevons', label: 'Jevons holds', m: 10, e: 2.2, s: 1, note: 'full pass-through and demand that more than doubles for each halving of price' },
    { id: 'paste', label: 'Elasticity 1.2', m: 10, e: 1.2, s: 1, note: 'full pass-through at an elasticity just above break-even: ten times the efficiency buys about 1.6 times the chips' },
  ]
}
