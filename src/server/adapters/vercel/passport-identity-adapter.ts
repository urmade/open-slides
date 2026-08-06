import "server-only";

import {
  getIdentity,
  type PassportIdentity,
  type PassportIdentityInput,
  type PassportIdentityOptions,
} from "@vercel/passport";

import type {
  ApplicationIdentity,
  IdentityProvider,
  IdentityRequestInput,
} from "@/server/ports/identity";

export type PassportIdentityReader = (
  input?: IdentityRequestInput | PassportIdentityInput,
  options?: PassportIdentityOptions,
) => Promise<PassportIdentity | null>;

export type PassportIdentityAdapterOptions = {
  identityReader?: PassportIdentityReader;
  production?: boolean;
};

function isProductionEnvironment(): boolean {
  return process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";
}

export class PassportIdentityAdapter implements IdentityProvider {
  private readonly identityReader: PassportIdentityReader;
  private readonly production: boolean;

  constructor(options: PassportIdentityAdapterOptions = {}) {
    this.identityReader = options.identityReader ?? getIdentity;
    this.production = options.production ?? isProductionEnvironment();
  }

  async readIdentity(input?: IdentityRequestInput): Promise<ApplicationIdentity | null> {
    const identity = await this.identityReader(
      input,
      this.production
        ? {
            allowUnverified: false,
            development: false,
          }
        : undefined,
    );
    if (!identity) {
      return null;
    }

    const issuer = identity.payload.iss;
    if (typeof issuer !== "string" || issuer.trim() === "" || identity.subject.trim() === "") {
      throw new Error("Passport identity is missing a stable issuer or subject");
    }

    return {
      issuer,
      subject: identity.subject,
      email: identity.email,
      name: identity.name,
      verified: identity.verified,
      source: identity.tokenSource,
    };
  }
}
