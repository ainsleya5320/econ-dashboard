// Links from a ticker to its company page in the private Research Database.
// /api/research-links says which tickers have a page (server/researchLinks.js);
// a ticker without one gets no link. The covered names are read at run time and
// never written into this repository.
import { useEffect, useState } from "react";

export function useResearchLinks() {
  const [links, setLinks] = useState(null);
  useEffect(() => {
    let live = true;
    fetch("/api/research-links").then(r => r.json()).then(d => { if (live) setLinks(d?.available ? d : null); }).catch(() => {});
    return () => { live = false; };
  }, []);
  return links;
}

const plain = s => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

// { href, title, status } for a symbol, or null when the Research Database has no page for it.
export function researchPage(links, symbol) {
  const pages = links?.pages;
  if (!pages || !symbol) return null;
  const s = String(symbol).toUpperCase(), p = plain(s);
  const page = pages[s] || pages[p] || Object.entries(pages).find(([k]) => plain(k) === p)?.[1];
  if (!page) return null;
  const what = page.status === "written" ? `written thesis${page.reviewed ? `, reviewed ${page.reviewed}` : ""}` : "thesis pending";
  const title = links.running === false
    ? `Research Database: ${page.key} (${what}). The Research Database app is not running: start it with the Start Economic Dashboard shortcut, then click again.`
    : `Open ${page.key} in the Research Database (${what})`;
  return { href: `${links.researchUrl}#${encodeURIComponent(page.key)}`, title, status: page.status, key: page.key };
}

// A small link for a ticker; renders nothing when there is no page. `label` defaults to an arrow.
export function ResearchLink({ links, symbol, label = "↗", style }) {
  const page = researchPage(links, symbol);
  if (!page) return null;
  return (
    <a href={page.href} target="_blank" rel="noopener noreferrer" title={page.title} onClick={e => e.stopPropagation()}
      style={{ color: page.status === "written" ? "#34d399" : "#94a3b8", textDecoration: "none", fontWeight: 600, opacity: links.running === false ? 0.55 : 1, ...style }}>
      {label}
    </a>
  );
}
