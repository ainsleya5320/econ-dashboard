import React, { useEffect, useState } from "react";
import { finite, VizCard, Kpi } from "../options/ui.jsx";
import "../options/OptionsResearch.css";

// ============================================================================
// OPENROUTER'S YEAR — AI Economy → Tokens (server/orStateOfAi.js): the router's
// State of AI 2026 report set beside this dashboard's own readings.
//   checks        each figure the dashboard can test, the report's number, the
//                 dashboard's, and a reading
//   since         weekly spend from the Jevons tracker, the report's last week
//                 marked: what happened after it closed
//   why / who     the report's split of the price decline; the share of
//                 traffic sent by agentic keys, and when each lab crossed half
//   ladder        the two labs' list price at the report's cache share and
//                 input-to-output ratio, against what Ramp's customers pay
//   frontier      the four closed frontier labs' split of spend, two venues
//   adds          the rest of the report, each with the panel it bears on
// One accent colour throughout; a reading is always a word, never colour alone.
// ============================================================================

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = d => (d ? `${MON[+d.slice(5, 7) - 1]} ${+d.slice(8, 10)}` : "");
const mon = d => (d ? `${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : "");
const pct = (v, dp = 0) => (finite(v) ? `${v < 0 ? "−" : ""}${Math.abs(v * 100).toFixed(dp)}%` : "—");
const spct = (v, dp = 0) => (finite(v) ? `${v > 0 ? "+" : ""}${pct(v, dp)}` : "—");
const usd = v => (finite(v) ? `$${v >= 0.1 ? v.toFixed(2) : +v.toPrecision(2)}` : "—");
const usdMn = v => (finite(v) ? `$${(v / 1e6).toFixed(1)}M` : "—");
const tok = v => (!finite(v) ? "—" : v >= 1e15 ? `${(v / 1e15).toFixed(2)} quadrillion` : `${(v / 1e12).toFixed(0)} trillion`);
const left = { textAlign: "left" }, right = { textAlign: "right" }, body = { fontFamily: "var(--font-body)" };
const ACCENT = "var(--oc-1)", MUTED = "var(--text-muted)", INK = "var(--text-secondary)";
const num = { fontSize: 10.5, fill: INK, fontFamily: "var(--font-number)" }, lab = { fontSize: 11, fill: "var(--text-primary)", fontFamily: "var(--font-body)" };
const READ = { agrees: ["agrees", "var(--oc-good)"], differs: ["differs", "var(--oc-bad)"], explains: ["explains it", ACCENT], "same direction": ["same direction", ACCENT], "different venue": ["different venue", MUTED], "different measure": ["different measure", MUTED] };

const Reading = ({ read }) => { const [text, color] = READ[read] || [read, MUTED]; return <span style={{ fontSize: 10.5, fontFamily: "var(--font-number)", color: "var(--text-primary)", border: `1px solid ${color}`, borderRadius: 4, padding: "1px 6px", whiteSpace: "nowrap" }}><i aria-hidden="true" style={{ display: "inline-block", width: 6, height: 6, borderRadius: 3, background: color, marginRight: 5, verticalAlign: "middle" }} />{text}</span>; };
const when = p => (!p ? "" : finite(p.low) ? p.span || "" : /^week of /.test(p.period) ? `week of ${day(p.period.slice(8))}` : mon(p.period));
const Sub = ({ children }) => <div className="ocard-eyebrow" style={{ margin: "16px 0 6px" }}>{children}</div>;

// weekly spend, the stall's level as a line, the report's last week marked
function SpendWeeks({ since }) {
  const rows = since.weeks, W = 620, H = 170, m = { l: 8, r: 8, t: 22, b: 34 }, bw = (W - m.l - m.r) / rows.length, top = Math.max(...rows.map(r => r.spend)) * 1.08;
  const y = v => m.t + (1 - v / top) * (H - m.t - m.b), yL = y(since.level);
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Weekly spend on OpenRouter by week, with the stall level" style={{ display: "block", maxWidth: 760 }}>
      {rows.map((r, i) => { const x = m.l + i * bw + 3, h = H - m.b - y(r.spend); return <g key={r.week}>
        <title>{`Week of ${day(r.week)}: ${usdMn(r.spend)} spent on ${tok(r.tokens)} tokens, ${usd(r.price)} per million; ${spct(r.vsLevel)} against the stall's level`}</title>
        <rect x={x} y={y(r.spend)} width={bw - 6} height={h} rx="4" fill={r.after ? ACCENT : MUTED} opacity={r.after ? 1 : 0.55} />
        <text x={x + (bw - 6) / 2} y={y(r.spend) - 5} textAnchor="middle" style={num}>{usdMn(r.spend)}</text>
        <text x={x + (bw - 6) / 2} y={H - m.b + 14} textAnchor="middle" style={num}>{day(r.week)}</text>
        {r.after && <text x={x + (bw - 6) / 2} y={H - m.b + 27} textAnchor="middle" style={{ ...num, fill: "var(--text-primary)" }}>{spct(r.vsLevel)}</text>}
      </g>; })}
      <line x1={m.l} x2={W - m.r} y1={yL} y2={yL} stroke="var(--text-primary)" strokeWidth="1" strokeDasharray="4 3" />
    </svg>
  );
}

// horizontal bars from zero, one colour, the value at the end of each
function Bars({ rows, max, fmt, label = "Bars", width = 620, labelW = 250 }) {
  const two = rows.some(r => r.sub), rowH = two ? 36 : 26, H = rows.length * rowH + 2, span = width - labelW - 70, off = two ? 5 : 0;
  return (
    <svg width="100%" viewBox={`0 0 ${width} ${H}`} role="img" aria-label={label} style={{ display: "block" }}>
      {rows.map((r, i) => { const w = Math.max(2, Math.abs(r.value) / max * span), yy = i * rowH + 4 + off; return <g key={r.id || r.label}>
        <title>{`${r.label}: ${fmt(r.value)}${r.title ? `. ${r.title}` : ""}`}</title>
        <text x={labelW - 8} y={yy + (r.sub ? 8 : 13)} textAnchor="end" style={lab}>{r.label}</text>
        {r.sub && <text x={labelW - 8} y={yy + 21} textAnchor="end" style={{ ...num, fontSize: 10, fill: MUTED }}>{r.sub}</text>}
        <rect x={labelW} y={yy} width={w} height={18} rx="4" fill={r.muted ? MUTED : ACCENT} opacity={r.muted ? 0.5 : 1} />
        {finite(r.mark) && <line x1={labelW + r.mark / max * span} x2={labelW + r.mark / max * span} y1={yy - 2} y2={yy + 20} stroke="var(--text-primary)" strokeWidth="2" />}
        <text x={labelW + w + 6} y={yy + 13} style={num}>{fmt(r.value)}{r.after ? `  ${r.after}` : ""}</text>
      </g>; })}
    </svg>
  );
}

// one row per lab: the share of its tokens sent by agentic keys a year ago (ring) and now (dot)
function LabCrossing({ rows }) {
  const W = 620, rowH = 24, m = { l: 110, r: 118, t: 16 }, H = rows.length * rowH + m.t + 4, x = v => m.l + v * (W - m.l - m.r);
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Share of each lab's tokens sent by agentic keys, December 2025 and November 2026" style={{ display: "block" }}>
      {[0, 0.5, 1].map(v => <g key={v}><line x1={x(v)} x2={x(v)} y1={m.t - 2} y2={H} stroke="var(--border-subtle)" strokeDasharray={v === 0.5 ? "3 3" : "0"} /><text x={x(v)} y={10} textAnchor="middle" style={num}>{pct(v)}</text></g>)}
      {rows.map((r, i) => { const yy = m.t + i * rowH + 12; return <g key={r.lab}>
        <title>{`${r.lab}: ${pct(r.dec2025, r.dec2025 < 0.1 ? 1 : 0)} in December 2025, ${pct(r.nov2026)} in November 2026; ${r.firstMonthAtHalf ? `first at half or more in ${mon(r.firstMonthAtHalf)}` : "still under half"}`}</title>
        <text x={m.l - 10} y={yy + 4} textAnchor="end" style={lab}>{r.lab}</text>
        <line x1={x(r.dec2025)} x2={x(r.nov2026)} y1={yy} y2={yy} stroke={ACCENT} strokeWidth="2" opacity="0.45" />
        <circle cx={x(r.dec2025)} cy={yy} r="4.5" fill="var(--card-bg)" stroke={ACCENT} strokeWidth="2" />
        <circle cx={x(r.nov2026)} cy={yy} r="5.5" fill={ACCENT} stroke="var(--card-bg)" strokeWidth="2" />
        <text x={W - m.r + 12} y={yy + 4} style={num}>{r.firstMonthAtHalf ? `half by ${mon(r.firstMonthAtHalf)}` : "not yet half"}</text>
      </g>; })}
    </svg>
  );
}

export default function StateOfAi() {
  const [d, setD] = useState(null), [err, setErr] = useState(null);
  useEffect(() => { let alive = true; fetch("/api/or-state-of-ai").then(r => r.json()).then(x => { if (alive) (x.error ? setErr(x.error) : setD(x)); }).catch(e => alive && setErr(String(e))); return () => { alive = false; }; }, []);
  if (err) return <div className="options-research"><p className="onote">OpenRouter's report could not be loaded: {err}</p></div>;
  if (!d) return <div className="options-research"><p className="onote">Loading OpenRouter's report…</p></div>;
  if (!d.available) return <div className="options-research"><p className="onote">{d.reason || "The report's figures are kept in the Research Database, which this copy of the dashboard cannot read."}</p></div>;

  const R = d.report, Y = d.year, J = d.jevons, A = d.agents, S = d.since, L = d.ladder, F = d.frontier, D = d.decomposition, T = d.tally;
  const c = id => d.checks.find(x => x.id === id), lastWeek = c(`week-${J.to}`), plat = L?.rungs.find(r => r.id === "platform"), list = L?.rungs.find(r => r.id === "list");
  const finding = [
    T.tested ? `This dashboard's own count of OpenRouter agrees with the report on ${T.agree} of the ${T.tested} figures it can test${lastWeek ? ` (week of ${day(J.to)}: ${lastWeek.ours.text} tokens here, ${lastWeek.report.text} in the report)` : ""}.` : "",
    S ? `The report closes on ${day(S.reportEnds)}, inside a stall in spending; in the latest full week since (week of ${day(S.latest.week)}) spend was ${spct(S.latest.vsLevel)} against the stall's level.` : "",
    plat && L.realized ? `Its largest new fact is that ${pct(d.cachedShare[1])} of paid input is now read from cache: at that mix the two big labs' list price falls from ${usd(list.price)} to ${usd(plat.price)} a million tokens, against the ${usd(L.realized.price)} Ramp's customers pay.` : "",
  ].filter(Boolean).join(" ");

  return (
    <div className="options-research" style={{ marginBottom: 12 }}>
      <VizCard eyebrow={`${R.publisher} · ${R.title} · covers ${day(R.covers.from)}, ${R.covers.from.slice(0, 4)} to ${day(R.covers.to)}, ${R.covers.to.slice(0, 4)} · read ${day(R.read)}`} title="OpenRouter's year: its own report against this dashboard" finding={finding} style={{ marginBottom: 12 }}>
        <div className="okpis" style={{ marginBottom: 4 }}>
          <Kpi label="Tokens in the year" value={tok(Y.tokens)} sub={`${Y.tokensMultiple}× the year before; requests ${Y.requestsMultiple}×`} />
          <Kpi label="Paid tokens" value={`${J.tokens}×`} sub={`week of ${day(J.from)} to week of ${day(J.to)}`} />
          <Kpi label="Paid spend" value={`${J.spend}×`} sub={`price ${pct(J.priceChange)}: ${usd(J.price[0])} to ${usd(J.price[1])} a million`} />
          {A && <Kpi label="Sent by agentic keys" value={pct(A.share[0].value)} sub={`of tokens in November; ${pct(A.share[0].yearAgo)} a year earlier`} tone={ACCENT} />}
          {d.cachedShare && <Kpi label="Input read from cache" value={pct(d.cachedShare[1])} sub={`of paid input; ${pct(d.cachedShare[0])} in January`} tone={ACCENT} />}
          <Kpi label="New models" value={Y.newModels.toLocaleString("en-US")} sub={`${Y.newModelsPriorYear} the year before; ${Y.providersListed[1]} providers listed`} />
        </div>

        <Sub>Does the dashboard's count match the report? · {T.agree} of {T.tested} testable figures agree</Sub>
        <div className="otable-wrap">
          <table className="otable">
            <thead><tr><th style={left}>What</th><th style={left}>The report</th><th style={left}>This dashboard</th><th style={left}>Reading</th></tr></thead>
            <tbody>{d.checks.map(k => <tr key={k.id} title={k.note || ""}>
              <td style={{ ...left, ...body, whiteSpace: "normal", minWidth: 190 }}><span style={{ color: MUTED, fontFamily: "var(--font-number)", fontSize: 10.5, marginRight: 6 }}>{k.topic}</span>{k.claim}</td>
              <td style={{ ...left, whiteSpace: "normal", minWidth: 170 }}>{k.report.text}{k.report.period && <div style={{ color: MUTED, fontSize: 10.5 }}>{k.report.period}</div>}</td>
              <td style={{ ...left, whiteSpace: "normal", minWidth: 190 }}>{k.ours.text}<div style={{ color: MUTED, fontSize: 10.5 }}>{[k.ours.period, k.ours.basis, k.ours.where].filter(Boolean).join(" · ")}</div></td>
              <td style={left}><Reading read={k.read} /></td>
            </tr>)}</tbody>
          </table>
        </div>
        {d.checks.some(k => k.note) && <ul className="onote" style={{ margin: "6px 0 0", paddingLeft: 18, lineHeight: 1.5 }}>{d.checks.filter(k => k.note).map(k => <li key={k.id}><b style={{ color: INK, fontWeight: 600 }}>{k.claim}.</b> {k.note}</li>)}</ul>}

        {S && <>
          <Sub>After the report closed · weekly spend on OpenRouter at the price paid · grey weeks are inside the report · dashed line: the stall's level, {usdMn(S.level)} a week</Sub>
          <SpendWeeks since={S} />
          <p className="onote" style={{ margin: "4px 0 0" }}>The stall's level is the average of the {S.levelWeeks} weeks from {day(S.levelSpan[0])} to {day(S.levelSpan[1])} in the dashboard's daily archive. {S.precedents} {S.reportReading}</p>
        </>}

        <div style={{ display: "flex", flexWrap: "wrap", gap: "0 28px" }}>
          {D && <div style={{ flex: "1 1 440px", minWidth: 0 }}>
            <Sub>Why the price of a token fell {pct(J.priceChange)} · percentage points of the decline, by cause</Sub>
            <Bars label="Parts of the decline in price per million tokens" rows={D.parts.map(p => ({ id: p.id, label: p.label, value: p.points, muted: !p.stated, title: p.note }))} max={Math.max(...D.parts.map(p => Math.abs(p.points)))} fmt={v => `${Math.abs(v)} pts`} />
            <p className="onote" style={{ margin: "4px 0 0" }}>Three shifts in the traffic did almost all of it; cheaper successor models took off {Math.abs(D.parts.find(p => p.id === "newer")?.points ?? 0)} points. {d.priceRatios ? `An uncached input token costs about ${d.priceRatios.uncachedInputOverCached}× a cached one, an output token ${d.priceRatios.outputOverCached}×. ` : ""}Open-weight tokens grew {J.open.tokensMultiple}× and closed {J.closed.tokensMultiple}×; each side's own price fell {pct(Math.abs(J.open.priceChange))} and {pct(Math.abs(J.closed.priceChange))}.</p>
          </div>}
          {A && <div style={{ flex: "1 1 440px", minWidth: 0 }}>
            <Sub>Who sends the tokens · share from agentic API keys, November 2026 · the tick is December 2025</Sub>
            <Bars label="Agentic keys' share of tokens, spend, keys and requests" rows={A.share.map(s => ({ id: s.id, label: s.label, value: s.value, mark: s.yearAgo, title: finite(s.yearAgo) ? `${pct(s.yearAgo)} in December 2025` : "" }))} max={1} fmt={v => pct(v)} labelW={90} />
            <p className="onote" style={{ margin: "4px 0 0" }}>Agentic keys passed human ones in tokens in the week of {day(A.crossover.week)} and sent {A.gap.multiple}× as many by late November. One of their requests carries {A.perRequest.agentic.toLocaleString("en-US")} tokens against {A.perRequest.human.toLocaleString("en-US")} ({A.perRequest.multiple}×), and they now pay {usd(A.pricePaid.at(-1).agentic)} a million against {usd(A.pricePaid.at(-1).human)} for human keys; in January they paid more ({usd(A.pricePaid[0].agentic)} against {usd(A.pricePaid[0].human)}).</p>
          </div>}
        </div>

        {A?.byLab?.length > 0 && <>
          <Sub>When each lab's traffic turned agentic · share of the lab's tokens from agentic keys · ring December 2025, dot November 2026</Sub>
          <div style={{ maxWidth: 760 }}><LabCrossing rows={A.byLab} /></div>
          <p className="onote" style={{ margin: "4px 0 0" }}>{A.definition}</p>
        </>}

        {L && <>
          <Sub>The token ladder at the report's mix · the two labs' usage-weighted list prices ({L.list.models} models), dollars per million tokens</Sub>
          <div style={{ maxWidth: 760 }}>
            <Bars label="Price of a typical token at four mixes, and what is paid" max={Math.max(...L.rungs.map(r => r.price))} fmt={usd} labelW={270}
              rows={[...L.rungs.map(r => ({ id: r.id, label: r.label, value: r.price, title: r.basis, sub: r.id === "list" ? `${r.inputPerOutput} input per output` : r.basis })),
                ...(L.realized ? [{ id: "ramp", label: "Paid: Ramp's customers", value: L.realized.price, muted: true, title: L.realized.note, sub: "the two labs, latest week" }] : []),
                ...L.reported.map(r => ({ id: `or-${r.lab}`, label: `Paid on OpenRouter: ${r.lab}`, value: r.price, muted: true, title: `the report's average, ${L.reportedSpan}`, sub: L.reportedSpan }))]} />
          </div>
          <p className="onote" style={{ margin: "4px 0 0" }}>List prices: input {usd(L.list.input)}, output {usd(L.list.output)}, cached input {usd(L.list.cacheRead)}. Grey bars are prices actually paid. A human key comes out above list because one of its tokens in nine is output, the dearest kind. {L.caveat}</p>
        </>}

        {F && <>
          <Sub>The four closed frontier labs · share of the four's spend, two venues</Sub>
          <div className="otable-wrap" style={{ maxWidth: 760 }}>
            <table className="otable">
              <thead><tr><th style={left}>Lab</th><th style={right}>OpenRouter (the report)</th><th style={left}>When</th><th style={right}>Vercel gateway{F.gatewayWindow ? `, ${day(F.gatewayWindow[0])} to ${day(F.gatewayWindow[1])}` : ""}</th></tr></thead>
              <tbody>{F.labs.map(l => <tr key={l.lab}>
                <td style={{ ...left, ...body }}>{l.lab}</td>
                <td style={right}>{l.report ? (finite(l.report.low) ? `${pct(l.report.low)} to ${pct(l.report.high)}` : pct(l.report.value)) : "not stated"}</td>
                <td style={{ ...left, color: MUTED }}>{when(l.report)}</td>
                <td style={right}>{pct(l.gateway)}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <p className="onote" style={{ margin: "4px 0 0" }}>{F.note} {F.yearChange ? `Over the report's year ${F.yearChange.lab}'s share went from ${pct(F.yearChange.start)} to ${pct(F.yearChange.end)}.` : ""}</p>
        </>}

        <Sub>What else the report adds, and the panel it bears on</Sub>
        <div className="otable-wrap">
          <table className="otable">
            <thead><tr><th style={left}>Topic</th><th style={right}>Figure</th><th style={left}>What the report says</th><th style={left}>Bears on</th></tr></thead>
            <tbody>{d.adds.map(a => <tr key={a.topic}>
              <td style={{ ...left, ...body }}>{a.topic}</td>
              <td style={{ ...right, fontWeight: 600 }}>{a.value}</td>
              <td style={{ ...left, ...body, whiteSpace: "normal", minWidth: 320 }}>{a.text} <span style={{ color: MUTED, fontFamily: "var(--font-number)", fontSize: 10.5 }}>Fig. {a.fig}</span></td>
              <td style={{ ...left, ...body, whiteSpace: "normal", minWidth: 220, color: INK }}>{a.bears}</td>
            </tr>)}</tbody>
          </table>
        </div>

        <ul className="onote" style={{ margin: "10px 0 0", paddingLeft: 18, lineHeight: 1.55 }}>
          <li>{d.caveat}</li>
          {d.notes.map((n, i) => <li key={i}>{n}</li>)}
          {d.missing?.length > 0 && <li>Still loading, so some rows are absent: {d.missing.join(", ")}.</li>}
          <li>Source: <a href={R.url} target="_blank" rel="noreferrer" style={{ color: "inherit" }}>{R.publisher}, {R.title}</a> by {R.author}. {R.basis} Also {d.source.split("; ").slice(1).join("; ")}.</li>
        </ul>
      </VizCard>
    </div>
  );
}
