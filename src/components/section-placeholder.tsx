import type { ReactNode } from "react";

type SectionPlaceholderProps = {
  folio: string;
  title: string;
  description: string;
  status: string;
  children: ReactNode;
};

export function SectionPlaceholder({
  folio,
  title,
  description,
  status,
  children,
}: SectionPlaceholderProps) {
  return (
    <div className="workspace-page placeholder-page">
      <header className="page-heading">
        <div>
          <p className="folio-label accent-folio">{folio}</p>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        <span className="future-badge">{status}</span>
      </header>
      <section className="placeholder-stage" aria-label={`${title} preview`}>
        {children}
      </section>
      <footer className="page-folio-footer">
        <span>Grok Slides workspace</span>
        <span>{folio}</span>
      </footer>
    </div>
  );
}
