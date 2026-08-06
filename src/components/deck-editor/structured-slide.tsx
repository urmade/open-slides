import type { CSSProperties, ReactNode } from "react";

import type { BulletItem, DeckPage, TwoColumnPage } from "@/domain/deck-document";
import type { DesignSystemTokens } from "@/domain/design-system";
import {
  DEFAULT_DESIGN_TOKENS,
  type RenderAsset,
  renderAssetMap,
} from "@/features/deck-editor/rendering";

type StructuredSlideProps = {
  page: DeckPage;
  tokens?: DesignSystemTokens | null;
  assets?: RenderAsset[];
  pageNumber?: number;
  pageCount?: number;
};

type AssetArtworkProps = {
  assetId: string;
  assets: ReadonlyMap<string, RenderAsset>;
  alt?: string;
  fit?: "cover" | "contain";
  focalPoint?: { x: number; y: number };
  className?: string;
  children?: ReactNode;
};

function AssetArtwork({
  assetId,
  assets,
  alt,
  fit = "cover",
  focalPoint,
  className = "",
  children,
}: AssetArtworkProps) {
  const asset = assets.get(assetId);
  const objectPosition = focalPoint
    ? `${Math.round(focalPoint.x * 100)}% ${Math.round(focalPoint.y * 100)}%`
    : "50% 50%";

  return (
    <div className={`structured-asset ${className}`} data-missing-asset={!asset?.src || undefined}>
      {asset?.src ? (
        // biome-ignore lint/performance/noImgElement: renderer accepts local, data, and blob asset URLs that Next Image cannot safely optimize
        <img
          alt={alt ?? asset.altText ?? ""}
          draggable={false}
          src={asset.src}
          style={{ objectFit: fit, objectPosition }}
        />
      ) : (
        <div className="structured-asset-placeholder" role="img" aria-label="Asset unavailable">
          <span className="structured-asset-mark" aria-hidden="true">
            ◫
          </span>
          <strong>Asset unavailable</strong>
          <span>{asset?.fileName ?? assetId}</span>
        </div>
      )}
      {children}
    </div>
  );
}

function Folio({
  pageNumber,
  pageCount,
  inverse = false,
}: {
  pageNumber?: number;
  pageCount?: number;
  inverse?: boolean;
}) {
  if (pageNumber === undefined || pageCount === undefined) {
    return null;
  }
  return (
    <span className={`structured-folio ${inverse ? "structured-folio-inverse" : ""}`}>
      {String(pageNumber).padStart(2, "0")} / {String(pageCount).padStart(2, "0")}
    </span>
  );
}

function BulletList({ items }: { items: BulletItem[] }) {
  return (
    <ol className="structured-bullet-list">
      {items.map((item, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: schema bullet items do not have stable identifiers
        <li key={index}>
          <span className="structured-bullet-index">{String(index + 1).padStart(2, "0")}</span>
          <div>
            <strong>{item.text}</strong>
            {item.detail ? <p>{item.detail}</p> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

function Column({ content }: { content: TwoColumnPage["left"] }) {
  return (
    <section className="structured-column">
      {content.heading ? <h2>{content.heading}</h2> : null}
      {content.body ? <p className="structured-column-body">{content.body}</p> : null}
      {content.items ? <BulletList items={content.items} /> : null}
    </section>
  );
}

function SlideHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header className="structured-slide-header">
      <span className="structured-kicker">Grok Slides</span>
      <h1>{title}</h1>
      {subtitle ? <p>{subtitle}</p> : null}
    </header>
  );
}

function pageContent(
  page: DeckPage,
  assets: ReadonlyMap<string, RenderAsset>,
  pageNumber?: number,
  pageCount?: number,
) {
  switch (page.template) {
    case "cover":
      return (
        <div
          className={`structured-template structured-cover ${page.backgroundAssetId ? "has-art" : ""}`}
        >
          {page.backgroundAssetId ? (
            <AssetArtwork
              assetId={page.backgroundAssetId}
              assets={assets}
              alt=""
              className="structured-cover-art"
            >
              <span className="structured-cover-scrim" />
            </AssetArtwork>
          ) : (
            <div className="structured-cover-orbit" aria-hidden="true" />
          )}
          <div className="structured-cover-copy">
            {page.eyebrow ? <span className="structured-kicker">{page.eyebrow}</span> : null}
            <h1>{page.title}</h1>
            {page.subtitle ? <p>{page.subtitle}</p> : null}
            {page.presenter ? <span className="structured-presenter">{page.presenter}</span> : null}
          </div>
          <Folio
            pageNumber={pageNumber}
            pageCount={pageCount}
            inverse={Boolean(page.backgroundAssetId)}
          />
        </div>
      );
    case "section":
      return (
        <div className="structured-template structured-section">
          <span className="structured-section-rule" aria-hidden="true" />
          {page.label ? <span className="structured-section-label">{page.label}</span> : null}
          <h1>{page.title}</h1>
          {page.subtitle ? <p>{page.subtitle}</p> : null}
          <Folio pageNumber={pageNumber} pageCount={pageCount} />
        </div>
      );
    case "bullets":
      return (
        <div className="structured-template structured-content-slide">
          <SlideHeader title={page.title} subtitle={page.subtitle} />
          <div className="structured-bullets-body">
            <BulletList items={page.items} />
          </div>
          <Folio pageNumber={pageNumber} pageCount={pageCount} />
        </div>
      );
    case "two-column":
      return (
        <div className="structured-template structured-content-slide">
          <SlideHeader title={page.title} subtitle={page.subtitle} />
          <div className="structured-columns">
            <Column content={page.left} />
            <Column content={page.right} />
          </div>
          <Folio pageNumber={pageNumber} pageCount={pageCount} />
        </div>
      );
    case "cards": {
      const columns = page.cards.length <= 2 ? page.cards.length : page.cards.length <= 6 ? 3 : 4;
      return (
        <div className="structured-template structured-content-slide structured-cards-slide">
          <SlideHeader title={page.title} subtitle={page.subtitle} />
          <div
            className="structured-card-grid"
            style={{ gridTemplateColumns: `repeat(${Math.max(1, columns)}, minmax(0, 1fr))` }}
          >
            {page.cards.map((card, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: schema cards do not have stable identifiers
              <article className="structured-card" key={index}>
                {card.assetId ? (
                  <AssetArtwork
                    assetId={card.assetId}
                    assets={assets}
                    alt={card.title}
                    className="structured-card-art"
                  />
                ) : null}
                <div className="structured-card-copy">
                  {card.label ? <span>{card.label}</span> : null}
                  <h2>{card.title}</h2>
                  {card.body ? <p>{card.body}</p> : null}
                </div>
              </article>
            ))}
          </div>
          <Folio pageNumber={pageNumber} pageCount={pageCount} />
        </div>
      );
    }
    case "quote":
      return (
        <div className="structured-template structured-quote">
          <span className="structured-quote-mark" aria-hidden="true">
            “
          </span>
          <blockquote>{page.quote}</blockquote>
          {page.attribution ? (
            <p>
              <strong>{page.attribution}</strong>
              {page.role ? <span>{page.role}</span> : null}
            </p>
          ) : null}
          <Folio pageNumber={pageNumber} pageCount={pageCount} />
        </div>
      );
    case "image-focus":
      return (
        <div className="structured-template structured-image-focus">
          <AssetArtwork
            assetId={page.assetId}
            assets={assets}
            alt={page.alt}
            fit={page.fit}
            focalPoint={page.focalPoint}
            className="structured-focus-art"
          />
          {page.title || page.caption ? (
            <div className="structured-image-caption">
              {page.title ? <h1>{page.title}</h1> : null}
              {page.caption ? <p>{page.caption}</p> : null}
            </div>
          ) : null}
          <Folio pageNumber={pageNumber} pageCount={pageCount} inverse />
        </div>
      );
    case "closing":
      return (
        <div className="structured-template structured-closing">
          <span className="structured-closing-rule" aria-hidden="true" />
          <h1>{page.title}</h1>
          {page.subtitle ? <p>{page.subtitle}</p> : null}
          {page.callToAction ? (
            <span className="structured-cta">{page.callToAction.label}</span>
          ) : null}
          {page.contact ? <span className="structured-contact">{page.contact}</span> : null}
          <Folio pageNumber={pageNumber} pageCount={pageCount} />
        </div>
      );
  }
}

export function StructuredSlide({
  page,
  tokens = DEFAULT_DESIGN_TOKENS,
  assets = [],
  pageNumber,
  pageCount,
}: StructuredSlideProps) {
  const resolvedTokens = tokens ?? DEFAULT_DESIGN_TOKENS;
  const style = {
    "--slide-bg": resolvedTokens.palette.bg,
    "--slide-text": resolvedTokens.palette.text,
    "--slide-accent": resolvedTokens.palette.accent,
    "--slide-display": resolvedTokens.fonts.display,
    "--slide-body": resolvedTokens.fonts.body,
    "--slide-hero": `${resolvedTokens.typeScale.hero}px`,
    "--slide-body-size": `${resolvedTokens.typeScale.body}px`,
    "--slide-radius": `${resolvedTokens.radius}px`,
  } as CSSProperties;

  return (
    <article
      className="structured-slide"
      data-page-id={page.id}
      data-template={page.template}
      style={style}
    >
      {pageContent(page, renderAssetMap(assets), pageNumber, pageCount)}
    </article>
  );
}
