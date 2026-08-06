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

export class PermissionDeniedError extends Error {
  readonly capability: string;
  readonly resourceId: string;

  constructor(capability: string, resourceId: string) {
    super(`Permission denied for ${capability} on ${resourceId}`);
    this.name = "PermissionDeniedError";
    this.capability = capability;
    this.resourceId = resourceId;
  }
}

export class LastOwnerError extends Error {
  readonly deckId: string;

  constructor(deckId: string) {
    super(`Deck ${deckId} must retain at least one collaborator owner`);
    this.name = "LastOwnerError";
    this.deckId = deckId;
  }
}

export class UserMustSignInError extends Error {
  readonly email: string;

  constructor(email: string) {
    super(`User must sign in once before sharing: ${email}`);
    this.name = "UserMustSignInError";
    this.email = email;
  }
}

export class IdempotencyConflictError extends Error {
  readonly idempotencyKey: string;

  constructor(idempotencyKey: string) {
    super(`Idempotency key was already used for a different request: ${idempotencyKey}`);
    this.name = "IdempotencyConflictError";
    this.idempotencyKey = idempotencyKey;
  }
}
