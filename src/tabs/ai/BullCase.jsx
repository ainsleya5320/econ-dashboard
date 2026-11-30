import React, { useEffect, useState } from "react";
import { ResponsiveContainer, ComposedChart, Area, Line, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { finite, C, VizCard, Kpi, Legend, axisTick, gridProps, tipStyle, tipLabel } from "../options/ui.jsx";
import "../options/OptionsResearch.css";

// ============================================================================
// BULL CASE — two panels built on one fund letter's arithmetic
// (server/bullCase.js; the letter's figures are hand-kept in the Research
// Database from published summaries).
//   RevenueGlide     Models & Labs. Where two labs' combined run-rate has to
//                    be each month to reach the letter's end-2027 figure, and
//                    the market's as the letter describes it: the required
//                    monthly rate for each path, the disclosed run-rates as
//                    dots, and the rate those dots have compounded at lately.
//                    A second chart does the same for the one lab the letter
//                    models alone. Log scale, so a constant rate is a straight
//                    line.
//   IntensityLadder  Tokens, beside Ramp. Dollars of AI spend per person per
//                    year on one log scale, from the median business paying
//                    for AI up to a lab researcher, with the number of people
//                    at each rung that makes a trillion dollars.
// The grading of the letter's claims is the scorecard on the Tensions tab.
// ============================================================================

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const mon = d => (d ? `${MON[+d.slice(5, 7) - 1]} ${d.slice(2, 4)}` : "");
const monLong = d => (d ? `${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : "—");
const bn = v => (!finite(v) ? "—" : v >= 1000 ? `$${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}T` : `$${v >= 100 ? Math.round(v) : v.toFixed(1)}B`);
const rate = v => (finite(v) ? `${(v * 100).toFixed(1)}%` : "—");
const people = v => (!finite(v) ? "—" : v >= 1e9 ? `${(v / 1e9).toFixed(1)} billion` : v >= 1e6 ? `${(v / 1e6).toFixed(v >= 1e7 ? 0 : 1)} million` : v >= 1e3 ? `${Math.round(v / 1e3).toLocaleString("en-US")},000` : String(v));
const dollars = v => (!finite(v) ? "—" : v >= 1e6 ? `$${(v / 1e6).toFixed(v >= 1e7 ? 0 : 1)}M` : v >= 1e3 ? `$${Math.round(v / 1e3)}k` : `$${Math.round(v)}`);
const left = { textAlign: "left" }, right = { textAlign: "right" };
const LETTER = [C[2], C[4], C[5]];

function useBullCase() {
  const [d, setD] = useState(null), [err, setErr] = useState(null);
  useEffect(() => { let live = true; fetch("/api/bull-case").then(r => r.json()).then(j => { if (!live) return; if (j.available === false) setErr(j.reason || "the letter's figures are not in the Research Database"); else if (j.error) setErr(j.error); else setD(j); }).catch(e => live && setErr(e.message)); return () => { live = false; }; }, []);
  return [d, err];
}

function GlideChart({ g, title }) {
  const market = g.paths.find(p => p.who === "market"), letter = g.paths.filter(p => p.who === "letter");
  const by = new Map();
  const row = d => { if (!by.has(d)) by.set(d, { d }); return by.get(d); };
  for (const p of g.series) row(p.d).actual = p.v;
  if (market) market.pointsLow.forEach((p, i) => { row(p.d).band = [p.v, market.pointsHigh[i].v]; });
  letter.forEach((p, i) => p.points.forEach(q => { row(q.d)[`l${i}`] = q.v; }));
  const data = [...by.values()].sort((a, b) => a.d.localeCompare(b.d));
  const showRatio = g.paths.some(p => finite(p.ratio));
  const top = Math.max(...letter.map(p => p.value), market?.high || 0), floor = Math.min(...g.series.map(p => p.v), g.start.v);
  return (
    <div style={{ flex: "1 1 420px", minWidth: 0 }}>
      <div className="ocard-eyebrow" style={{ marginBottom: 4 }}>{title} · annualised run-rate, $ billions · log scale</div>
      <div style={{ height: 280 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 18, bottom: 0, left: -6 }}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="d" tick={axisTick} tickFormatter={mon} minTickGap={34} />
            <YAxis scale="log" domain={[Math.max(1, Math.floor(floor * 0.8)), Math.ceil(top * 1.15)]} tick={axisTick} tickFormatter={v => bn(v)} allowDataOverflow width={54} />
            <Tooltip contentStyle={tipStyle} labelStyle={tipLabel} labelFormatter={monLong} formatter={(v, name) => [Array.isArray(v) ? `${bn(v[0])} to ${bn(v[1])}` : bn(v), name]} />
            {market && <Area name={market.label} dataKey="band" stroke="none" fill="var(--text-muted)" fillOpacity={0.22} isAnimationActive={false} connectNulls />}
            {letter.map((p, i) => <Line key={p.id} name={p.label} dataKey={`l${i}`} stroke={LETTER[i % LETTER.length]} strokeWidth={2} strokeDasharray="6 4" dot={false} isAnimationActive={false} connectNulls />)}
            <Line name="Disclosed run-rate" dataKey="actual" stroke={C[1]} strokeWidth={2} dot={{ r: 3.5, fill: C[1], stroke: "var(--card-bg)", strokeWidth: 1.5 }} isAnimationActive={false} connectNulls />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <Legend items={[["Disclosed run-rate", C[1]], ...letter.map((p, i) => [p.label, LETTER[i % LETTER.length], true]), ...(market ? [[market.label, "color-mix(in srgb, var(--text-muted) 40%, transparent)"]] : [])]} />
      <div className="otable-wrap" style={{ marginTop: 6 }}>
        <table className="otable">
          <thead><tr><th style={left}>To reach, by {monLong(g.targetDate)}</th><th style={right}>Run-rate</th><th style={right} title="The constant monthly growth that joins the start to the endpoint">Needs, a month</th>{showRatio && <th style={right} title="The newest disclosed figure ÷ the path's value that month">Latest ÷ path</th>}</tr></thead>
          <tbody>
            {g.paths.map(p => <tr key={p.id}><td style={{ ...left, fontFamily: "var(--font-body)", whiteSpace: "normal" }}>{p.label}</td><td style={right}>{finite(p.value) ? bn(p.value) : `${bn(p.low)} – ${bn(p.high)}`}</td><td style={{ ...right, fontWeight: 600 }}>{finite(p.monthly) ? rate(p.monthly) : `${rate(p.monthlyLow)} – ${rate(p.monthlyHigh)}`}</td>{showRatio && <td style={{ ...right, color: "var(--text-secondary)" }}>{finite(p.ratio) ? `${p.ratio.toFixed(2)}×` : "—"}</td>}</tr>)}
            {g.trailing && <tr><td style={{ ...left, fontFamily: "var(--font-body)", color: "var(--text-secondary)", whiteSpace: "normal" }}>What the disclosed figures did, {monLong(g.trailing.from)} to {monLong(g.trailing.to)}</td><td style={{ ...right, color: "var(--text-secondary)" }}>{bn(g.trailing.fromV)} → {bn(g.trailing.toV)}</td><td style={{ ...right, fontWeight: 600 }}>{rate(g.trailing.monthly)}</td>{showRatio && <td style={right}>—</td>}</tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function RevenueGlide() {
  const [d, err] = useBullCase();
  if (err) return <div className="options-research"><p className="onote">The revenue glide path could not be built: {err}</p></div>;
  if (!d) return <div className="options-research"><p className="onote">Laying the letter's revenue path beside the disclosed run-rates…</p></div>;
  const c = d.glide.combined, s = d.glide.single, base = c.paths.find(p => p.id === "base"), buy = c.paths.find(p => p.who === "market"), heavy = s?.paths.find(p => p.id === "heavy"), mkt = s?.paths.find(p => p.who === "market");
  const where = (t, lo, hi) => (!finite(t) ? "" : t >= hi ? "at or above" : t <= lo ? "at or below" : "between");
  const finding = `To go from ${bn(c.start.v)} in ${monLong(c.start.d)} to ${bn(base.value)} by ${monLong(c.targetDate)}, ${c.labs.join(" and ")} together have to grow ${rate(base.monthly)} a month for ${c.months} months running; what the letter says the buy-side expects needs ${rate(buy.monthlyLow)} to ${rate(buy.monthlyHigh)}.`
    + (c.trailing ? ` The disclosed figures compounded at ${rate(c.trailing.monthly)} a month from ${monLong(c.trailing.from)} to ${monLong(c.trailing.to)}: ${where(c.trailing.monthly, buy.monthlyHigh, base.monthly)} the two.` : "")
    + (s?.trailing && heavy ? ` ${s.labs[0]} alone grew ${rate(s.trailing.monthly)} a month from ${monLong(s.trailing.from)} to ${monLong(s.trailing.to)}; the letter's slowest path for it needs ${rate(heavy.monthly)}, the market's ${rate(mkt.monthlyLow)} to ${rate(mkt.monthlyHigh)}.` : "");
  return (
    <div className="options-research" style={{ marginBottom: 12 }}>
      <VizCard eyebrow={`A bull case, restated as a monthly growth rate · ${d.letter.title}, pp. ${c.pages}`} title="What the labs' revenue has to do each month" finding={finding} style={{ marginBottom: 12 }}>
        <div className="okpis" style={{ marginBottom: 10 }}>
          <Kpi label="The letter's path needs" value={`${rate(base.monthly)} a month`} sub={`${bn(c.start.v)} → ${bn(base.value)} in ${c.months} months`} tone={C[2]} />
          <Kpi label="The buy-side's needs" value={`${rate(buy.monthlyLow)} – ${rate(buy.monthlyHigh)}`} sub={`${bn(buy.low)} to ${bn(buy.high)}, as the letter describes it`} />
          {c.trailing && <Kpi label="Disclosed pace lately" value={`${rate(c.trailing.monthly)} a month`} sub={`${monLong(c.trailing.from)} to ${monLong(c.trailing.to)}, both labs`} tone={C[1]} />}
          {s?.trailing && <Kpi label={`${s.labs[0]} alone, lately`} value={`${rate(s.trailing.monthly)} a month`} sub={`${bn(s.trailing.fromV)} → ${bn(s.trailing.toV)}, ${monLong(s.trailing.from)} to ${monLong(s.trailing.to)}`} tone={C[1]} />}
          {finite(c.disclosedAtStart) && <Kpi label="Start: letter vs disclosed" value={`${bn(c.start.v)} vs ${bn(c.disclosedAtStart)}`} sub={`the letter's estimate against the sum of what each lab disclosed for ${monLong(c.start.d)}`} />}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 18 }}>
          <GlideChart g={c} title={c.labs.join(" + ")} />
          {s && <GlideChart g={s} title={`${s.labs[0]} alone, by how hard safety rules slow it (p. ${s.pages})`} />}
        </div>
        <ul className="onote" style={{ margin: "10px 0 0", paddingLeft: 18, lineHeight: 1.55 }}>
          {d.notes.slice(0, 3).map((n, i) => <li key={i}>{n}</li>)}
          {s?.recognised?.length > 0 && <li>{s.labs[0]}'s recognised revenue, the audited counterpart to a run-rate: {s.recognised.map(r => `${r.q.replace("-", " ")} $${r.usd.toFixed(1)}B`).join(", ")}. The latest quarter × 4 is {bn(s.recognised.at(-1).usd * 4)}, against a stated run-rate of {bn(s.start.v)} a month later.</li>}
          <li>{d.letter.basis} Sources: {d.letter.sources.map((x, i) => <React.Fragment key={x.url}>{i ? "; " : ""}<a href={x.url} target="_blank" rel="noreferrer" style={{ color: "inherit" }}>{x.name}</a></React.Fragment>)}. Disclosed run-rates: the AI dollar ledger above.</li>
        </ul>
      </VizCard>
    </div>
  );
}

// a log strip from $100 to $100M a person a year; the lower labels turn each level into people needed for the target
function Strip({ rungs, target }) {
  const W = 760, H = 96, m = { l: 14, r: 14 }, lo = 2, hi = 8;
  const x = v => m.l + ((Math.log10(v) - lo) / (hi - lo)) * (W - m.l - m.r);
  const text = { fontSize: 10, fill: "var(--text-muted)", fontFamily: "var(--font-number)" };
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="AI spend per person per year, by rung, on a log scale" style={{ display: "block" }}>
      <text x={m.l} y={11} style={text}>AI spend per person, a year</text>
      <text x={m.l} y={H - 2} style={text}>people at that level it takes to reach {target >= 1e12 ? `$${target / 1e12} trillion` : dollars(target)}</text>
      <line x1={m.l} x2={W - m.r} y1={48} y2={48} stroke="var(--text-muted)" />
      {[2, 3, 4, 5, 6, 7, 8].map(e => <g key={e}><line x1={x(10 ** e)} x2={x(10 ** e)} y1={43} y2={53} stroke="var(--text-muted)" /><text x={x(10 ** e)} y={28} textAnchor="middle" style={text}>{dollars(10 ** e)}</text><text x={x(10 ** e)} y={72} textAnchor="middle" style={text}>{people(target / 10 ** e)}</text></g>)}
      {rungs.map((r, i) => { const c = r.source === "Ramp" ? C[1] : C[2]; return <g key={r.label}>
        {r.high > r.low && <line x1={x(r.low)} x2={x(r.high)} y1={48} y2={48} stroke={c} strokeWidth="6" strokeLinecap="round" opacity="0.45" />}
        <circle cx={x(r.mid)} cy={48} r="9" fill={c} stroke="var(--card-bg)" strokeWidth="2" />
        <text x={x(r.mid)} y={51.5} textAnchor="middle" style={{ fontSize: 10, fontWeight: 600, fill: "#fff", fontFamily: "var(--font-number)" }}>{i + 1}</text>
      </g>; })}
    </svg>
  );
}

export function IntensityLadder() {
  const [d, err] = useBullCase();
  if (err) return <div className="options-research"><p className="onote">The intensity ladder could not be built: {err}</p></div>;
  if (!d) return <div className="options-research"><p className="onote">Lining up AI spend per person, from a typical business to a lab researcher…</p></div>;
  const I = d.intensity, rungs = I.rungs, ramp = rungs.filter(r => r.source === "Ramp"), top = ramp.at(-1), median = ramp[0], route = rungs.at(-1), measured = rungs.find(r => /measured/i.test(r.label));
  const finding = `${median ? `The median business that pays for AI spends about ${dollars(median.mid)} a person a year, and a top-1% business ${dollars(top.mid)}. ` : ""}The letter's heaviest route to a trillion dollars is ${people(route.people.low)} people at ${dollars(route.mid)} each${top ? `, ${Math.round(route.mid / top.mid)} times what a top-1% business spends per head` : ""}.${measured ? ` At the level labs were measured at in late August the same total takes ${people(measured.people.low)} to ${people(measured.people.high)} people.` : ""} The upper rungs are a lab's own use valued at list price, which nobody paid.`;
  return (
    <div className="options-research" style={{ marginBottom: 12 }}>
      <VizCard eyebrow={`How many people, spending how much · ${d.letter.title}, pp. ${I.pages} · Ramp AI Index${I.rampAsOf ? `, ${I.rampAsOf}` : ""}`} title="The intensity ladder: what a trillion dollars of AI revenue means per person" finding={finding} style={{ marginBottom: 12 }}>
        <Legend items={[["Measured on paying businesses (Ramp)", C[1]], ["The letter's figures", C[2]]]} />
        <Strip rungs={rungs} target={I.target} />
        <div className="otable-wrap" style={{ marginTop: 6 }}>
          <table className="otable">
            <thead><tr><th style={left}>#</th><th style={left}>Rung</th><th style={right}>A person, a year</th><th style={right}>People for {I.target >= 1e12 ? `$${I.target / 1e12}T` : dollars(I.target)}</th><th style={left}>What the figure is</th></tr></thead>
            <tbody>
              {rungs.map((r, i) => <tr key={r.label}><td style={left}>{i + 1}</td><td style={{ ...left, fontFamily: "var(--font-body)" }}>{r.label}</td><td style={{ ...right, fontWeight: 600 }}>{r.high > r.low ? `${dollars(r.low)} – ${dollars(r.high)}` : dollars(r.mid)}</td><td style={right}>{r.people.high > r.people.low ? `${people(r.people.low)} – ${people(r.people.high)}` : people(r.people.low)}</td><td style={{ ...left, fontFamily: "var(--font-body)", color: "var(--text-secondary)", whiteSpace: "normal", minWidth: 240 }}>{r.note}</td></tr>)}
            </tbody>
          </table>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 18, marginTop: 10 }}>
          <div style={{ flex: "1 1 320px", minWidth: 0 }}>
            <div className="ocard-eyebrow" style={{ marginBottom: 4 }}>The letter's two routes</div>
            <table className="otable"><tbody>{I.routes.map(r => <tr key={r.label}><td style={{ ...left, fontFamily: "var(--font-body)" }}>{r.label}</td><td style={{ ...right, fontWeight: 600 }}>{bn(r.usd / 1e9)}</td><td style={{ ...left, fontFamily: "var(--font-body)", color: "var(--text-secondary)" }}>{r.how}</td></tr>)}</tbody></table>
          </div>
          <div style={{ flex: "1 1 360px", minWidth: 0 }}>
            <div className="ocard-eyebrow" style={{ marginBottom: 4 }}>AI spend as a share of what an organisation spends</div>
            <table className="otable"><tbody>{I.opex.map(r => <tr key={r.label}><td style={{ ...left, fontFamily: "var(--font-body)" }}>{r.label}</td><td style={{ ...right, fontWeight: 600 }}>{r.bound === "below" ? "under " : r.bound === "above" ? "over " : ""}{(r.share * 100).toFixed(r.share < 0.01 ? 1 : 0)}%</td><td style={{ ...left, fontFamily: "var(--font-body)", color: "var(--text-secondary)" }}>{r.source === "Ramp" ? "Ramp" : "the letter, share of operating expense"}</td></tr>)}</tbody></table>
          </div>
        </div>
        <ul className="onote" style={{ margin: "10px 0 0", paddingLeft: 18, lineHeight: 1.55 }}>
          <li>The two routes can count the same people twice, and the wage route's 3% is of all white-collar pay everywhere, not of the firms that buy AI today.</li>
          <li>{d.notes[3]}</li>
          <li>{d.letter.basis}</li>
        </ul>
      </VizCard>
    </div>
  );
}
