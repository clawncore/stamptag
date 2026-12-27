import type { ReactNode } from "react";
import { SiteFooter } from "./SiteFooter";

export function LegalPage({
  title,
  updated,
  wide = false,
  children,
}: {
  title: string;
  updated: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={wide ? "legal-shell legal-shell-wide" : "legal-shell"}>
      <header className="legal-header">
        <a href="/" className="legal-brand">
          <img src="/stamptag-icon.png" alt="" width={32} height={32} />
          StampTag
        </a>
        <nav>
          <a href="/help">How to Use</a>
          <a href="/privacy">Privacy</a>
          <a href="/terms">Terms</a>
        </nav>
      </header>
      <main className={wide ? "legal-main legal-main-wide" : "legal-main"}>
        <p className="legal-kicker">Barcode & Price-Tag Labels</p>
        <h1>{title}</h1>
        <p className="legal-updated">Last updated {updated}</p>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
