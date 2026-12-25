// Manifeste embarqué généré directement depuis les vrais fichiers .restore-points/snapshots/*/manifest.json
// et VERSION_REGISTRY.json (aucune valeur devinée, aucun secret ni aucune donnée métier).

export interface BundledCodeVersionEntry {
  versionId: string;
  label: string;
  createdAt: string;
  status: 'stable' | 'en_test' | 'remplacee';
  rulesIncluded: string;
  rulesRange: string[];
  summary: string;
  filesAffected: string[];
  archivedInWorkspace: boolean;
  snapshotDir: string | null;
  fileCount: number;
  manifestSha256: string | null;
  createdBy: string;
  notes?: string;
}

export interface BundledCodeVersionRegistry {
  schemaVersion: number;
  updatedAt: string;
  currentStableVersionId: string | null;
  latestVersionId: string | null;
  honestHistoryNote: string;
  versions: BundledCodeVersionEntry[];
}

export const BUNDLED_CODE_VERSION_MANIFEST: BundledCodeVersionRegistry = {
  schemaVersion: 1,
  updatedAt: '2026-12-25T21:20:39.443Z',
  currentStableVersionId: 'v1.18.0-stable-regle-18',
  latestVersionId: 'v1.19.0-en-test-regle-19',
  honestHistoryNote:
    'Les numéros de version et dates exactes antérieurs à la mise en place du registre (avant la règle 13) sont inconnus dans cet environnement sans dépôt Git et sont marqués « inconnu ».',
  versions: [
    {
      versionId: 'v1.19.0-en-test-regle-19',
      label: 'Règle 19 — Sauvegarde du code & Registre des versions (en attente validation)',
      createdAt: '2026-12-25T21:20:39.442Z',
      status: 'en_test',
      rulesIncluded: 'Règles 1 à 19 (Règle 19 en test, Règles 1 à 18 validées)',
      rulesRange: [
        '1', '2', '3', '4', '5', '6', '7', '8', '9', '10',
        '11', '12', '13', '14', '15', '16', '17', '18', '19',
      ],
      summary:
        'Ajout du gestionnaire de points de restauration code (.restore-points/), du registre officiel VERSION_REGISTRY.json / VERSIONS_CODE.md, des routes Boss-uniquement (/api/admin/code-versions*) avec revue obligatoire du diff et sauvegarde préalable des données, et du panneau Boss dans Admin > Sauvegardes.',
      filesAffected: [
        'server/codeVersionManager.ts',
        'server/routes-admin.ts',
        'src/components/AdminCodeVersionsPanel.tsx',
        'src/components/AdminStats.tsx',
        'src/lib/api.ts',
        'src/lib/backupModel.ts',
      ],
      archivedInWorkspace: true,
      snapshotDir: '.restore-points/snapshots/v1.19.0-en-test-regle-19',
      fileCount: 216,
      manifestSha256: '8cef61b8cc8174962d0b84a71bfdea49c568bb7dc52551345f8748fa1d7b258f',
      createdBy: 'Boss Admin (mise en place Règle 19)',
      notes: 'En attente de validation visuelle du propriétaire pour promotion vers stable.',
    },
    {
      versionId: 'v1.18.0-stable-regle-18',
      label: 'Version stable validée — Règles 1 à 18',
      createdAt: '2026-12-25T21:18:42.867Z',
      status: 'stable',
      rulesIncluded: 'Règles 1 à 18 (validées par le propriétaire)',
      rulesRange: [
        '1', '2', '3', '4', '5', '6', '7', '8', '9', '10',
        '11', '12', '13', '14', '15', '16', '17', '18',
      ],
      summary:
        'Dernière version stable validée après la Règle 18 (Protection des données). Inclut les 28 comptes, les 3 pubs, la recherche Fouiller tout (R14), les sauvegardes vérifiées (R15), le Marché Ciel Ouvert fermé (R16), le Centre de contrôle et Mode Client (R17), et les verrous anti-perte/anti-démo (R18).',
      filesAffected: [
        'server/store.ts',
        'server/routes-admin-ops.ts',
        'src/App.tsx',
        'src/components/AdminSecuritySettings.tsx',
        'src/lib/api.ts',
        'src/lib/adminLiveBridge.ts',
        'src/lib/backupModel.ts',
      ],
      archivedInWorkspace: true,
      snapshotDir: '.restore-points/snapshots/v1.18.0-stable-regle-18',
      fileCount: 215,
      manifestSha256: 'e44de9325c9b62c3de2f73ed7dbab5fcf8b78522c32c9285b2787a6df001190f',
      createdBy: 'Boss Admin (validation Règle 18)',
      notes: 'Point de restauration créé avant toute modification de la Règle 19. Ne contient aucune donnée ni aucun secret.',
    },
    {
      versionId: 'historique-r13-a-r17',
      label: 'Évolutions validées Règles 13 à 17 (avant registre)',
      createdAt: '2026-12-25',
      status: 'remplacee',
      rulesIncluded:
        'Règles 13 à 17 (Panneaux pubs, Recherche Admin, Sauvegardes, Ciel Ouvert, Centre de contrôle & Mode Client)',
      rulesRange: ['13', '14', '15', '16', '17'],
      summary:
        'Corrections et ajouts validés lors de la session du 25/12/2026, intégralement repris dans v1.18.0-stable-regle-18. Aucun snapshot de code séparé n’existait avant la Règle 19.',
      filesAffected: [
        'src/lib/firestoreSync.ts',
        'server/routes-admin.ts',
        'server/routes-ciel-ouvert.ts',
        'server/serverContext.ts',
        'src/components/AdminBackupsCenter.tsx',
        'src/components/AdminControlCenterPanel.tsx',
        'src/lib/api.ts',
        'src/App.tsx',
      ],
      archivedInWorkspace: false,
      snapshotDir: null,
      fileCount: 0,
      manifestSha256: null,
      createdBy: 'inconnu (avant registre Règle 19)',
      notes: 'Historique reconstitué honnêtement sans snapshot fichier dédié.',
    },
    {
      versionId: 'historique-r1-a-r12-inconnu',
      label: 'Versions antérieures (Règles 1 à 12) — détails inconnus',
      createdAt: 'inconnu',
      status: 'remplacee',
      rulesIncluded: 'Règles 1 à 12 (dates et numéros de version exacts : inconnu)',
      rulesRange: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'],
      summary:
        'Base initiale NAYOpro antérieure à l’installation du registre Règle 19. Sans dépôt Git local, les numéros de versions, dates exactes et listes de fichiers par étape sont inconnus.',
      filesAffected: [],
      archivedInWorkspace: false,
      snapshotDir: null,
      fileCount: 0,
      manifestSha256: null,
      createdBy: 'inconnu',
      notes: 'Marqué « inconnu » volontairement pour ne jamais inventer l’historique passé.',
    },
  ],
};
