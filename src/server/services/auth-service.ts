import { randomUUID } from "node:crypto";

import type { User } from "@/domain/entities";
import type {
  ApplicationIdentity,
  IdentityProvider,
  IdentityRequestInput,
} from "@/server/ports/identity";
import type { OrganizationRepository } from "@/server/ports/organizations";
import type { UserRepository } from "@/server/ports/users";

import { actorContextForUser, type CurrentActorContext } from "./actor-context";

export class AuthenticationRequiredError extends Error {
  constructor(message = "Authentication is required") {
    super(message);
    this.name = "AuthenticationRequiredError";
  }
}

export class InvalidIdentityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidIdentityError";
  }
}

export type AuthServiceOptions = {
  production?: boolean;
  developmentUserId?: string;
  clock?: () => Date;
  userIdFactory?: () => string;
};

function isProductionEnvironment(): boolean {
  return process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";
}

function normalizedRequired(value: string | undefined, field: string): string {
  const normalized = value?.trim();
  if (!normalized) {
    throw new InvalidIdentityError(`Passport identity is missing ${field}`);
  }
  return normalized;
}

function normalizedEmail(email: string | undefined): string | null {
  const normalized = email?.trim().toLowerCase();
  return normalized || null;
}

export class AuthService {
  private readonly identities: IdentityProvider;
  private readonly organizations: OrganizationRepository;
  private readonly users: UserRepository;
  private readonly production: boolean;
  private readonly developmentUserId: string;
  private readonly clock: () => Date;
  private readonly userIdFactory: () => string;

  constructor(
    dependencies: {
      identities: IdentityProvider;
      organizations: OrganizationRepository;
      users: UserRepository;
    },
    options: AuthServiceOptions = {},
  ) {
    this.identities = dependencies.identities;
    this.organizations = dependencies.organizations;
    this.users = dependencies.users;
    this.production = options.production ?? isProductionEnvironment();
    this.developmentUserId =
      options.developmentUserId ?? process.env.GROK_SLIDES_PASSPORT_DEV_USER_ID ?? "user-ada";
    this.clock = options.clock ?? (() => new Date());
    this.userIdFactory = options.userIdFactory ?? (() => `user-${randomUUID()}`);
  }

  async currentActor(input?: IdentityRequestInput): Promise<CurrentActorContext | null> {
    const identity = await this.identities.readIdentity(input);
    if (!identity) {
      return null;
    }
    const user = await this.syncIdentity(identity);
    const organizations = await this.organizations.listOrganizationsForUser(user.id);
    const organization = organizations.toSorted(
      (left, right) => left.slug.localeCompare(right.slug) || left.id.localeCompare(right.id),
    )[0];
    return actorContextForUser(user, organization?.id);
  }

  async requireIdentity(input?: IdentityRequestInput): Promise<CurrentActorContext> {
    const actor = await this.currentActor(input);
    if (!actor) {
      throw new AuthenticationRequiredError();
    }
    return actor;
  }

  private async syncIdentity(identity: ApplicationIdentity): Promise<User> {
    const issuer = normalizedRequired(identity.issuer, "iss");
    const subject = normalizedRequired(identity.subject, "sub");
    const isDevelopmentIdentity = !identity.verified && identity.source === "local";

    if (!identity.verified && (this.production || !isDevelopmentIdentity)) {
      throw new InvalidIdentityError("Passport identity must be verified");
    }

    if (isDevelopmentIdentity && !this.production) {
      const developmentUser = await this.users.getUserById(this.developmentUserId);
      if (!developmentUser) {
        throw new InvalidIdentityError(
          `Configured Passport development user was not seeded: ${this.developmentUserId}`,
        );
      }
      return this.syncExistingUser(developmentUser, identity, issuer, subject);
    }

    const existing = await this.users.getUserByPassportIdentity(issuer, subject);
    if (existing) {
      return this.syncExistingUser(existing, identity, issuer, subject);
    }

    const email = normalizedEmail(identity.email);
    if (!email) {
      throw new InvalidIdentityError("Passport identity must include email on first sync");
    }
    if (this.production && !identity.verified) {
      throw new InvalidIdentityError("Passport identity must be verified on first sync");
    }

    const now = this.clock().toISOString();
    return this.users.createUser({
      id: this.userIdFactory(),
      email,
      name: identity.name?.trim() || email,
      avatarUrl: null,
      passportIssuer: issuer,
      passportSubject: subject,
      createdAt: now,
      updatedAt: now,
    });
  }

  private async syncExistingUser(
    user: User,
    identity: ApplicationIdentity,
    issuer: string,
    subject: string,
  ): Promise<User> {
    return this.users.syncUserFromPassport({
      id: user.id,
      passportIssuer: issuer,
      passportSubject: subject,
      email: normalizedEmail(identity.email) ?? user.email,
      name: identity.name?.trim() || user.name,
      avatarUrl: user.avatarUrl,
      updatedAt: this.clock().toISOString(),
    });
  }
}
