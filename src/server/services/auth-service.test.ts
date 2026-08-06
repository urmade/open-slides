import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import type { PassportIdentity } from "@vercel/passport";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocalJsonDatabaseAdapter } from "@/server/adapters/local/local-json-database";
import {
  PassportIdentityAdapter,
  type PassportIdentityReader,
} from "@/server/adapters/vercel/passport-identity-adapter";
import type { OrganizationRepository } from "@/server/ports/organizations";

import { AuthenticationRequiredError, AuthService, InvalidIdentityError } from "./auth-service";

const testDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(
    testDirectories.splice(0).map((directory) => rm(directory, { force: true, recursive: true })),
  );
});

async function createTestDirectory(): Promise<string> {
  const directory = await mkdtemp(path.join(tmpdir(), "grok-slides-auth-"));
  testDirectories.push(directory);
  return directory;
}

function passportIdentity(
  overrides: Partial<PassportIdentity> & {
    issuer?: string;
    subject?: string;
  } = {},
): PassportIdentity {
  const {
    issuer = "https://passport.vercel.com/acme",
    subject = "owner:acme:connector:workos:principal:stable-passport-subject",
    ...identityOverrides
  } = overrides;
  return {
    token: "raw-token-that-must-not-be-persisted",
    tokenSource: "header",
    verified: true,
    payload: {
      typ: "passport",
      iss: issuer,
      sub: subject,
      external_sub: "mutable-external-subject",
      email: "person@example.test",
      name: "Passport Person",
    },
    subject,
    externalSubject: "mutable-external-subject",
    email: "person@example.test",
    name: "Passport Person",
    owner: { slug: "acme" },
    ...identityOverrides,
  };
}

describe("Passport identity adapter", () => {
  it("accepts request-like input, supports default request context, and drops sensitive claims", async () => {
    const identity = passportIdentity();
    const reader = vi.fn(async () => identity) as PassportIdentityReader;
    const adapter = new PassportIdentityAdapter({
      identityReader: reader,
      production: false,
    });
    const request = new Request("https://example.test", {
      headers: { "x-test": "request-like" },
    });

    const mapped = await adapter.readIdentity(request);
    expect(reader).toHaveBeenNthCalledWith(1, request, undefined);
    expect(mapped).toEqual({
      issuer: identity.payload.iss,
      subject: identity.subject,
      email: identity.email,
      name: identity.name,
      verified: true,
      source: "header",
    });
    expect(mapped).not.toHaveProperty("token");
    expect(mapped).not.toHaveProperty("externalSubject");
    expect(mapped).not.toHaveProperty("sid");

    await adapter.readIdentity();
    expect(reader).toHaveBeenNthCalledWith(2, undefined, undefined);
  });

  it("disables development and unverified identities in production", async () => {
    const reader = vi.fn(async () => null) as PassportIdentityReader;
    const adapter = new PassportIdentityAdapter({
      identityReader: reader,
      production: true,
    });

    await expect(adapter.readIdentity()).resolves.toBeNull();
    expect(reader).toHaveBeenCalledWith(undefined, {
      allowUnverified: false,
      development: false,
    });
  });
});

describe("AuthService identity synchronization", () => {
  it("maps an unverified local identity to the configurable seeded user without storing a token", async () => {
    const dataDir = await createTestDirectory();
    const users = new LocalJsonDatabaseAdapter({ dataDir });
    const rawIdentity = passportIdentity({
      issuer: "https://passport.vercel.com/local",
      subject: "owner:local:connector:local:principal:test-user",
      tokenSource: "local",
      verified: false,
    });
    rawIdentity.payload.iss = "https://passport.vercel.com/local";
    rawIdentity.payload.sub = rawIdentity.subject;
    const identityReader = vi.fn(async () => rawIdentity) as PassportIdentityReader;
    const identities = new PassportIdentityAdapter({
      identityReader,
      production: false,
    });
    const organizations = {
      listOrganizationsForUser: vi.fn().mockResolvedValue([
        {
          id: "org-zeta",
          name: "Zeta",
          slug: "zeta",
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
        {
          id: "org-alpha",
          name: "Alpha",
          slug: "alpha",
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
      ]),
    } as unknown as OrganizationRepository;
    const auth = new AuthService(
      { identities, organizations, users },
      {
        clock: () => new Date("2026-04-01T00:00:00.000Z"),
        developmentUserId: "user-grace",
        production: false,
      },
    );

    const actor = await auth.requireIdentity();
    expect(actor).toMatchObject({
      userId: "user-grace",
      organizationId: "org-alpha",
      user: {
        passportIssuer: rawIdentity.payload.iss,
        passportSubject: rawIdentity.subject,
      },
    });

    const databaseContents = await readFile(users.filePath, "utf8");
    expect(databaseContents).not.toContain("raw-token-that-must-not-be-persisted");
    expect(databaseContents).not.toContain("_vercel_passport");
    expect(databaseContents).not.toContain('"sid"');
  });

  it("creates production users by stable iss and sub rather than external_sub", async () => {
    const dataDir = await createTestDirectory();
    const users = new LocalJsonDatabaseAdapter({ dataDir, seed: false });
    let current = passportIdentity({ subject: "passport-subject-one" });
    const identityReader = vi.fn(async () => current) as PassportIdentityReader;
    const identities = new PassportIdentityAdapter({
      identityReader,
      production: true,
    });
    let nextUser = 0;
    const auth = new AuthService(
      { identities, organizations: users, users },
      {
        clock: () => new Date("2026-04-01T00:00:00.000Z"),
        production: true,
        userIdFactory: () => {
          nextUser += 1;
          return `user-synced-${nextUser}`;
        },
      },
    );

    const first = await auth.requireIdentity();
    current = passportIdentity({
      subject: "passport-subject-two",
      email: "other@example.test",
    });
    current.payload.email = current.email;
    const second = await auth.requireIdentity();

    expect(first.userId).toBe("user-synced-1");
    expect(second.userId).toBe("user-synced-2");
    await expect(
      users.getUserByPassportIdentity("https://passport.vercel.com/acme", "passport-subject-one"),
    ).resolves.toMatchObject({ id: "user-synced-1" });
    await expect(
      users.getUserByPassportIdentity("https://passport.vercel.com/acme", "passport-subject-two"),
    ).resolves.toMatchObject({ id: "user-synced-2" });
  });

  it("rejects missing, unverified, and email-less first identities in production", async () => {
    const dataDir = await createTestDirectory();
    const users = new LocalJsonDatabaseAdapter({ dataDir, seed: false });
    let current: PassportIdentity | null = null;
    const identityReader = vi.fn(async () => current) as PassportIdentityReader;
    const identities = new PassportIdentityAdapter({
      identityReader,
      production: false,
    });
    const auth = new AuthService({ identities, organizations: users, users }, { production: true });

    await expect(auth.requireIdentity()).rejects.toBeInstanceOf(AuthenticationRequiredError);

    current = passportIdentity({ tokenSource: "local", verified: false });
    await expect(auth.requireIdentity()).rejects.toBeInstanceOf(InvalidIdentityError);

    current = passportIdentity({ email: undefined });
    current.payload.email = undefined;
    await expect(auth.requireIdentity()).rejects.toThrow(
      "Passport identity must include email on first sync",
    );
  });
});
