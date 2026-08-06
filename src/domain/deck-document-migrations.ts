import {
  DECK_DOCUMENT_SCHEMA_VERSION,
  type DeckDocumentV1,
  DeckDocumentV1Schema,
  PageIdSchema,
} from "./deck-document";

export class UnsupportedDeckDocumentVersionError extends Error {
  readonly version: unknown;

  constructor(version: unknown) {
    super(`Unsupported deck document schema version: ${String(version)}`);
    this.name = "UnsupportedDeckDocumentVersionError";
    this.version = version;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function migrateBulletItems(value: unknown): unknown {
  if (!Array.isArray(value)) {
    return value;
  }

  return value.map((item) => {
    if (typeof item === "string") {
      return { text: item };
    }
    if (!isRecord(item)) {
      return item;
    }
    return {
      text: item.text,
      detail: item.detail ?? item.description,
    };
  });
}

function migrateColumn(value: unknown): unknown {
  if (!isRecord(value)) {
    return value;
  }

  return {
    heading: value.heading ?? value.title,
    body: value.body,
    items: value.items === undefined ? undefined : migrateBulletItems(value.items),
  };
}

function migratePageContent(
  page: Record<string, unknown>,
  template: string,
): Record<string, unknown> {
  switch (template) {
    case "cover":
      return {
        eyebrow: page.eyebrow,
        title: page.title,
        subtitle: page.subtitle,
        presenter: page.presenter,
        backgroundAssetId: page.backgroundAssetId ?? page.backgroundImageAssetId,
      };
    case "section":
      return {
        label: page.label ?? page.sectionNumber,
        title: page.title,
        subtitle: page.subtitle,
      };
    case "bullets":
      return {
        title: page.title,
        subtitle: page.subtitle,
        items: migrateBulletItems(page.items ?? page.bullets),
      };
    case "two-column":
      return {
        title: page.title,
        subtitle: page.subtitle,
        left: migrateColumn(page.left),
        right: migrateColumn(page.right),
      };
    case "cards":
      return {
        title: page.title,
        subtitle: page.subtitle,
        cards: page.cards,
      };
    case "quote":
      return {
        quote: page.quote ?? page.text,
        attribution: page.attribution ?? page.author,
        role: page.role,
      };
    case "image-focus":
      return {
        title: page.title,
        assetId: page.assetId ?? page.imageAssetId,
        alt: page.alt,
        caption: page.caption,
        fit: page.fit,
        focalPoint: page.focalPoint,
      };
    case "closing": {
      const legacyCallToAction = optionalString(page.callToAction ?? page.cta);
      return {
        title: page.title,
        subtitle: page.subtitle,
        callToAction: legacyCallToAction ? { label: legacyCallToAction } : page.callToAction,
        contact: page.contact,
      };
    }
    default:
      return {};
  }
}

function uniquePageId(candidate: unknown, index: number, seen: Set<string>): string {
  const parsedCandidate = PageIdSchema.safeParse(candidate);
  const base = parsedCandidate.success ? parsedCandidate.data : `page-${index + 1}`;
  let id = base;
  let duplicate = 2;

  while (seen.has(id)) {
    const suffix = `-${duplicate}`;
    id = `${base.slice(0, 128 - suffix.length)}${suffix}`;
    duplicate += 1;
  }

  seen.add(id);
  return id;
}

function migrateLegacyDocument(input: Record<string, unknown>): DeckDocumentV1 {
  const pages = input.pages ?? input.slides;
  if (!Array.isArray(pages)) {
    return DeckDocumentV1Schema.parse(input);
  }

  const seen = new Set<string>();
  const migratedPages = pages.map((value, index) => {
    if (!isRecord(value)) {
      return value;
    }

    const template = value.template ?? value.type;
    return {
      id: uniquePageId(value.id, index, seen),
      notes: value.notes ?? value.speakerNotes ?? "",
      template,
      ...migratePageContent(value, String(template)),
    };
  });

  return DeckDocumentV1Schema.parse({
    schemaVersion: DECK_DOCUMENT_SCHEMA_VERSION,
    pages: migratedPages,
  });
}

export function migrateDeckDocument(input: unknown): DeckDocumentV1 {
  if (!isRecord(input)) {
    return DeckDocumentV1Schema.parse(input);
  }

  const version = input.schemaVersion;
  if (version === DECK_DOCUMENT_SCHEMA_VERSION) {
    return DeckDocumentV1Schema.parse(input);
  }
  if (version === undefined || version === 0) {
    return migrateLegacyDocument(input);
  }

  throw new UnsupportedDeckDocumentVersionError(version);
}

export function parseDeckDocument(input: unknown): DeckDocumentV1 {
  return migrateDeckDocument(input);
}
