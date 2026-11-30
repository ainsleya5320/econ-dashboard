import React, { useEffect, useState } from "react";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { finite, C, VizCard, Kpi, Legend, axisTick, gridProps, tipStyle, tipLabel } from "../options/ui.jsx";
import "../options/OptionsResearch.css";

// ============================================================================
// BEYOND CODING — AI Economy → Tokens (server/beyondCoding.js): how much of AI
// use is still software, read two ways that are not the same measure.
//   left    tokens routed by OpenRouter's twenty largest apps in the last
//           week, as one bar split into coding tools, general agents, other
//           uses and unlabelled, with the apps listed beneath; and, once the
//           daily archive has a week of readings, the coding share as a line
//   right   Claude chat usage by job category for the latest published period
//           of Anthropic's Economic Index: one bar per category
// ============================================================================

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const tok = v => (!finite(v) ? "—" : v >= 1e12 ? `${(v / 1e12).toFixed(1)}T` : `${(v / 1e9).toFixed(0)}B`);
const pct = (v, dp = 0) => (finite(v) ? `${(v * 100).toFixed(dp)}%` : "—");
const day = d => (d ? `${MON[+d.slice(5, 7) - 1]} ${+d.slice(8, 10)}` : "");
const monYear = d => (d ? `${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : "—");
const left = { textAlign: "left" }, right = { textAlign: "right" };
const TONE = { coding: "var(--oc-1)", agents: "var(--oc-2)", other: "var(--oc-3)", unlabelled: "var(--text-muted)" };

function Split({ buckets }) {
  const W = 620, H = 46; let run = 0;
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Tokens of the twenty largest apps by kind of app" style={{ display: "block" }}>
      {buckets.filter(b => b.share > 0).map(b => { const x0 = run * W; run += b.share; const w = b.share * W; return <g key={b.id}>
        <rect x={x0 + 1} y={4} width={Math.max(0, w - 2)} height={24} rx="3" fill={TONE[b.id]} opacity={b.id === "unlabelled" ? 0.5 : 1} />
        {w > 44 && <text x={x0 + w / 2} y={42} textAnchor="middle" style={{ fontSize: 10.5, fill: "var(--text-secondary)", fontFamily: "var(--font-number)" }}>{pct(b.share)}</text>}
      </g>; })}
    </svg>
  );
}

function Categories({ rows, coding }) {
  const shown = rows.slice(0, 10), rest = rows.slice(10).reduce((a, r) => a + r.pct, 0), all = rest > 0 ? [...shown, { name: `${rows.length - 10} other categories`, pct: Math.round(rest * 100) / 100 }] : shown;
  const W = 620, rowH = 24, m = { l: 250, r: 46 }, H = all.length * rowH + 4, top = Math.max(...all.map(r => r.pct));
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Share of Claude chat usage by job category" style={{ display: "block" }}>
      {all.map((r, i) => { const y = i * rowH + 3, w = (r.pct / top) * (W - m.l - m.r); return <g key={r.name}>
        <text x={m.l - 8} y={y + 13} textAnchor="end" style={{ fontSize: 11, fill: "var(--text-primary)", fontFamily: "var(--font-body)", fontWeight: r.name === coding ? 600 : 400 }}>{r.name.length > 40 ? `${r.name.slice(0, 39)}…` : r.name}</text>
        <rect x={m.l} y={y} width={Math.max(2, w)} height={17} rx="3" fill={r.name === coding ? "var(--oc-1)" : "var(--text-muted)"} opacity={r.name === coding ? 1 : 0.55} />
        <text x={m.l + w + 6} y={y + 13} style={{ fontSize: 10.5, fill: "var(--text-primary)", fontFamily: "var(--font-number)" }}>{r.pct.toFixed(1)}%</text>
      </g>; })}
    </svg>
  );
}

export default function BeyondCoding() {
  const [d, setD] = useState(null), [err, setErr] = useState(null);
  useEffect(() => { let live = true; fetch("/api/beyond-coding").then(r => r.json()).then(j => { if (!live) return; if (j.error || !j.available) setErr(j.error || (j.errors || []).join("; ") || "nothing could be read"); else setD(j); }).catch(e => live && setErr(e.message)); return () => { live = false; }; }, []);
  if (err) return <div className="options-research"><p className="onote">The beyond-coding read could not be built: {err}</p></div>;
  if (!d) return <div className="options-research"><p className="onote">Sorting OpenRouter's largest apps by what they are for…</p></div>;
  const w = d.week, ch = d.chat, L = d.letter, b = id => w?.buckets.find(x => x.id === id), series = d.series.filter(p => finite(p.coding));
  const finding = `${w ? `Of the tokens OpenRouter's twenty largest apps routed in the last week, ${pct(b("coding").share)} went through coding tools and ${pct(b("agents").share)} through general agents; everything else that carries a label was ${pct(b("other").share)}. ` : ""}${ch ? `In Claude's chat product, tasks typical of ${ch.coding.toLowerCase()} jobs were ${ch.codingShare}% of usage in ${monYear(ch.period)}, so chat is already broad while the tokens are not. ` : ""}${L ? `The letter puts wider office work ${L.lagsMonths.softwareToOffice.join(" to ")} months behind software: the thing to watch is the coding share of tokens falling while volume grows.` : ""}`;
  return (
    <div className="options-research" style={{ marginBottom: 12 }}>
      <VizCard eyebrow="Where the usage is · tokens by kind of app (OpenRouter) · chat by job category (Anthropic Economic Index)" title="Beyond coding: how much of AI use is still software?" finding={finding} style={{ marginBottom: 12 }}>
        <div className="okpis" style={{ marginBottom: 10 }}>
          {w && <Kpi label="Coding tools, share of tokens" value={pct(b("coding").share)} sub={`${b("coding").apps} of the 20 largest apps on OpenRouter, last week`} tone={TONE.coding} />}
          {w && <Kpi label="General agents" value={pct(b("agents").share)} sub={`${b("agents").apps} apps tagged as personal agents`} tone={TONE.agents} />}
          {w && <Kpi label="The twenty apps cover" value={pct(w.coverage)} sub={`${tok(w.tokens)} of all tokens OpenRouter routed in the week`} />}
          {ch && <Kpi label="Chat: computer and maths tasks" value={`${ch.codingShare}%`} sub={`Claude chat usage, ${monYear(ch.period)}`} tone={TONE.coding} />}
          {ch && <Kpi label="Chat used for work" value={`${ch.headline.work.toFixed(0)}%`} sub={`personal ${ch.headline.personal.toFixed(0)}%, coursework ${ch.headline.coursework.toFixed(0)}%`} />}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 18 }}>
          {w && <div style={{ flex: "1 1 440px", minWidth: 0 }}>
            <div className="ocard-eyebrow" style={{ marginBottom: 4 }}>Tokens through OpenRouter's twenty largest apps · last week</div>
            <Legend items={w.buckets.filter(x => x.share > 0).map(x => [`${x.label} ${pct(x.share)}`, TONE[x.id]])} />
            <Split buckets={w.buckets} />
            {series.length >= 5 ? <div style={{ height: 150 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series.map(p => ({ d: p.d, coding: Math.round(p.coding * 1000) / 10, agents: Math.round(p.agents * 1000) / 10 }))} margin={{ top: 6, right: 14, bottom: 0, left: -18 }}>
                  <CartesianGrid {...gridProps} /><XAxis dataKey="d" tick={axisTick} tickFormatter={day} minTickGap={36} /><YAxis tick={axisTick} tickFormatter={v => `${v}%`} domain={[0, 100]} />
                  <Tooltip contentStyle={tipStyle} labelStyle={tipLabel} formatter={(v, n) => [`${v}%`, n]} />
                  <Line name="Coding tools" dataKey="coding" stroke={TONE.coding} strokeWidth={2} dot={false} isAnimationActive={false} />
                  <Line name="General agents" dataKey="agents" stroke={TONE.agents} strokeWidth={2} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div> : <p className="onote" style={{ margin: "2px 0 6px" }}>OpenRouter serves no history for this, so the dashboard keeps one reading a day; the coding share becomes a line after five ({series.length} so far).</p>}
            <div className="otable-wrap" style={{ maxHeight: 300, overflowY: "auto" }}>
              <table className="otable">
                <thead><tr><th style={left}>App</th><th style={left}>Counted as</th><th style={right}>Tokens</th><th style={right}>Share</th></tr></thead>
                <tbody>{w.apps.map(a => <tr key={a.title} title={a.categories.join(", ") || "no category given"}><td style={{ ...left, fontFamily: "var(--font-body)" }}>{a.title}</td><td style={{ ...left, fontFamily: "var(--font-body)", color: "var(--text-secondary)" }}><i aria-hidden="true" style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, marginRight: 6, background: TONE[a.bucket], opacity: a.bucket === "unlabelled" ? 0.5 : 1 }} />{w.buckets.find(x => x.id === a.bucket).label}</td><td style={right}>{tok(a.tokens)}</td><td style={right}>{pct(a.share, 1)}</td></tr>)}</tbody>
              </table>
            </div>
          </div>}
          {ch && <div style={{ flex: "1 1 440px", minWidth: 0 }}>
            <div className="ocard-eyebrow" style={{ marginBottom: 6 }}>Claude chat usage by job category · {monYear(ch.period)} · share of conversations matched to job tasks</div>
            <Categories rows={ch.categories} coding={ch.coding} />
          </div>}
        </div>
        <ul className="onote" style={{ margin: "10px 0 0", paddingLeft: 18, lineHeight: 1.55 }}>
          {d.notes.map((n, i) => <li key={i}>{n}</li>)}
          {L && <li>The letter's order of adoption ({L.title}, pp. {L.pages}): {L.order.join(", then ").toLowerCase()}. {L.note} {L.basis}</li>}
          <li>Sources: OpenRouter app rankings{ch ? <>; <a href={ch.url} target="_blank" rel="noreferrer" style={{ color: "inherit" }}>Anthropic Economic Index</a> ({ch.license}), period {ch.period}, read {ch.read}</> : null}.{d.errors.length ? ` Not read: ${d.errors.join("; ")}.` : ""}</li>
        </ul>
      </VizCard>
    </div>
  );
}
