import { PassportIdentityError } from "@vercel/passport";
import { z } from "zod";

import type { ApiErrorPayload } from "@/features/decks/types";
import {
  DuplicateEntityError,
  EntityNotFoundError,
  IdempotencyConflictError,
  LastOwnerError,
  PermissionDeniedError,
  RevisionConflictError,
  UserMustSignInError,
} from "@/server/ports/errors";
import { AuthenticationRequiredError, InvalidIdentityError } from "@/server/services/auth-service";

export class InvalidRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidRequestError";
  }
}

function errorResponse(status: number, code: string, message: string, details?: unknown): Response {
  const payload: ApiErrorPayload = {
    error: {
      code,
      message,
      ...(details === undefined ? {} : { details }),
    },
  };
  return Response.json(payload, { status });
}

export async function readJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new InvalidRequestError("Request body must be valid JSON");
  }
}

export async function readOptionalJsonBody(request: Request): Promise<unknown> {
  const body = await request.text();
  if (!body.trim()) {
    return {};
  }

  try {
    return JSON.parse(body) as unknown;
  } catch {
    throw new InvalidRequestError("Request body must be valid JSON");
  }
}

export function apiErrorResponse(error: unknown): Response {
  if (error instanceof z.ZodError) {
    return errorResponse(400, "validation_error", "The request body is invalid", error.issues);
  }
  if (error instanceof InvalidRequestError || error instanceof RangeError) {
    return errorResponse(400, "invalid_request", error.message);
  }
  if (
    error instanceof AuthenticationRequiredError ||
    error instanceof InvalidIdentityError ||
    error instanceof PassportIdentityError
  ) {
    return errorResponse(401, "authentication_required", "Authentication is required");
  }
  if (error instanceof PermissionDeniedError) {
    return errorResponse(403, "permission_denied", "You do not have permission for this action");
  }
  if (error instanceof EntityNotFoundError) {
    return errorResponse(404, "not_found", `${error.entity} was not found`);
  }
  if (error instanceof RevisionConflictError) {
    return errorResponse(409, "revision_conflict", "The deck changed since it was loaded", {
      actualRevision: error.actualRevision,
      expectedRevision: error.expectedRevision,
    });
  }
  if (error instanceof DuplicateEntityError) {
    return errorResponse(409, "already_exists", `${error.entity} already exists`);
  }
  if (error instanceof IdempotencyConflictError) {
    return errorResponse(
      409,
      "idempotency_conflict",
      "The idempotency key was already used for a different generation request",
    );
  }
  if (error instanceof LastOwnerError) {
    return errorResponse(409, "last_owner", "A deck must retain at least one owner");
  }
  if (error instanceof UserMustSignInError) {
    return errorResponse(
      404,
      "user_must_sign_in",
      "This person must sign in once before you can share with them",
    );
  }

  console.error(error);
  return errorResponse(500, "internal_error", "An unexpected server error occurred");
}
