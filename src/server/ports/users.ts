import type { User } from "@/domain/entities";

export interface UserRepository {
  getUserById(id: string): Promise<User | null>;
  getUserByEmail(email: string): Promise<User | null>;
  getUserByPassportIdentity(issuer: string, subject: string): Promise<User | null>;
  listUsersByOrganization(organizationId: string): Promise<User[]>;
  createUser(user: User): Promise<User>;
  syncUserFromPassport(input: {
    id: string;
    passportIssuer: string;
    passportSubject: string;
    email: string;
    name: string;
    avatarUrl: string | null;
    updatedAt: string;
  }): Promise<User>;
}
