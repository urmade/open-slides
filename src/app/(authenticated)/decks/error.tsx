"use client";

import { RotateCcw } from "lucide-react";
import { useEffect } from "react";

export default function DecksError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="workspace-page">
      <section className="inline-error-state" aria-labelledby="deck-error-title">
        <p className="folio-label accent-folio">Deck library interrupted</p>
        <h1 id="deck-error-title">The library could not be loaded.</h1>
        <p>
          Your decks remain in storage. Retry the authenticated request to reconnect the workspace.
        </p>
        <button className="primary-button" type="button" onClick={reset}>
          <RotateCcw aria-hidden="true" size={17} />
          Try again
        </button>
      </section>
    </div>
  );
}
