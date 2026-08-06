"use client";

import { ChartNoAxesCombined, Images, Menu, Palette, PanelsTopLeft, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import type { WorkspaceOrganization } from "@/features/decks/types";

const navigation = [
  { href: "/decks", label: "Decks", icon: PanelsTopLeft },
  { href: "/themes", label: "Themes", icon: Palette },
  { href: "/assets", label: "Assets", icon: Images },
  { href: "/insights", label: "Insights", icon: ChartNoAxesCombined },
] as const;

type ShellNavigationProps = {
  user: {
    name: string;
    email: string;
    avatarUrl: string | null;
  };
  organizations: WorkspaceOrganization[];
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function Brand() {
  return (
    <Link className="shell-brand" href="/decks" aria-label="Grok Slides decks">
      <span className="shell-brand-mark" aria-hidden="true">
        G
      </span>
      <span>
        <strong>Grok</strong>
        <small>Slides</small>
      </span>
    </Link>
  );
}

function NavigationContent({
  user,
  organizations,
  onNavigate,
}: ShellNavigationProps & { onNavigate?: () => void }) {
  const pathname = usePathname();
  const organization = organizations[0];

  return (
    <>
      <div className="sidebar-brand-row">
        <Brand />
      </div>
      <div className="workspace-folio">
        <span className="folio-label">Workspace</span>
        <strong>{organization?.name ?? "Personal workspace"}</strong>
        <span>{organization ? `@${organization.slug}` : "Private account"}</span>
      </div>
      <nav className="shell-nav" aria-label="Workspace">
        <p className="folio-label">Library</p>
        {navigation.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              className="shell-nav-link"
              data-active={active ? "true" : undefined}
              href={href}
              key={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
            >
              <Icon aria-hidden="true" size={18} strokeWidth={1.8} />
              <span>{label}</span>
              <span className="nav-index" aria-hidden="true">
                0{navigation.findIndex((item) => item.href === href) + 1}
              </span>
            </Link>
          );
        })}
      </nav>
      <div className="sidebar-spacer" />
      <div className="sidebar-note">
        <span className="folio-label">Operational shell</span>
        <p>Draft, organize, and govern the work before presentation tools arrive.</p>
      </div>
      <div className="identity-card">
        {user.avatarUrl ? (
          // External Passport avatars are intentionally rendered without Next image optimization.
          // biome-ignore lint/performance/noImgElement: Passport avatar hosts are not known at build time.
          <img src={user.avatarUrl} alt="" />
        ) : (
          <span className="identity-avatar" aria-hidden="true">
            {initials(user.name)}
          </span>
        )}
        <span className="identity-copy">
          <strong>{user.name}</strong>
          <small>{user.email}</small>
        </span>
        <span className="identity-status" title="Authenticated with Vercel Passport">
          <span aria-hidden="true" />
          Passport
        </span>
      </div>
    </>
  );
}

export function ShellNavigation(props: ShellNavigationProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) {
      return;
    }

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileOpen]);

  return (
    <>
      <aside className="desktop-sidebar">
        <NavigationContent {...props} />
      </aside>
      <header className="mobile-header">
        <Brand />
        <button
          className="icon-button mobile-menu-button"
          type="button"
          aria-controls="mobile-navigation"
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
          onClick={() => setMobileOpen((open) => !open)}
        >
          {mobileOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
      </header>
      {mobileOpen ? (
        <div className="mobile-nav-layer">
          <button
            className="mobile-nav-scrim"
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="mobile-sidebar" id="mobile-navigation">
            <NavigationContent {...props} onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      ) : null}
    </>
  );
}
