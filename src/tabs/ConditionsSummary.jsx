import React, { useEffect, useState } from "react";
import { finite, Spark } from "./options/ui.jsx";
import "./options/OptionsResearch.css";

// ============================================================================
// CONDITIONS SUMMARY — the Cockpit's one-card read of liquidity and financial
// conditions, over and above the level of interest rates. "Liquidity" means
// two things, and the Fed watches them separately, so the card does too:
//   plumbing      are bank reserves still ample? Overnight rates against the
//                 rate the Fed pays, the buffers, the backstops, and whether
//                 the Fed is buying bills to add reserves. Prices, mostly.
//   conditions    are markets extending credit and leverage? The Fed's own
//                 index, a daily stress index, spreads, volatility, the
//                 dollar, and hedge-fund leverage (reported months late).
//   beyond rates  the Fed's index split into what interest rates contribute
//                 and what stocks, credit, house prices and the dollar do;
//                 and the stress index by where the stress is.
// Everything here is a summary of U.S. Economy → Rates & Fed → Liquidity
// (server/liquidity.js, /api/liquidity), where each gauge has its chart, its
// rule and its history; the card links there.
// ============================================================================

const SHORT = { sofrIorb: "Repo (SOFR) − reserve rate", effrIorb: "Fed funds − reserve rate", repoDispersion: "Repo rates, widest spread", reserveShare: "Reserves / bank assets", rrpBuffer: "Reverse-repo buffer", facilities: "Backstops in use", billBuying: "Fed's bill holdings", tga: "Treasury's cash account",
  fciG: "Fed's conditions index", ofrFsi: "Market stress index", nfci: "Chicago Fed conditions", nfciLeverage: "Leverage conditions", nfciRisk: "Risk conditions", hySpread: "High-yield spread", igSpread: "Investment-grade spread", vix: "VIX", dollar: "Dollar", rateVol: "10-year yield volatility",
  hfLeverage: "Ten largest hedge funds", dealerLeverage: "Dealers: funds adding leverage" };
const GRADE = { expanding: "var(--oc-1)", neutral: "var(--text-muted)", contracting: "var(--oc-2)", none: "var(--border-subtle)" };
const WORD = { plumbing: { expanding: "ample", neutral: "steady", contracting: "scarce" }, level: { expanding: "loose", neutral: "average", contracting: "tight" }, flow: { expanding: "loosening", neutral: "steady", contracting: "tightening" } };
const VERDICT = { calm: "var(--oc-1)", tightening: "var(--oc-4)", tight: "var(--oc-2)", strained: "var(--oc-bad)", loose: "var(--oc-1)", average: "var(--text-muted)", loosening: "var(--oc-1)", steady: "var(--text-muted)" };
const sgn = v => (v > 0 ? "+" : v < 0 ? "−" : "");
const bn = v => (Math.abs(v) >= 1000 ? `$${(Math.abs(v) / 1000).toFixed(2)}T` : `$${Math.abs(v).toFixed(Math.abs(v) < 10 ? 1 : 0)}bn`);
const day = d => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "—");
const mon = d => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" }) : "—");
function val(g, v = g.value) {
  if (!finite(v)) return "—";
  switch (g.fmt) { case "bn": return bn(v); case "pct": case "pctpt": return `${v.toFixed(g.id === "dealerLeverage" ? 0 : 1)}%`; case "bp": return `${v < 0 ? "−" : ""}${Math.round(Math.abs(v))} bp`; case "pp": return `${v.toFixed(2)}%`; default: return g.id === "hfLeverage" ? `${v.toFixed(1)}×` : `${v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}`; }
}
function chg(g) {
  const v = g.change13;
  if (!finite(v)) return "—";
  if (g.kind === "flow" && g.chgHow === "pct") return `${sgn(v)}${Math.abs(v * 100).toFixed(1)}%`;
  switch (g.fmt) { case "bn": return `${sgn(v)}${bn(v)}`; case "pct": case "pctpt": return `${sgn(v)}${Math.abs(v).toFixed(1)} pt`; case "bp": return `${sgn(v)}${Math.round(Math.abs(v))} bp`; case "pp": return `${sgn(v)}${Math.round(Math.abs(v * 100))} bp`; default: return `${sgn(v)}${Math.abs(v).toFixed(2)}`; }
}
const box = { border: "1px solid var(--border-subtle)", borderRadius: 10, padding: "9px 11px 10px", minWidth: 0 };
const numFont = { fontFamily: "var(--font-number)" };

function Verdict({ word }) {
  return <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600, color: "var(--text-primary)" }}><i aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: VERDICT[word] || "var(--text-muted)" }} />{word}</span>;
}

function Rows({ gauges, words }) {
  return (
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5 }}>
      <tbody>{gauges.map(g => { const w = (g.kind === "flow" ? words.flow : words.level)[g.grade] || "unread"; return (
        <tr key={g.id} title={`${g.label}. ${g.rule || ""}${g.through ? ` Latest figure: ${g.through}.` : ""}`}>
          <td style={{ padding: "2.5px 6px 2.5px 0", color: "var(--text-secondary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 170 }}>{SHORT[g.id] || g.label}</td>
          <td style={{ padding: "2.5px 6px", textAlign: "right", color: "var(--text-primary)", fontWeight: 600, whiteSpace: "nowrap", ...numFont }}>{val(g)}</td>
          <td style={{ padding: "2.5px 6px", textAlign: "right", color: "var(--text-muted)", whiteSpace: "nowrap", ...numFont }}>{chg(g)}</td>
          <td style={{ padding: "2.5px 0 2.5px 6px", whiteSpace: "nowrap", color: "var(--text-secondary)" }}><i aria-hidden="true" style={{ display: "inline-block", width: 7, height: 7, borderRadius: 4, marginRight: 5, background: GRADE[g.grade] || GRADE.none }} />{w}</td>
          <td style={{ padding: "2.5px 0 2.5px 8px", width: 58 }}><Spark values={g.series.slice(-52).map(p => p[1])} width={56} height={16} color={GRADE[g.grade] === GRADE.neutral ? "var(--text-secondary)" : GRADE[g.grade]} /></td>
        </tr>); })}</tbody>
    </table>
  );
}

// signed bars around zero: left of the line eases (a tailwind, or below-average stress), right tightens
function Diverging({ rows, unit, label }) {
  const W = 300, rowH = 17, m = { l: 104, r: 40 }, H = rows.length * rowH + 2, top = Math.max(0.05, ...rows.map(r => Math.abs(r.v))), mid = m.l + (W - m.l - m.r) / 2, k = (W - m.l - m.r) / 2 / top;
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} style={{ display: "block", maxWidth: 360 }}>
      <line x1={mid} x2={mid} y1={0} y2={H} stroke="var(--text-muted)" />
      {rows.map((r, i) => { const w = Math.abs(r.v) * k, y = i * rowH + 2; return <g key={r.name}>
        <text x={m.l - 6} y={y + 10} textAnchor="end" style={{ fontSize: 10.5, fill: r.strong ? "var(--text-primary)" : "var(--text-secondary)", fontWeight: r.strong ? 600 : 400, fontFamily: "var(--font-body)" }}>{r.name}</text>
        <rect x={r.v < 0 ? mid - w : mid} y={y + 1} width={Math.max(1, w)} height={11} rx="2" fill={r.v < 0 ? "var(--oc-1)" : "var(--oc-2)"} opacity={r.strong ? 1 : 0.7} />
        <text x={r.v < 0 ? mid - w - 4 : mid + w + 4} y={y + 10} textAnchor={r.v < 0 ? "end" : "start"} style={{ fontSize: 10, fill: "var(--text-primary)", ...numFont }}>{sgn(r.v)}{Math.abs(r.v).toFixed(2)}{unit}</text>
      </g>; })}
    </svg>
  );
}

export default function ConditionsSummary({ onOpen }) {
  const [d, setD] = useState(null), [err, setErr] = useState(null);
  useEffect(() => { let live = true; fetch("/api/liquidity").then(r => r.json()).then(j => { if (!live) return; if (j.error || !j.summary) setErr(j.error || "the liquidity feed has no summary yet"); else setD(j); }).catch(e => live && setErr(e.message)); return () => { live = false; }; }, []);
  const open = () => { try { window.history.replaceState(null, "", "?view=economy&sub=rates"); } catch { /* the tab opens on its last view */ } onOpen?.("economy"); };
  if (err) return <div className="options-research"><div className="ocard" style={{ marginBottom: 0 }}><p className="onote" style={{ margin: 0 }}>Liquidity and financial conditions could not be read: {err}</p></div></div>;
  if (!d) return <div className="options-research"><div className="ocard" style={{ marginBottom: 0 }}><p className="onote" style={{ margin: 0 }}>Reading the plumbing and financial conditions…</p></div></div>;

  const G = id => d.gauges.find(g => g.id === id), S = d.summary, P = S.plumbing, Cn = S.conditions, pick = ids => ids.map(G).filter(Boolean);
  const scarce = pick(P.ids).filter(g => g.grade === "contracting"), lev = pick(["hfLeverage", "dealerLeverage"]), condRows = pick(["fciG", "ofrFsi", "nfci", "nfciLeverage", "hySpread", "vix", "dollar"]);
  const tightening = pick(["nfci", "hySpread", "igSpread", "dollar", "rateVol"]).filter(g => g.grade === "contracting");
  const f = d.fci, st = d.stress, hf = G("hfLeverage");
  const headline = <>
    The plumbing is <b style={{ color: "var(--text-primary)" }}>{P.verdict}</b>: {P.tight} of {P.n} signals read scarce{scarce.length ? ` (${scarce.slice(0, 3).map(g => `${(SHORT[g.id] || g.label).replace("Repo (SOFR)", "repo").replace("Fed funds", "fed funds").replace("Reverse", "reverse").replace("Backstops", "backstops")} ${val(g)}`).join(", ")})` : ""}{G("billBuying")?.grade === "expanding" ? `, and the Fed is adding reserves by buying bills (${chg(G("billBuying"))} in 13 weeks)` : ""}.
    {" "}Financial conditions are <b style={{ color: "var(--text-primary)" }}>{Cn.level}{Cn.direction !== "steady" ? ` and ${Cn.direction}` : ""}</b>{f ? <>: the Fed's own index puts them at {f.total < 0 ? "a tailwind" : "a headwind"} of {Math.abs(f.total).toFixed(2)} points to growth, of which interest rates are {sgn(f.rates)}{Math.abs(f.rates).toFixed(2)} and markets {sgn(f.markets)}{Math.abs(f.markets).toFixed(2)}</> : null}{tightening.length ? `; ${tightening.length} of 5 market gauges (conditions, both credit spreads, the dollar, rate volatility) moved tighter over 13 weeks` : ""}.
    {hf && finite(hf.change13) ? ` The ten largest hedge funds ran ${val(hf)} leverage at ${mon(hf.through)}, ${hf.change13 < 0 ? "down" : "up"} ${Math.abs(hf.change13).toFixed(1)} turns on the quarter; that figure is five months old.` : ""}
  </>;
  return (
    <div className="options-research">
      <section className="ocard" style={{ marginBottom: 0 }}>
        <header className="ocard-head">
          <div style={{ minWidth: 0 }}>
            <div className="ocard-eyebrow">Liquidity and financial conditions · beyond the level of rates · week to {day(d.asOf)}</div>
            <h3 className="ocard-title">Is money easy to get, and is that changing?</h3>
          </div>
          <div className="ocard-tools"><button type="button" className="ochip" onClick={open}>Open Liquidity →</button></div>
        </header>
        <p className="ocard-finding">{headline}</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(340px, 100%), 1fr))", gap: 10 }}>
          <div style={box}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, marginBottom: 6 }}><span className="ocard-eyebrow">The plumbing · are reserves still ample?</span><Verdict word={P.verdict} /></div>
            <Rows gauges={pick(P.ids)} words={{ level: WORD.plumbing, flow: WORD.plumbing }} />
            <div style={{ fontSize: 10.5, color: "var(--text-muted)", marginTop: 6, lineHeight: 1.45 }}>Now · change over 13 weeks · read · one year. Reserves are ample when overnight money trades calmly below the rate the Fed pays; these are the Fed's own tells that it is not.</div>
          </div>
          <div style={box}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, marginBottom: 6 }}><span className="ocard-eyebrow">Financial conditions · are markets extending credit?</span><span style={{ display: "inline-flex", gap: 10 }}><Verdict word={Cn.level} /><Verdict word={Cn.direction} /></span></div>
            <Rows gauges={condRows} words={{ level: WORD.level, flow: WORD.flow }} />
            {lev.length > 0 && <>
              <div className="ocard-eyebrow" style={{ margin: "8px 0 3px" }}>Leverage · reported months late</div>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5 }}><tbody>{lev.map(g => <tr key={g.id} title={`${g.label}. ${g.rule || ""}`}>
                <td style={{ padding: "2.5px 6px 2.5px 0", color: "var(--text-secondary)" }}>{SHORT[g.id]}</td>
                <td style={{ padding: "2.5px 6px", textAlign: "right", color: "var(--text-primary)", fontWeight: 600, ...numFont }}>{val(g)}</td>
                <td style={{ padding: "2.5px 6px", textAlign: "right", color: "var(--text-muted)", whiteSpace: "nowrap", ...numFont }}>{g.id === "hfLeverage" ? `${chg(g)} on the quarter` : ""}</td>
                <td style={{ padding: "2.5px 0 2.5px 6px", whiteSpace: "nowrap", color: "var(--text-secondary)" }}><i aria-hidden="true" style={{ display: "inline-block", width: 7, height: 7, borderRadius: 4, marginRight: 5, background: GRADE[g.grade] }} />{({ expanding: "building", neutral: "steady", contracting: "being cut" })[g.grade] || "unread"} · {mon(g.through)}</td>
              </tr>)}</tbody></table></>}
          </div>
        </div>
        <div style={{ ...box, marginTop: 10 }}>
          <div className="ocard-eyebrow" style={{ marginBottom: 6 }}>Beyond rates · what is doing the easing or the tightening</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 28px", alignItems: "flex-start" }}>
            {f && <div style={{ flex: "1 1 300px", minWidth: 0 }}>
              <div style={{ fontSize: 11.5, color: "var(--text-secondary)", marginBottom: 4, lineHeight: 1.45 }}>The Fed's index for {mon(f.d)}, in points of GDP growth over the next year. Left of the line helps growth.</div>
              <Diverging label="The Fed's financial conditions index by component" unit="" rows={[{ name: "All of it", v: f.total, strong: true }, { name: "Interest rates", v: f.rates, strong: true }, { name: "Markets", v: f.markets, strong: true },
                ...Object.entries(f.parts).map(([k, v]) => ({ name: ({ FFR: "· fed funds", "10Yr Treasury": "· 10-year yield", "Mortgage Rate": "· mortgage rate", BBB: "· BBB yield", "Stock Market": "· stocks", "House Prices": "· house prices", Dollar: "· the dollar" })[k] || k, v }))]} /></div>}
            {st && <div style={{ flex: "1 1 300px", minWidth: 0 }}>
              <div style={{ fontSize: 11.5, color: "var(--text-secondary)", margin: "0 0 4px", lineHeight: 1.45 }}>Where the stress is, {day(st.d)} (zero is average; left is calmer than average).</div>
              <Diverging label="The OFR financial stress index by category" unit="" rows={[{ name: "Stress index", v: st.total, strong: true }, ...Object.entries(st.parts).map(([k, v]) => ({ name: `· ${k.toLowerCase()}`, v }))]} />
              <div style={{ fontSize: 10.5, color: "var(--text-muted)", marginTop: 8, lineHeight: 1.45 }}>The wider liquidity composite (central banks, money, credit, the dollar) reads {d.verdict.toLowerCase()} at {sgn(d.composite)}{Math.abs(d.composite).toFixed(2)}.</div>
            </div>}
          </div>
        </div>
        <p className="ocard-note">The two halves need not agree: reserves can be scarce while markets are easy, and the reverse. The plumbing is watched in prices, daily; leverage is seen through filings that arrive months late, so a deleveraging shows in spreads and volatility first. Sources: Federal Reserve, New York Fed, Chicago Fed and ICE via FRED; Federal Reserve Board FCI-G; Office of Financial Research (stress index, Form PF, the dealer survey).{d.extraErrors?.length ? ` Not read today: ${d.extraErrors.join("; ")}.` : ""}</p>
      </section>
    </div>
  );
}
