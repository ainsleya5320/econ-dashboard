import React, { useEffect, useMemo, useRef, useState } from "react";
import { fonts } from "../../lib/styles.js";
import { card, label, note, GREEN, AMBER, RED, SLATE, DIM, CYAN, VIOLET } from "../../components/dense.jsx";
import { ResearchLink } from "../../lib/researchLinks.jsx";
import { FILTERS, counts, view, finding, fin } from "../../lib/buybackView.js";

// ============================================================================
// BUYBACKS — Stocks → Home: the buyback tracker. New share repurchase
// authorisations announced in 8-Ks over the last 60 days, each sized against
// the company's market cap and flagged where insiders are buying alongside.
// This is its one home: it was a board inside Special Situations until Dec
// 2026 and reads the same build (server/specialSituations.js, through the
// lighter /api/buybacks). The Top ideas ranking there still scores a buyback
// as a signal, and a row pinned here lands in the same Deal Book.
// ============================================================================

const usd = v => (!fin(v) ? "—" : Math.abs(v) >= 1e9 ? `$${(v / 1e9).toFixed(2)}B` : Math.abs(v) >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : Math.abs(v) >= 1e3 ? `$${(v / 1e3).toFixed(0)}k` : `$${v.toFixed(0)}`);
const thisYear = new Date().getFullYear();
const fd = s => { if (!s) return "—"; const d = new Date(`${s}T00:00:00`); if (isNaN(d)) return s; return d.toLocaleDateString(undefined, d.getFullYear() === thisYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "2-digit" }); };
const today = () => new Date().toISOString().slice(0, 10);

const th = (t, align = "right") => <th key={t} style={{ padding: "6px 7px", fontSize: 8.5, color: "var(--text-muted)", fontFamily: fonts.mono, textTransform: "uppercase", letterSpacing: 0.4, textAlign: align, fontWeight: 600, borderBottom: "1px solid var(--border-subtle)", whiteSpace: "nowrap" }}>{t}</th>;
const td = (v, color = "var(--text-primary)", extra = {}) => <td style={{ padding: "5px 7px", fontSize: 10.5, fontFamily: fonts.mono, textAlign: "right", whiteSpace: "nowrap", color, ...extra }}>{v}</td>;
const Tag = ({ on, children, color = SLATE }) => (on ? <span style={{ fontSize: 8.5, fontFamily: fonts.mono, color, border: `1px solid ${color}55`, borderRadius: 4, padding: "1px 5px", whiteSpace: "nowrap" }}>{children}</span> : null);
const pill = (on, color = "#818cf8") => ({ padding: "3px 10px", borderRadius: 6, cursor: "pointer", fontSize: 10.5, fontFamily: fonts.mono, whiteSpace: "nowrap", border: `1px solid ${on ? color : "var(--border-subtle)"}`, background: on ? `${color}22` : "transparent", color: on ? "var(--text-primary)" : "var(--text-secondary)" });

// the authorisation as a share of the company: a bar to 25% of market cap, so the eye finds the big ones
function SizeBar({ pct, color }) {
  if (!fin(pct)) return null;
  return <span aria-hidden="true" style={{ display: "inline-block", width: 54, height: 5, background: "var(--bg-subtle)", borderRadius: 2, marginRight: 8, verticalAlign: "middle" }}><span style={{ display: "block", width: `${Math.min(100, pct * 4)}%`, height: "100%", background: color, borderRadius: 2 }} /></span>;
}

export default function Buybacks({ onSelectStock, researchLinks = null, id }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  const [book, setBook] = useState(null);
  const [filter, setFilter] = useState(() => { try { return localStorage.getItem("stocks-buybacks-filter") || "big"; } catch { return "big"; } });
  const [sort, setSort] = useState(() => { try { return localStorage.getItem("stocks-buybacks-sort") || "size"; } catch { return "size"; } });
  const [limit, setLimit] = useState(12);
  const saveTimer = useRef(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/buybacks").then(r => r.json()).then(x => { if (!alive) return; if (x.error) setErr(x.error); else setD(x); }).catch(e => alive && setErr(String(e)));
    fetch("/api/special-dealbook").then(r => r.json()).then(x => { if (alive) setBook(x && Array.isArray(x.entries) ? { ...x, dismissed: x.dismissed || [] } : { entries: [], dismissed: [] }); }).catch(() => {});
    return () => { alive = false; clearTimeout(saveTimer.current); };
  }, []);
  useEffect(() => { try { localStorage.setItem("stocks-buybacks-filter", filter); localStorage.setItem("stocks-buybacks-sort", sort); } catch {} }, [filter, sort]);

  const rows = d?.buybacks || [];
  const day = today();
  const n = useMemo(() => counts(rows, day), [rows, day]);
  const list = useMemo(() => view(rows, { filter, sort, today: day }), [rows, filter, sort, day]);
  const shown = list.slice(0, limit);

  // the Deal Book is one file shared with Special Situations: a pin here is the same pin there
  const pinned = key => !!book && book.entries.some(e => e.cat === "buyback" && e.key === key);
  const pin = r => {
    if (!book) return;
    const key = String(r.cik);
    const next = pinned(key)
      ? { ...book, entries: book.entries.filter(e => !(e.cat === "buyback" && e.key === key)) }
      : { ...book, entries: [{ id: `buyback:${key}:${Date.now()}`, cat: "buyback", key, addedAt: day, thesis: "", notes: "", checks: {}, name: r.name, ticker: r.ticker, url: r.url, dates: r.expiry ? [{ label: "through", date: r.expiry }] : [] }, ...book.entries] };
    setBook(next);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => { fetch("/api/special-dealbook", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) }).catch(() => {}); }, 700);
  };

  const built = d?.built ? new Date(d.built) : null;
  return (
    <div id={id} style={{ ...card, padding: "14px 16px 10px", marginBottom: 14, scrollMarginTop: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
        <div style={label}>Buybacks · new authorisations in 8-K filings · last 60 days</div>
        {built && <div style={note}>read from EDGAR {built.toLocaleDateString(undefined, { month: "short", day: "numeric" })}, {built.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })} · refreshes every {d.ttlHours} hours</div>}
      </div>

      {err ? <div style={{ ...note, marginTop: 8, color: AMBER }}>Could not load the buyback tracker: {err}</div>
        : !d ? <div style={{ ...note, marginTop: 8 }}>Reading buyback announcements… the first read of the day sweeps EDGAR and can take two to three minutes.</div>
        : (<>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: "var(--text-primary)", fontFamily: fonts.heading, letterSpacing: -0.3, marginTop: 4, lineHeight: 1.4 }}>{finding(rows, day)}</div>
          {d.status && d.status !== "ok" && <div style={{ ...note, color: AMBER, marginTop: 4 }}>The last read failed ({d.status}); this is the copy before it.</div>}

          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", margin: "10px 0 8px" }}>
            {FILTERS.map(f => <button key={f.id} onClick={() => { setFilter(f.id); setLimit(12); }} style={pill(filter === f.id)}>{f.label} · {n[f.id]}</button>)}
            <span style={{ ...note, marginLeft: "auto" }}>order</span>
            <button onClick={() => setSort("size")} style={pill(sort === "size", SLATE)}>largest</button>
            <button onClick={() => setSort("newest")} style={pill(sort === "newest", SLATE)}>newest</button>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr>{[["", "left"], ["Company", "left"], ["Filed", "right"], ["Authorised", "right"], ["% of market cap", "left"], ["Market cap", "right"], ["Through", "right"], ["Notes", "left"], ["Price · day", "right"], ["Insiders, 30 days", "left"], ["8-K", "right"]].map(([t, a]) => th(t, a))}</tr></thead>
              <tbody>
                {shown.length === 0 && <tr><td colSpan={11} style={{ ...note, padding: 14, textAlign: "center" }}>Nothing matches this filter.</td></tr>}
                {shown.map(r => {
                  const key = String(r.cik), on = pinned(key);
                  const tone = r.verify ? AMBER : fin(r.pctCap) && r.pctCap >= 10 ? GREEN : fin(r.pctCap) && r.pctCap >= 5 ? CYAN : SLATE;
                  return (
                    <tr key={key} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                      {td(<button onClick={() => pin(r)} title={on ? "Remove from the Deal Book" : "Pin to the Deal Book (Special situations)"} style={{ background: on ? "rgba(250,204,21,0.14)" : "transparent", border: `1px solid ${on ? "#facc15" : "var(--border-subtle)"}`, color: on ? "#facc15" : "var(--text-muted)", borderRadius: 5, fontSize: 10, padding: "0 6px", cursor: "pointer", fontFamily: fonts.mono }}>{on ? "✓" : "+"}</button>, DIM, { textAlign: "left", width: 26 })}
                      {td(<>
                        <button onClick={() => onSelectStock && onSelectStock(r.ticker)} title={`Open ${r.ticker}`} style={{ background: "none", border: 0, padding: 0, cursor: "pointer", color: "var(--text-primary)", fontWeight: 700, fontFamily: fonts.heading, fontSize: 12 }}>{r.ticker}</button>
                        <ResearchLink links={researchLinks} symbol={r.ticker} style={{ marginLeft: 5, fontSize: 10 }} />
                        <span style={{ marginLeft: 8, color: "var(--text-secondary)" }}>{String(r.name || "").slice(0, 28)}</span>
                      </>, "var(--text-secondary)", { textAlign: "left" })}
                      {td(fd(r.filed), "var(--text-secondary)")}
                      {td(fin(r.usd) ? usd(r.usd) : fin(r.shares) ? `${(r.shares / 1e6).toFixed(1)}M sh` : "—")}
                      {td(<><SizeBar pct={r.verify ? null : r.pctCap} color={tone} /><span style={{ color: tone, fontWeight: 600 }}>{fin(r.pctCap) ? `${r.pctCap.toFixed(1)}%` : "—"}</span>{r.verify && <span style={{ marginLeft: 6 }}><Tag on color={AMBER}>check the size</Tag></span>}</>, tone, { textAlign: "left" })}
                      {td(usd(r.mcap), "var(--text-secondary)")}
                      {td(fd(r.expiry), "var(--text-secondary)")}
                      {td(<span style={{ display: "inline-flex", gap: 4 }}><Tag on={r.asr} color={CYAN}>accelerated</Tag><Tag on={r.additional} color={SLATE}>add-on</Tag><Tag on={r.debtFunded} color={AMBER}>debt-funded</Tag><Tag on={r.inEarnings} color={DIM}>with earnings</Tag><Tag on={!r.parsed} color={RED}>size not read</Tag></span>, SLATE, { textAlign: "left" })}
                      {td(<>{fin(r.price) ? `$${r.price.toFixed(2)}` : "—"}{fin(r.changePct) && <span style={{ marginLeft: 7, color: r.changePct === 0 ? SLATE : r.changePct > 0 ? GREEN : RED }}>{r.changePct > 0 ? "+" : ""}{r.changePct.toFixed(1)}%</span>}</>, "var(--text-secondary)")}
                      {td(r.insiders ? <span style={{ color: r.insiders.cluster ? GREEN : VIOLET }}>{r.insiders.buyers30} buyer{r.insiders.buyers30 === 1 ? "" : "s"} · {usd(r.insiders.dollars30)}{r.insiders.ceoCfo ? " · CEO/CFO" : ""}</span> : <span style={{ color: DIM }}>—</span>, SLATE, { textAlign: "left" })}
                      {td(r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer" style={{ color: "#818cf8", textDecoration: "none" }}>↗</a> : "—")}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {list.length > shown.length && (
            <div style={{ textAlign: "center", margin: "8px 0 2px" }}>
              <button onClick={() => setLimit(l => l + 25)} style={pill(false)}>show 25 more of {list.length - shown.length}</button>
              <button onClick={() => setLimit(list.length)} style={{ ...pill(false), marginLeft: 6 }}>show all {list.length}</button>
            </div>
          )}
          {limit > 12 && list.length > 12 && list.length <= shown.length && <div style={{ textAlign: "center", margin: "8px 0 2px" }}><button onClick={() => setLimit(12)} style={pill(false)}>show fewer</button></div>}

          <div style={{ ...note, marginTop: 8 }}>
            A fresh authorisation worth five to ten percent of the company is a signal, and one that lands beside insider buying is a stronger one (Suria). Announced is not executed: most programmes run for years and many never finish, so the check is the share count on the next 10-Q cover, net of stock compensation.
            Green is 10% or more of market cap, blue 5 to 10%. "Add-on" raises an existing programme; "with earnings" means it was announced inside an earnings release. Size is parsed from the 8-K (Items 8.01, 7.01, 2.02, 1.01; listed operating companies) and set against a market cap at most a week old; a size over half the company is flagged to check, and sorts last. + pins a row to the Deal Book under Special situations.
          </div>
        </>)}
    </div>
  );
}
