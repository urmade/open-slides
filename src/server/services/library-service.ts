import type { Asset, Theme } from "@/domain/entities";
import type { AssetRepository } from "@/server/ports/assets";
import { EntityNotFoundError, PermissionDeniedError } from "@/server/ports/errors";
import type { OrganizationRepository } from "@/server/ports/organizations";
import type { ThemeRepository } from "@/server/ports/themes";

import type { ActorContext } from "./actor-context";

export type LibraryServiceRepositories = {
  assets: AssetRepository;
  organizations: OrganizationRepository;
  themes: ThemeRepository;
};

function uniqueById<T extends { id: string }>(records: T[]): T[] {
  return [...new Map(records.map((record) => [record.id, record])).values()];
}

export class LibraryService {
  constructor(private readonly repositories: LibraryServiceRepositories) {}

  private async organizationIds(
    actor: ActorContext,
    organizationId?: string | null,
  ): Promise<string[]> {
    if (organizationId) {
      const membership = await this.repositories.organizations.getOrganizationMembership(
        organizationId,
        actor.userId,
      );
      if (!membership) {
        throw new PermissionDeniedError("use", organizationId);
      }
      return [organizationId];
    }

    const organizations = await this.repositories.organizations.listOrganizationsForUser(
      actor.userId,
    );
    return organizations.map((organization) => organization.id);
  }

  async requireOrganizationMembership(actor: ActorContext, organizationId: string): Promise<void> {
    await this.organizationIds(actor, organizationId);
  }

  async listThemes(input: {
    actor: ActorContext;
    organizationId?: string | null;
  }): Promise<Theme[]> {
    const organizationIds = await this.organizationIds(input.actor, input.organizationId);
    const themeLists = await Promise.all([
      this.repositories.themes.listThemes({ organizationId: null }),
      ...organizationIds.map((organizationId) =>
        this.repositories.themes.listThemes({ organizationId }),
      ),
    ]);
    return uniqueById(themeLists.flat()).toSorted((left, right) =>
      left.name.localeCompare(right.name),
    );
  }

  async listAssets(input: {
    actor: ActorContext;
    organizationId?: string | null;
  }): Promise<Asset[]> {
    const organizationIds = await this.organizationIds(input.actor, input.organizationId);
    const [unownedAssets, ownedAssets, ...organizationAssets] = await Promise.all([
      this.repositories.assets.listAssets({ organizationId: null }),
      this.repositories.assets.listAssets({ ownerId: input.actor.userId }),
      ...organizationIds.map((organizationId) =>
        this.repositories.assets.listAssets({ organizationId }),
      ),
    ]);
    return uniqueById([
      ...unownedAssets.filter((asset) => asset.ownerId === null),
      ...ownedAssets.filter(
        (asset) => !input.organizationId || asset.organizationId === input.organizationId,
      ),
      ...organizationAssets.flat(),
    ]).toSorted(
      (left, right) =>
        left.fileName.localeCompare(right.fileName) || left.id.localeCompare(right.id),
    );
  }

  async requireTheme(
    actor: ActorContext,
    themeId: string,
    targetOrganizationId?: string | null,
  ): Promise<Theme> {
    const theme = await this.repositories.themes.getThemeById(themeId);
    if (!theme) {
      throw new EntityNotFoundError("Theme", themeId);
    }
    if (theme.organizationId === null) {
      return theme;
    }
    if (targetOrganizationId && theme.organizationId !== targetOrganizationId) {
      throw new PermissionDeniedError("use", themeId);
    }
    const membership = await this.repositories.organizations.getOrganizationMembership(
      theme.organizationId,
      actor.userId,
    );
    if (!membership) {
      throw new PermissionDeniedError("use", themeId);
    }
    return theme;
  }

  async requireAsset(
    actor: ActorContext,
    assetId: string,
    targetOrganizationId?: string | null,
  ): Promise<Asset> {
    const asset = await this.repositories.assets.getAssetById(assetId);
    if (!asset) {
      throw new EntityNotFoundError("Asset", assetId);
    }
    if (
      targetOrganizationId &&
      !(
        (asset.ownerId === null && asset.organizationId === null) ||
        asset.organizationId === targetOrganizationId
      )
    ) {
      throw new PermissionDeniedError("use", assetId);
    }
    if (asset.ownerId === null && asset.organizationId === null) {
      return asset;
    }
    if (asset.ownerId === actor.userId) {
      return asset;
    }
    const membership = asset.organizationId
      ? await this.repositories.organizations.getOrganizationMembership(
          asset.organizationId,
          actor.userId,
        )
      : null;
    if (!membership) {
      throw new PermissionDeniedError("use", assetId);
    }
    return asset;
  }

  requireAssets(
    actor: ActorContext,
    assetIds: string[],
    targetOrganizationId?: string | null,
  ): Promise<Asset[]> {
    return Promise.all(
      uniqueById(assetIds.map((id) => ({ id }))).map(({ id }) =>
        this.requireAsset(actor, id, targetOrganizationId),
      ),
    );
  }
}
