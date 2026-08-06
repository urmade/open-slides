import type { ExportRecord } from "@/domain/entities";

export interface ExportRecordRepository {
  createExportRecord(record: ExportRecord): Promise<ExportRecord>;
  getExportRecordById(id: string): Promise<ExportRecord | null>;
  listExportRecordsForDeck(deckId: string): Promise<ExportRecord[]>;
}
