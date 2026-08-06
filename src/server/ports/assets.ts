import type { Asset } from "@/domain/entities";

export interface AssetRepository {
  createAsset(asset: Asset): Promise<Asset>;
  getAssetById(id: string): Promise<Asset | null>;
  listAssets(options?: {
    ownerId?: string | null;
    organizationId?: string | null;
  }): Promise<Asset[]>;
  deleteAsset(id: string): Promise<boolean>;
}
