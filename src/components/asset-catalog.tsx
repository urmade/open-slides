import type { Asset } from "@/domain/entities";

const byteFormatter = new Intl.NumberFormat("en", {
  maximumFractionDigits: 1,
});

function formatBytes(byteSize: number): string {
  if (byteSize < 1_000) {
    return `${byteSize} B`;
  }
  return `${byteFormatter.format(byteSize / 1_000)} KB`;
}

export function AssetCatalog({ assets }: { assets: Asset[] }) {
  return (
    <section className="library-grid asset-catalog-grid" aria-label="Available assets">
      {assets.map((asset) => (
        <article className="library-card asset-catalog-card" key={asset.id}>
          <div className="asset-catalog-preview">
            {/* Seeded local and uploaded asset URLs are intentionally rendered without optimization. */}
            {/* biome-ignore lint/performance/noImgElement: the asset repository supports arbitrary local and remote sources */}
            <img src={asset.storageKey} alt={asset.altText ?? ""} />
          </div>
          <div className="library-card-copy">
            <div>
              <span className="library-scope">
                {asset.organizationId ? "Organization" : asset.ownerId ? "Personal" : "Global"}
              </span>
              <span className="asset-file-meta">
                {asset.mediaType.replace("image/", "").toUpperCase()} ·{" "}
                {formatBytes(asset.byteSize)}
              </span>
            </div>
            <h2>{asset.fileName}</h2>
            <p>{asset.altText ?? "Reusable presentation artwork"}</p>
            {asset.attributionNotes ? (
              <small className="asset-attribution">{asset.attributionNotes}</small>
            ) : null}
          </div>
        </article>
      ))}
    </section>
  );
}
