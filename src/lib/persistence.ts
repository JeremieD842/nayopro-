import type { AdminOverviewResponse, PublicBootstrapResponse } from './api.ts';

// ZÉRO LOCALSTORAGE POUR LES DONNÉES IMPORTANTES (Firestore = seule source de vérité)
let memoryPublicSnapshot: PublicBootstrapResponse | null = null;
let memoryAdminBackup: { savedAt: string; data: AdminOverviewResponse } | null = null;
let memoryFavorites: string[] = [];

export function savePublicBootstrapSnapshot(data: PublicBootstrapResponse): void {
  memoryPublicSnapshot = data;
}

export function loadPublicBootstrapSnapshot(): PublicBootstrapResponse | null {
  return memoryPublicSnapshot;
}

export function saveAdminBackupSnapshot(overview: AdminOverviewResponse): void {
  memoryAdminBackup = {
    savedAt: new Date().toISOString(),
    data: overview,
  };
}

export function loadAdminBackupSnapshot(): { savedAt: string; data: AdminOverviewResponse } | null {
  return memoryAdminBackup;
}

export function loadSavedFavorites(): string[] {
  return [...memoryFavorites];
}

export function saveFavoritesList(ids: string[]): void {
  memoryFavorites = Array.from(new Set(ids));
}
