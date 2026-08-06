import type { Metadata } from "next";

import { AssetCatalog } from "@/components/asset-catalog";
import { getServerContainer } from "@/server/container";
import { getWorkspaceContext } from "@/server/workspace-context";

export const metadata: Metadata = {
  title: "Assets",
};

export default async function AssetsPage() {
  const { actor } = await getWorkspaceContext();
  const assets = await getServerContainer().libraryService.listAssets({ actor });

  return (
    <div className="workspace-page library-page">
      <header className="page-heading library-page-heading">
        <div>
          <p className="folio-label accent-folio">03 · Assets</p>
          <h1>A considered library for every visual.</h1>
          <p>Use governed artwork and brand material without hunting for file identifiers.</p>
        </div>
        <div className="library-count">
          <strong>{assets.length}</strong>
          <span>{assets.length === 1 ? "asset" : "assets"}</span>
        </div>
      </header>
      <AssetCatalog assets={assets} />
      <footer className="page-folio-footer">
        <span>Global and organization artwork</span>
        <span>03 / Assets</span>
      </footer>
    </div>
  );
}
