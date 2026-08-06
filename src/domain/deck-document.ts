import { z } from "zod";

export const DECK_DOCUMENT_SCHEMA_VERSION = 1 as const;

export const PageIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/);

const TitleSchema = z.string().trim().min(1).max(500);
const OptionalTextSchema = z.string().trim().min(1).max(2_000).optional();
const NotesSchema = z.string().max(20_000).default("");

const PageBaseSchema = z
  .object({
    id: PageIdSchema,
    notes: NotesSchema,
  })
  .strict();

export const BulletItemSchema = z
  .object({
    text: z.string().trim().min(1).max(1_000),
    detail: z.string().trim().min(1).max(2_000).optional(),
  })
  .strict();

export const CoverPageSchema = PageBaseSchema.extend({
  template: z.literal("cover"),
  eyebrow: z.string().trim().min(1).max(200).optional(),
  title: TitleSchema,
  subtitle: OptionalTextSchema,
  presenter: z.string().trim().min(1).max(300).optional(),
  backgroundAssetId: z.string().trim().min(1).max(128).optional(),
});

export const SectionPageSchema = PageBaseSchema.extend({
  template: z.literal("section"),
  label: z.string().trim().min(1).max(100).optional(),
  title: TitleSchema,
  subtitle: OptionalTextSchema,
});

export const BulletsPageSchema = PageBaseSchema.extend({
  template: z.literal("bullets"),
  title: TitleSchema,
  subtitle: OptionalTextSchema,
  items: z.array(BulletItemSchema).min(1).max(12),
});

export const ColumnContentSchema = z
  .object({
    heading: z.string().trim().min(1).max(300).optional(),
    body: z.string().trim().min(1).max(4_000).optional(),
    items: z.array(BulletItemSchema).min(1).max(8).optional(),
  })
  .strict()
  .refine((column) => column.heading || column.body || column.items, {
    message: "A column must contain a heading, body, or items",
  });

export const TwoColumnPageSchema = PageBaseSchema.extend({
  template: z.literal("two-column"),
  title: TitleSchema,
  subtitle: OptionalTextSchema,
  left: ColumnContentSchema,
  right: ColumnContentSchema,
});

export const CardSchema = z
  .object({
    title: z.string().trim().min(1).max(300),
    body: z.string().trim().min(1).max(2_000).optional(),
    label: z.string().trim().min(1).max(100).optional(),
    assetId: z.string().trim().min(1).max(128).optional(),
  })
  .strict();

export const CardsPageSchema = PageBaseSchema.extend({
  template: z.literal("cards"),
  title: TitleSchema,
  subtitle: OptionalTextSchema,
  cards: z.array(CardSchema).min(1).max(8),
});

export const QuotePageSchema = PageBaseSchema.extend({
  template: z.literal("quote"),
  quote: z.string().trim().min(1).max(4_000),
  attribution: z.string().trim().min(1).max(300).optional(),
  role: z.string().trim().min(1).max(300).optional(),
});

export const ImageFocusPageSchema = PageBaseSchema.extend({
  template: z.literal("image-focus"),
  title: TitleSchema.optional(),
  assetId: z.string().trim().min(1).max(128),
  alt: z.string().trim().min(1).max(1_000),
  caption: z.string().trim().min(1).max(2_000).optional(),
  fit: z.enum(["cover", "contain"]).default("cover"),
  focalPoint: z
    .object({
      x: z.number().finite().min(0).max(1),
      y: z.number().finite().min(0).max(1),
    })
    .strict()
    .optional(),
});

export const ClosingPageSchema = PageBaseSchema.extend({
  template: z.literal("closing"),
  title: TitleSchema,
  subtitle: OptionalTextSchema,
  callToAction: z
    .object({
      label: z.string().trim().min(1).max(200),
      url: z.string().url().max(2_000).optional(),
    })
    .strict()
    .optional(),
  contact: z.string().trim().min(1).max(500).optional(),
});

export const DeckPageSchema = z.discriminatedUnion("template", [
  CoverPageSchema,
  SectionPageSchema,
  BulletsPageSchema,
  TwoColumnPageSchema,
  CardsPageSchema,
  QuotePageSchema,
  ImageFocusPageSchema,
  ClosingPageSchema,
]);

export const DeckDocumentV1Schema = z
  .object({
    schemaVersion: z.literal(DECK_DOCUMENT_SCHEMA_VERSION),
    pages: z.array(DeckPageSchema).min(1).max(200),
  })
  .strict()
  .superRefine((document, context) => {
    const seen = new Set<string>();

    for (const [index, page] of document.pages.entries()) {
      if (seen.has(page.id)) {
        context.addIssue({
          code: "custom",
          message: `Duplicate page id: ${page.id}`,
          path: ["pages", index, "id"],
        });
      }
      seen.add(page.id);
    }
  });

export const DeckDocumentSchema = z.discriminatedUnion("schemaVersion", [DeckDocumentV1Schema]);

export type BulletItem = z.infer<typeof BulletItemSchema>;
export type CoverPage = z.infer<typeof CoverPageSchema>;
export type SectionPage = z.infer<typeof SectionPageSchema>;
export type BulletsPage = z.infer<typeof BulletsPageSchema>;
export type TwoColumnPage = z.infer<typeof TwoColumnPageSchema>;
export type CardsPage = z.infer<typeof CardsPageSchema>;
export type QuotePage = z.infer<typeof QuotePageSchema>;
export type ImageFocusPage = z.infer<typeof ImageFocusPageSchema>;
export type ClosingPage = z.infer<typeof ClosingPageSchema>;
export type DeckPage = z.infer<typeof DeckPageSchema>;
export type DeckDocumentV1 = z.infer<typeof DeckDocumentV1Schema>;
export type DeckDocument = z.infer<typeof DeckDocumentSchema>;
