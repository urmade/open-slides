export default function Home() {
  return (
    <main className="home-shell">
      <header className="site-header">
        <a className="brand" href="/">
          <span className="brand-mark" aria-hidden="true">
            G
          </span>
          Grok Slides
        </a>
        <span className="status">
          <span className="status-dot" aria-hidden="true" />
          Foundation online
        </span>
      </header>

      <section className="hero" aria-labelledby="hero-title">
        <p className="eyebrow">Presentation workspace</p>
        <h1 id="hero-title">Shape complex ideas into clear slides.</h1>
        <p className="hero-copy">
          A focused foundation for drafting narratives, refining visual structure, and producing
          presentations people can act on.
        </p>
        <a className="text-link" href="/api/health">
          Check system health <span aria-hidden="true">→</span>
        </a>
      </section>

      <footer className="site-footer">Built for thoughtful storytelling.</footer>
    </main>
  );
}
