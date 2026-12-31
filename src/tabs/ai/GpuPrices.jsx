import React, { useEffect, useMemo, useState } from "react";
import { finite, signed, seqBg } from "../options/ui.jsx";
import { useAiPulse } from "../AiPulseTab.jsx";
import GpuMarkets from "./GpuMarkets.jsx";
import GpuPredictionMarkets from "./GpuPredictionMarkets.jsx";
import NebiusSpot from "./NebiusSpot.jsx";
import { buildBoard, boardReading, drawerSummaries, MAIN_GPUS, money, monLabel } from "../../lib/gpuBoard.js";
import rules from "../../data/gpuIndexRules.json";
import "../options/OptionsResearch.css";

// ============================================================================
// GPU PRICES — AI Economy → Compute → GPU prices
// (?view=ai&sub=compute&section=prices; add &panel=forward to open a drawer).
//
// One board, then drawers. The board is a row per chip and a column per way
// the hour is sold, least commitment first: spot, a marketplace, three
// published indexes, posted list prices, a one-year reservation and the
// prediction-market price a year out, then the list-price change on a year
// and how much can be launched. It replaces the rentals table, the headline
// tiles and the first read of the price ladder; every chart that was on the
// page is still here, closed, under a one-line summary of what it shows:
//   key           what each index says it is built from (src/data/gpuIndexRules.json)
//   ladder        every price we hold, by source
//   history       a year of list prices
//   forward       CME futures and the prediction markets
//   availability  what can be launched right now
//   spot          a neocloud's spot auction and big-cloud spot by region
//   resale        secondhand hardware
// The numbers are assembled in src/lib/gpuBoard.js; the feeds are fetched
// here once and handed to the cards.
// ============================================================================

const useFeed = url => {
  const [s, setS] = useState({ d: null, err: null });
  useEffect(() => { let alive = true; fetch(url).then(r => r.json()).then(j => alive && setS(j?.error && !j.built ? { d: null, err: j.error } : { d: j, err: null })).catch(e => alive && setS({ d: null, err: e.message })); return () => { alive = false; }; }, [url]);
  return s;
};
const STORE = "aiCompute.prices.open.v1";
const DRAWERS = [
  ["key", "What each price measures", "four published indexes, four different definitions of the price"],
  ["ladder", "Every price, by source", "each price we hold for an hour of one GPU"],
  ["history", "A year of list prices", "weekly medians across about 40 providers"],
  ["forward", "Futures and prediction markets", "what CME, Polymarket and Kalshi price for the months ahead"],
  ["availability", "Can you launch one?", "the share of listings that can be started right now"],
  ["spot", "Spot markets", "a neocloud's auction, and big-cloud spot against list"],
  ["resale", "Secondhand hardware", "the used-GPU resale index"],
];
const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const pctTxt = v => (finite(v) ? signed(v, 0, "%") : "—");

// the columns, in groups; `v` is a price (shaded along the row), `pct` a change.
// Labels are kept short so that twelve columns fit a laptop-width card.
const columns = b => [
  { id: "spot", grp: "By the hour", label: "Spot", sub: "cheapest", v: r => r.spot?.v, tip: r => `${r.spot.src}: the cheapest of ${r.spot.n} spot source${r.spot.n === 1 ? "" : "s"}` },
  { id: "market", grp: "By the hour", label: "Vast.ai", sub: "median ask", v: r => r.market?.v, tip: r => `${r.market.n} on-demand offers${finite(r.market.min) ? `, cheapest ${money(r.market.min)}` : ""}` },
  { id: "index", grp: "Three indexes", label: "Ornn", sub: "rentals", v: r => r.index?.v, strong: true, tip: () => "Ornn index: completed on-demand rentals. Kalshi and Polymarket settle on it." },
  { id: "chg30", grp: "Three indexes", label: "30 d", sub: "Ornn", pct: r => r.index?.chg30, tip: () => "Change in the Ornn index over 30 days" },
  { id: "sd", grp: "Three indexes", label: "CME", sub: `${b.sdLabel || "front"} mark`, v: r => r.sd?.v, tip: r => `CME ${r.sd.label} future on the Silicon Data index${r.sd.traded ? "" : ": a settlement mark, no trades yet"}` },
  { id: "composite", grp: "Three indexes", label: "SemiAn.", sub: "blend", v: r => r.composite?.v, tip: () => "SemiAnalysis spot-contract composite: collected prices blended with contract surveys, hyperscalers weighted up" },
  { id: "neocloud", grp: "Posted prices", label: "Neocloud", sub: "median list", v: r => r.neocloud?.v, tip: r => `Median on-demand list price${r.neocloud.n ? ` of ${r.neocloud.n} providers` : ""} (GetDeploying)` },
  { id: "bigCloud", grp: "Posted prices", label: "AWS", sub: "list", v: r => r.bigCloud?.v, mark: r => (r.bigCloud?.src === "Azure" ? "†" : ""), tip: r => `${r.bigCloud.src} on-demand list price` },
  { id: "term", grp: "Posted prices", label: "1-year", sub: "reserved", v: r => r.term?.v, tip: r => `Median posted 12-month reservation${r.term.n ? ` of ${r.term.n} providers` : ""} (GetDeploying)` },
  { id: "yoy", grp: "Posted prices", label: "1 year", sub: "list change", pct: r => r.yoy?.chg, mark: r => (r.yoy?.since ? "‡" : ""), tip: r => `${money(r.yoy.yearAgo)} → ${money(r.yoy.now)}${r.yoy.since ? `, since first listed (${r.yoy.since})` : ""}` },
  { id: "forward", grp: "Ahead", label: b.forwardMonth ? monLabel(b.forwardMonth) : "A year out", sub: "expected", v: r => r.forward?.v, tip: r => `Polymarket median for ${monLabel(r.forward.month)}'s average of the Ornn index${r.forward.band ? `; middle half of the odds ${money(r.forward.band[0])} to ${money(r.forward.band[1])}` : ""}${finite(r.forward.cme) ? `. CME's mark for that month, on the Silicon Data index: ${money(r.forward.cme)}` : ""}` },
  { id: "launch", grp: "Supply", label: "Open", sub: "to launch", text: r => (r.launch ? `${r.launch.share}%` : "—"), strongIf: r => r.launch?.share === 0, tip: r => `${r.launch.available} of ${r.launch.rows} instance types × regions on Shadeform can be started` },
];

function Board({ board, feeds, loading }) {
  const [all, setAll] = useState(false);
  const cols = useMemo(() => columns(board), [board.sdLabel, board.forwardMonth]);
  const rows = board.rows.filter(r => all || MAIN_GPUS.includes(r.gpu));
  const extra = board.rows.length - board.rows.filter(r => MAIN_GPUS.includes(r.gpu)).length;
  const groups = cols.reduce((a, c) => { if (a.at(-1)?.[0] === c.grp) a.at(-1)[1]++; else a.push([c.grp, 1]); return a; }, []);
  const first = new Set(cols.filter((c, i) => i === 0 || cols[i - 1].grp !== c.grp).map(c => c.id));
  const failed = Object.entries({ "marketplaces and the Ornn index": !feeds.pulse, "hyperscaler prices": feeds.hyp.err, "list prices and availability": feeds.mkt.err, "CME futures": feeds.fut.err, "the spot auction": feeds.neb.err, Polymarket: feeds.pol.err }).filter(([k, v]) => v && (k !== "marketplaces and the Ornn index" || !loading)).map(([k]) => k);
  const marks = [rows.some(r => r.bigCloud?.src === "Azure") && "† Azure's list price, where AWS lists none.", rows.some(r => r.yoy?.since) && "‡ Since the chip was first listed, less than a year ago."].filter(Boolean);
  return (
    <section className="ocard" style={{ marginBottom: 8 }}>
      <header className="ocard-head">
        <div style={{ minWidth: 0 }}>
          <div className="ocard-eyebrow">Dollars per GPU-hour · every way the hour is sold · least commitment on the left</div>
          <h3 className="ocard-title">The rental board</h3>
        </div>
        {extra > 0 && <div className="ocard-tools"><button type="button" className="ochip" aria-pressed={all} onClick={() => setAll(v => !v)}>{all ? "Main chips" : `All ${board.rows.length} chips`}</button></div>}
      </header>
      <p className="ocard-finding">{boardReading(board.rows) || (loading ? "Loading GPU rental prices…" : "No GPU rental prices could be read.")}</p>
      {rows.length > 0 && (
        <div className="otable-wrap">
          <table className="otable oboard">
            <thead>
              <tr><th />{groups.map(([g, n]) => <th key={g} colSpan={n} className="ogrp ogs">{g}</th>)}</tr>
              <tr><th>GPU</th>{cols.map(c => <th key={c.id} data-label={`${c.label} · ${c.sub}`} className={first.has(c.id) ? "ogs" : undefined}>{c.label}<small>{c.sub}</small></th>)}</tr>
            </thead>
            <tbody>
              {rows.map(r => {
                const ps = cols.filter(c => c.v).map(c => c.v(r)).filter(v => finite(v) && v > 0), lo = Math.min(...ps), hi = Math.max(...ps);
                const heat = v => (ps.length > 1 && hi > lo ? seqBg((Math.log(v) - Math.log(lo)) / (Math.log(hi) - Math.log(lo)) * 0.85) : "transparent");
                return (
                  <tr key={r.gpu}>
                    <td>{r.gpu}</td>
                    {cols.map(c => {
                      const cls = [first.has(c.id) && "ogs", (c.strong || c.strongIf?.(r)) && "ostrong"].filter(Boolean).join(" ") || undefined;
                      const v = c.v ? c.v(r) : c.pct ? c.pct(r) : null, has = c.text ? c.text(r) !== "—" : finite(v);
                      const body = c.text ? c.text(r) : c.v ? money(v) : pctTxt(v);
                      const bg = has && c.v ? heat(v) : undefined;
                      return <td key={c.id} className={cls} style={bg ? { background: bg } : undefined} title={has && c.tip ? `${r.gpu} · ${c.tip(r)}` : undefined}>{body}{has && c.mark ? c.mark(r) : ""}</td>;
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="ocard-note">
        Shading runs from each row&apos;s cheapest price (light) to its dearest (dark). The {board.forwardMonth ? monLabel(board.forwardMonth) : "year-out"} column is Polymarket&apos;s median for the Ornn index; CME is the futures mark on the Silicon Data index. Hover a figure for its source. {marks.join(" ")}
        {failed.length > 0 && ` Not loaded: ${failed.join(", ")}.`}
      </p>
    </section>
  );
}

// what each index says it is built from, one row an index
function IndexKey() {
  const cols = [["name", "Index"], ["builtFrom", "Built from"], ["basis", "Stated as"], ["spot", "Spot"], ["reserved", "Reserved"], ["hyperscalers", "Hyperscalers"], ["region", "Region"], ["published", "Published"], ["here", "On the board"]];
  return (
    <div className="options-research" style={{ marginBottom: 12 }}>
      <section className="ocard">
        <div className="ocard-eyebrow">Each publisher&apos;s own methodology page · read {rules.checked}</div>
        <h3 className="ocard-title">Four indexes, four definitions of the price</h3>
        <p className="ocard-finding">{rules.takeaway}</p>
        <div className="otable-wrap">
          <table className="otable okey">
            <thead><tr>{cols.map(([k, h]) => <th key={k}>{h}</th>)}</tr></thead>
            <tbody>{rules.indexes.map(x => (
              <tr key={x.id}>{cols.map(([k]) => <td key={k}>{k === "name" ? <><a href={x.url} target="_blank" rel="noreferrer">{x.name}</a>{x.settles ? <small>settles {x.settles}</small> : null}</> : x[k]}</td>)}</tr>
            ))}</tbody>
          </table>
        </div>
        <div className="ocard-eyebrow" style={{ marginTop: 12 }}>The other columns</div>
        <dl className="okeylist">{rules.columns.map(([t, d]) => <React.Fragment key={t}><dt>{t}</dt><dd>{d}</dd></React.Fragment>)}</dl>
        <p className="ocard-note">{rules.note}</p>
      </section>
    </div>
  );
}

function Drawer({ id, title, sub, open, onToggle, children }) {
  return (
    <section id={`gpu-prices-${id}`} style={{ scrollMarginTop: 70 }}>
      <button type="button" className="odrawer-head" aria-expanded={open} onClick={() => onToggle(id)}>
        <span className="odrawer-caret" aria-hidden="true">{open ? "▾" : "▸"}</span>
        <span className="odrawer-title">{title}</span>
        <span className="odrawer-sub">{sub}</span>
      </button>
      {open && <div className="odrawer-body">{children}</div>}
    </section>
  );
}

export default function GpuPrices() {
  const fut = useFeed("/api/gpu-futures"), hyp = useFeed("/api/gpu-hyperscalers"), mkt = useFeed("/api/gpu-market-data"), neb = useFeed("/api/nebius-spot"), pol = useFeed("/api/polymarket-gpu"), semi = useFeed("/api/semi-h100");
  const pulse = useAiPulse();
  const today = localDay();
  const data = useMemo(() => ({ fut: fut.d, hyp: hyp.d, mkt: mkt.d, neb: neb.d, pol: pol.d, semi: semi.d, pulse }), [fut.d, hyp.d, mkt.d, neb.d, pol.d, semi.d, pulse]);
  const board = useMemo(() => buildBoard(data, today), [data, today]);
  const sums = useMemo(() => drawerSummaries(data, board, today), [data, board, today]);
  const feeds = { fut, hyp, mkt, neb, pol, pulse };

  // ?panel=forward opens a drawer on arrival; ?chip=h200 is the prediction-market panel's own link
  const [open, setOpen] = useState(() => {
    let o; try { o = JSON.parse(localStorage.getItem(STORE) || "null") || {}; } catch { o = {}; }
    const q = new URLSearchParams(window.location.search), want = q.get("panel") || (q.get("chip") ? "forward" : null);
    return want && DRAWERS.some(([id]) => id === want) ? { ...o, [want]: true } : o;
  });
  const toggle = id => setOpen(o => { const n = { ...o, [id]: !o[id] }; try { localStorage.setItem(STORE, JSON.stringify(n)); } catch { /* private window: not remembered */ } return n; });
  const body = {
    key: () => <IndexKey />,
    ladder: () => <GpuMarkets part="ladder" feeds={feeds} />,
    history: () => <GpuMarkets part="history" feeds={feeds} />,
    forward: () => <><GpuMarkets part="futures" feeds={feeds} /><GpuPredictionMarkets /></>,
    availability: () => <GpuMarkets part="availability" feeds={feeds} />,
    spot: () => <><NebiusSpot /><GpuMarkets part="hyperscalers" feeds={feeds} /></>,
    resale: () => <GpuMarkets part="resale" feeds={feeds} />,
  };

  return (
    <div className="options-research" style={{ marginBottom: 12 }}>
      <Board board={board} feeds={feeds} loading={!pulse && !mkt.d && !hyp.d} />
      <div className="odrawers">
        {DRAWERS.map(([id, title, fallback]) => (
          <Drawer key={id} id={id} title={title} sub={sums[id] || fallback} open={!!open[id]} onToggle={toggle}>{open[id] ? body[id]() : null}</Drawer>
        ))}
      </div>
    </div>
  );
}
