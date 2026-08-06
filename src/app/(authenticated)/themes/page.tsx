import { Palette } from "lucide-react";
import type { Metadata } from "next";

import { SectionPlaceholder } from "@/components/section-placeholder";

export const metadata: Metadata = {
  title: "Themes",
};

export default function ThemesPage() {
  return (
    <SectionPlaceholder
      folio="02 · Themes"
      title="Design systems, ready when the story is."
      description="Curate the type, color, and composition rules that future decks can share."
      status="Library in development"
    >
      <div className="placeholder-copy">
        <span className="placeholder-icon">
          <Palette aria-hidden="true" />
        </span>
        <p className="folio-label">Editorial theme study</p>
        <h2>A visual language should feel authored, not assembled.</h2>
        <p className="placeholder-description">
          Theme creation, defaults, and organization sharing will be completed in a later phase.
        </p>
      </div>
      <div className="theme-study" aria-hidden="true">
        <div className="theme-study-card theme-study-card-dark">
          <span>Display</span>
          <strong>Aa</strong>
        </div>
        <div className="theme-study-card theme-study-card-paper">
          <span>Canvas</span>
          <strong>Warm</strong>
        </div>
        <div className="theme-study-card theme-study-card-orange">
          <span>Accent</span>
          <strong>Signal</strong>
        </div>
      </div>
    </SectionPlaceholder>
  );
}
