"use client";

import Link from "next/link";
import { Scale, X } from "lucide-react";
import { useSyncExternalStore, useState } from "react";
import type { University } from "@/lib/data";

const key = "campusrelay.comparison.v1";
const event = "campusrelay:comparison";
const empty = "[]";
let fallback: string | null = null;
function snapshot() {
  try { return fallback ?? localStorage.getItem(key) ?? empty; }
  catch { return fallback ?? empty; }
}
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(event, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(event, callback);
  };
}
function useSelection() {
  const raw = useSyncExternalStore(subscribe, snapshot, () => null);
  try {
    const slugs: unknown = JSON.parse(raw ?? empty);
    const selected = Array.isArray(slugs) ? [...new Set(slugs.filter((slug): slug is string => typeof slug === "string" && /^[a-z0-9-]{1,80}$/.test(slug)))].slice(0, 3) : [];
    return { selected, ready: raw !== null };
  } catch { return { selected: [], ready: true }; }
}
function save(slugs: string[]) {
  const value = JSON.stringify(slugs);
  try { localStorage.setItem(key, value); fallback = null; }
  catch { fallback = value; }
  window.dispatchEvent(new Event(event));
}

export function CompareToggle({ campus, validSlugs }: { campus: University; validSlugs: string[] }) {
  const { selected: saved, ready } = useSelection();
  const selected = saved.filter((slug) => validSlugs.includes(slug));
  const [announcement, announce] = useState("");
  const active = selected.includes(campus.slug);
  return <>
    <button type="button" className="compare-toggle" disabled={!ready} aria-pressed={active} aria-label={`Compare ${campus.name}`} onClick={() => {
      if (!active && selected.length >= 3) {
        announce("Three campuses selected. Remove one to add another.");
        return;
      }
      announce(active ? `${campus.name} removed.` : `${campus.name} added.`);
      save(active ? selected.filter((slug) => slug !== campus.slug) : [...selected, campus.slug]);
    }}><Scale size={16} aria-hidden="true" />{active ? "Added to compare" : "Compare campus"}</button>
    <span role="status" className="compare-sr">{announcement}</span>
  </>;
}

export function CompareDock({ campuses }: { campuses: University[] }) {
  const selected = useSelection().selected.flatMap((slug) => campuses.find((campus) => campus.slug === slug) ?? []);
  if (!selected.length) return null;
  const slugs = selected.map(({ slug }) => slug);
  return <aside className="compare-dock" aria-labelledby="compare-dock-title">
    <h2 id="compare-dock-title">Compare campuses <span aria-live="polite">({selected.length}/3 selected)</span></h2>
    <ul>{selected.map(({ slug, short, name }) =>
      <li key={slug}><span className="compare-thumb" aria-hidden="true">{short}</span><span>{name}</span>
        <button type="button" aria-label={`Remove ${name} from comparison`} onClick={(event) => {
          const next = event.currentTarget.closest("li")?.nextElementSibling?.querySelector("button") ??
            event.currentTarget.closest("li")?.previousElementSibling?.querySelector("button");
          (next ?? Array.from(document.querySelectorAll<HTMLButtonElement>(".compare-toggle")).find((button) => button.getAttribute("aria-label") === `Compare ${name}`))?.focus();
          save(slugs.filter((value) => value !== slug));
        }}><X size={15} aria-hidden="true" /></button></li>)}</ul>
    <div className="compare-dock-actions">
      {selected.length < 3 && <Link href="/universities#campus-directory">+ Add another university to compare</Link>}
      {selected.length >= 2 ? <Link className="compare-primary" href={`/universities/compare?campuses=${slugs.join(",")}`}>Compare now ({selected.length})</Link>
        : <button type="button" className="compare-primary" disabled>Compare now (1)</button>}
    </div>
  </aside>;
}
