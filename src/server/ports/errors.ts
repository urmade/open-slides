export class EntityNotFoundError extends Error {
  readonly entity: string;
  readonly id: string;

  constructor(entity: string, id: string) {
    super(`${entity} not found: ${id}`);
    this.name = "EntityNotFoundError";
    this.entity = entity;
    this.id = id;
  }
}

export class DuplicateEntityError extends Error {
  readonly entity: string;
  readonly id: string;

  constructor(entity: string, id: string) {
    super(`${entity} already exists: ${id}`);
    this.name = "DuplicateEntityError";
    this.entity = entity;
    this.id = id;
  }
}

export class RevisionConflictError extends Error {
  readonly deckId: string;
  readonly expectedRevision: number;
  readonly actualRevision: number;

  constructor(deckId: string, expectedRevision: number, actualRevision: number) {
    super(
      `Deck ${deckId} revision conflict: expected ${expectedRevision}, actual ${actualRevision}`,
    );
    this.name = "RevisionConflictError";
    this.deckId = deckId;
    this.expectedRevision = expectedRevision;
    this.actualRevision = actualRevision;
  }
}
