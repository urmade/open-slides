import Link from "next/link";

export default function NotFound() {
  return (
    <main className="state-shell">
      <section className="state-card" aria-labelledby="not-found-title">
        <p className="eyebrow">404 · Page not found</p>
        <h1 id="not-found-title">This slide is out of frame.</h1>
        <p className="state-copy">
          The page may have moved, or the address may be incomplete. Return to the workspace and
          start again.
        </p>
        <Link className="secondary-link" href="/">
          Return home <span aria-hidden="true">→</span>
        </Link>
      </section>
    </main>
  );
}
