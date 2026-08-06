import {
  type BulletItem,
  type DeckDocumentV1,
  DeckDocumentV1Schema,
  type DeckPage,
} from "@/domain/deck-document";
import { GENERATION_GUIDANCE_VERSION } from "@/server/generation/prompt-guidance";
import type {
  DeckGenerationInput,
  DeckGenerationResult,
  DeckGenerator,
} from "@/server/ports/deck-generator";

export const DETERMINISTIC_GENERATOR_VERSION = "local-deterministic-v1";

const SENTENCE_BREAK = /(?<=[.!?])\s+/;
const CLAUSE_BREAK = /\s*(?:;|:|—|–|\s-\s)\s*/;

function clean(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function truncate(value: string, maximum: number): string {
  const normalized = clean(value);
  if (normalized.length <= maximum) {
    return normalized;
  }
  const candidate = normalized.slice(0, maximum - 1);
  const boundary = candidate.lastIndexOf(" ");
  return `${candidate.slice(0, boundary > maximum * 0.6 ? boundary : candidate.length).trim()}…`;
}

function withoutTerminalPunctuation(value: string): string {
  return clean(value).replace(/[.!?:;,]+$/, "");
}

function splitParagraphs(prompt: string): string[] {
  const paragraphs = prompt
    .split(/\n\s*\n/)
    .map(clean)
    .filter(Boolean);
  return paragraphs.length > 0 ? paragraphs : [clean(prompt)];
}

function splitSentences(value: string): string[] {
  return value.split(SENTENCE_BREAK).map(clean).filter(Boolean);
}

function chunkWords(value: string): string[] {
  const words = clean(value).split(" ");
  if (words.length <= 12) {
    return [clean(value)];
  }
  const chunks: string[] = [];
  for (let index = 0; index < words.length; index += 10) {
    chunks.push(words.slice(index, index + 10).join(" "));
  }
  return chunks;
}

function ideaPool(paragraphs: string[]): string[] {
  const candidates = paragraphs.flatMap((paragraph) => {
    const sentences = splitSentences(paragraph);
    return sentences.flatMap((sentence) => {
      const clauses = sentence.split(CLAUSE_BREAK).map(clean).filter(Boolean);
      return clauses.length > 1 ? [sentence, ...clauses] : chunkWords(sentence);
    });
  });
  const unique = [...new Set(candidates.map(clean).filter(Boolean))];
  return unique.length > 0 ? unique : ["A clear idea deserves a clear narrative."];
}

function pageId(index: number, template: DeckPage["template"]): string {
  return `page-${String(index + 1).padStart(2, "0")}-${template}`;
}

function itemFromIdea(idea: string): BulletItem {
  const clauses = idea.split(/,\s+/).map(clean).filter(Boolean);
  if (clauses.length > 1) {
    return {
      text: truncate(withoutTerminalPunctuation(clauses[0]), 110),
      detail: truncate(clauses.slice(1).join(", "), 220),
    };
  }
  return { text: truncate(withoutTerminalPunctuation(idea), 150) };
}

function parseQuote(paragraphs: string[]): {
  quote: string;
  attribution?: string;
} | null {
  for (const paragraph of paragraphs) {
    const explicit = paragraph.match(/^quote:\s*(.+?)(?:\s+[—-]\s+(.+))?$/i);
    const quoted = paragraph.match(/^[“"](.+?)[”"](?:\s+[—-]\s+(.+))?$/);
    const match = explicit ?? quoted;
    if (match?.[1]) {
      return {
        quote: truncate(match[1], 1_200),
        ...(match[2] ? { attribution: truncate(match[2], 200) } : {}),
      };
    }
  }
  return null;
}

function bulletsPage(
  index: number,
  ideas: string[],
  cursor: number,
): Extract<DeckPage, { template: "bullets" }> {
  const items = Array.from({ length: Math.min(4, Math.max(2, ideas.length)) }, (_, offset) =>
    itemFromIdea(ideas[(cursor + offset + 1) % ideas.length]),
  );
  return {
    id: pageId(index, "bullets"),
    template: "bullets",
    title: truncate(withoutTerminalPunctuation(ideas[cursor % ideas.length]), 100),
    items,
    notes: "Connect the points into one argument and emphasize the progression.",
  };
}

function cardsPage(
  index: number,
  ideas: string[],
  cursor: number,
): Extract<DeckPage, { template: "cards" }> {
  const cards = Array.from({ length: Math.min(3, Math.max(2, ideas.length)) }, (_, offset) => {
    const idea = ideas[(cursor + offset + 1) % ideas.length];
    const item = itemFromIdea(idea);
    return {
      label: String(offset + 1).padStart(2, "0"),
      title: truncate(item.text, 80),
      body: truncate(item.detail ?? idea, 180),
    };
  });
  return {
    id: pageId(index, "cards"),
    template: "cards",
    title: truncate(withoutTerminalPunctuation(ideas[cursor % ideas.length]), 100),
    cards,
    notes: "Treat the cards as a connected set rather than independent facts.",
  };
}

function twoColumnPage(
  index: number,
  ideas: string[],
  cursor: number,
): Extract<DeckPage, { template: "two-column" }> {
  const left = ideas[(cursor + 1) % ideas.length];
  const right = ideas[(cursor + 2) % ideas.length];
  return {
    id: pageId(index, "two-column"),
    template: "two-column",
    title: truncate(withoutTerminalPunctuation(ideas[cursor % ideas.length]), 100),
    left: {
      heading: "What matters now",
      body: truncate(left, 300),
    },
    right: {
      heading: "What it enables",
      body: truncate(right, 300),
    },
    notes: "Contrast the current observation with the consequence or opportunity.",
  };
}

function buildContentPages(input: {
  pageCount: number;
  paragraphs: string[];
  ideas: string[];
}): DeckPage[] {
  const count = input.pageCount - 2;
  const quote = parseQuote(input.paragraphs);
  const quoteIndex = quote ? Math.min(1, count - 1) : -1;
  const pages: DeckPage[] = [];

  for (let slot = 0; slot < count; slot += 1) {
    const pageIndex = slot + 1;
    const cursor = slot * 3;
    if (slot === quoteIndex && quote) {
      pages.push({
        id: pageId(pageIndex, "quote"),
        template: "quote",
        quote: quote.quote,
        ...(quote.attribution ? { attribution: quote.attribution } : {}),
        notes: "Pause and let the quote carry the transition.",
      });
      continue;
    }
    if (slot === 0 && count >= 4 && input.paragraphs.length > 1) {
      const sentences = splitSentences(input.paragraphs[0]);
      pages.push({
        id: pageId(pageIndex, "section"),
        template: "section",
        label: "01 · Framing",
        title: truncate(withoutTerminalPunctuation(sentences[0] ?? input.ideas[0]), 110),
        ...(sentences[1] ? { subtitle: truncate(sentences[1], 240) } : {}),
        notes: "Establish the frame before moving into supporting evidence.",
      });
      continue;
    }

    const variant = (slot - (quoteIndex >= 0 && slot > quoteIndex ? 1 : 0)) % 3;
    pages.push(
      variant === 1
        ? cardsPage(pageIndex, input.ideas, cursor)
        : variant === 2
          ? twoColumnPage(pageIndex, input.ideas, cursor)
          : bulletsPage(pageIndex, input.ideas, cursor),
    );
  }

  return pages;
}

export class DeterministicDeckGenerator implements DeckGenerator {
  async generate(input: DeckGenerationInput): Promise<DeckGenerationResult> {
    if (!Number.isInteger(input.pageCount) || input.pageCount < 3 || input.pageCount > 12) {
      throw new RangeError("pageCount must be an integer from 3 to 12");
    }

    const paragraphs = splitParagraphs(input.prompt);
    const ideas = ideaPool(paragraphs);
    const document: DeckDocumentV1 = {
      schemaVersion: 1,
      pages: [
        {
          id: pageId(0, "cover"),
          template: "cover",
          eyebrow: input.theme.name,
          title: truncate(input.title, 180),
          subtitle: truncate(paragraphs[0], 300),
          ...(input.coverAssetId ? { backgroundAssetId: input.coverAssetId } : {}),
          notes: "Open with the core promise and explain why the audience should care.",
        },
        ...buildContentPages({ pageCount: input.pageCount, paragraphs, ideas }),
        {
          id: pageId(input.pageCount - 1, "closing"),
          template: "closing",
          title: "Turn the idea into the next move",
          subtitle: truncate(`Carry the clearest insight from ${input.title} into action.`, 240),
          callToAction: { label: "Start the conversation" },
          notes: "Close on the decision, action, or question the audience should take forward.",
        },
      ],
    };

    return {
      document: DeckDocumentV1Schema.parse(document),
      guidanceVersion: GENERATION_GUIDANCE_VERSION,
      generatorVersion: DETERMINISTIC_GENERATOR_VERSION,
    };
  }
}
