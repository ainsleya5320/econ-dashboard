import React, { useEffect, useMemo, useState } from "react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, LabelList } from "recharts";
import { finite, axisTick, gridProps, tipStyle, tipLabel, C, VizCard, Kpi, Legend } from "../options/ui.jsx";
import { effect, breakEven, freed, presets } from "../../lib/multiplierModel.js";
import "../options/OptionsResearch.css";

// ============================================================================
// COMPUTE MULTIPLIERS: do efficiency gains add to chip demand or replace it?
// (AI Economy → Compute → Efficiency: add or replace?) A lab's efficiency
// gain needs fewer chips per token. Whether it needs fewer chips in total
// depends on two numbers:
//   chips = multiplier ^ (pass-through × elasticity − 1)
// Five cards:
//   the map      elasticity across, pass-through up, the break-even curve
//                between them, and every reading on file placed on the row of
//                the market it describes
//   what if      the three numbers on sliders: token price, tokens, chips,
//                lab revenue and serving margin
//   who kept it  what happened to the price users pay, the lab's revenue per
//                compute dollar and the rent chip owners earn
//   signed       the lab's filed commitments against its compute bill today
//   the tells    each reading that would look different if software were
//                replacing chips, with its rule; scored on AI → Tensions
// Data: /api/compute-multipliers (server/computeMultipliers.js); arithmetic in
// src/lib/multiplierModel.js. Colour: "adds" is orange and "replaces" blue,
// as shortage and glut are on the card above; markets are green (open-weight)
// and pink (closed lab). Every grade is also written out.
// ============================================================================

const READ = { adds: ["Adds", C[2]], replaces: ["Replaces", C[1]], mixed: ["Mixed", "var(--text-muted)"], even: ["Break-even", "var(--text-muted)"], open: ["Not graded", "var(--border-subtle)"], split: ["Split", "var(--text-muted)"] };
const ROW = { open: ["Open-weight market", C[3]], lab: ["Closed lab", C[5]] };
const left = { textAlign: "left" }, right = { textAlign: "right" }, wrap = { textAlign: "left", whiteSpace: "normal" };
const x2 = v => (finite(v) ? `${v >= 100 ? Math.round(v).toLocaleString("en-US") : v >= 10 ? v.toFixed(1) : v.toFixed(2)}×` : "—");
const pc = (v, dp = 0) => (finite(v) ? `${(v * 100).toFixed(dp)}%` : "—");
const chg = v => (finite(v) ? `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v * 100).toFixed(0)}%` : "—");
const bn = v => (!finite(v) ? "—" : v >= 1e6 ? `$${(v / 1e6).toFixed(2)}T` : `$${(v / 1e3).toFixed(1)}B`);
const short = r => (r.id === "paid-daily" ? "paid price, daily" : r.id.startsWith("list-") ? `${r.id.slice(-2)} at list` : r.id.startsWith("report-") ? "the year" : r.id === "business" ? "business" : "gateway");

function Chip({ read }) {
  const [label, color] = READ[read] || READ.open;
  return <span className="otag" style={{ display: "inline-flex", alignItems: "center", gap: 5, borderColor: color, color: "var(--text-primary)", whiteSpace: "nowrap" }}><i aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 2, background: color, display: "inline-block" }} />{label}</span>;
}

// elasticity across, pass-through up; the curve is where chips are unchanged
function BreakEvenMap({ d }) {
  const W = 760, H = 310, M = { l: 52, r: 18, t: 30, b: 40 }, XMAX = 3.5, YMAX = 1.12;
  const x = v => M.l + (Math.min(v, XMAX) / XMAX) * (W - M.l - M.r), y = v => H - M.b - (v / YMAX) * (H - M.t - M.b);
  const curve = [], area = [];
  for (let e = 1 / YMAX; e <= XMAX + 1e-9; e += 0.05) curve.push([x(e), y(1 / e)]);
  curve.push([x(XMAX), y(1 / XMAX)]);
  area.push(...curve, [x(XMAX), y(YMAX)], [x(1 / YMAX), y(YMAX)]);
  const path = pts => pts.map(([a, b], i) => `${i ? "L" : "M"}${a.toFixed(1)},${b.toFixed(1)}`).join(" ");
  const rows = ["open", "lab"].map(k => ({ k, s: d.pass[k]?.s, band: d.pass[k]?.band, pts: d.readings.filter(r => r.row === k && finite(r.passThrough)).sort((a, b) => a.elasticity - b.elasticity) })).filter(r => finite(r.s));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Elasticity against pass-through, with the break-even curve and each reading" style={{ display: "block", width: "100%", height: "auto", maxWidth: 900 }}>
      <path d={`${path(area)} Z`} fill={C[2]} opacity={0.08} />
      {[0, 0.25, 0.5, 0.75, 1].map(v => <g key={v}><line x1={M.l} x2={W - M.r} y1={y(v)} y2={y(v)} stroke="var(--border-subtle)" /><text x={M.l - 8} y={y(v) + 3.5} textAnchor="end" style={axisTick}>{Math.round(v * 100)}%</text></g>)}
      {[0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map(v => <text key={v} x={x(v)} y={H - M.b + 15} textAnchor="middle" style={axisTick}>{v === 3.5 ? "3.5+" : v}</text>)}
      <text x={(M.l + W - M.r) / 2} y={H - 6} textAnchor="middle" style={{ ...axisTick, fill: "var(--text-secondary)" }}>elasticity: % more tokens used for each 1% the price falls</text>
      <text x={12} y={(M.t + H - M.b) / 2} textAnchor="middle" transform={`rotate(-90 12 ${(M.t + H - M.b) / 2})`} style={{ ...axisTick, fill: "var(--text-secondary)" }}>pass-through to price</text>
      <path d={path(curve)} fill="none" stroke="var(--text-primary)" strokeWidth={2} />
      <text x={x(1.42)} y={y(1 / 1.42) - 8} style={{ ...axisTick, fill: "var(--text-primary)", fontWeight: 600 }}>break-even</text>
      <text x={W - M.r - 6} y={y(0.72)} textAnchor="end" style={{ ...axisTick, fill: "var(--text-secondary)", fontSize: 12 }}>a gain adds to chip demand</text>
      <text x={M.l + 8} y={y(0.06)} style={{ ...axisTick, fill: "var(--text-secondary)", fontSize: 12 }}>a gain replaces chips</text>
      {rows.map(r => (
        <g key={r.k}>
          {r.band && <rect x={M.l} width={W - M.l - M.r} y={y(Math.max(...r.band))} height={Math.abs(y(r.band[0]) - y(r.band[1]))} fill={ROW[r.k][1]} opacity={0.1}><title>{`${ROW[r.k][0]}: pass-through between ${pc(Math.min(...r.band))} and ${pc(Math.max(...r.band))} if its prices fell 30% or 75%`}</title></rect>}
          <line x1={M.l} x2={W - M.r} y1={y(r.s)} y2={y(r.s)} stroke={ROW[r.k][1]} strokeWidth={1.5} strokeDasharray={d.pass[r.k].basis === "assumed" ? "5 4" : undefined} />
          {r.pts.map((p, i) => {
            // beside the curve a label goes on the side away from it; elsewhere labels alternate above and below
            const be = 1 / r.s, near = Math.abs(p.elasticity - be) < 0.4, leftOf = p.elasticity < be;
            const up = near ? !leftOf : i % 2 === 1, cx = x(p.elasticity), cy = y(r.s), over = p.elasticity > XMAX;
            const anchor = cx > W - 90 || (near && leftOf) ? "end" : cx < M.l + 60 || (near && !leftOf) ? "start" : "middle", tx = anchor === "end" ? cx + 7 : anchor === "start" ? cx - 7 : cx;
            return (
              <g key={p.id}>
                <circle cx={cx} cy={cy} r={6} fill={p.weak ? "var(--card-bg)" : ROW[r.k][1]} stroke={p.weak ? ROW[r.k][1] : "var(--card-bg)"} strokeWidth={2}>
                  <title>{`${p.label}: elasticity ${p.elasticity.toFixed(2)}${over ? " (off the scale)" : ""}; ${p.basis}; ${p.span || ""}. Pass-through ${pc(p.passThrough)} × elasticity = ${p.product?.toFixed(2)}: ${(READ[p.reads] || READ.open)[0].toLowerCase()}.`}</title>
                </circle>
                <text x={Math.min(W - M.r - 4, Math.max(M.l + 4, tx))} y={up ? cy - 11 : cy + 19} textAnchor={anchor} style={{ ...axisTick, fill: "var(--text-primary)" }}>{short(p)} {p.elasticity.toFixed(2)}{p.weak ? " (weak fit)" : ""}</text>
              </g>
            );
          })}
        </g>
      ))}
    </svg>
  );
}

function WhatIf({ d }) {
  const base = d.model, cases = useMemo(() => presets({ e: base.e, s: base.s }), [base.e, base.s]);
  const start = { m: 10, e: Math.min(3.5, Math.max(0.2, base.e)), s: base.s };
  const [v, setV] = useState(start);
  const r = effect({ ...v, margin: base.margin }), fr = freed(r.chips, base.servingShare), be = breakEven(v.s);
  const moved = v.m !== start.m || v.e !== start.e || v.s !== start.s;
  const sliders = [
    ["m", "Multiplier", 1, 30, 0.5, `${v.m.toFixed(1)}×`, "the same work from this many times less compute"],
    ["e", "Elasticity", 0.2, 3.5, 0.05, v.e.toFixed(2), "% more tokens used per 1% the price falls"],
    ["s", "Pass-through", 0, 1, 0.05, pc(v.s), "share of the gain that reaches the token price"],
  ];
  return (
    <VizCard eyebrow="All else equal · one efficiency gain" title="What if: a multiplier, an elasticity and a pass-through"
      finding={`A ${v.m.toFixed(1)}× multiplier with ${pc(v.s)} of it passed on moves the token price ${chg(r.price - 1)}. At an elasticity of ${v.e.toFixed(2)}, tokens used go to ${x2(r.tokens)} and the chips needed to serve them to ${x2(r.chips)}: the gain ${r.reads === "adds" ? "adds to chip demand" : r.reads === "replaces" ? "replaces chips" : "leaves chip demand where it was"}. ${Number.isFinite(be) ? `At this pass-through the break-even elasticity is ${be.toFixed(2)}.` : "With nothing passed on, no elasticity can raise the chips needed."}`}
      right={<button type="button" className="ochip" onClick={() => setV(start)} disabled={!moved}>Reset</button>}
      note={`Starts from the latest quarterly elasticity at list price (${base.eSource}) and the closed lab's measured pass-through. This is arithmetic on one gain, not a forecast: demand also grows for reasons that have nothing to do with price, and research compute is outside it.`}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
        {cases.map(c => <button key={c.id} type="button" className="ochip" title={c.note} onClick={() => setV({ m: c.m, e: Math.min(3.5, c.e), s: c.s })}>{c.label}</button>)}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "10px 22px", marginBottom: 12 }}>
        {sliders.map(([k, label, min, max, step, shown, hint]) => (
          <label key={k} style={{ display: "block", minWidth: 0, fontSize: 12, color: "var(--text-primary)" }}>
            <span style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span>{label}</span><span style={{ fontFamily: "var(--font-number)" }}>{shown}</span></span>
            <input type="range" min={min} max={max} step={step} value={v[k]} onChange={ev => setV(o => ({ ...o, [k]: +ev.target.value }))} aria-label={`${label}: ${hint}`} style={{ width: "100%", margin: "4px 0 0", boxSizing: "border-box", accentColor: "var(--oc-1)" }} />
            <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{hint}</span>
          </label>
        ))}
      </div>
      <div className="okpis" style={{ marginBottom: 0 }}>
        <Kpi label="Token price" value={chg(r.price - 1)} sub={`cost to serve a token ${chg(1 / v.m - 1)}`} />
        <Kpi label="Tokens used" value={x2(r.tokens)} sub="from the price response alone" />
        <Kpi label="Chips to serve them" value={x2(r.chips)} sub={(READ[r.reads] || READ.open)[0].toLowerCase()} tone={r.reads === "adds" ? C[2] : r.reads === "replaces" ? C[1] : undefined} />
        <Kpi label="Lab revenue" value={x2(r.revenue)} sub="price × tokens" />
        {finite(r.margin) && <Kpi label="Serving gross margin" value={pc(r.margin)} sub={`from ${pc(base.margin)} today`} />}
        {finite(fr) && <Kpi label={fr >= 0 ? "Chips freed for research" : "Extra chips serving needs"} value={pc(Math.abs(fr))} sub={`of the lab's compute; serving is ${pc(base.servingShare)} of it`} />}
      </div>
    </VizCard>
  );
}

function Split({ c }) {
  const sched = c.schedule.reduce((a, r) => a + r.total, 0);
  const parts = [["Contracts with a payment schedule", sched, C[1]], ["Leases signed, not yet commenced", c.leasesNotCommenced, C[2]], ["Short-term and signed after the balance date", c.aggregate - c.leasesNotCommenced - sched, C[3]]];
  const W = 760, total = c.aggregate; let at = 0;
  return (<>
    <Legend items={parts.map(([label, , color]) => [label, color])} />
    <svg viewBox={`0 0 ${W} 54`} role="img" aria-label="What the commitments total is made of" style={{ display: "block", width: "100%", height: "auto" }}>
      {parts.map(([label, v, color], i) => { const w = (v / total) * W, x0 = at; at += w; return (
        <g key={label}><rect x={x0 + (i ? 2 : 0)} y={6} width={Math.max(2, w - (i ? 2 : 0))} height={26} rx={3} fill={color}><title>{`${label}: ${bn(v)}, ${pc(v / total)} of the total`}</title></rect>
          <text x={x0 + (i ? 2 : 0) + 4} y={48} style={{ ...axisTick, fill: "var(--text-primary)" }}>{bn(v)}{w > 120 ? ` · ${pc(v / total)}` : ""}</text></g>); })}
    </svg>
  </>);
}

export default function ComputeMultipliers() {
  const [d, setD] = useState(null), [err, setErr] = useState(null);
  useEffect(() => { let live = true; fetch("/api/compute-multipliers").then(r => r.json()).then(j => { if (!live) return; if (j.error || !j.readings) setErr(j.error || j.reason || "no readings"); else setD(j); }).catch(e => live && setErr(String(e.message || e))); return () => { live = false; }; }, []);
  if (err) return <div className="options-research"><p className="onote">Compute multipliers could not be built: {err}</p></div>;
  if (!d) return <div className="options-research"><p className="onote">Reading the elasticity, filing and rent feeds…</p></div>;
  const L = d.lab, c = L?.commitments, sv = L?.serving, labS = d.pass.lab, [verdict, vColor] = READ[d.verdict] || READ.open;
  const openPts = d.readings.filter(r => r.row === "open"), spread = openPts.length ? [Math.min(...openPts.map(r => r.elasticity)), Math.max(...openPts.map(r => r.elasticity))] : null;
  const skipped = d.arcs.filter(a => !finite(a.elasticity));

  return (
    <div className="options-research" style={{ marginBottom: 12 }}>
      <VizCard eyebrow="Compute multipliers · chips = multiplier ^ (pass-through × elasticity − 1)" title="Do efficiency gains add to chip demand or replace it?"
        finding={d.note}
        table={<table className="otable"><thead><tr><th style={left}>Reading</th><th style={left}>Market</th><th style={right}>Elasticity</th><th style={right}>Pass-through</th><th style={right}>Product</th><th style={left}>Reads</th><th style={left}>Basis</th><th style={left}>Window</th></tr></thead>
          <tbody>{d.readings.map(r => <tr key={r.id}><td style={left}>{r.label}{r.weak ? " (weak fit)" : ""}</td><td style={left}>{ROW[r.row][0]}</td><td style={right}>{r.elasticity.toFixed(2)}</td><td style={right}>{pc(r.passThrough)}</td><td style={right}>{finite(r.product) ? r.product.toFixed(2) : "—"}</td><td style={left}><Chip read={r.reads} /></td><td style={left}>{r.basis}</td><td style={left}>{r.span}</td></tr>)}</tbody></table>}>
        <div className="okpis" style={{ marginBottom: 10 }}>
          <Kpi label="Tells, graded" value={verdict} sub={`${d.counts.adds} add, ${d.counts.replaces} replace, ${d.counts.mixed} mixed of ${d.counts.graded}`} tone={vColor} />
          {spread && <Kpi label="Elasticity, open-weight market" value={`${spread[0].toFixed(2)} to ${spread[1].toFixed(2)}`} sub={`${openPts.length} readings; break-even is 1`} />}
          {finite(labS?.s) && <Kpi label="Closed lab's pass-through" value={pc(labS.s)} sub={`band ${pc(Math.min(...labS.band))} to ${pc(Math.max(...labS.band))}; rough`} title={labS.caveat} />}
          {finite(d.breakEven.lab) && <Kpi label="Elasticity the lab needs" value={d.breakEven.lab.toFixed(1)} sub="for its serving fleet to grow" />}
          {sv && <Kpi label="Compute serving customers" value={pc(sv.now.servingShare)} sub={`${sv.now.label}; the rest is research`} />}
        </div>
        <Legend items={[[`${ROW.open[0]}: pass-through taken as 100% (dashed)`, ROW.open[1]], finite(labS?.s) && [`${ROW.lab[0]}: about ${pc(labS.s)}, computed from its filing (band shaded)`, ROW.lab[1]], ["Break-even: chips unchanged", "var(--text-primary)"]].filter(Boolean)} />
        <BreakEvenMap d={d} />
        <p className="onote" style={{ marginTop: 6 }}>
          Each dot is one elasticity reading, placed on the row of the market it describes; hover for its basis. Right of the curve, a gain raises the chips needed. Hollow dots are weak fits.
          {skipped.length ? ` No reading for ${skipped.map(a => a.quarter).join(", ")}: the price moved ${skipped.map(a => chg(a.price)).join(", ")} there, and a ratio over a move that small is noise.` : ""}
          {" "}{d.notes[1]}
        </p>
        {labS?.note && <p className="onote" style={{ marginTop: 4 }}><strong style={{ color: "var(--text-primary)", fontWeight: 600 }}>How the lab's pass-through is computed.</strong> {labS.note} {labS.caveat}</p>}
      </VizCard>

      <WhatIf d={d} />

      <VizCard eyebrow={L ? `${L.name} as filed · OpenRouter · GPU contract rents` : "OpenRouter · GPU contract rents"} title="Who kept the gain"
        finding={`${d.kept.filter(k => /Users/.test(k.who)).map((k, i) => `${i ? k.who.replace(/^U/, "u") : k.who} pay ${Math.abs(k.change * 100).toFixed(0)}% ${k.change < 0 ? "less" : "more"} per token`).join(" and ")}${sv ? `. ${L.name} takes in ${sv.ratio.toFixed(1)} times as much per dollar of serving compute as a year earlier` : ""}${d.kept.some(k => /chips/.test(k.who)) ? `, and chip owners' rent is ${d.kept.filter(k => /chips/.test(k.who)).map(k => k.display).join(" and ")} on the year` : ""}. So far users and the lab have both gained, and the chip layer has not paid for it.`}
        table={L && <table className="otable"><thead><tr><th style={left}>Quarter</th><th style={right}>Revenue</th><th style={right}>Compute bill</th><th style={right}>Revenue per compute dollar</th></tr></thead><tbody>{L.quarters.map(q => <tr key={q.end}><td style={left}>{q.label}</td><td style={right}>{bn(q.revenue)}</td><td style={right}>{bn(q.compute)}</td><td style={right}>${q.perCompute.toFixed(2)}</td></tr>)}</tbody></table>}>
        <div className="ogrid ogrid-2">
          {L && <div>
            <div className="ocard-eyebrow" style={{ marginBottom: 4 }}>{L.name}: revenue per dollar of all compute, by quarter</div>
            <div className="ochart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={L.quarters} margin={{ top: 18, right: 8, left: 0, bottom: 0 }} barCategoryGap="30%">
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={false} />
                  <YAxis tick={axisTick} tickLine={false} axisLine={false} width={44} tickFormatter={v => `$${v.toFixed(2)}`} />
                  <Tooltip cursor={{ fill: "var(--bg-subtle)" }} contentStyle={tipStyle} labelStyle={tipLabel} formatter={(v, n, p) => [`$${v.toFixed(2)} (revenue ${bn(p.payload.revenue)}, compute ${bn(p.payload.compute)})`, "Revenue per compute dollar"]} />
                  <Bar dataKey="perCompute" fill={ROW.lab[1]} radius={[4, 4, 0, 0]} isAnimationActive={false}><LabelList dataKey="perCompute" position="top" formatter={v => `$${v.toFixed(2)}`} style={{ ...axisTick, fill: "var(--text-primary)" }} /></Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="onote" style={{ marginTop: 6 }}>Revenue rose {L.span.revenue}× and the compute bill {L.span.compute}× from {L.span.from} to {L.span.to}. The ratio fell in {L.latest.label} as compute arrived faster than revenue (bill {chg(L.latest.computeGrowth)}, revenue {chg(L.latest.revenueGrowth)} on the quarter). It holds pricing, customer mix and how fully the chips are used as well as efficiency.</p>
          </div>}
          <div className="otable-wrap" style={{ alignSelf: "start" }}>
            <table className="otable">
              <thead><tr><th style={left}>Who</th><th style={left}>Measure</th><th style={right}>Change</th><th style={left}>Window</th></tr></thead>
              <tbody>{d.kept.map(k => <tr key={k.who + k.measure} title={k.note}><td style={wrap}>{k.who}</td><td style={wrap}>{k.measure}</td><td style={right}>{k.display}</td><td style={wrap}>{k.span}</td></tr>)}</tbody>
            </table>
            {L?.periods?.length ? <table className="otable" style={{ marginTop: 10 }}>
              <thead><tr><th style={left}>{L.name}</th><th style={right} title="Revenue per dollar of compute serving customers (cost of revenue)">Per serving $</th><th style={right}>Gross margin</th><th style={right} title="Share of all compute that serves customers">Serving share</th></tr></thead>
              <tbody>{L.periods.map(p => <tr key={p.label}><td style={left}>{p.label}</td><td style={right}>${p.perServing.toFixed(2)}</td><td style={{ ...right, color: p.gross < 0 ? C[2] : undefined }}>{pc(p.gross)}</td><td style={right}>{pc(p.servingShare)}</td></tr>)}</tbody>
            </table> : null}
          </div>
        </div>
      </VizCard>

      {c && <VizCard eyebrow={`${L.name} · contractual obligations at ${c.asOf}`} title="What the lab has signed"
        finding={`${L.name} has contracted to pay ${bn(c.aggregate)}, substantially all for compute: ${c.years.toFixed(0)} years of its bill at the latest quarter's rate. ${bn(c.next12)} falls due in the next twelve months, ${c.next12Ratio.toFixed(2)} times what it pays now. It is signing as a buyer that expects to need more hardware, not less.`}
        table={<table className="otable"><thead><tr><th style={left}>Payments due</th><th style={right}>Purchase commitments</th><th style={right}>Leases</th><th style={right}>Total</th></tr></thead><tbody>{c.schedule.map(r => <tr key={r.year}><td style={left}>{r.year}</td><td style={right}>{bn(r.purchase)}</td><td style={right}>{bn(r.leases)}</td><td style={right}>{bn(r.total)}</td></tr>)}</tbody></table>}
        note={`${c.notes.join(" ")} Source: ${L.source.title}.`}>
        <div className="okpis" style={{ marginBottom: 10 }}>
          <Kpi label="Contracted, total" value={bn(c.aggregate)} sub={c.history.length > 1 ? `${bn(c.history[0].aggregate)} in the ${c.history[0].form}` : `at ${c.asOf}`} />
          <Kpi label="Compute bill today" value={bn(c.runRate)} sub={`a year (${c.runRateLabel})`} />
          <Kpi label="Due in twelve months" value={bn(c.next12)} sub={`${c.next12Ratio.toFixed(2)}× the bill today`} tone={c.next12Ratio >= 1.25 ? C[2] : c.next12Ratio <= 1 ? C[1] : undefined} />
          <Kpi label="Can still be ended" value={bn(c.terminable)} sub={`${pc(c.terminableShare)} of the total; termination rights or conditions`} />
          {c.unfixed && <Kpi label="No fixed amount, on top" value={`${bn(c.unfixed[0])} to ${bn(c.unfixed[1])}`} sub="the filing's own estimate" />}
        </div>
        <Split c={c} />
      </VizCard>}

      <VizCard eyebrow="What would look different if software were replacing chips" title="The tells"
        finding={`${d.counts.adds} of ${d.counts.graded} graded tells read "adds", ${d.counts.replaces} "replaces" and ${d.counts.mixed} are mixed. The elasticity rows are mixed because the readings disagree; the rows about money already committed all point the same way.`}
        right={<a className="ochip" href="?view=ai&sub=tensions" style={{ textDecoration: "none" }}>Scorecard on Tensions ↗</a>}>
        <div className="otable-wrap">
          <table className="otable">
            <thead><tr><th style={left}>Tell</th><th style={left}>Reads</th><th style={left}>Reading</th><th style={left}>Why it matters, and the rule</th></tr></thead>
            <tbody>{d.tells.map(t => <tr key={t.id}><td style={{ ...left, whiteSpace: "normal", minWidth: 170 }}>{t.label}</td><td style={left}><Chip read={t.read} /></td><td style={{ ...left, whiteSpace: "normal", minWidth: 150 }}>{t.display}</td><td style={{ ...left, whiteSpace: "normal", color: "var(--text-secondary)" }}>{t.note} <span style={{ color: "var(--text-muted)" }}>{t.rule}</span></td></tr>)}</tbody>
          </table>
        </div>
      </VizCard>

      <ul className="onote" style={{ margin: "4px 0 0", paddingLeft: 18 }}>
        {[d.notes[0], d.notes[2]].map(n => <li key={n}>{n}</li>)}
        {d.missing.length ? <li>Not available just now: {d.missing.join(", ")}.</li> : null}
        <li>Sources: {d.sources.join("; ")}. Homes of the inputs: Tokens (Jevons by lab, price trends, OpenRouter's year), Models &amp; Labs (lab economics), and Shortage or glut above.</li>
      </ul>
    </div>
  );
}
