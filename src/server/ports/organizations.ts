import type { Organization, OrganizationMembership } from "@/domain/entities";

export interface OrganizationRepository {
  getOrganizationById(id: string): Promise<Organization | null>;
  listOrganizationsForUser(userId: string): Promise<Organization[]>;
  listOrganizationMemberships(organizationId: string): Promise<OrganizationMembership[]>;
}
