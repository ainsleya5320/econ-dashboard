import React from "react";
import { finite, C, VizCard, MiniTable, Kpi } from "../options/ui.jsx";
import "../options/OptionsResearch.css";
import { deriveWafer, priceMixShare } from "../../lib/waferEconomics.js";
import data from "../../data/waferEconomics.json";

// ============================================================================
// WAFER ECONOMICS: under the supply chain's monthly revenue, what each wafer
// earned at the foundry. Monthly revenue says how much was shipped; this says
// how much of the growth is price and mix rather than volume.
//   revenue per wafer   net revenue ÷ wafers shipped (12-inch equivalents),
//                       beside revenue and wafers: one identity, three panels,
//                       each on its own scale
//   node mix            each node's share of wafer revenue, a bar per quarter.
//                       Wafers by node are not disclosed, so revenue per wafer
//                       cannot be split by node; the mix is the reported proxy
//   packaging           a log of later CoWoS capacity estimates and the forward
//                       years; the year-end chart stays on the ceiling panel
// Data: src/data/waferEconomics.json, hand-kept from the quarterly management
// reports (its _about says how to add a quarter). Sums: src/lib/waferEconomics.js.
// ============================================================================

const qLabel = q => (q ? `${q.slice(6)}Q${q.slice(2, 4)}` : "—");
const usd0 = v => (finite(v) ? `$${Math.round(v).toLocaleString("en-US")}` : "—");
const usdBn = v => (finite(v) ? `$${v.toFixed(1)}B` : "—");
const ntBn = v => (finite(v) ? `NT$${v.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}B` : "—");
const kWafers = v => (finite(v) ? `${Math.round(v).toLocaleString("en-US")}K` : "—");
const pct = (v, sign) => (finite(v) ? `${sign && v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v * 100).toFixed(0)}%` : "—");
const share = v => (finite(v) ? `${v}%` : "—");
const tone = v => (!finite(v) ? "var(--text-muted)" : v >= 0 ? C[1] : C[2]);
const right = { textAlign: "right" }, left = { textAlign: "left" };
const axis = { fontSize: 9.5, fill: "var(--text-muted)", fontFamily: "var(--font-number)" };

// The nodes are an order, newest first, so they wear one hue stepped toward the neutral midpoint.
const NODES = [["n2", "2nm", 100], ["n3", "3nm", 72], ["n5", "5nm", 46], ["n7", "7nm", 26], ["old", "16nm and older", 8]];
const nodeColor = t => `color-mix(in srgb, var(--oc-1) ${t}%, var(--oc-mid))`;

// A level over time: one line, the range at the right, the latest value marked.
function LevelPanel({ label, sub, pts, fmt, color }) {
  const p = pts.filter(x => finite(x[1]));
  const W = 250, H = 86, pad = { l: 4, r: 48, t: 8, b: 16 };
  const v = p.map(x => x[1]), lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
  const x = i => pad.l + (p.length > 1 ? (i / (p.length - 1)) * (W - pad.l - pad.r) : 0), y = t => pad.t + (1 - (t - lo) / span) * (H - pad.t - pad.b);
  const last = p.at(-1);
  return (
    <div style={{ border: "1px solid var(--border-subtle)", borderRadius: 6, padding: "8px 10px", minWidth: 0 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
        <span style={{ font: "600 12.5px var(--font-body)", color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span>
        <span style={{ font: "600 14px var(--font-number)", color: "var(--text-primary)" }}>{last ? fmt(last[1]) : "—"}</span>
      </div>
      <div style={{ fontSize: 10.5, color: "var(--text-muted)", marginBottom: 2 }}>{sub}</div>
      {p.length < 2 ? <div className="onote" style={{ height: H }}>Not enough quarters yet.</div> : (
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}: ${qLabel(p[0][0])} ${fmt(p[0][1])}, latest ${fmt(last[1])}`} style={{ display: "block" }}>
          <polyline points={p.map((q, i) => `${x(i)},${y(q[1])}`).join(" ")} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
          {p.map((q, i) => <circle key={q[0]} cx={x(i)} cy={y(q[1])} r={i === p.length - 1 ? 4 : 6} fill={i === p.length - 1 ? color : "transparent"} stroke={i === p.length - 1 ? "var(--card-bg)" : "none"} strokeWidth="2"><title>{`${qLabel(q[0])}: ${fmt(q[1])}`}</title></circle>)}
          <text x={W - pad.r + 5} y={y(hi) + 4} style={axis}>{fmt(hi)}</text>
          <text x={W - pad.r + 5} y={y(lo) + 3} style={axis}>{fmt(lo)}</text>
          <text x={pad.l} y={H - 3} style={axis}>{qLabel(p[0][0])}</text>
          <text x={W - pad.r} y={H - 3} textAnchor="end" style={axis}>{qLabel(last[0])}</text>
        </svg>
      )}
    </div>
  );
}

// Share of wafer revenue by node: one bar per quarter, the leading-edge share printed at the right.
function NodeMix({ rows }) {
  return (
    <div>
      <div className="olegend" style={{ marginBottom: 6 }}>
        {NODES.map(([k, label, t]) => <span key={k}><i style={{ background: nodeColor(t), height: 9, width: 12, border: "1px solid var(--border-subtle)" }} aria-hidden="true" />{label}</span>)}
        <span style={{ color: "var(--text-muted)" }}>figure at right: 2nm and 3nm together</span>
      </div>
      <div role="img" aria-label={`Share of wafer revenue by node, ${qLabel(rows[0].q)} to ${qLabel(rows.at(-1).q)}; 2nm and 3nm together went from ${rows[0].lead}% to ${rows.at(-1).lead}%`} style={{ display: "grid", gap: 3 }}>
        {rows.map(r => (
          <div key={r.q} style={{ display: "grid", gridTemplateColumns: "38px minmax(0,1fr) 34px", gap: 8, alignItems: "center" }}>
            <span style={{ font: "11px var(--font-number)", color: "var(--text-muted)" }}>{qLabel(r.q)}</span>
            <div style={{ display: "flex", gap: 1, height: 14, borderRadius: 3, overflow: "hidden" }}>
              {NODES.map(([k, label, t]) => (r[k] > 0 ? <div key={k} title={`${qLabel(r.q)} · ${label}: ${r[k]}% of wafer revenue`} style={{ width: `${r[k]}%`, background: nodeColor(t), minWidth: 0 }} /> : null))}
            </div>
            <span style={{ font: "600 11.5px var(--font-number)", color: "var(--text-primary)", textAlign: "right" }}>{r.lead}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function WaferEconomics() {
  const rows = deriveWafer(data.quarters);
  if (rows.length < 5) return null;
  const now = rows.at(-1), ago = rows.at(-5), q = qLabel(now.q), mix = priceMixShare(now), newest = [...rows].reverse();

  return (
    <div className="options-research" style={{ marginBottom: 12 }}>
      <p className="ohead-line">
        Wafer economics at TSMC, quarterly to {q}. The monthly revenue above says how much was shipped; this says what each wafer earned, which nodes it came from,
        and how much packaging there is to finish it. Hand-kept from the company's management reports; the next print is {data.nextPrint}.
      </p>
      <div className="okpis">
        <Kpi label={`Revenue per wafer, ${q}`} value={usd0(now.per)} sub={`${pct(now.perYoy, true)} on a year earlier`} tone={tone(now.perYoy)} />
        <Kpi label="Wafers shipped" value={kWafers(now.wafersK)} sub={`${pct(now.wafYoy, true)} on a year earlier`} tone={tone(now.wafYoy)} />
        {finite(mix) && <Kpi label="Growth from price and mix" value={pct(mix)} sub="of the year's rise in dollar revenue; the rest is volume" />}
        <Kpi label="2nm and 3nm" value={`${now.lead}%`} sub={`of wafer revenue; ${ago.lead}% a year earlier`} />
        <Kpi label="High-performance computing" value={`${now.hpc}%`} sub={`of net revenue; ${ago.hpc}% a year earlier`} />
      </div>

      <VizCard eyebrow={`TSMC · quarterly, as reported · ${qLabel(rows[0].q)} to ${q}`} title="Revenue per wafer: price and mix against volume"
        finding={`Net revenue per 12-inch-equivalent wafer was ${usd0(now.per)} in ${q}, ${pct(now.perYoy, true)} on a year earlier, against ${pct(now.wafYoy, true)} for wafers shipped.${finite(mix) ? ` About ${pct(mix)} of the year's growth in dollar revenue came from price and mix, not from more wafers.` : ""} Revenue is wafers times revenue per wafer, so the three panels are one identity, each on its own scale.`}
        table={<table className="otable">
          <thead><tr><th style={left}>Quarter</th>{["Net revenue, NT$", "Net revenue, US$", "Wafers shipped", "US$ per wafer", "Per wafer, on the year", "Wafers, on the year"].map(h => <th key={h} style={right}>{h}</th>)}</tr></thead>
          <tbody>{newest.map(r => (
            <tr key={r.q}>
              <td style={left}>{qLabel(r.q)}</td><td style={right}>{ntBn(r.revNtBn)}</td><td style={right}>{usdBn(r.revUsdBn)}</td><td style={right}>{kWafers(r.wafersK)}</td><td style={right}>{usd0(r.per)}</td>
              <td style={{ ...right, color: tone(r.perYoy) }}>{pct(r.perYoy, true)}</td><td style={{ ...right, color: tone(r.wafYoy) }}>{pct(r.wafYoy, true)}</td>
            </tr>
          ))}</tbody>
        </table>}
        note="Revenue per wafer is net revenue divided by wafers shipped. Net revenue includes packaging, testing and mask-making as well as wafers, so this runs above the price of a bare wafer, and more so as packaging grows."
        style={{ marginBottom: 12 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 10 }}>
          <LevelPanel label="Net revenue" sub="US$ a quarter" pts={rows.map(r => [r.q, r.revUsdBn])} fmt={usdBn} color="var(--text-muted)" />
          <LevelPanel label="Wafers shipped" sub="thousand, 12-inch equivalent" pts={rows.map(r => [r.q, r.wafersK])} fmt={kWafers} color="var(--text-muted)" />
          <LevelPanel label="Revenue per wafer" sub="US$, net revenue ÷ wafers shipped" pts={rows.map(r => [r.q, r.per])} fmt={usd0} color={C[1]} />
        </div>
      </VizCard>

      <VizCard eyebrow="Share of wafer revenue by node · as reported" title="Node mix: where the revenue per wafer is coming from"
        finding={`TSMC reports each node's share of wafer revenue but not wafers by node, so revenue per wafer cannot be split by node from its filings. The mix is the reported proxy: 2nm and 3nm were ${now.lead}% of wafer revenue in ${q}, against ${ago.lead}% a year earlier, and 7nm and below were ${now.adv}%.`}
        table={<table className="otable">
          <thead><tr><th style={left}>Quarter</th>{["2nm", "3nm", "5nm", "7nm", "16nm and older", "7nm and below", "HPC, of net revenue"].map(h => <th key={h} style={right}>{h}</th>)}</tr></thead>
          <tbody>{newest.map(r => <tr key={r.q}><td style={left}>{qLabel(r.q)}</td>{[r.n2, r.n3, r.n5, r.n7, r.old, r.adv, r.hpc].map((v, i) => <td key={i} style={right}>{share(v)}</td>)}</tr>)}</tbody>
        </table>}
        note="A GPU and a CPU on the same node run on the same wafers and the same lines, so a node's capacity can move between customers from one quarter to the next. The split comes after the wafer: the large AI chips need advanced packaging and stacked high-bandwidth memory, and most CPUs do not. 2nm was first broken out in 2Q26."
        style={{ marginBottom: 12 }}>
        <NodeMix rows={rows} />
      </VizCard>

      <VizCard eyebrow="Hand-kept log · third-party estimates, not company figures" title="CoWoS capacity: later estimates and the forward years"
        finding={data.packagingFinding} note={data.packagingCompany} style={{ marginBottom: 12 }}>
        <MiniTable columns={[
          { key: "period", label: "Period" },
          { key: "wpm", label: "Wafers a month" },
          { key: "what", label: "Capacity", align: "left" },
          { key: "basis", label: "Attributed to", align: "left", fmt: v => <span style={{ whiteSpace: "normal" }}>{v}</span> },
          { key: "source_url", label: "Source", align: "left", fmt: v => (v ? <a href={v} target="_blank" rel="noreferrer">link</a> : "—") },
        ]} rows={data.packaging || []} />
      </VizCard>

      <p className="onote">
        Source: TSMC quarterly management reports (net revenue, wafer shipments, wafer revenue by technology, net revenue by platform):{" "}
        {(data.sources || []).map((s, i) => <span key={s.label}>{i > 0 ? ", " : ""}<a href={s.url} target="_blank" rel="noreferrer">{s.label}</a></span>)}.
        Each report carries the quarter, the one before and the one a year earlier. Hand-kept in src/data/waferEconomics.json; added {data.added}.
      </p>
    </div>
  );
}
