import type { CSSProperties } from "react";

import type { Theme } from "@/domain/entities";

export function ThemeCatalog({ themes }: { themes: Theme[] }) {
  return (
    <section className="library-grid theme-catalog-grid" aria-label="Available themes">
      {themes.map((theme) => {
        const style = {
          "--catalog-bg": theme.tokens.palette.bg,
          "--catalog-text": theme.tokens.palette.text,
          "--catalog-accent": theme.tokens.palette.accent,
          "--catalog-display": theme.tokens.fonts.display,
          "--catalog-body": theme.tokens.fonts.body,
          "--catalog-radius": `${theme.tokens.radius}px`,
        } as CSSProperties;
        return (
          <article className="library-card theme-catalog-card" key={theme.id}>
            <div className="theme-catalog-preview" style={style}>
              <span className="theme-catalog-kicker">{theme.name}</span>
              <strong>Ideas, made clear.</strong>
              <p>A structured visual system for the story you need to tell.</p>
              <span className="theme-catalog-signal" aria-hidden="true" />
            </div>
            <div className="library-card-copy">
              <div>
                <span className="library-scope">
                  {theme.organizationId ? "Organization" : "Global"}
                </span>
                {theme.isDefault ? <span className="library-default">Default</span> : null}
              </div>
              <h2>{theme.name}</h2>
              <p>{theme.description ?? "A reusable structured presentation theme."}</p>
              <dl className="theme-token-list">
                <div>
                  <dt>Display</dt>
                  <dd style={{ fontFamily: theme.tokens.fonts.display }}>Aa</dd>
                </div>
                <div>
                  <dt>Body</dt>
                  <dd>{theme.tokens.typeScale.body}px</dd>
                </div>
                <div>
                  <dt>Radius</dt>
                  <dd>{theme.tokens.radius}px</dd>
                </div>
              </dl>
            </div>
          </article>
        );
      })}
    </section>
  );
}
