export default function DecksLoading() {
  return (
    <div
      className="workspace-page decks-page"
      role="status"
      aria-busy="true"
      aria-label="Loading deck library"
    >
      <header className="page-heading deck-page-heading">
        <div>
          <p className="folio-label accent-folio">01 · Deck library</p>
          <div className="skeleton skeleton-title" />
          <div className="skeleton skeleton-copy" />
        </div>
        <div className="skeleton skeleton-button" />
      </header>
      <div className="skeleton skeleton-controls" />
      <div className="deck-grid">
        {[1, 2, 3].map((item) => (
          <div className="deck-card skeleton-card" key={item}>
            <div className="skeleton skeleton-thumbnail" />
            <div className="deck-card-body">
              <div className="skeleton skeleton-card-title" />
              <div className="skeleton skeleton-card-copy" />
            </div>
          </div>
        ))}
      </div>
      <p className="sr-only">Loading decks…</p>
    </div>
  );
}
