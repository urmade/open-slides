import type { Asset } from "@/domain/entities";

export interface AssetRepository {
  createAsset(asset: Asset): Promise<Asset>;
  getAssetById(id: string): Promise<Asset | null>;
  listAssets(options?: { ownerId?: string; organizationId?: string }): Promise<Asset[]>;
  deleteAsset(id: string): Promise<boolean>;
}
