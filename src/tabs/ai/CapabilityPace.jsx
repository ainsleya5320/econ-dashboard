import React, { useEffect, useState } from "react";
import { ResponsiveContainer, ComposedChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { finite, C, VizCard, Kpi, Legend, axisTick, gridProps, tipStyle, tipLabel } from "../options/ui.jsx";
import "../options/OptionsResearch.css";

// ============================================================================
// CAPABILITY PACE — AI Economy → Models & Labs (server/capabilityPace.js): how
// fast the released frontier is moving, in "2024s per year", the unit a
// bull-case letter forecasts in.
//   gauge   one scale of pace: a bar for each calendar year, the year to date
//           and the trailing twelve months, against three bands from the
//           letter — its forecast for next year, its claim for the pace
//           already reached, and what it says the market is pricing
//   steps   the frontier itself (Epoch's capability index, best released model
//           by date), with dashed lines to where it would have to end next
//           year at the letter's paces
//   table   the pace by period, both ways of measuring it, and the leaders
// ============================================================================

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = d => (d ? `${MON[+d.slice(5, 7) - 1]} ${+d.slice(8, 10)}, ${d.slice(0, 4)}` : "—");
const x2 = v => (finite(v) ? `${v.toFixed(2)}×` : "—");
const T = d => Date.parse(`${d}T00:00:00Z`);
const left = { textAlign: "left" }, right = { textAlign: "right" };
const BAND = (c, a) => `color-mix(in srgb, ${c} ${a}%, transparent)`;

function Gauge({ rows, letter }) {
  const W = 620, rowH = 30, m = { l: 132, r: 34, t: 44, b: 22 }, H = m.t + rows.length * rowH + m.b, f = letter?.forecast2027, top = Math.max(3.5, (f?.p80 || 0) + 0.3, ...rows.map(r => r.pace + 0.4));
  const x = v => m.l + (Math.min(v, top) / top) * (W - m.l - m.r), text = { fontSize: 10.5, fill: "var(--text-muted)", fontFamily: "var(--font-number)" };
  const band = (lo, hi, color, a, label, dy) => finite(lo) && finite(hi) && <g><rect x={x(lo)} width={x(hi) - x(lo)} y={m.t - 4} height={H - m.t - m.b + 4} fill={BAND(color, a)} /><text x={(x(lo) + x(hi)) / 2} y={dy} textAnchor="middle" style={{ ...text, fill: "var(--text-secondary)" }}>{label}</text></g>;
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Pace of capability progress by period, in multiples of 2024" style={{ display: "block" }}>
      {band(letter?.marketImplied?.low, letter?.marketImplied?.high, "var(--text-muted)", 30, "priced in, per the letter", 12)}
      {band(letter?.alreadyFaster?.overall?.[0], letter?.alreadyFaster?.overall?.[1], "var(--oc-4)", 26, "the letter: already", 26)}
      {band(f?.p20, f?.p80, "var(--oc-2)", 16, `the letter's forecast for next year (median ${f?.median})`, 12)}
      {finite(f?.median) && <line x1={x(f.median)} x2={x(f.median)} y1={m.t - 4} y2={H - m.b} stroke="var(--oc-2)" strokeWidth="2" strokeDasharray="5 4" />}
      {[0, 1, 2, 3, 4, 5, 6].filter(v => v <= top).map(v => <g key={v}><line x1={x(v)} x2={x(v)} y1={m.t - 4} y2={H - m.b} stroke="var(--border-subtle)" /><text x={x(v)} y={H - 6} textAnchor="middle" style={text}>{v}×</text></g>)}
      <line x1={x(1)} x2={x(1)} y1={m.t - 4} y2={H - m.b} stroke="var(--text-muted)" />
      {rows.map((r, i) => { const y = m.t + i * rowH + 4; return <g key={r.label}>
        <text x={m.l - 8} y={y + 15} textAnchor="end" style={{ fontSize: 11.5, fill: "var(--text-primary)", fontFamily: "var(--font-body)", fontWeight: r.strong ? 600 : 400 }}>{r.label}</text>
        <rect x={x(0) + 1} y={y} width={Math.max(2, x(r.pace) - x(0) - 1)} height="20" rx="3" fill="var(--oc-1)" opacity={r.strong ? 1 : 0.6} />
        <text x={x(r.pace) + 6} y={y + 15} style={{ ...text, fill: "var(--text-primary)", fontWeight: 600 }}>{x2(r.pace)}</text>
      </g>; })}
    </svg>
  );
}

export default function CapabilityPace() {
  const [d, setD] = useState(null), [err, setErr] = useState(null);
  useEffect(() => { let live = true; fetch("/api/capability-pace").then(r => r.json()).then(j => { if (!live) return; if (j.error && !j.steps) setErr(j.error); else setD(j); }).catch(e => live && setErr(e.message)); return () => { live = false; }; }, []);
  if (err) return <div className="options-research"><p className="onote">The capability pace could not be read: {err}</p></div>;
  if (!d) return <div className="options-research"><p className="onote">Reading Epoch's capability index…</p></div>;
  const L = d.letter, f = L?.forecast2027, t12 = d.trailing, u = d.unit, lead = d.leader, med = d.needs.find(n => n.label === "median");
  const rows = [...d.years.map(y => ({ label: String(y.year), pace: y.pace })), d.ytd && { label: `${d.ytd.year} to date, annualised`, pace: d.ytd.pace }, t12 && { label: "Last twelve months", pace: t12.pace, strong: true }].filter(Boolean);
  const from = "2023-01-01", end = `${d.needs[0]?.year || +d.asOf.slice(0, 4) + 1}-12-31`, now = T(d.asOf);
  const data = [...d.steps.filter(s => s.d >= from).map(s => ({ t: T(s.d), eci: s.eci, model: s.model })), { t: now, eci: lead.eci, model: lead.model, ...Object.fromEntries(d.needs.map((n, i) => [`n${i}`, lead.eci])) }, { t: T(end), ...Object.fromEntries(d.needs.map((n, i) => [`n${i}`, n.level])) }];
  const yTop = Math.ceil(((med?.level || lead.eci) + 8) / 10) * 10, tone = [C[4], C[2], C[5]];
  const finding = `The best released model gained ${t12?.gain} points on Epoch's capability index in the last twelve months, ${x2(t12?.pace)} its gain in ${u.year} (${x2(t12?.fit)} on the fitted measure); ${d.years.filter(y => y.year !== u.year).map(y => `${y.year} ran at ${x2(y.pace)}`).join(", ")}.`
    + (L ? ` The letter says overall progress is already ${L.alreadyFaster?.overall?.join(" to ")} times faster and forecasts ${f?.median}× for next year, on one lab's internal models.${med ? ` For released models to match that, the frontier would have to end ${med.year} near ${Math.round(med.level)}, from ${Math.round(lead.eci)} today: ${med.gain} points in a year against ${t12?.gain} in the last one.` : ""}` : "");
  return (
    <div className="options-research" style={{ marginBottom: 12 }}>
      <VizCard eyebrow={`Epoch Capabilities Index · best released model by date · to ${day(d.asOf)}${L ? ` · the letter's figures, pp. ${L.pages}` : ""}`} title={`How fast is the frontier moving, in "${u.year}s per year"?`} finding={finding} style={{ marginBottom: 12 }}>
        <div className="okpis" style={{ marginBottom: 10 }}>
          <Kpi label="Last twelve months" value={x2(t12?.pace)} sub={`${t12?.gain} points against ${u.gain} in ${u.year}; fitted ${x2(t12?.fit)}`} tone={C[1]} />
          {f && <Kpi label="The letter, next year" value={`${f.median}×`} sub={`20th to 80th percentile ${f.p20} to ${f.p80}; ${f.scope}`} tone={C[2]} />}
          {L?.marketImplied && <Kpi label="Priced in, per the letter" value={`${L.marketImplied.low} – ${L.marketImplied.high}×`} sub="its own curve applied to buy-side revenue, not a survey" />}
          <Kpi label="Frontier today" value={lead.eci.toFixed(1)} sub={`${lead.model}, ${lead.org}, ${day(lead.d)}`} />
          {med && <Kpi label={`Needed by the end of ${med.year}`} value={Math.round(med.level)} sub={`at the letter's median pace: +${med.gain} points in a year`} tone={C[2]} />}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 18 }}>
          <div style={{ flex: "1 1 440px", minWidth: 0 }}>
            <div className="ocard-eyebrow" style={{ marginBottom: 4 }}>Pace by period · 1× is a year like {u.year}</div>
            <Gauge rows={rows} letter={L} />
            <div className="otable-wrap" style={{ marginTop: 6 }}>
              <table className="otable">
                <thead><tr><th style={left}>Lab's best released model</th><th style={left}>Model</th><th style={right}>Index</th><th style={right}>Released</th></tr></thead>
                <tbody>{d.orgs.map(o => <tr key={o.org}><td style={{ ...left, fontFamily: "var(--font-body)" }}>{o.org}</td><td style={{ ...left, fontFamily: "var(--font-body)", color: "var(--text-secondary)" }}>{o.model}</td><td style={{ ...right, fontWeight: 600 }}>{o.eci.toFixed(1)}</td><td style={{ ...right, color: "var(--text-secondary)" }}>{day(o.d)}</td></tr>)}</tbody>
              </table>
            </div>
          </div>
          <div style={{ flex: "1.1 1 460px", minWidth: 0 }}>
            <div className="ocard-eyebrow" style={{ marginBottom: 4 }}>The released frontier, and where the letter's paces would take it</div>
            <div style={{ height: 300 }}>
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -12 }}>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="t" type="number" scale="time" domain={[T(from), T(end)]} tick={axisTick} tickFormatter={t => new Date(t).getUTCFullYear()} ticks={[2023, 2024, 2025, 2026, 2027, 2028].map(y => Date.UTC(y, 0, 1)).filter(t => t >= T(from) && t <= T(end))} />
                  <YAxis tick={axisTick} domain={[Math.floor(frontierFloor(d.steps, from) / 10) * 10, yTop]} allowDataOverflow />
                  <Tooltip contentStyle={tipStyle} labelStyle={tipLabel} labelFormatter={t => day(new Date(t).toISOString().slice(0, 10))} formatter={(v, name, p) => [name === "Released frontier" && p?.payload?.model ? `${v} (${p.payload.model})` : v, name]} />
                  {d.needs.map((n, i) => <Line key={n.label} name={`The letter's ${n.label} (${n.units}×)`} dataKey={`n${i}`} stroke={tone[i % 3]} strokeWidth={1.75} strokeDasharray="6 4" dot={false} isAnimationActive={false} connectNulls />)}
                  <Line name="Released frontier" type="stepAfter" dataKey="eci" stroke={C[1]} strokeWidth={2} dot={{ r: 2.5, fill: C[1] }} isAnimationActive={false} connectNulls />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <Legend items={[["Released frontier", C[1]], ...d.needs.map((n, i) => [`The letter's ${n.label}, ${n.units}× → ${Math.round(n.level)}`, tone[i % 3], true])]} />
          </div>
        </div>
        <ul className="onote" style={{ margin: "10px 0 0", paddingLeft: 18, lineHeight: 1.55 }}>
          {d.notes.map((n, i) => <li key={i}>{n}</li>)}
          {L?.metr && <li>The letter's outside evidence: {L.metr.note} ({L.metr.ratio}×, range {L.metr.ci.join(" to ")}). {L.marketImplied?.note}</li>}
          <li>Source: {d.source}; {d.models} models, read {new Date(d.fetched).toLocaleDateString("en-US", { month: "short", day: "numeric" })}{d.stale ? "; Epoch could not be reached, showing the last file read" : ""}. {L?.basis}</li>
        </ul>
      </VizCard>
    </div>
  );
}

function frontierFloor(steps, from) { const before = steps.filter(s => s.d < from).at(-1); return before ? before.eci : steps[0].eci; }
