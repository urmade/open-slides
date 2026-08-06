"use client";

import { useEffect } from "react";

export default function ErrorPage({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="state-shell">
      <section className="state-card" aria-labelledby="error-title">
        <p className="eyebrow">Application error</p>
        <h1 id="error-title">We hit an unexpected problem.</h1>
        <p className="state-copy">
          The interruption may be temporary. Try loading this part of the application again.
        </p>
        <div className="state-actions">
          <button className="primary-button" type="button" onClick={retry}>
            Try again
          </button>
          <a className="secondary-link" href="/">
            Return home
          </a>
        </div>
      </section>
    </main>
  );
}
