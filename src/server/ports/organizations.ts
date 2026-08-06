import type { Organization, OrganizationMembership } from "@/domain/entities";

export interface OrganizationRepository {
  getOrganizationById(id: string): Promise<Organization | null>;
  listOrganizationsForUser(userId: string): Promise<Organization[]>;
  getOrganizationMembership(
    organizationId: string,
    userId: string,
  ): Promise<OrganizationMembership | null>;
  listOrganizationMemberships(organizationId: string): Promise<OrganizationMembership[]>;
}
