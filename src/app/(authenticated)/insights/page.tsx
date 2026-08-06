import {
  ChartNoAxesCombined,
  FileArchive,
  Layers3,
  Palette,
  Presentation,
  UsersRound,
} from "lucide-react";
import type { Metadata } from "next";

import { getServerContainer } from "@/server/container";
import { getWorkspaceContext } from "@/server/workspace-context";

export const metadata: Metadata = {
  title: "Insights",
};

const EXPORT_LABELS = {
  pptx: "PowerPoint",
  pdf: "PDF",
  html: "HTML",
} as const;

export default async function InsightsPage() {
  const { actor, organizations } = await getWorkspaceContext();
  const organization = organizations[0];
  if (!organization) {
    return (
      <div className="workspace-page insights-page">
        <header className="page-heading">
          <div>
            <p className="folio-label accent-folio">04 · Insights</p>
            <h1>Usage signals need an organization.</h1>
            <p>Join an organization to see shared generation, export, and theme activity.</p>
          </div>
        </header>
        <section className="empty-state compact-empty-state">
          <span className="empty-state-mark">
            <ChartNoAxesCombined aria-hidden="true" />
          </span>
          <p className="folio-label">No organization selected</p>
          <h2>Personal activity stays private.</h2>
        </section>
      </div>
    );
  }

  const container = getServerContainer();
  const [insights, themes] = await Promise.all([
    container.analyticsService.organizationInsights({
      actor,
      organizationId: organization.id,
    }),
    container.libraryService.listThemes({ actor, organizationId: organization.id }),
  ]);
  const themeNames = new Map(themes.map((theme) => [theme.id, theme.name]));
  const statCards = [
    {
      label: "Daily active",
      value: insights.dailyActiveUsers,
      detail: "Unique members · trailing 24 hours",
      Icon: UsersRound,
    },
    {
      label: "Monthly active",
      value: insights.monthlyActiveUsers,
      detail: "Unique members · trailing 30 days",
      Icon: ChartNoAxesCombined,
    },
    {
      label: "Decks generated",
      value: insights.decksGenerated,
      detail: "Successfully completed generation jobs",
      Icon: Presentation,
    },
    {
      label: "Slides generated",
      value: insights.slidesGenerated,
      detail: "Structured slides from completed jobs",
      Icon: Layers3,
    },
  ];
  const totalExports = Object.values(insights.exportsByFormat).reduce(
    (total, count) => total + count,
    0,
  );
  const maximumThemeCount = insights.themePopularity[0]?.count ?? 0;

  return (
    <div className="workspace-page insights-page">
      <header className="page-heading insights-heading">
        <div>
          <p className="folio-label accent-folio">04 · Insights</p>
          <h1>Signals from how your team builds.</h1>
          <p>
            Server-recorded usage for {organization.name}, with content and prompts intentionally
            excluded.
          </p>
        </div>
        <div className="insights-freshness">
          <span>Current organization</span>
          <strong>{organization.name}</strong>
          <small>Updated {new Date(insights.generatedAt).toLocaleString()}</small>
        </div>
      </header>

      <section className="insights-stats" aria-label="Organization usage summary">
        {statCards.map(({ label, value, detail, Icon }) => (
          <article key={label}>
            <span>
              <Icon aria-hidden="true" />
            </span>
            <p>{label}</p>
            <strong>{value.toLocaleString()}</strong>
            <small>{detail}</small>
          </article>
        ))}
      </section>

      <div className="insights-breakdowns">
        <section className="insights-panel" aria-labelledby="exports-title">
          <header>
            <span>
              <FileArchive aria-hidden="true" />
            </span>
            <div>
              <p className="folio-label">Output activity</p>
              <h2 id="exports-title">Exports by format</h2>
            </div>
            <strong>{totalExports.toLocaleString()}</strong>
          </header>
          <ul className="export-breakdown">
            {Object.entries(insights.exportsByFormat).map(([format, count]) => (
              <li key={format}>
                <span>{EXPORT_LABELS[format as keyof typeof EXPORT_LABELS]}</span>
                <span aria-hidden="true">
                  <i
                    style={{
                      width: `${totalExports > 0 ? Math.max(5, (count / totalExports) * 100) : 0}%`,
                    }}
                  />
                </span>
                <strong>{count.toLocaleString()}</strong>
              </li>
            ))}
          </ul>
        </section>

        <section className="insights-panel" aria-labelledby="themes-title">
          <header>
            <span>
              <Palette aria-hidden="true" />
            </span>
            <div>
              <p className="folio-label">Visual systems</p>
              <h2 id="themes-title">Theme popularity</h2>
            </div>
          </header>
          {insights.themePopularity.length > 0 ? (
            <ol className="theme-breakdown">
              {insights.themePopularity.map(({ themeId, count }, index) => (
                <li key={themeId}>
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <div className="theme-breakdown-item-copy">
                    <strong>{themeNames.get(themeId) ?? "Retired theme"}</strong>
                    <span aria-hidden="true">
                      <i
                        style={{
                          width: `${maximumThemeCount > 0 ? (count / maximumThemeCount) * 100 : 0}%`,
                        }}
                      />
                    </span>
                  </div>
                  <strong>{count.toLocaleString()}</strong>
                </li>
              ))}
            </ol>
          ) : (
            <p className="insights-empty">Theme applications will appear after the first save.</p>
          )}
        </section>
      </div>

      <footer className="page-folio-footer">
        <span>Content-safe analytics</span>
        <span>Prompts and slide text are never stored in event properties.</span>
      </footer>
    </div>
  );
}
