import type { User } from "@/domain/entities";

export interface UserRepository {
  getUserById(id: string): Promise<User | null>;
  getUserByEmail(email: string): Promise<User | null>;
  listUsersByOrganization(organizationId: string): Promise<User[]>;
}
