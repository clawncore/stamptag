import type { ReactNode } from "react";
import { SiteFooter } from "./SiteFooter";

export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <div className="legal-shell">
      <header className="legal-header">
        <a href="/" className="legal-brand">
          <img src="/tagstack-icon.png" alt="" width={32} height={32} />
          TagStack
        </a>
        <nav>
          <a href="/help">How to Use</a>
          <a href="/privacy">Privacy</a>
          <a href="/terms">Terms</a>
        </nav>
      </header>
      <main className="legal-main">
        <p className="legal-kicker">Barcode & Price-Tag Labels</p>
        <h1>{title}</h1>
        <p className="legal-updated">Last updated {updated}</p>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
