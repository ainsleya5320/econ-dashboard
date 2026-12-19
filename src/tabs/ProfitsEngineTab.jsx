import React, { useEffect, useMemo, useState } from "react";
import { ResponsiveContainer, ComposedChart, LineChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine } from "recharts";
import { finite, signed, ord, C, VizCard, Kpi, Legend, MiniTable, Seg, axisTick, gridProps, tipStyle, tipLabel } from "./options/ui.jsx";
import { whatIf, required, flowRoom, presets } from "../lib/profitBridge.js";
import "./options/OptionsResearch.css";

// ============================================================================
// PROFITS ENGINE — the Kalecki-Levy profit equation and its bridge to share
// prices (U.S. Economy → Growth → Profits engine; server/profitsEngine.js,
// /api/kalecki; arithmetic for the bridge in src/lib/profitBridge.js).
//
//   equation   this quarter's profits as the sum of five flows and the
//              statistical discrepancy, in points of GDP; it closes exactly
//   history    the same terms by year since 1947, or the last 16 quarters
//   to prices  equity value ÷ GDP = profit share × multiple
//   needs      the earnings growth priced into stocks (Tensions check
//              profits-vs-gdp) as a profit share, and the flows that would
//              have to supply it
//   what if    move a flow, all else equal, and read profits and equity value
//
// Colour names the flow, in one fixed order everywhere on the page; the
// discrepancy is grey. An identity, not a forecast.
// ============================================================================

const TERMS = [
  { key: "inv", label: "Net private investment", color: C[1], sign: "+" },
  { key: "div", label: "Dividends", color: C[2], sign: "+" },
  { key: "gov", label: "Government deficit", color: C[3], sign: "+" },
  { key: "hh", label: "Household saving", color: C[4], sign: "−" },
  { key: "row", label: "Current account balance", color: C[5], sign: "+" },
  { key: "other", label: "Statistical discrepancy", color: "var(--text-muted)", sign: "−" },
];
const qtr = d => (d ? `${d.slice(0, 4)} Q${Math.floor((+d.slice(5, 7) - 1) / 3) + 1}` : "");
const p1 = v => (finite(v) ? `${v < 0 ? "−" : ""}${Math.abs(v).toFixed(1)}%` : "—");
const pts = (v, dp = 1) => (finite(v) ? `${signed(v, dp)} pts` : "—");
const chg = v => (finite(v) ? `${signed(v * 100, 0)}%` : "—");
const times = (v, dp = 2) => (finite(v) ? `${v.toFixed(dp)}×` : "—");
const left = { textAlign: "left" }, right = { textAlign: "right" }, body = { fontFamily: "var(--font-body)" };
const muted = { color: "var(--text-muted)" };

// this quarter: one bar a term from a shared zero, then the total
function Equation({ row }) {
  const W = 640, labelW = 190, valueW = 86, rowH = 26, span = W - labelW - valueW, max = Math.max(...TERMS.map(t => Math.abs(row[t.key] || 0)), 1), zero = labelW + span * 0.36;
  const unit = Math.min(zero - labelW, labelW + span - zero) / max, H = TERMS.length * rowH + 30;
  const text = { fontSize: 12, fill: "var(--text-primary)", fontFamily: "var(--font-body)" }, num = { fontSize: 11.5, fill: "var(--text-primary)", fontFamily: "var(--font-number)" };
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Profits after tax as the sum of the flows, points of GDP" style={{ display: "block", maxWidth: 760 }}>
      <line x1={zero} x2={zero} y1={0} y2={TERMS.length * rowH} stroke="var(--text-muted)" strokeWidth="1" />
      {TERMS.map((t, i) => { const v = row[t.key] || 0, w = Math.max(1.5, Math.abs(v) * unit), y = i * rowH + 4; return <g key={t.key}>
        <title>{`${t.label}: ${signed(v, 2)} points of GDP`}</title>
        <text x={labelW - 10} y={y + 13} textAnchor="end" style={text}>{t.label}</text>
        <rect x={v >= 0 ? zero : zero - w} y={y} width={w} height={18} rx="4" fill={t.color} opacity={t.key === "other" ? 0.6 : 1} />
        <text x={W - 4} y={y + 13} textAnchor="end" style={num}>{signed(v, 2)}</text>
      </g>; })}
      <line x1={labelW - 150} x2={W} y1={TERMS.length * rowH + 4} y2={TERMS.length * rowH + 4} stroke="var(--border-subtle)" />
      <text x={labelW - 10} y={TERMS.length * rowH + 22} textAnchor="end" style={{ ...text, fontWeight: 600 }}>= Profits after tax</text>
      <text x={W - 4} y={TERMS.length * rowH + 22} textAnchor="end" style={{ ...num, fontWeight: 700 }}>{finite(row.actual) ? `${row.actual.toFixed(2)}%` : "—"}</text>
    </svg>
  );
}

function History({ rows, xFmt }) {
  const sum = (r, s) => TERMS.reduce((a, t) => a + (Math.sign(r[t.key] || 0) === s ? r[t.key] : 0), 0);
  const lo = Math.floor(Math.min(...rows.map(r => sum(r, -1))) / 10) * 10, hi = Math.ceil(Math.max(...rows.map(r => sum(r, 1))) / 10) * 10;
  const ticks = Array.from({ length: (hi - lo) / 10 + 1 }, (_, i) => lo + i * 10);
  return (
    <ResponsiveContainer width="100%" height={330}>
      <ComposedChart data={rows} stackOffset="sign" margin={{ top: 8, right: 10, left: -14, bottom: 0 }} barCategoryGap="12%">
        <CartesianGrid {...gridProps} />
        <XAxis dataKey="d" tick={axisTick} tickLine={false} axisLine={{ stroke: "var(--border-subtle)" }} minTickGap={34} tickFormatter={xFmt} />
        <YAxis tick={axisTick} tickLine={false} axisLine={false} tickFormatter={v => `${v}%`} width={52} domain={[lo, hi]} ticks={ticks} />
        <Tooltip contentStyle={tipStyle} labelStyle={tipLabel} itemStyle={{ color: "var(--text-primary)" }} labelFormatter={xFmt} formatter={(v, n) => [n === "Profits after tax" ? `${(+v).toFixed(2)}% of GDP` : `${signed(+v, 2)} pts`, n]} />
        <ReferenceLine y={0} stroke="var(--text-muted)" />
        {TERMS.map(t => <Bar key={t.key} dataKey={t.key} name={t.label} stackId="k" fill={t.color} fillOpacity={t.key === "other" ? 0.55 : 1} stroke="var(--card-bg)" strokeWidth={0.6} isAnimationActive={false} />)}
        <Line type="monotone" dataKey="actual" name="Profits after tax" stroke="var(--text-primary)" strokeWidth={2} dot={false} isAnimationActive={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

// one small line chart with its median; three of these share a time axis
function Small({ rows, k, title, now, med, fmt, tick }) {
  return (
    <div style={{ flex: "1 1 260px", minWidth: 0 }}>
      <div className="ocard-eyebrow" style={{ marginBottom: 2 }}>{title}</div>
      <div style={{ font: "600 18px var(--font-body)", color: "var(--text-primary)" }}>{fmt(now)} <span style={{ font: "11.5px var(--font-number)", ...muted }}>median {fmt(med)}</span></div>
      <ResponsiveContainer width="100%" height={150}>
        <LineChart data={rows} margin={{ top: 8, right: 8, left: -6, bottom: 0 }}>
          <CartesianGrid {...gridProps} />
          <XAxis dataKey="d" tick={axisTick} tickLine={false} axisLine={{ stroke: "var(--border-subtle)" }} minTickGap={40} tickFormatter={d => d.slice(0, 4)} />
          <YAxis tick={axisTick} tickLine={false} axisLine={false} width={48} tickFormatter={tick} domain={[0, "auto"]} />
          <Tooltip contentStyle={tipStyle} labelStyle={tipLabel} itemStyle={{ color: "var(--text-primary)" }} labelFormatter={qtr} formatter={v => [fmt(+v), title]} />
          <ReferenceLine y={med} stroke="var(--text-muted)" strokeDasharray="4 3" />
          <Line type="monotone" dataKey={k} stroke={C[1]} strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

const SLIDERS = [
  { key: "deficit", label: "Government deficit", term: "gov", natural: 1 },
  { key: "saving", label: "Household saving", term: "hh", natural: -1 },
  { key: "investment", label: "Net private investment", term: "inv", natural: 1 },
  { key: "external", label: "Current account balance", term: "row", natural: 1 },
];
const ZERO = { deficit: 0, saving: 0, investment: 0, external: 0 };

export default function ProfitsEngineTab() {
  const [d, setD] = useState(null), [err, setErr] = useState(false), [check, setCheck] = useState(null);
  const [span, setSpan] = useState("annual"), [move, setMove] = useState(ZERO);
  useEffect(() => {
    let live = true;
    fetch("/api/kalecki").then(r => r.json()).then(x => { if (live) (x.error ? setErr(true) : setD(x)); }).catch(() => live && setErr(true));
    fetch("/api/tensions?domain=economy&only=profits-vs-gdp").then(r => r.json()).then(x => { const c = x?.checks?.[0]; if (live && c?.figures) setCheck(c); }).catch(() => {});
    return () => { live = false; };
  }, []);
  const need = useMemo(() => required(d, check?.figures), [d, check]);
  const flows = useMemo(() => flowRoom(d), [d]);
  const cases = useMemo(() => presets(d), [d]);

  if (err) return <div className="options-research"><p className="onote">The profit equation could not be built: FRED may be unavailable.</p></div>;
  if (!d) return <div className="options-research"><p className="onote">Reading the national accounts…</p></div>;

  const l = d.latest, e = d.equity, n = d.norms;
  const base = { share: l.actual, multiple: e?.now.multiple, mvGdp: e?.now.mvGdp };
  const w = whatIf(base, move), moved = Object.values(move).some(v => v !== 0);
  const hist = span === "annual" ? d.annual : d.quarterly;
  const eqRows = e ? e.series.filter(x => x.d >= "1952") : [];
  const peak = d.atDeficitPeak;

  return (
    <div className="options-research">
      {/* ── the equation, this quarter ── */}
      <VizCard eyebrow={`Kalecki-Levy profit equation · national accounts, ${qtr(l.d)}`} title="Where corporate profits come from" finding={d.verdict.note} style={{ marginBottom: 12 }}
        table={<MiniTable columns={[{ key: "label", label: "Term" }, { key: "now", label: "Now, pts of GDP", fmt: v => signed(v, 2) }, { key: "median", label: `Median since ${d.since}`, fmt: v => signed(v, 2) }, { key: "pct", label: "Percentile", fmt: v => ord(v) }]}
          rows={[...TERMS.map(t => ({ label: t.label, now: l[t.key], median: n[t.key]?.median, pct: n[t.key]?.pct })), { label: "Profits after tax", now: l.actual, median: n.actual.median, pct: n.actual.pct }]} />}>
        <div className="okpis">
          <Kpi label="Profits after tax" value={p1(l.actual)} sub={d.record ? `of GDP; the highest quarter since ${d.since}` : `of GDP; ${ord(d.pct)} percentile since ${d.since}`} />
          <Kpi label="Median" value={p1(n.actual.median)} sub={`since ${d.since}; ${p1(d.recent.actual.median)} since 1990`} />
          <Kpi label="Deficit and saving, one year" value={pts(d.impulse)} sub="change in what the two add to profits" tone={d.impulse >= 0.5 ? "var(--oc-good)" : d.impulse <= -0.5 ? "var(--oc-bad)" : undefined} />
          <Kpi label="Government deficit" value={p1(l.gov)} sub={`of GDP; median ${p1(d.recent.gov.median)} since 1990`} />
          <Kpi label="Household saving" value={p1(-l.hh)} sub={`of GDP; median ${p1(-d.recent.hh.median)} since 1990`} />
          <Kpi label="Book profits" value={p1(l.book)} sub="without the inventory and depreciation adjustments" />
        </div>
        <Equation row={l} />
        <p className="onote" style={{ margin: "6px 0 0" }}>Points of GDP, signed as each term enters profits: saving by households subtracts, and so does a current-account deficit. The government deficit counts its investment as well as its current shortfall ({p1(l.govInv)} and {p1(-l.govSaving)}). The statistical discrepancy is the gap between GDP measured by spending and by income; with it the equation closes exactly.</p>
      </VizCard>

      {/* ── history ── */}
      <VizCard eyebrow={span === "annual" ? `By year since ${d.annual[0].d} · points of GDP` : "The last 16 quarters · points of GDP"} title="The same equation through time" style={{ marginBottom: 12 }}
        finding={`The line is profits after tax as a share of GDP; the bars are the terms that sum to it. Since 1990 the deficit has contributed a median ${p1(d.recent.gov.median)} of GDP and now contributes ${p1(l.gov)}; net private investment has gone from a median ${p1(n.inv.median)} over the whole record to ${p1(l.inv)}.`}
        right={<Seg value={span} onChange={setSpan} label="Period" options={[["annual", "By year"], ["quarterly", "16 quarters"]]} />}
        table={<MiniTable maxHeight={360} columns={[{ key: "d", label: span === "annual" ? "Year" : "Quarter", fmt: v => (span === "annual" ? v : qtr(v)) }, ...TERMS.map(t => ({ key: t.key, label: t.label, fmt: v => signed(v, 2) })), { key: "actual", label: "Profits, % of GDP", fmt: v => (finite(v) ? v.toFixed(2) : "—") }]} rows={[...hist].reverse()} />}>
        <Legend items={[...TERMS.map(t => [t.label, t.color]), ["Profits after tax (line)", "var(--text-primary)"]]} />
        <History rows={hist} xFmt={span === "annual" ? (v => v) : qtr} />
        {span === "annual" && d.annual.at(-1).n < 4 && <p className="onote" style={{ margin: "4px 0 0" }}>{d.annual.at(-1).d} is the average of its first {d.annual.at(-1).n} quarters.</p>}
      </VizCard>

      {/* ── to share prices ── */}
      {e && <VizCard eyebrow={`Fed financial accounts and national accounts · ${qtr(e.asOf)}`} title="From profits to share prices" style={{ marginBottom: 12 }}
        finding={`All U.S. corporate equity, listed and private, is worth ${times(e.now.mvGdp)} GDP. That is profits at ${p1(e.now.share)} of GDP multiplied by ${e.now.multiple.toFixed(1)} times profits. Against the medians since ${e.from.slice(0, 4)} (${p1(e.median.share)} and ${e.median.multiple.toFixed(1)} times)${e.split ? `, the higher profit share accounts for ${Math.round(e.split.share * 100)}% of the gap and the higher multiple for ${Math.round(e.split.multiple * 100)}%` : ""}.`}
        table={<MiniTable maxHeight={360} columns={[{ key: "d", label: "Quarter", fmt: qtr }, { key: "mvGdp", label: "Equity value ÷ GDP", fmt: v => times(v) }, { key: "share", label: "Profits, % of GDP", fmt: v => v.toFixed(2) }, { key: "multiple", label: "Value ÷ profits", fmt: v => v.toFixed(1) }]} rows={[...e.series].reverse()} />}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "14px 22px" }}>
          <Small rows={eqRows} k="mvGdp" title="Equity value ÷ GDP" now={e.now.mvGdp} med={e.median.mvGdp} fmt={v => times(v)} tick={v => `${+v.toFixed(1)}×`} />
          <Small rows={eqRows} k="share" title="Profits after tax, share of GDP" now={e.now.share} med={e.median.share} fmt={p1} tick={v => `${+v.toFixed(0)}%`} />
          <Small rows={eqRows} k="multiple" title="Multiple: value ÷ profits" now={e.now.multiple} med={e.median.multiple} fmt={v => times(v, 1)} tick={v => `${+v.toFixed(0)}×`} />
        </div>
        <p className="onote" style={{ margin: "6px 0 0" }}>The first chart is the product of the other two. Dashed lines are medians. A multiple needs a profit share to multiply: a price that looks reasonable against earnings is still resting on the flows above staying where they are. The split uses logs, against the median share times the median multiple ({times(e.reference)} GDP).</p>
      </VizCard>}

      {/* ── what the earnings forecasts need ── */}
      <VizCard eyebrow="The earnings growth priced into stocks, as a profit share" title="What share prices need from the equation" style={{ marginBottom: 12 }}
        finding={need ? `The earnings forecast behind Damodaran's equity risk premium has S&P 500 earnings growing ${need.earningsGrowth.toFixed(1)}% a year to ${need.endYear} while the economy grows ${need.gdpGrowth.toFixed(1)}% in dollars. After ${need.allowance.toFixed(1)} points a year for buybacks and profits earned abroad, profits would rise ${times(need.ratio)} as a share of GDP: from ${p1(need.base)} in ${need.baseIsYear ? need.baseYear : "the past four quarters"} to ${p1(need.end)} in ${need.endYear}. That is ${pts(need.rise)} of GDP above today's ${p1(need.now)}, and the flows below would have to supply it.` : "The Tensions check that reads the earnings forecast has not loaded, so only the flows are shown."}>
        {need && <div className="okpis">
          <Kpi label={`Profit share needed, ${need.endYear}`} value={p1(need.end)} sub={`${times(need.ratio)} the ${need.baseIsYear ? need.baseYear : "four-quarter"} share`} tone="var(--oc-bad)" />
          <Kpi label="Today" value={p1(need.now)} sub={`${qtr(l.d)}; the record is ${p1(need.record)}`} />
          <Kpi label="Rise the flows must supply" value={pts(need.rise)} sub="of GDP, all five together" />
          <Kpi label="Earnings growth priced in" value={`${need.earningsGrowth.toFixed(1)}%`} sub={`a year to ${need.endYear}; GDP ${need.gdpGrowth.toFixed(1)}%`} />
          {finite(need.keepsRecordGrowth) && <Kpi label="Growth a record share allows" value={`${need.keepsRecordGrowth.toFixed(1)}%`} sub="a year, on book profits (the check's measure)" />}
        </div>}
        <div className="otable-wrap">
          <table className="otable">
            <thead><tr><th style={left}>Flow, % of GDP</th><th style={right}>Now</th><th style={right}>Median since 1990</th><th style={right}>Back to median moves profits</th><th style={right}>Most supportive quarter since {d.since}</th><th style={right}>Room to it</th></tr></thead>
            <tbody>{flows.map(f => <tr key={f.key} title={f.say}>
              <td style={{ ...left, ...body }}><i aria-hidden="true" style={{ display: "inline-block", width: 9, height: 9, borderRadius: 2, background: TERMS.find(t => t.key === f.key).color, marginRight: 7 }} />{f.label} <span style={{ ...muted, fontSize: 11 }}>{f.say}</span></td>
              <td style={right}>{p1(f.now)}</td><td style={right}>{p1(f.median)}</td><td style={right}>{pts(f.toMedian)}</td>
              <td style={right}>{p1(f.best)} <span style={muted}>{qtr(f.bestDate)}</span></td><td style={right}>{pts(f.room)}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <p className="onote" style={{ margin: "6px 0 0" }}>The records cannot be added up, because the flows offset one another.{peak ? ` In ${qtr(peak.d)} the deficit reached ${p1(peak.gov)} of GDP while households saved ${p1(-peak.hh)}, and profits were ${p1(peak.actual)}.` : ""} Dividends are part of the identity, not a cause: they count because profits paid out and spent come back as revenue. The check itself, with its sources and arithmetic, is on U.S. Economy → Tensions; it runs on book profits ({need ? `${p1(need.book.base)} to ${p1(need.book.end)}` : "CP"}), and the path is carried over here by its ratio.</p>
      </VizCard>

      {/* ── what if ── */}
      <VizCard eyebrow="All else equal · points of GDP" title="What if a flow changes?" style={{ marginBottom: 12 }}
        finding={moved && w ? `These changes move profits ${pts(w.delta)} of GDP, to ${p1(w.share)}: ${chg(w.change)} in profits. At today's multiple of ${base.multiple?.toFixed(1)} times, equity value would go from ${times(base.mvGdp)} GDP to ${times(w.mvGdp)}${finite(w.multipleToHold) ? `; to hold today's value the multiple would have to be ${w.multipleToHold.toFixed(1)} times` : "; no multiple would hold today's value"}.` : "Move a flow, or pick a case, to see what it does to profits and to the value of equity. Each point of GDP in a flow is a point of GDP in profits, which is why a flow that looks small against the economy is large against earnings."}
        right={<button type="button" className="ochip" onClick={() => setMove(ZERO)} disabled={!moved}>Reset</button>}>
        <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginBottom: 10 }}>
          {cases.map(c => <button key={c.id} type="button" className="ochip" onClick={() => setMove({ ...ZERO, ...Object.fromEntries(Object.entries(c.d).map(([k, v]) => [k, Math.round(v * 10) / 10])) })}>{c.label}</button>)}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(270px, 1fr))", gap: "10px 26px", marginBottom: 12 }}>
          {SLIDERS.map(s => { const now = l[s.term] * s.natural, v = move[s.key]; return (
            <label key={s.key} style={{ display: "block", font: "12px var(--font-body)", color: "var(--text-primary)" }}>
              <span style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span>{s.label}</span><span style={{ fontFamily: "var(--font-number)" }}>{p1(now)} → {p1(now + v)} <span style={muted}>({signed(v, 1)})</span></span></span>
              <input type="range" min={-6} max={6} step={0.1} value={v} onChange={ev => setMove(m => ({ ...m, [s.key]: +ev.target.value }))} aria-label={`${s.label}, change in points of GDP`} style={{ width: "100%", margin: "4px 0 0", boxSizing: "border-box", accentColor: "var(--oc-1)" }} />
            </label>
          ); })}
        </div>
        {w && <div className="okpis" style={{ marginBottom: 4 }}>
          <Kpi label="Profit share" value={p1(w.share)} sub={`${pts(w.delta)} from ${p1(base.share)}`} />
          <Kpi label="Profits" value={chg(w.change)} sub="with GDP unchanged" tone={w.change > 0.005 ? "var(--oc-good)" : w.change < -0.005 ? "var(--oc-bad)" : undefined} />
          <Kpi label="Equity value at the same multiple" value={times(w.mvGdp)} sub={`GDP; today ${times(base.mvGdp)}`} />
          <Kpi label="Multiple that holds today's value" value={finite(w.multipleToHold) ? times(w.multipleToHold, 1) : "none"} sub={`today ${times(base.multiple, 1)}; median ${times(e?.median.multiple, 1)}`} />
        </div>}
        <p className="onote" style={{ margin: "4px 0 0" }}>This is arithmetic on an identity, not a forecast. In life the flows move together: a smaller deficit usually means lower household income and less saving, and less spending lowers GDP itself. Read it as the size of the hole another flow would have to fill.</p>
      </VizCard>

      <ul className="onote" style={{ margin: "0 0 14px", paddingLeft: 18, lineHeight: 1.55 }}>
        <li>Profits after tax = net private investment + dividends − household saving + government deficit + current account balance − statistical discrepancy. It is the saving-investment identity of the national accounts (NIPA Table 5.1) solved for profits, so it says where profits came from and which flow they rest on, not when a flow will turn.</li>
        <li>Profits here are all U.S. corporations, listed and private, after tax, with BEA's inventory and depreciation adjustments. S&P 500 earnings differ: more is earned abroad, they are per share (so buybacks lift them), and they follow company accounting. Use this page for the direction and the level of the profit share, not for an index earnings number.</li>
        <li>Related: the saving rate is on Consumer, the deficit on the federal budget view, and CAPE and margins on Stocks → Sin & Folly.</li>
        <li>Source: BEA national accounts and the Fed's financial accounts, through FRED: {Object.entries(d.series).map(([k, id], i) => <React.Fragment key={k}>{i > 0 && ", "}<a href={`https://fred.stlouisfed.org/series/${id}`} target="_blank" rel="noreferrer" style={{ color: "inherit" }}>{id}</a></React.Fragment>)}. Quarterly, at annual rates; equity value is the quarter-end level. Read {new Date(d.updated).toLocaleDateString("en-US", { month: "short", day: "numeric" })}.</li>
      </ul>
    </div>
  );
}
