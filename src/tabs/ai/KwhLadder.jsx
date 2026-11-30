import React, { useEffect, useState } from "react";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine } from "recharts";
import { finite, C, VizCard, Kpi, Legend, axisTick, gridProps, tipStyle, tipLabel } from "../options/ui.jsx";
import "../options/OptionsResearch.css";

// ============================================================================
// KWH LADDER — AI Economy → Compute → GPU economics (server/kwhLadder.js):
// what one kilowatt-hour earns at each layer, and who keeps it.
//   bars    one per chip, dollars per kWh at the wall: power, hosting, and
//           what is left for the GPU's owner, ending at the one-year contract
//           rent; the tick beyond it is marketplace spot. Two vertical lines
//           are a bull-case letter's figures for what the lab earns from a
//           kWh of inference on an older and on a leading model. The diamond
//           is what the same kWh earns serving an open model at market price.
//   line    contract rent per kWh over time, against the older-model figure
//   tables  every number; the prediction-market path of rent; and how many
//           tokens a kWh must serve for the letter's figure to hold
// ============================================================================

const usd = (v, dp = 2) => (finite(v) ? `${v < 0 ? "−" : ""}$${Math.abs(v).toFixed(dp)}` : "—");
const pct = v => (finite(v) ? `${Math.round(v * 100)}%` : "—");
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = d => (d ? `${MON[+d.slice(5, 7) - 1]} ${+d.slice(8, 10)}` : "");
const monYear = m => (m ? `${MON[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}` : "—");
const left = { textAlign: "left" }, right = { textAlign: "right" };
const PARTS = [["electricity", "Power", "var(--oc-4)"], ["hosting", "Data center", "var(--oc-5)"], ["ownerTake", "GPU owner (hardware, financing, margin)", "var(--oc-1)"]];

function Bars({ chips, letter }) {
  const W = 720, rowH = 46, m = { l: 96, r: 16, t: 26, b: 22 }, H = m.t + chips.length * rowH + m.b;
  const top = Math.max(12, ...chips.flatMap(c => [c.perKwh.rentSpot, c.perKwh.tokenRevenue]).filter(finite), letter?.recent || 0) * 1.04;
  const x = v => m.l + (v / top) * (W - m.l - m.r), text = { fontSize: 10.5, fill: "var(--text-muted)", fontFamily: "var(--font-number)" };
  const ticks = []; for (let v = 0; v <= top; v += 2) ticks.push(v);
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Dollars per kilowatt-hour at each layer, by chip" style={{ display: "block" }}>
      {ticks.map(v => <g key={v}><line x1={x(v)} x2={x(v)} y1={m.t} y2={H - m.b} stroke="var(--border-subtle)" /><text x={x(v)} y={H - 6} textAnchor="middle" style={text}>${v}</text></g>)}
      {letter && [["older", "an older model"], ["recent", "a leading model"]].map(([k, label]) => finite(letter[k]) && <g key={k}><line x1={x(letter[k])} x2={x(letter[k])} y1={m.t - 4} y2={H - m.b} stroke="var(--text-primary)" strokeWidth="1.5" strokeDasharray="5 4" /><text x={x(letter[k])} y={m.t - 10} textAnchor={k === "recent" ? "end" : "start"} style={{ ...text, fill: "var(--text-secondary)" }}>the letter: {usd(letter[k])} a kWh on {label}</text></g>)}
      {chips.map((c, i) => {
        const y = m.t + i * rowH + 8, h = 22; let run = 0;
        return <g key={c.key}>
          <text x={m.l - 8} y={y + h / 2 + 4} textAnchor="end" style={{ fontSize: 12, fontWeight: 600, fill: "var(--text-primary)", fontFamily: "var(--font-body)" }}>{c.name}</text>
          {PARTS.map(([k, , color]) => { const v = Math.max(0, c.perKwh[k] || 0), x0 = x(run); run += v; return <rect key={k} x={x0 + 1} y={y} width={Math.max(0, x(run) - x0 - 2)} height={h} rx="2" fill={color} />; })}
          <text x={x(run) + 6} y={y + h / 2 + 4} style={{ ...text, fill: "var(--text-primary)", fontWeight: 600 }}>{usd(c.perKwh.rentContract)}</text>
          {finite(c.perKwh.rentSpot) && <g><line x1={x(c.perKwh.rentSpot)} x2={x(c.perKwh.rentSpot)} y1={y - 4} y2={y + h + 4} stroke="var(--oc-1)" strokeWidth="2.5" /><text x={x(c.perKwh.rentSpot)} y={y + h + 15} textAnchor="middle" style={text}>spot {usd(c.perKwh.rentSpot)}</text></g>}
          {finite(c.perKwh.tokenRevenue) && <path d={`M${x(c.perKwh.tokenRevenue)},${y + h / 2 - 7}l7,7l-7,7l-7,-7Z`} fill="var(--oc-3)" stroke="var(--card-bg)" strokeWidth="1.5" />}
        </g>;
      })}
    </svg>
  );
}

export default function KwhLadder() {
  const [d, setD] = useState(null), [err, setErr] = useState(null);
  useEffect(() => { let live = true; fetch("/api/kwh-ladder").then(r => r.json()).then(j => { if (!live) return; if (j.error || !j.chips?.length) setErr(j.error || "no chip has both a rent and a measured throughput"); else setD(j); }).catch(e => live && setErr(e.message)); return () => { live = false; }; }, []);
  if (err) return <div className="options-research"><p className="onote">The kWh ladder could not be built: {err}</p></div>;
  if (!d) return <div className="options-research"><p className="onote">Dividing a GPU-hour into power, hosting, owner and lab…</p></div>;
  const L = d.letter, chips = d.chips, lead = [...chips].sort((a, b) => (b.launch || "").localeCompare(a.launch || ""))[0], old = chips.find(c => /H100/.test(c.name)) || chips[0], A = d.assumptions;
  const keys = chips.map(c => c.key).filter(k => d.series.some(r => finite(r[k]))), tone = [C[1], C[2], C[3], C[4]];
  const fwd = Object.entries(d.forward).filter(([, v]) => v.months.length), nameOf = k => chips.find(c => c.key === k)?.name || k.toUpperCase();
  const finding = `A ${lead.name} on a one-year contract rents for ${usd(lead.perKwh.rentContract)} per kWh it draws, of which power is ${usd(lead.perKwh.electricity)} and the data center ${usd(lead.perKwh.hosting)}; the rest, ${usd(lead.perKwh.ownerTake)}, is the GPU owner's.`
    + (L ? ` A bull-case letter puts what a lab earns from a kWh of inference at about ${usd(L.recent)} on a leading model and ${usd(L.older)} on an older one. Against the first, rent already takes ${pct(lead.rentShare?.recent)} on contract${finite(lead.spotShare?.recent) ? ` and ${pct(lead.spotShare.recent)} at spot` : ""}; against the second, a ${old.name} rents for more than the kWh earns (${usd(old.perKwh.rentContract)}).` : "")
    + (finite(lead.perKwh.tokenRevenue) ? ` Serving an open ${A.referenceModel} at its market price, the same kWh earns ${usd(lead.perKwh.tokenRevenue)}.` : "");
  return (
    <div className="options-research" style={{ marginBottom: 12 }}>
      <VizCard eyebrow={`Dollars per kWh at the wall · power, data center, GPU owner, lab${L ? ` · the letter's figures, pp. ${L.pages}` : ""}`} title="Who keeps what a kilowatt-hour earns" finding={finding} style={{ marginBottom: 12 }}>
        <div className="okpis" style={{ marginBottom: 10 }}>
          <Kpi label={`${lead.name}: rent per kWh`} value={usd(lead.perKwh.rentContract)} sub={`one-year contract; spot ${usd(lead.perKwh.rentSpot)}`} tone={C[1]} />
          <Kpi label="Power's share of that rent" value={pct(lead.perKwh.electricity / lead.perKwh.rentContract)} sub={`${usd(lead.perKwh.electricity)} of power in ${usd(lead.perKwh.rentContract)} of rent`} tone={C[4]} />
          {L && <Kpi label="Rent ÷ the lab's take" value={pct(lead.rentShare?.recent)} sub={`${lead.name} contract rent against the letter's ${usd(L.recent)} a kWh`} />}
          {finite(lead.perKwh.tokenRevenue) && <Kpi label="Open model, same kWh" value={usd(lead.perKwh.tokenRevenue)} sub={`${A.referenceModel} at $${A.pricePerM} per million tokens, ${Math.round(A.utilization * 100)}% of hours sold`} tone={C[3]} />}
        </div>
        <Legend items={[...PARTS.map(([, label, color]) => [label, color]), ["Marketplace spot rent", "var(--oc-1)"], ["Open-model token revenue", "var(--oc-3)"], ...(L ? [["The letter: what a lab earns per kWh", "var(--text-primary)", true]] : [])]} />
        <Bars chips={chips} letter={L} />
        <div className="otable-wrap" style={{ marginTop: 6 }}>
          <table className="otable">
            <thead><tr><th style={left}>Chip</th><th style={right} title="Chip power × PUE">kW</th><th style={right}>Power</th><th style={right}>Data center</th><th style={right}>Owner's take</th><th style={right}>Rent, contract</th><th style={right}>Rent, spot</th><th style={right} title={`Measured throughput on ${A.referenceModel} × hours sold × its market price`}>Open-model revenue</th>{L && <th style={right} title="Contract rent per kWh ÷ the letter's lab revenue per kWh on a leading model">Rent ÷ lab take</th>}</tr></thead>
            <tbody>{chips.map(c => <tr key={c.key}><td style={{ ...left, fontFamily: "var(--font-body)" }}>{c.name}</td><td style={right}>{c.kw.toFixed(2)}</td><td style={right}>{usd(c.perKwh.electricity)}</td><td style={right}>{usd(c.perKwh.hosting)}</td><td style={right}>{usd(c.perKwh.ownerTake)}</td><td style={{ ...right, fontWeight: 600 }}>{usd(c.perKwh.rentContract)}</td><td style={right}>{usd(c.perKwh.rentSpot)}</td><td style={right}>{usd(c.perKwh.tokenRevenue)}</td>{L && <td style={right}>{pct(c.rentShare?.recent)}</td>}</tr>)}</tbody>
          </table>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 18, marginTop: 8 }}>
          <div style={{ flex: "1.2 1 460px", minWidth: 0 }}>
            {fwd.length > 0 && <>
              <div className="ocard-eyebrow" style={{ margin: "0 0 4px" }}>Where prediction markets put rent, per kWh (Polymarket medians, a marketplace index)</div>
              <div className="otable-wrap"><table className="otable">
                <thead><tr><th style={left}>Chip</th><th style={right}>Index now</th>{fwd[0][1].months.filter((_, i, a) => i === 0 || i === a.length - 1 || /-12$/.test(a[i].month)).map(mo => <th key={mo.month} style={right}>{monYear(mo.month)}</th>)}<th style={right}>Change to the last</th></tr></thead>
                <tbody>{fwd.map(([k, v]) => { const shown = v.months.filter((_, i, a) => i === 0 || i === a.length - 1 || /-12$/.test(a[i].month)), last = v.months.at(-1); return <tr key={k}><td style={{ ...left, fontFamily: "var(--font-body)" }}>{nameOf(k)}</td><td style={right}>{usd(v.now?.perKwh)}</td>{shown.map(mo => <td key={mo.month} style={right}>{usd(mo.perKwh)}</td>)}<td style={{ ...right, fontWeight: 600 }}>{v.now ? `${last.perKwh < v.now.perKwh ? "−" : "+"}${Math.abs(Math.round((last.perKwh / v.now.perKwh - 1) * 100))}%` : "—"}</td></tr>; })}</tbody>
              </table></div></>}
          </div>
          <div style={{ flex: "1 1 340px", minWidth: 0 }}>
            <div className="ocard-eyebrow" style={{ marginBottom: 4 }}>Contract rent per kWh over time</div>
            <div style={{ height: 200 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={d.series} margin={{ top: 6, right: 14, bottom: 0, left: -14 }}>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="d" tick={axisTick} tickFormatter={day} minTickGap={40} />
                  <YAxis tick={axisTick} tickFormatter={v => `$${v}`} domain={[0, "auto"]} />
                  <Tooltip contentStyle={tipStyle} labelStyle={tipLabel} formatter={(v, n) => [usd(v), n]} />
                  {L && finite(L.older) && <ReferenceLine y={L.older} stroke="var(--text-primary)" strokeDasharray="5 4" />}
                  {keys.map((k, i) => <Line key={k} name={nameOf(k)} dataKey={k} stroke={tone[i % tone.length]} strokeWidth={2} dot={false} isAnimationActive={false} connectNulls />)}
                </LineChart>
              </ResponsiveContainer>
            </div>
            <Legend items={[...keys.map((k, i) => [nameOf(k), tone[i % tone.length]]), ...(L ? [[`The letter's older-model figure, ${usd(L.older)}`, "var(--text-primary)", true]] : [])]} />
            {d.implied.length > 0 && <>
              <div className="ocard-eyebrow" style={{ margin: "10px 0 4px" }}>Tokens a kWh must serve for the letter's figure to hold</div>
              <table className="otable">
                <thead><tr><th style={left}>At the price paid for</th><th style={right}>$ per million</th><th style={right}>Millions of tokens per kWh</th></tr></thead>
                <tbody>
                  {d.implied.map(r => <tr key={r.lab}><td style={{ ...left, fontFamily: "var(--font-body)" }}>{r.lab}</td><td style={right}>{usd(r.pricePerM, 3)}</td><td style={{ ...right, fontWeight: 600 }}>{r.recent}</td></tr>)}
                  {d.best && <tr><td style={{ ...left, fontFamily: "var(--font-body)", color: "var(--text-secondary)" }}>Measured: {d.best.model} on a {d.best.name}, flat out</td><td style={right}>—</td><td style={{ ...right, color: "var(--text-secondary)" }}>{d.best.tokensPerKwhM}</td></tr>}
                </tbody>
              </table></>}
          </div>
        </div>
        <ul className="onote" style={{ margin: "10px 0 0", paddingLeft: 18, lineHeight: 1.55 }}>
          {d.notes.map((n, i) => <li key={i}>{n}</li>)}
          {L && <li>{L.note} {L.basis}</li>}
        </ul>
      </VizCard>
    </div>
  );
}
