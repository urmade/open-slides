import type { BulletItem, DeckDocumentV1, DeckPage, TwoColumnPage } from "@/domain/deck-document";

export type PageTemplate = DeckPage["template"];
export type PageIdFactory = () => string;

function defaultPageId(): string {
  return `page-${crypto.randomUUID()}`;
}

function pageTitle(page: DeckPage): string {
  if ("title" in page && page.title) {
    return page.title;
  }
  if (page.template === "quote") {
    return page.quote.slice(0, 120);
  }
  return "Untitled slide";
}

function pageSubtitle(page: DeckPage): string | undefined {
  return "subtitle" in page ? page.subtitle : undefined;
}

function columnItems(column: TwoColumnPage["left"]): BulletItem[] {
  if (column.items) {
    return column.items;
  }
  if (column.body) {
    return [{ text: column.heading ?? "Key point", detail: column.body }];
  }
  return column.heading ? [{ text: column.heading }] : [];
}

function bulletsFromPage(page: DeckPage): BulletItem[] {
  if (page.template === "bullets") {
    return structuredClone(page.items);
  }
  if (page.template === "two-column") {
    const items = [...columnItems(page.left), ...columnItems(page.right)];
    return items.length > 0 ? items.slice(0, 12) : [{ text: "Add a key point" }];
  }
  if (page.template === "cards") {
    return page.cards.map((card) => ({ text: card.title, detail: card.body })).slice(0, 12);
  }
  return [{ text: pageSubtitle(page) ?? "Add a key point" }];
}

function assetIdFromPage(page: DeckPage): string {
  if (page.template === "image-focus") {
    return page.assetId;
  }
  if (page.template === "cover" && page.backgroundAssetId) {
    return page.backgroundAssetId;
  }
  if (page.template === "cards") {
    const cardWithAsset = page.cards.find((card) => card.assetId);
    if (cardWithAsset?.assetId) {
      return cardWithAsset.assetId;
    }
  }
  return "missing-asset";
}

export function changePageTemplate(page: DeckPage, template: PageTemplate): DeckPage {
  if (page.template === template) {
    return page;
  }

  const base = { id: page.id, notes: page.notes };
  const title = pageTitle(page);
  const subtitle = pageSubtitle(page);
  switch (template) {
    case "cover":
      return { ...base, template, title, subtitle };
    case "section":
      return { ...base, template, title, subtitle };
    case "bullets":
      return { ...base, template, title, subtitle, items: bulletsFromPage(page) };
    case "two-column": {
      const items = bulletsFromPage(page);
      const split = Math.max(1, Math.ceil(items.length / 2));
      const leftItems = items.slice(0, split);
      const rightItems = items.slice(split);
      return {
        ...base,
        template,
        title,
        subtitle,
        left: { heading: "First perspective", items: leftItems },
        right: {
          heading: "Second perspective",
          items: rightItems.length > 0 ? rightItems : [{ text: "Add a contrasting point" }],
        },
      };
    }
    case "cards": {
      const cards = bulletsFromPage(page)
        .slice(0, 8)
        .map((item) => ({ title: item.text, body: item.detail }));
      return {
        ...base,
        template,
        title,
        subtitle,
        cards: cards.length > 0 ? cards : [{ title: "Add a card" }],
      };
    }
    case "quote":
      return { ...base, template, quote: title, attribution: subtitle };
    case "image-focus":
      return {
        ...base,
        template,
        title,
        assetId: assetIdFromPage(page),
        alt: title,
        caption: subtitle,
        fit: "cover",
      };
    case "closing":
      return { ...base, template, title, subtitle };
  }
}

export function reorderPage(document: DeckDocumentV1, from: number, to: number): DeckDocumentV1 {
  if (
    from === to ||
    from < 0 ||
    from >= document.pages.length ||
    to < 0 ||
    to >= document.pages.length
  ) {
    return document;
  }
  const pages = [...document.pages];
  const [moved] = pages.splice(from, 1);
  pages.splice(to, 0, moved);
  return { ...document, pages };
}

export function duplicatePage(
  document: DeckDocumentV1,
  index: number,
  createId: PageIdFactory = defaultPageId,
): DeckDocumentV1 {
  const page = document.pages[index];
  if (!page || document.pages.length >= 200) {
    return document;
  }
  const duplicate = { ...structuredClone(page), id: createId() } as DeckPage;
  const pages = [...document.pages];
  pages.splice(index + 1, 0, duplicate);
  return { ...document, pages };
}

export function deletePage(document: DeckDocumentV1, index: number): DeckDocumentV1 {
  if (document.pages.length <= 1 || index < 0 || index >= document.pages.length) {
    return document;
  }
  return {
    ...document,
    pages: document.pages.filter((_page, pageIndex) => pageIndex !== index),
  };
}

export function replacePage(
  document: DeckDocumentV1,
  index: number,
  page: DeckPage,
): DeckDocumentV1 {
  if (!document.pages[index] || document.pages[index].id !== page.id) {
    return document;
  }
  return {
    ...document,
    pages: document.pages.map((candidate, pageIndex) => (pageIndex === index ? page : candidate)),
  };
}
