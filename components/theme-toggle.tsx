"use client";

import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  function toggle() {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch { /* private mode */ }
  }
  return <button type="button" className="theme-toggle" onClick={toggle} aria-label="Switch between light and dark mode" title="Switch between light and dark mode">
    <Moon className="theme-icon-light" size={18} aria-hidden="true" />
    <Sun className="theme-icon-dark" size={18} aria-hidden="true" />
  </button>;
}
