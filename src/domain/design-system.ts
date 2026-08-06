import { z } from "zod";

const CssValueSchema = z.string().trim().min(1).max(500);

export const DesignPaletteSchema = z
  .object({
    bg: CssValueSchema,
    text: CssValueSchema,
    accent: CssValueSchema,
  })
  .strict();

export const DesignFontsSchema = z
  .object({
    display: CssValueSchema,
    body: CssValueSchema,
  })
  .strict();

export const DesignTypeScaleSchema = z
  .object({
    hero: z.number().finite().positive().max(500),
    body: z.number().finite().positive().max(200),
  })
  .strict();

export const DesignSystemTokensSchema = z
  .object({
    palette: DesignPaletteSchema,
    fonts: DesignFontsSchema,
    typeScale: DesignTypeScaleSchema,
    radius: z.number().finite().nonnegative().max(200),
  })
  .strict();

export const DesignSystemSchema = DesignSystemTokensSchema;

export type DesignPalette = z.infer<typeof DesignPaletteSchema>;
export type DesignFonts = z.infer<typeof DesignFontsSchema>;
export type DesignTypeScale = z.infer<typeof DesignTypeScaleSchema>;
export type DesignSystemTokens = z.infer<typeof DesignSystemTokensSchema>;
export type DesignSystem = DesignSystemTokens;
