import { ChartNoAxesCombined } from "lucide-react";
import type { Metadata } from "next";
import type { CSSProperties } from "react";

import { SectionPlaceholder } from "@/components/section-placeholder";

export const metadata: Metadata = {
  title: "Insights",
};

export default function InsightsPage() {
  return (
    <SectionPlaceholder
      folio="04 · Insights"
      title="Signals for stronger presentation practice."
      description="Understand workspace activity and deck momentum without turning craft into noise."
      status="Metrics framework only"
    >
      <div className="placeholder-copy">
        <span className="placeholder-icon">
          <ChartNoAxesCombined aria-hidden="true" />
        </span>
        <p className="folio-label">Operational signals</p>
        <h2>Measure the workflow first. Measure the audience later.</h2>
        <p className="placeholder-description">
          Activity, generation, and export analytics will be connected in a future phase.
        </p>
      </div>
      <div className="insight-preview" role="img" aria-label="Illustrative insight chart">
        <div className="insight-legend">
          <span>Illustrative activity</span>
          <strong>—</strong>
        </div>
        <div className="insight-bars" aria-hidden="true">
          {[42, 64, 52, 78, 68, 88, 72].map((height, index) => (
            <span key={height} style={{ "--bar-height": `${height}%` } as CSSProperties}>
              <small>0{index + 1}</small>
            </span>
          ))}
        </div>
      </div>
    </SectionPlaceholder>
  );
}
