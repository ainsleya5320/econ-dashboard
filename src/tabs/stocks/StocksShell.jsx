import React from "react";
import { fonts } from "../../lib/styles.js";
import { card, label, note, GREEN, RED } from "../../components/dense.jsx";

// ============================================================================
// STOCKS SHELL — the frame every Stocks view sits in, in the Cockpit's own
// type: a page title with one line saying what the view is for, and the eight
// views grouped by what they are used for instead of one flat row.
//   Today         Home (what the market costs, the idea lists, the buyback
//                 tracker) and Watchlist (the names followed)
//   Find ideas    the S&P 500 screen, the Value book, Per employee, Special
//                 situations, Closed-end funds
//   Market check  Sin & Folly
// View ids are unchanged, so ?view=stocks&sub=<id> links keep working.
// ============================================================================

export const STOCK_NAV = [
  { group: "Today", items: [["overview", "Home"], ["screener", "Watchlist"]] },
  { group: "Find ideas", items: [["sp500", "S&P 500 screen"], ["book", "Value book"], ["people", "Per employee"], ["special", "Special situations"], ["cef", "Closed-end funds"]] },
  // a third entry is an address: the item is a link to a page that lives elsewhere, not a Stocks view
  { group: "Market check", items: [["sin", "Sin & Folly"], ["profits", "Profit equation ↗", "?view=economy&sub=growth&v=profits"]] },
];
export const STOCK_VIEWS = STOCK_NAV.flatMap(g => g.items.filter(i => !i[2]).map(i => i[0]));

const BLURB = {
  overview: "What the market costs today, and where to start looking.",
  screener: "The names I follow, on the numbers that matter.",
  sp500: "Every S&P 500 company on one sortable table.",
  book: "One-page research sheets to flip through, in the manner of Value Line.",
  people: "What each company earns, and is worth, per employee.",
  special: "Spinoffs, mergers, tenders, insiders and activists, read from filings.",
  cef: "Closed-end funds against the value of what they hold.",
  sin: "How stretched accounting and speculation have become.",
};

export function StocksHeader({ view, right = null }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 12, flexWrap: "wrap", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
        <span style={{ fontSize: 22, fontWeight: 700, color: "var(--text-primary)", fontFamily: fonts.heading, letterSpacing: -0.5 }}>Stocks</span>
        <span style={{ fontSize: 11, color: "var(--text-muted)", fontFamily: fonts.mono }}>{BLURB[view] || ""}</span>
      </div>
      {right}
    </div>
  );
}

export function StocksNav({ view, onChange }) {
  return (
    <nav aria-label="Stocks views" style={{ display: "flex", flexWrap: "wrap", gap: "10px 26px", alignItems: "flex-end", paddingBottom: 12, marginBottom: 16, borderBottom: "1px solid var(--border-subtle)" }}>
      {STOCK_NAV.map(g => (
        <div key={g.group}>
          <div style={{ ...label, fontSize: 8.5, letterSpacing: 0.9, color: "var(--text-muted)", marginBottom: 5 }}>{g.group}</div>
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
            {g.items.map(([id, text, href]) => {
              const on = view === id;
              if (href) return <a key={id} href={href} title="U.S. Economy → Growth → Profits engine: where corporate profits come from, and what share prices need from them" style={{ padding: "6px 12px", borderRadius: 6, whiteSpace: "nowrap", border: "1px solid var(--border-subtle)", color: "var(--text-secondary)", fontSize: 12, fontWeight: 500, fontFamily: fonts.heading, textDecoration: "none" }}>{text}</a>;
              return (
                <button key={id} onClick={() => onChange(id)} aria-pressed={on} style={{
                  padding: "6px 12px", borderRadius: 6, cursor: "pointer", whiteSpace: "nowrap",
                  border: `1px solid ${on ? "transparent" : "var(--border-subtle)"}`,
                  background: on ? "var(--tab-active-bg)" : "transparent",
                  color: on ? "var(--tab-active-color)" : "var(--text-secondary)",
                  fontSize: 12, fontWeight: on ? 600 : 500, fontFamily: fonts.heading,
                }}>{text}</button>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

// "On this page": the home is long, so its sections are one click away. A section still loading has no anchor yet; the click then does nothing.
export function JumpStrip({ items }) {
  const go = id => { const el = document.getElementById(id); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); };
  return (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
      <span style={{ ...label, fontSize: 8.5, color: "var(--text-muted)", marginRight: 2 }}>On this page</span>
      {items.map(([id, text]) => (
        <button key={id} onClick={() => go(id)} style={{ padding: "3px 10px", borderRadius: 6, cursor: "pointer", fontSize: 10.5, fontFamily: fonts.mono, whiteSpace: "nowrap", border: "1px solid var(--border-subtle)", background: "var(--bg-subtle)", color: "var(--text-secondary)" }}>{text}</button>
      ))}
    </div>
  );
}

// What each index pays: earnings over price, with the day's move. One card, four cells.
export function IndexYields({ rows, id }) {
  if (!rows) return null;
  return (
    <div id={id} style={{ ...card, padding: "10px 0 8px", marginBottom: 12, scrollMarginTop: 12 }}>
      <div style={{ ...label, padding: "0 14px 6px" }}>What the indexes pay · earnings ÷ price</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(170px, 100%), 1fr))" }}>
        {rows.map((idx, i) => {
          const chg = idx.changePct;
          return (
            <div key={idx.symbol} style={{ padding: "2px 14px 4px", borderLeft: i ? "1px solid var(--border-subtle)" : "none" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                <span style={{ fontSize: 11.5, color: "var(--text-secondary)", fontFamily: fonts.heading, fontWeight: 500 }}>{idx.name}</span>
                {chg != null && <span style={{ fontSize: 10.5, fontWeight: 600, fontFamily: fonts.mono, color: chg > 0 ? GREEN : chg < 0 ? RED : "var(--text-muted)" }}>{chg > 0 ? "+" : ""}{(chg * 100).toFixed(2)}%</span>}
              </div>
              <div style={{ fontSize: 24, fontWeight: 700, color: "var(--text-primary)", fontFamily: fonts.heading, letterSpacing: -0.8, lineHeight: 1.25 }}>
                {idx.earningsYield != null ? `${idx.earningsYield.toFixed(2)}%` : "—"}
              </div>
              <div style={note}>{idx.pe != null ? `P/E ${idx.pe.toFixed(1)}` : "P/E —"}{idx.price != null ? ` · $${idx.price.toFixed(2)}` : ""}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
