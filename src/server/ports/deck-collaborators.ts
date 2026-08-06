import type { DeckCollaborator, DeckCollaboratorRole } from "@/domain/entities";

export interface DeckCollaboratorRepository {
  getDeckCollaborator(deckId: string, userId: string): Promise<DeckCollaborator | null>;
  listDeckCollaborators(deckId: string): Promise<DeckCollaborator[]>;
  countDeckCollaboratorsByRole(deckId: string, role: DeckCollaboratorRole): Promise<number>;
  upsertDeckCollaborator(collaborator: DeckCollaborator): Promise<DeckCollaborator>;
  deleteDeckCollaborator(deckId: string, userId: string): Promise<boolean>;
}
