"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, Layers3 } from "lucide-react";
import "../demand.css";

const LINKS = [
  { href: "/demand", label: "Dashboard", exact: true },
  { href: "/demand/weather", label: "Weather impact" },
  { href: "/demand/substation", label: "Substations" },
];

export function DemandShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  return (
    <div className="demand-shell">
      <header className="demand-topbar">
        <Link href="/demand" className="demand-brand">
          <span style={{ color: "#17685d" }}><Activity size={22} /></span>
          <div>
            <strong>Demand-Response</strong>
            <small>INDIA RENEWABLE ATLAS</small>
          </div>
        </Link>
        <nav className="demand-nav">
          {LINKS.map((l) => {
            const active = l.exact ? path === l.href : path.startsWith(l.href);
            return (
              <Link key={l.href} href={l.href} className={active ? "active" : ""}>
                {l.label}
              </Link>
            );
          })}
        </nav>
        <Link href="/" className="demand-btn">
          <Layers3 size={15} /> Atlas home
        </Link>
      </header>
      <div className="demand-main">{children}</div>
    </div>
  );
}
