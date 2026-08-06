import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Access required",
};

export default function AccessRequiredPage() {
  return (
    <main className="state-shell">
      <section className="state-card" aria-labelledby="access-title">
        <p className="folio-label accent-folio">Passport access · 401</p>
        <h1 id="access-title">This workspace needs an authenticated identity.</h1>
        <p className="state-copy">
          Sign in through the Vercel Passport gate for this deployment, then return to your deck
          library.
        </p>
        <div className="state-actions">
          <Link className="primary-button" href="/decks">
            Try workspace again
          </Link>
          <a className="secondary-link" href="/api/health">
            Check system status
          </a>
        </div>
      </section>
    </main>
  );
}
