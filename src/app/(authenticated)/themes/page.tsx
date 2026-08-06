import type { Metadata } from "next";

import { ThemeCatalog } from "@/components/theme-catalog";
import { getServerContainer } from "@/server/container";
import { getWorkspaceContext } from "@/server/workspace-context";

export const metadata: Metadata = {
  title: "Themes",
};

export default async function ThemesPage() {
  const { actor } = await getWorkspaceContext();
  const themes = await getServerContainer().libraryService.listThemes({ actor });

  return (
    <div className="workspace-page library-page">
      <header className="page-heading library-page-heading">
        <div>
          <p className="folio-label accent-folio">02 · Themes</p>
          <h1>Design systems, ready when the story is.</h1>
          <p>Choose a reusable system for type, color, rhythm, and composition.</p>
        </div>
        <div className="library-count">
          <strong>{themes.length}</strong>
          <span>{themes.length === 1 ? "theme" : "themes"}</span>
        </div>
      </header>
      <ThemeCatalog themes={themes} />
      <footer className="page-folio-footer">
        <span>Structured theme tokens</span>
        <span>02 / Themes</span>
      </footer>
    </div>
  );
}
