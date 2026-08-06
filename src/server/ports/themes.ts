import type { Theme } from "@/domain/entities";

export interface ThemeRepository {
  getThemeById(id: string): Promise<Theme | null>;
  listThemes(options?: { organizationId?: string }): Promise<Theme[]>;
}
