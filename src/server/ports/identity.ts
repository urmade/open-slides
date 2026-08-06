export type IdentityHeaders = {
  get(name: string): string | null | undefined;
};

export type IdentityRequestLike = {
  headers: IdentityHeaders | Record<string, string | string[] | undefined>;
};

export type IdentityRequestInput =
  | IdentityRequestLike
  | IdentityHeaders
  | Record<string, string | string[] | undefined>;

export type ApplicationIdentity = {
  issuer: string;
  subject: string;
  email?: string;
  name?: string;
  verified: boolean;
  source: "header" | "cookie" | "local";
};

export interface IdentityProvider {
  readIdentity(input?: IdentityRequestInput): Promise<ApplicationIdentity | null>;
}
