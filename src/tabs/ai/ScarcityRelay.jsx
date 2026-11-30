import React, { useEffect, useState } from "react";
import { finite, VizCard, Kpi } from "../options/ui.jsx";
import "../options/OptionsResearch.css";

// ============================================================================
// SCARCITY RELAY — AI Economy → Compute → Shortage or glut
// (server/scarcityRelay.js): which input is the bottleneck now.
//   cards   one per input, in the order a bull-case letter says the
//           bottleneck moved (with its year), then the inputs it expects
//           next. Each carries a one-word read from the gap between spot and
//           contract, the readings this dashboard already makes around it,
//           and what the letter says can erode the margin.
//   table   every spot-versus-contract gap on file, with the date of the
//           contract it is measured against
// ============================================================================

const pct = v => (finite(v) ? `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v * 100).toFixed(0)}%` : "—");
const usd = v => (finite(v) ? `$${v >= 100 ? v.toFixed(0) : v.toFixed(2)}` : "—");
const left = { textAlign: "left" }, right = { textAlign: "right" };
const TONE = { tight: "var(--oc-2)", easing: "var(--oc-1)", splitting: "var(--oc-4)", balanced: "var(--oc-3)" };
const WORD = { tight: "tight", easing: "easing", splitting: "splitting", balanced: "balanced", "not measured": "no two-sided price here", "not tracked": "not tracked here" };

function Chip({ status }) {
  return <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11.5, fontWeight: 600, color: TONE[status] ? "var(--text-primary)" : "var(--text-muted)", fontFamily: "var(--font-body)" }}><i aria-hidden="true" style={{ width: 9, height: 9, borderRadius: 5, background: TONE[status] || "var(--text-muted)", opacity: TONE[status] ? 1 : 0.5 }} />{WORD[status] || status}</span>;
}

function Stage({ s }) {
  return (
    <div style={{ border: "1px solid var(--border-subtle)", borderRadius: 8, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 6, minWidth: 0, borderTop: `3px solid ${TONE[s.status] || "var(--border-subtle)"}` }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}>{s.input}</span>
        <span style={{ fontSize: 10.5, color: "var(--text-muted)", fontFamily: "var(--font-number)", whiteSpace: "nowrap" }}>{s.year ? `the letter: ${s.year}` : "the letter: next"}</span>
      </div>
      <Chip status={s.status} />
      <div style={{ fontSize: 11.5, color: "var(--text-secondary)", lineHeight: 1.45 }}>{s.why}</div>
      {s.evidence.length > 0 && <ul style={{ margin: 0, paddingLeft: 16, fontSize: 11, color: "var(--text-secondary)", lineHeight: 1.45 }}>{s.evidence.slice(0, 5).map(e => <li key={e.label}><span style={{ color: "var(--text-muted)" }}>{e.label}:</span> {e.reading}</li>)}</ul>}
      {s.erodes && <div style={{ fontSize: 11, color: "var(--text-muted)", lineHeight: 1.4, marginTop: "auto" }}><b style={{ fontWeight: 600 }}>What can erode it:</b> {s.erodes}{s.exited ? ` The fund had sold: ${s.exited}.` : ""}</div>}
    </div>
  );
}

export default function ScarcityRelay() {
  const [d, setD] = useState(null), [err, setErr] = useState(null);
  useEffect(() => { let live = true; fetch("/api/scarcity-relay").then(r => r.json()).then(j => { if (!live) return; if (j.error || !j.available) setErr(j.error || j.reason || "nothing to show"); else setD(j); }).catch(e => live && setErr(e.message)); return () => { live = false; }; }, []);
  if (err) return <div className="options-research"><p className="onote">The scarcity relay could not be built: {err}</p></div>;
  if (!d) return <div className="options-research"><p className="onote">Reading spot against contract, input by input…</p></div>;
  const all = [...d.past, ...d.next], measured = all.filter(s => ["tight", "easing", "splitting", "balanced"].includes(s.status)), widest = [...d.gaps].filter(g => finite(g.gap)).sort((a, b) => b.gap - a.gap), low = widest.at(-1), high = widest[0];
  const finding = `${measured.map(s => `${s.input}: ${s.status} (${s.why})`).join("; ")}.${all.some(s => s.status === "not measured") ? ` No price is quoted both ways here for ${all.filter(s => s.status === "not measured").map(s => s.input.toLowerCase()).join(" or ")}, so only the surrounding readings are shown.` : ""}`;
  return (
    <div className="options-research" style={{ marginBottom: 12 }}>
      <VizCard eyebrow={`Spot against contract, input by input${d.letter ? ` · the relay is the letter's, pp. ${d.letter.pages}` : ""}`} title="The scarcity relay: which input is the bottleneck now?" finding={finding} style={{ marginBottom: 12 }}>
        <div className="okpis" style={{ marginBottom: 10 }}>
          {d.counts.filter(c => c.n > 0).map(c => <Kpi key={c.status} label={`Inputs ${c.status}`} value={String(c.n)} sub={all.filter(s => s.status === c.status).map(s => s.input).join(", ")} tone={TONE[c.status]} />)}
          {high && <Kpi label="Widest premium, spot over contract" value={pct(high.gap)} sub={high.label} tone={TONE.tight} />}
          {low && low.gap < 0 && <Kpi label="Deepest discount, spot under contract" value={pct(low.gap)} sub={low.label} tone={TONE.easing} />}
        </div>
        {d.past.length > 0 && <div className="ocard-eyebrow" style={{ marginBottom: 6 }}>Where the letter says the bottleneck has been, in order</div>}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 10, marginBottom: 12 }}>{d.past.map(s => <Stage key={s.key} s={s} />)}</div>
        {d.next.length > 0 && <div className="ocard-eyebrow" style={{ marginBottom: 6 }}>Where it expects it next</div>}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 10, marginBottom: 12 }}>{d.next.map(s => <Stage key={s.key} s={s} />)}</div>
        <div className="ocard-eyebrow" style={{ marginBottom: 4 }}>Every spot-versus-contract gap on file</div>
        <div className="otable-wrap">
          <table className="otable">
            <thead><tr><th style={left}>What is priced</th><th style={right}>Spot</th><th style={right}>Contract</th><th style={right} title="Spot ÷ contract − 1">Gap</th><th style={left}>Read</th><th style={left}>Measured against</th></tr></thead>
            <tbody>{d.gaps.map(g => <tr key={g.label} title={g.text || ""}><td style={{ ...left, fontFamily: "var(--font-body)" }}>{g.label}</td><td style={right}>{usd(g.spot)}</td><td style={right}>{usd(g.contract)}</td><td style={{ ...right, fontWeight: 600 }}>{g.bound ? `${g.bound} ` : ""}{pct(g.gap)}</td><td style={left}><Chip status={g.read} /></td><td style={{ ...left, fontFamily: "var(--font-body)", color: "var(--text-secondary)" }}>{g.stated ? g.source : `${g.source}${g.contractPeriod ? ` (contract period ${g.contractPeriod})` : ""}`}</td></tr>)}</tbody>
          </table>
        </div>
        <ul className="onote" style={{ margin: "10px 0 0", paddingLeft: 18, lineHeight: 1.55 }}>
          {d.notes.map((n, i) => <li key={i}>{n}</li>)}
          {d.letter && <li>{d.letter.lesson} {d.letter.pastNote} {d.letter.basis}</li>}
        </ul>
      </VizCard>
    </div>
  );
}
