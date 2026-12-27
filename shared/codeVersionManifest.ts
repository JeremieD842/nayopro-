// Manifeste embarqué généré automatiquement depuis les vrais fichiers .restore-points/snapshots/*/manifest.json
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
  "schemaVersion": 1,
  "updatedAt": "2026-12-27T10:51:20.595Z",
  "currentStableVersionId": "v1.18.0-stable-regle-18",
  "latestVersionId": "v1.31.0-audit-regle-31",
  "honestHistoryNote": "Texte complet de la Constitution détenu par le Boss, à intégrer quand il le fournira. Les numéros/dates antérieurs à la règle 13 sans dépôt Git sont marqués « inconnu », et seuls les snapshots physiquement présents dans .restore-points/snapshots/ portent snapshotAvailable: true.",
  "versions": [
    {
      "versionId": "v1.31.0-audit-regle-31",
      "label": "Règle 31 — Intégrité globale, durcissement Firestore & point de restauration réel",
      "createdAt": "2026-12-27T10:51:20.592Z",
      "status": "en_test",
      "rulesIncluded": "Règle 31 (Audit non-régression, durcissement 8 soumissions + auth_lookup, registre R20-R31)",
      "rulesRange": [
        "31"
      ],
      "summary": "Durcissement ciblé de firestore.rules (8 collections de soumissions avec userId == request.auth.uid ou schéma public borné, et auth_lookup sans création libre), mise à jour factuelle R20 à R31 dans VERSION_REGISTRY.json et VERSIONS_CODE.md, et création d’un point de restauration SHA-256 réel dans .restore-points/.",
      "filesAffected": [
        "firestore.rules",
        "firebase-blueprint.json",
        "server/codeVersionManager.ts"
      ],
      "archivedInWorkspace": true,
      "snapshotDir": ".restore-points/snapshots/v1.31.0-audit-regle-31",
      "fileCount": 226,
      "manifestSha256": "bc2ef42b5ebe38be25eeba5525fb6e253dae9e2906fb1a1648240314e4311ea6",
      "createdBy": "Audit & Remédiation Règle 31",
      "notes": "En attente validation/déploiement Boss. Texte complet de la Constitution détenu par le Boss, à intégrer quand il le fournira."
    },
    {
      "versionId": "v1.30.0-regle-30",
      "label": "Règle 30 — Modifications ciblées sur parametres/settings et audit soumissions",
      "createdAt": "2026-12-27",
      "status": "remplacee",
      "rulesIncluded": "Règle 30 (Modifications ciblées & préservation des données)",
      "rulesRange": [
        "30"
      ],
      "summary": "Application ciblée de isPublicSafeDoc sur get et list pour parametres/{id} et settings/{id} dans firestore.rules, et vérification préalable des parcours clients sur les 8 collections de soumissions sans réinitialisation des données, paramètres, paiements ou publications.",
      "filesAffected": [
        "firestore.rules"
      ],
      "archivedInWorkspace": false,
      "snapshotDir": null,
      "fileCount": 0,
      "manifestSha256": null,
      "createdBy": "Audit technique Règle 30",
      "notes": "Aucun snapshot séparé créé à l’étape 30 ; état repris dans v1.31.0-audit-regle-31. Texte complet de la Constitution détenu par le Boss."
    },
    {
      "versionId": "v1.29.0-regle-29",
      "label": "Règle 29 — Sécurité, hachage & blocage des chemins sensibles",
      "createdAt": "2026-12-27",
      "status": "remplacee",
      "rulesIncluded": "Règle 29 (Sécurité, confidentialité & preuves vérifiées)",
      "rulesRange": [
        "29"
      ],
      "summary": "Audit et corrections de sécurité vérifiés par tests : hachage serveur des mots de passe et codes secrets (scrypt), zéro exposition de secrets dans les réponses API publiques et le bundle client, protection 401/403 des routes Admin/R27/R28 et données privées d’autres utilisateurs, blocage HTTP de /data/nayopro-db.json, /nayopro-backups-vault/ et /.env.",
      "filesAffected": [
        "server.ts",
        "server/serverContext.ts",
        "server/routes-admin.ts",
        "server/routes-users.ts",
        "firestore.rules",
        "storage.rules"
      ],
      "archivedInWorkspace": false,
      "snapshotDir": null,
      "fileCount": 0,
      "manifestSha256": null,
      "createdBy": "Audit technique Règle 29",
      "notes": "Aucun snapshot séparé créé à l’étape 29 ; état repris dans v1.31.0-audit-regle-31. Texte complet de la Constitution détenu par le Boss."
    },
    {
      "versionId": "v1.28.0-regle-28",
      "label": "Règle 28 — Centre de contrôle Admin (mesures réelles)",
      "createdAt": "2026-12-27",
      "status": "remplacee",
      "rulesIncluded": "Règle 28 (Centre de contrôle Admin sans faux indicateurs)",
      "rulesRange": [
        "28"
      ],
      "summary": "Ajout de server/controlCenterRule28.ts et src/components/AdminRule28ControlCenterPanel.tsx dans le Bureau Admin : cartes mesurées en temps réel avec source et horodatage (Firebase Auth, Firestore, base serveur, Storage 404 honnête sur plan gratuit, publications TV/Communauté/groupes, fichiers, sauvegardes, version, erreurs récentes) et bouton Actualiser.",
      "filesAffected": [
        "server/controlCenterRule28.ts",
        "server/routes-admin.ts",
        "src/components/AdminRule28ControlCenterPanel.tsx",
        "src/components/AdminControlCenterPanel.tsx",
        "src/lib/api.ts"
      ],
      "archivedInWorkspace": false,
      "snapshotDir": null,
      "fileCount": 0,
      "manifestSha256": null,
      "createdBy": "Audit technique Règle 28",
      "notes": "Aucun snapshot séparé créé à l’étape 28 ; état repris dans v1.31.0-audit-regle-31. Texte complet de la Constitution détenu par le Boss."
    },
    {
      "versionId": "v1.27.0-regle-27",
      "label": "Règle 27 — Restauration, intégrité SHA-256 & bouton Assistant rond",
      "createdAt": "2026-12-27",
      "status": "remplacee",
      "rulesIncluded": "Règle 27 (Restauration & récupération) + Bouton Assistant rond",
      "rulesRange": [
        "27"
      ],
      "summary": "Ajout de server/recoveryRule27.ts et src/components/AdminRule27RecoveryPanel.tsx : inventaire réel du coffre nayopro-backups-vault, revérification SHA-256, protection contre l’écrasement automatique des données récentes avec snapshot PRE_RESTORE obligatoire et test isolé TEST REGLE 27 ; bouton Assistant flottant converti en bouton rond compact avec infobulle et aria-label.",
      "filesAffected": [
        "server/recoveryRule27.ts",
        "server/routes-admin.ts",
        "src/components/AdminRule27RecoveryPanel.tsx",
        "src/components/AdminBackupsCenter.tsx",
        "src/components/NayoAssistantChat.tsx"
      ],
      "archivedInWorkspace": false,
      "snapshotDir": null,
      "fileCount": 0,
      "manifestSha256": null,
      "createdBy": "Audit technique Règle 27",
      "notes": "Aucun snapshot séparé créé à l’étape 27 ; état repris dans v1.31.0-audit-regle-31. Texte complet de la Constitution détenu par le Boss."
    },
    {
      "versionId": "historique-r24-a-r26",
      "label": "Règles 24 à 26 — État technique non isolé en dépôt",
      "createdAt": "inconnu",
      "status": "remplacee",
      "rulesIncluded": "Règles 24 à 26 (détails normatifs détenus par le Boss)",
      "rulesRange": [
        "24",
        "25",
        "26"
      ],
      "summary": "Aucun module spécifique ni marqueur nommé Règle 24, 25 ou 26 n’est présent séparément dans le dépôt actuel ; les comportements applicatifs correspondants sont consolidés dans l’état actuel sans texte normatif inventé.",
      "filesAffected": [],
      "archivedInWorkspace": false,
      "snapshotDir": null,
      "fileCount": 0,
      "manifestSha256": null,
      "createdBy": "inconnu (aucun snapshot séparé)",
      "notes": "Texte complet de la Constitution détenu par le Boss, à intégrer quand il le fournira."
    },
    {
      "versionId": "v1.23.0-regle-23",
      "label": "Règle 23 — Protection stricte de la base Firebase & verrou projet",
      "createdAt": "2026-12-25 à 2026-12-27",
      "status": "remplacee",
      "rulesIncluded": "Règle 23 (Verrou d’identité Firebase & protection anti-écrasement base)",
      "rulesRange": [
        "23"
      ],
      "summary": "Ajout de server/databaseProtectionRule23.ts, src/lib/rule23ProtectionClient.ts et src/components/AdminRule23ProtectionPanel.tsx verrouillant l’identité officielle Firebase (projet nayopro-gratuit, base nommée ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a, bucket officiel), bloquant tout basculement vers (default) et auditant les suppressions.",
      "filesAffected": [
        "server/databaseProtectionRule23.ts",
        "server/routes-admin.ts",
        "src/lib/rule23ProtectionClient.ts",
        "src/components/AdminRule23ProtectionPanel.tsx"
      ],
      "archivedInWorkspace": false,
      "snapshotDir": null,
      "fileCount": 0,
      "manifestSha256": null,
      "createdBy": "Audit technique Règle 23",
      "notes": "Aucun snapshot séparé sur disque ; code présent et vérifié dans l’état actuel."
    },
    {
      "versionId": "v1.22.0-regle-22",
      "label": "Règle 22 — Protection des fichiers & corbeille récupérable",
      "createdAt": "2026-12-25 à 2026-12-27",
      "status": "remplacee",
      "rulesIncluded": "Règle 22 (Corbeille récupérable & métadonnées fichiers)",
      "rulesRange": [
        "22"
      ],
      "summary": "Ajout des collections Firestore fichiers_metadonnees et fichiers_corbeille (Admin strict dans firestore.rules), conservation des médias dans server/routes-pubs.ts, src/lib/cmsService.ts, src/lib/firestoreSync.ts et src/components/AdminCmsVaultPanel.tsx sans suppression physique immédiate.",
      "filesAffected": [
        "firestore.rules",
        "server/routes-pubs.ts",
        "src/lib/cmsService.ts",
        "src/lib/firestoreSync.ts",
        "src/components/AdminCmsVaultPanel.tsx"
      ],
      "archivedInWorkspace": false,
      "snapshotDir": null,
      "fileCount": 0,
      "manifestSha256": null,
      "createdBy": "Audit technique Règle 22",
      "notes": "Aucun snapshot séparé sur disque ; code présent et vérifié dans l’état actuel."
    },
    {
      "versionId": "v1.21.0-regle-21",
      "label": "Règle 21 — Résilience des publications & protection contre les listes vides",
      "createdAt": "2026-12-25 à 2026-12-27",
      "status": "remplacee",
      "rulesIncluded": "Règle 21 (Persistance des publications réelles)",
      "rulesRange": [
        "21"
      ],
      "summary": "Ajout de src/lib/publicationsResilience.ts pour préserver les dernières publications réelles connues et empêcher tout remplacement silencieux par un tableau vide lors de synchronisations partielles.",
      "filesAffected": [
        "src/lib/publicationsResilience.ts"
      ],
      "archivedInWorkspace": false,
      "snapshotDir": null,
      "fileCount": 0,
      "manifestSha256": null,
      "createdBy": "Audit technique Règle 21",
      "notes": "Aucun snapshot séparé sur disque ; code présent et vérifié dans l’état actuel."
    },
    {
      "versionId": "v1.20.0-regle-20",
      "label": "Règle 20 — Sauvegardes automatiques datées, SHA-256 & non-écrasement",
      "createdAt": "2026-12-25 à 2026-12-27",
      "status": "remplacee",
      "rulesIncluded": "Règle 20 (Sauvegardes permanentes & alerte fichier manquant)",
      "rulesRange": [
        "20"
      ],
      "summary": "Ajout de src/components/AdminAutoBackupRule20Panel.tsx et src/lib/firestoreBackupService.ts, et contrôle réel d’existence disque et SHA-256 dans server/serverContext.ts pour nayopro-backups-vault/ et sauvegardes_admin sans écrasement des sauvegardes précédentes.",
      "filesAffected": [
        "server/serverContext.ts",
        "server/routes-admin.ts",
        "src/lib/firestoreBackupService.ts",
        "src/lib/backupModel.ts",
        "src/components/AdminAutoBackupRule20Panel.tsx"
      ],
      "archivedInWorkspace": false,
      "snapshotDir": null,
      "fileCount": 0,
      "manifestSha256": null,
      "createdBy": "Audit technique Règle 20",
      "notes": "Aucun snapshot séparé sur disque ; code présent et vérifié dans l’état actuel."
    },
    {
      "versionId": "v1.19.0-en-test-regle-19",
      "label": "Règle 19 — Sauvegarde du code & Registre des versions (archive disque absente)",
      "createdAt": "2026-12-25T21:20:39.442Z",
      "status": "remplacee",
      "rulesIncluded": "Règles 1 à 19 (Règle 19 mise en place, Règles 1 à 18 validées)",
      "rulesRange": [
        "1",
        "2",
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "9",
        "10",
        "11",
        "12",
        "13",
        "14",
        "15",
        "16",
        "17",
        "18",
        "19"
      ],
      "summary": "Ajout du gestionnaire de points de restauration code (.restore-points/), du registre officiel VERSION_REGISTRY.json / VERSIONS_CODE.md, des routes Boss-uniquement (/api/admin/code-versions*) avec revue obligatoire du diff et sauvegarde préalable des données, et du panneau Boss dans Admin > Sauvegardes.",
      "filesAffected": [
        "server/codeVersionManager.ts",
        "server/routes-admin.ts",
        "src/components/AdminCodeVersionsPanel.tsx",
        "src/components/AdminStats.tsx",
        "src/lib/api.ts",
        "src/lib/backupModel.ts"
      ],
      "archivedInWorkspace": false,
      "snapshotDir": null,
      "fileCount": 0,
      "manifestSha256": null,
      "createdBy": "Boss Admin (mise en place Règle 19)",
      "notes": "Corrigé à l’audit Règle 31 : le répertoire .restore-points/snapshots/v1.19.0-en-test-regle-19 n’existe plus sur disque dans cet environnement."
    },
    {
      "versionId": "v1.18.0-stable-regle-18",
      "label": "Version stable validée — Règles 1 à 18 (archive disque absente)",
      "createdAt": "2026-12-25T21:18:42.867Z",
      "status": "stable",
      "rulesIncluded": "Règles 1 à 18 (validées par le propriétaire)",
      "rulesRange": [
        "1",
        "2",
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "9",
        "10",
        "11",
        "12",
        "13",
        "14",
        "15",
        "16",
        "17",
        "18"
      ],
      "summary": "Dernière version stable validée après la Règle 18 (Protection des données). Inclut les 28 comptes, les 3 pubs, la recherche Fouiller tout (R14), les sauvegardes vérifiées (R15), le Marché Ciel Ouvert fermé (R16), le Centre de contrôle et Mode Client (R17), et les verrous anti-perte/anti-démo (R18).",
      "filesAffected": [
        "server/store.ts",
        "server/routes-admin-ops.ts",
        "src/App.tsx",
        "src/components/AdminSecuritySettings.tsx",
        "src/lib/api.ts",
        "src/lib/adminLiveBridge.ts",
        "src/lib/backupModel.ts"
      ],
      "archivedInWorkspace": false,
      "snapshotDir": null,
      "fileCount": 0,
      "manifestSha256": null,
      "createdBy": "Boss Admin (validation Règle 18)",
      "notes": "Corrigé à l’audit Règle 31 : le répertoire .restore-points/snapshots/v1.18.0-stable-regle-18 n’existe plus sur disque dans cet environnement."
    },
    {
      "versionId": "historique-r13-a-r17",
      "label": "Évolutions validées Règles 13 à 17 (avant registre)",
      "createdAt": "2026-12-25",
      "status": "remplacee",
      "rulesIncluded": "Règles 13 à 17 (Panneaux pubs, Recherche Admin, Sauvegardes, Ciel Ouvert, Centre de contrôle & Mode Client)",
      "rulesRange": [
        "13",
        "14",
        "15",
        "16",
        "17"
      ],
      "summary": "Corrections et ajouts validés lors de la session du 25/12/2026, intégralement repris dans v1.18.0-stable-regle-18. Aucun snapshot de code séparé n’existait avant la Règle 19.",
      "filesAffected": [
        "src/lib/firestoreSync.ts",
        "server/routes-admin.ts",
        "server/routes-ciel-ouvert.ts",
        "server/serverContext.ts",
        "src/components/AdminBackupsCenter.tsx",
        "src/components/AdminControlCenterPanel.tsx",
        "src/lib/api.ts",
        "src/App.tsx"
      ],
      "archivedInWorkspace": false,
      "snapshotDir": null,
      "fileCount": 0,
      "manifestSha256": null,
      "createdBy": "inconnu (avant registre Règle 19)",
      "notes": "Historique reconstitué honnêtement sans snapshot fichier dédié."
    },
    {
      "versionId": "historique-r1-a-r12-inconnu",
      "label": "Versions antérieures (Règles 1 à 12) — détails inconnus",
      "createdAt": "inconnu",
      "status": "remplacee",
      "rulesIncluded": "Règles 1 à 12 (dates et numéros de version exacts : inconnu)",
      "rulesRange": [
        "1",
        "2",
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "9",
        "10",
        "11",
        "12"
      ],
      "summary": "Base initiale NAYOpro antérieure à l’installation du registre Règle 19. Sans dépôt Git local, les numéros de versions, dates exactes et listes de fichiers par étape sont inconnus.",
      "filesAffected": [],
      "archivedInWorkspace": false,
      "snapshotDir": null,
      "fileCount": 0,
      "manifestSha256": null,
      "createdBy": "inconnu",
      "notes": "Marqué « inconnu » volontairement pour ne jamais inventer l’historique passé."
    }
  ]
};
