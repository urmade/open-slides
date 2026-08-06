import { z } from "zod";

import { EntityIdSchema, ExportFormatSchema } from "@/domain/entities";

export const ExportTelemetryRequestSchema = z.discriminatedUnion("event", [
  z
    .object({
      event: z.literal("started"),
      format: ExportFormatSchema,
    })
    .strict(),
  z
    .object({
      event: z.literal("completed"),
      exportId: EntityIdSchema,
    })
    .strict(),
  z
    .object({
      event: z.literal("failed"),
      exportId: EntityIdSchema,
      error: z.string().trim().min(1).max(10_000),
    })
    .strict(),
]);

export type ExportTelemetryRequest = z.infer<typeof ExportTelemetryRequestSchema>;
