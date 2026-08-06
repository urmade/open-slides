import type { Asset, Theme } from "@/domain/entities";

export const LIBRARY_SEEDED_AT = "2026-01-01T00:00:00.000Z";

export const SEEDED_THEMES: Theme[] = [
  {
    id: "theme-cursor-brand",
    organizationId: null,
    name: "Cursor Brand Simple",
    description:
      "Warm neutral slides with restrained orange accents, adapted from the Cursor Simple brand theme.",
    tokens: {
      palette: {
        bg: "#F7F7F4",
        text: "#26251E",
        accent: "#F54E00",
      },
      fonts: {
        display: '"Helvetica Neue", Helvetica, Arial, system-ui, sans-serif',
        body: '"Helvetica Neue", Helvetica, Arial, system-ui, sans-serif',
      },
      typeScale: {
        hero: 96,
        body: 34,
      },
      radius: 4,
    },
    isDefault: true,
    createdAt: LIBRARY_SEEDED_AT,
    updatedAt: LIBRARY_SEEDED_AT,
  },
  {
    id: "theme-replit",
    organizationId: null,
    name: "Replit",
    description:
      "A warm developer aesthetic with cream canvas, terminal-inspired typography, and orange signal color.",
    tokens: {
      palette: {
        bg: "#FAF6F1",
        text: "#2F3034",
        accent: "#FF3C00",
      },
      fonts: {
        display: '"Space Grotesk", system-ui, -apple-system, sans-serif',
        body: '"IBM Plex Sans", system-ui, -apple-system, sans-serif',
      },
      typeScale: {
        hero: 164,
        body: 36,
      },
      radius: 10,
    },
    isDefault: false,
    createdAt: LIBRARY_SEEDED_AT,
    updatedAt: LIBRARY_SEEDED_AT,
  },
  {
    id: "theme-aurora",
    organizationId: null,
    name: "Aurora",
    description:
      "A dark developer-doc theme with near-black surfaces, quiet sans typography, and a violet accent.",
    tokens: {
      palette: {
        bg: "#0E0E0E",
        text: "#F5F5F5",
        accent: "#A78BFA",
      },
      fonts: {
        display:
          "-apple-system, BlinkMacSystemFont, 'Inter', 'SF Pro Display', system-ui, sans-serif",
        body: "-apple-system, BlinkMacSystemFont, 'Inter', system-ui, sans-serif",
      },
      typeScale: {
        hero: 116,
        body: 26,
      },
      radius: 16,
    },
    isDefault: false,
    createdAt: LIBRARY_SEEDED_AT,
    updatedAt: LIBRARY_SEEDED_AT,
  },
  {
    id: "theme-bright-sans",
    organizationId: null,
    name: "Bright Sans",
    description:
      "A friendly product theme with white canvas, geometric sans typography, and a calm blue accent.",
    tokens: {
      palette: {
        bg: "#FFFFFF",
        text: "#202124",
        accent: "#1A73E8",
      },
      fonts: {
        display: "'Inter Tight', 'Inter', -apple-system, system-ui, sans-serif",
        body: "'Inter', -apple-system, system-ui, sans-serif",
      },
      typeScale: {
        hero: 132,
        body: 32,
      },
      radius: 24,
    },
    isDefault: false,
    createdAt: LIBRARY_SEEDED_AT,
    updatedAt: LIBRARY_SEEDED_AT,
  },
];

const CURSOR_ATTRIBUTION =
  "Cursor brand artwork copied from /workspace/my-deck/assets for reusable local demo use.";

export const SEEDED_ASSETS: Asset[] = [
  {
    id: "asset-cursor-title-slide",
    organizationId: null,
    ownerId: null,
    fileName: "title_slide.svg",
    mediaType: "image/svg+xml",
    byteSize: 801_706,
    storageKey: "/assets/library/title_slide.svg",
    altText: "Abstract Cursor brand title slide background",
    attributionNotes: CURSOR_ATTRIBUTION,
    createdAt: LIBRARY_SEEDED_AT,
  },
  {
    id: "asset-cursor-horizontal-lockup-dark",
    organizationId: null,
    ownerId: null,
    fileName: "LOCKUP_HORIZONTAL_2D_DARK.svg",
    mediaType: "image/svg+xml",
    byteSize: 2_523,
    storageKey: "/assets/library/LOCKUP_HORIZONTAL_2D_DARK.svg",
    altText: "Light Cursor horizontal lockup for dark backgrounds",
    attributionNotes: CURSOR_ATTRIBUTION,
    createdAt: LIBRARY_SEEDED_AT,
  },
  {
    id: "asset-cursor-mark-dark",
    organizationId: null,
    ownerId: null,
    fileName: "cursor_dark.svg",
    mediaType: "image/svg+xml",
    byteSize: 793,
    storageKey: "/assets/library/cursor_dark.svg",
    altText: "Light Cursor mark for dark backgrounds",
    attributionNotes: CURSOR_ATTRIBUTION,
    createdAt: LIBRARY_SEEDED_AT,
  },
  {
    id: "asset-cursor-mark-light",
    organizationId: null,
    ownerId: null,
    fileName: "cursor_light.svg",
    mediaType: "image/svg+xml",
    byteSize: 793,
    storageKey: "/assets/library/cursor_light.svg",
    altText: "Dark Cursor mark for light backgrounds",
    attributionNotes: CURSOR_ATTRIBUTION,
    createdAt: LIBRARY_SEEDED_AT,
  },
];
