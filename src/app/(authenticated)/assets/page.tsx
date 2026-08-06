import { ImagePlus } from "lucide-react";
import type { Metadata } from "next";

import { SectionPlaceholder } from "@/components/section-placeholder";

export const metadata: Metadata = {
  title: "Assets",
};

export default function AssetsPage() {
  return (
    <SectionPlaceholder
      folio="03 · Assets"
      title="A considered library for every visual."
      description="Organize source imagery and brand material before it enters a presentation."
      status="Uploads coming later"
    >
      <div className="placeholder-copy">
        <span className="placeholder-icon">
          <ImagePlus aria-hidden="true" />
        </span>
        <p className="folio-label">Asset desk</p>
        <h2>Keep evidence, imagery, and identity in one governed place.</h2>
        <p className="placeholder-description">
          Upload, tagging, and usage tracking will arrive with the asset workflow.
        </p>
      </div>
      <div className="asset-drop-preview" aria-hidden="true">
        <div className="asset-preview-orbit asset-preview-orbit-one" />
        <div className="asset-preview-orbit asset-preview-orbit-two" />
        <ImagePlus size={34} strokeWidth={1.5} />
        <strong>Drop zone reserved</strong>
        <span>Images · diagrams · brand marks</span>
      </div>
    </SectionPlaceholder>
  );
}
