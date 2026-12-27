import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { BUNDLED_CODE_VERSION_MANIFEST } from '../shared/codeVersionManifest.ts';

export type CodeVersionStatus = 'stable' | 'en_test' | 'remplacee';
export type CodeSnapshotState =
  | 'accessible_ici'
  | 'archive_atelier_non_accessible'
  | 'inexistant';

export interface CodeVersionEntry {
  versionId: string;
  label: string;
  createdAt: string;
  status: CodeVersionStatus;
  rulesIncluded: string;
  rulesRange: string[];
  summary: string;
  filesAffected: string[];
  archivedInWorkspace: boolean;
  snapshotAvailable: boolean;
  snapshotAccessibleOnThisServer: boolean;
  snapshotState: CodeSnapshotState;
  snapshotDir: string | null;
  fileCount: number;
  manifestSha256: string | null;
  createdBy: string;
  notes?: string;
}

export interface CodeVersionRegistry {
  schemaVersion: number;
  updatedAt: string;
  currentStableVersionId: string | null;
  latestVersionId: string | null;
  honestHistoryNote: string;
  versions: CodeVersionEntry[];
}

export interface CodeFileManifest {
  versionId: string;
  createdAt: string;
  rulesIncluded: string;
  fileCount: number;
  manifestSha256: string;
  files: Record<string, { sha256: string; sizeBytes: number }>;
}

export interface CodeVersionDiffResult {
  targetVersionId: string;
  targetLabel: string;
  targetCreatedAt: string;
  targetStatus: CodeVersionStatus;
  snapshotAvailable: boolean;
  diffHash: string;
  comparedAt: string;
  addedSinceTarget: string[];
  modifiedSinceTarget: string[];
  removedSinceTarget: string[];
  totalChangedFiles: number;
  versionsAddedAfterTarget: Array<{
    versionId: string;
    label: string;
    createdAt: string;
    rulesIncluded: string;
    status: CodeVersionStatus;
  }>;
  dataProtectionGuarantee: string;
}

export interface CodeVersioningEnvironmentInfo {
  workspaceWritable: boolean;
  canCreateRestorePointHere: boolean;
  cannotCreateReason: string | null;
  gitInstalled: boolean;
  gitRepoPresent: boolean;
  gitStatus: 'absent' | 'lecture_seule_deploiement' | 'local_editable';
  gitHeadRef: string | null;
  restorePointsDirExists: boolean;
  archivedSnapshotsCount: number;
  accessibleSnapshotsCount: number;
  registryFileExists: boolean;
  registrySource: 'fichier_disque' | 'manifeste_embarque';
  mechanisms: Array<{
    name: string;
    available: boolean;
    badgeLabel: string;
    badgeTone: 'ok' | 'warn' | 'muted';
    scope: string;
    honestLimit: string;
  }>;
}

const WORKSPACE_ROOT = path.resolve(process.cwd());
const RESTORE_POINTS_ROOT = path.join(WORKSPACE_ROOT, '.restore-points');
const SNAPSHOTS_DIR = path.join(RESTORE_POINTS_ROOT, 'snapshots');
const REGISTRY_JSON_PATH = path.join(WORKSPACE_ROOT, 'VERSION_REGISTRY.json');
const REGISTRY_MD_PATH = path.join(WORKSPACE_ROOT, 'VERSIONS_CODE.md');
const BUNDLED_MANIFEST_TS_PATH = path.join(WORKSPACE_ROOT, 'shared', 'codeVersionManifest.ts');
const BUNDLED_MANIFEST_JSON_PATH = path.join(WORKSPACE_ROOT, 'shared', 'codeVersionManifest.json');

const VERSION_ID_REGEX = /^[a-zA-Z0-9._-]{3,80}$/;

// RÈGLE 18 + RÈGLE 19 : Répertoires/fichiers STRICTEMENT INTERDITS dans les snapshots/restaurations de code
// (protège toutes les données persistantes, sauvegardes, clés et secrets)
const HARD_EXCLUDED_TOP_DIRS = new Set([
  'data',
  'nayopro-backups-vault',
  '.restore-points',
  'node_modules',
  'dist',
  'dev-dist',
  'build',
  'coverage',
  '.git',
  '.aistudio',
  'backups',
  '.backups',
]);

const CODE_TOP_DIRS_ALLOWLIST = new Set(['src', 'server', 'shared', 'api', 'public', 'scripts']);

const CODE_ROOT_FILES_ALLOWLIST = new Set([
  'server.ts',
  'index.html',
  'package.json',
  'tsconfig.json',
  'vite.config.ts',
  'vercel.json',
  'eslint.config.js',
  'firebase.json',
  'firestore.rules',
  'storage.rules',
  'firebase-blueprint.json',
  'metadata.json',
  'BOSS_RULES.md',
  'ADMIN_LOCK.md',
  '.env.example',
  '.env.production.example',
  '.gitignore',
]);

function normalizeRelPath(relPath: string): string {
  return relPath.replace(/\\/g, '/').replace(/^\/+/, '');
}

export function isSecretOrDataPath(relPath: string): boolean {
  const norm = normalizeRelPath(relPath);
  if (!norm || norm.includes('..')) return true;
  const parts = norm.split('/');
  const top = parts[0] || '';
  if (HARD_EXCLUDED_TOP_DIRS.has(top)) return true;

  const lower = norm.toLowerCase();
  const base = (parts[parts.length - 1] || '').toLowerCase();

  // Ne jamais inclure de secrets, clés privées, certificats ou fichiers de base de données
  if (base.startsWith('.env') && base !== '.env.example' && base !== '.env.production.example') return true;
  if (base.endsWith('.key') || base.endsWith('.pem') || base.endsWith('.p12') || base.endsWith('.pfx')) return true;
  if (base.includes('nayopro-db') || base.includes('admin-vault') || base.includes('service-account')) return true;
  if (lower.includes('/.env') || lower.includes('secret-key') || lower.includes('private-key')) return true;
  // Ne jamais écraser le registre / manifeste embarqué lors d'un rollback de code
  if (
    norm === 'VERSION_REGISTRY.json' ||
    norm === 'VERSIONS_CODE.md' ||
    norm === 'shared/codeVersionManifest.ts' ||
    norm === 'shared/codeVersionManifest.json'
  ) {
    return true;
  }
  return false;
}

export function isTrackedCodePath(relPath: string): boolean {
  const norm = normalizeRelPath(relPath);
  if (isSecretOrDataPath(norm)) return false;
  const parts = norm.split('/');
  if (parts.length === 1) {
    return CODE_ROOT_FILES_ALLOWLIST.has(parts[0]);
  }
  return CODE_TOP_DIRS_ALLOWLIST.has(parts[0]);
}

function assertSafeVersionId(versionId: string): string {
  const trimmed = String(versionId || '').trim();
  if (!VERSION_ID_REGEX.test(trimmed) || trimmed.includes('..')) {
    throw new Error('Identifiant de version invalide.');
  }
  return trimmed;
}

function resolveSnapshotDir(versionId: string): string {
  const safeId = assertSafeVersionId(versionId);
  const resolved = path.resolve(SNAPSHOTS_DIR, safeId);
  if (!resolved.startsWith(SNAPSHOTS_DIR + path.sep)) {
    throw new Error('Chemin de snapshot non autorisé.');
  }
  return resolved;
}

function resolveWorkspaceCodeFile(relPath: string): string {
  const norm = normalizeRelPath(relPath);
  if (!isTrackedCodePath(norm)) {
    throw new Error(`Chemin exclu de la gestion de code : ${norm}`);
  }
  const resolved = path.resolve(WORKSPACE_ROOT, norm);
  if (!resolved.startsWith(WORKSPACE_ROOT + path.sep)) {
    throw new Error('Chemin hors du projet interdit.');
  }
  return resolved;
}

function sha256Buffer(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export function collectTrackedCodeFiles(): string[] {
  const result: string[] = [];

  for (const rootFile of CODE_ROOT_FILES_ALLOWLIST) {
    const abs = path.join(WORKSPACE_ROOT, rootFile);
    try {
      if (fs.existsSync(abs) && fs.statSync(abs).isFile() && isTrackedCodePath(rootFile)) {
        result.push(rootFile);
      }
    } catch {
      // ignore unreadable entry
    }
  }

  const walk = (dirAbs: string, relPrefix: string) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dirAbs, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      if (isSecretOrDataPath(rel)) continue;
      const abs = path.join(dirAbs, entry.name);
      if (entry.isDirectory()) {
        walk(abs, rel);
      } else if (entry.isFile() && isTrackedCodePath(rel)) {
        result.push(rel);
      }
    }
  };

  for (const topDir of CODE_TOP_DIRS_ALLOWLIST) {
    const absDir = path.join(WORKSPACE_ROOT, topDir);
    if (fs.existsSync(absDir) && fs.statSync(absDir).isDirectory()) {
      walk(absDir, topDir);
    }
  }

  return result.sort((a, b) => a.localeCompare(b));
}

function computeCurrentWorkspaceFileHashes(): Record<string, { sha256: string; sizeBytes: number }> {
  const files = collectTrackedCodeFiles();
  const map: Record<string, { sha256: string; sizeBytes: number }> = {};
  for (const rel of files) {
    const abs = resolveWorkspaceCodeFile(rel);
    const buf = fs.readFileSync(abs);
    map[rel] = { sha256: sha256Buffer(buf), sizeBytes: buf.length };
  }
  return map;
}

function computeManifestDigest(files: Record<string, { sha256: string; sizeBytes: number }>): string {
  const canonical = Object.keys(files)
    .sort((a, b) => a.localeCompare(b))
    .map((k) => `${k}:${files[k].sha256}:${files[k].sizeBytes}`)
    .join('\n');
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

export function isWorkspaceCodeWritable(): boolean {
  const isServerless = Boolean(
    process.env.VERCEL || process.env.NOW_REGION || process.env.AWS_LAMBDA_FUNCTION_NAME
  );
  if (isServerless) return false;
  try {
    fs.accessSync(WORKSPACE_ROOT, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

function inspectGitState(workspaceWritable: boolean): {
  gitRepoPresent: boolean;
  gitStatus: 'absent' | 'lecture_seule_deploiement' | 'local_editable';
  gitHeadRef: string | null;
} {
  const gitDir = path.join(WORKSPACE_ROOT, '.git');
  const headPath = path.join(gitDir, 'HEAD');
  try {
    if (!fs.existsSync(gitDir) || !fs.existsSync(headPath)) {
      return { gitRepoPresent: false, gitStatus: 'absent', gitHeadRef: null };
    }
    const rawHead = fs.readFileSync(headPath, 'utf8').trim();
    const gitHeadRef = rawHead.startsWith('ref:')
      ? rawHead.replace(/^ref:\s*/, '').trim()
      : rawHead.slice(0, 12) || null;
    if (!workspaceWritable) {
      return {
        gitRepoPresent: true,
        gitStatus: 'lecture_seule_deploiement',
        gitHeadRef,
      };
    }
    return {
      gitRepoPresent: true,
      gitStatus: 'local_editable',
      gitHeadRef,
    };
  } catch {
    return { gitRepoPresent: false, gitStatus: 'absent', gitHeadRef: null };
  }
}

export function getCodeVersioningEnvironment(): CodeVersioningEnvironmentInfo {
  const workspaceWritable = isWorkspaceCodeWritable();
  const gitInfo = inspectGitState(workspaceWritable);
  const restorePointsDirExists = fs.existsSync(SNAPSHOTS_DIR);
  const registryFileExists = fs.existsSync(REGISTRY_JSON_PATH);
  const registry = readCodeVersionRegistry();
  const archivedSnapshotsCount = registry.versions.filter((v) => v.archivedInWorkspace).length;
  const accessibleSnapshotsCount = registry.versions.filter((v) => v.snapshotAccessibleOnThisServer).length;

  const canCreateRestorePointHere = workspaceWritable;
  const cannotCreateReason = canCreateRestorePointHere
    ? null
    : 'Serveur publié en lecture seule (serverless) : impossible d’écrire des fichiers source ici. Créez les points de restauration depuis l’atelier AI Studio avant publication.';

  const restorePointsBadge =
    workspaceWritable && accessibleSnapshotsCount > 0
      ? { available: true, badgeLabel: 'Actif ici', badgeTone: 'ok' as const }
      : archivedSnapshotsCount > 0
        ? {
            available: false,
            badgeLabel: 'Archivé dans l’atelier (non accessible ici)',
            badgeTone: 'warn' as const,
          }
        : { available: false, badgeLabel: 'Absent', badgeTone: 'muted' as const };

  const restorePointsLimit =
    workspaceWritable && accessibleSnapshotsCount > 0
      ? `Snapshots présents et lisibles sur cet atelier (${accessibleSnapshotsCount} point(s) accessible(s) dans .restore-points/). Non déployés sur Vercel (.gitignore) : à compléter par GitHub ou les checkpoints AI Studio.`
      : archivedSnapshotsCount > 0
        ? `${archivedSnapshotsCount} snapshot(s) archivé(s) dans l’atelier AI Studio (.restore-points/), mais dossier exclu du déploiement publié (.gitignore / serverless lecture seule). La consultation du registre et des empreintes reste exacte ici ; le retour arrière s’effectue depuis l’atelier.`
        : 'Aucun snapshot de code créé pour le moment.';

  const gitBadge =
    gitInfo.gitStatus === 'local_editable'
      ? {
          available: true,
          badgeLabel: 'Actif (Git local)',
          badgeTone: 'ok' as const,
          limit: `Dépôt .git détecté dans ce workspace (${gitInfo.gitHeadRef || 'HEAD'}).`,
        }
      : gitInfo.gitStatus === 'lecture_seule_deploiement'
        ? {
            available: false,
            badgeLabel: 'Déploiement GitHub (lecture seule)',
            badgeTone: 'warn' as const,
            limit: `Un dossier .git issu du déploiement (${gitInfo.gitHeadRef || 'HEAD'}) est présent sur ce serveur en lecture seule, mais aucun dépôt Git local modifiable n’est initialisé dans l’atelier AI Studio.`,
          }
        : {
            available: false,
            badgeLabel: 'Absent',
            badgeTone: 'muted' as const,
            limit: 'Aucun dépôt .git détecté dans cet espace de travail ; pas d’historique de commits Git local.',
          };

  return {
    workspaceWritable,
    canCreateRestorePointHere,
    cannotCreateReason,
    gitInstalled: true,
    gitRepoPresent: gitInfo.gitRepoPresent,
    gitStatus: gitInfo.gitStatus,
    gitHeadRef: gitInfo.gitHeadRef,
    restorePointsDirExists,
    archivedSnapshotsCount,
    accessibleSnapshotsCount,
    registryFileExists,
    registrySource: registryFileExists ? 'fichier_disque' : 'manifeste_embarque',
    mechanisms: [
      {
        name: 'Points de restauration code NAYOpro (.restore-points + VERSION_REGISTRY.json)',
        available: restorePointsBadge.available,
        badgeLabel: restorePointsBadge.badgeLabel,
        badgeTone: restorePointsBadge.badgeTone,
        scope: 'Code applicatif uniquement (src/, server/, shared/, public/, règles Firebase, config) — exclut strictement data/, sauvegardes et secrets',
        honestLimit: restorePointsLimit,
      },
      {
        name: 'Checkpoints / Historique AI Studio Build',
        available: true,
        badgeLabel: 'Disponible dans AI Studio',
        badgeTone: 'ok',
        scope: 'Instantanés automatiques gérés par l’interface AI Studio à chaque tour de conversation',
        honestLimit: 'Restaure tout le workspace d’un bloc sans séparation code/données locales ; ne jamais restaurer un checkpoint AI Studio sans vérifier les changements récents et sans s’assurer que les données vivent dans Firestore / sauvegardes Règle 15.',
      },
      {
        name: 'Dépôt Git local (.git)',
        available: gitBadge.available,
        badgeLabel: gitBadge.badgeLabel,
        badgeTone: gitBadge.badgeTone,
        scope: 'Branches et commits Git',
        honestLimit: gitBadge.limit,
      },
      {
        name: 'Sauvegardes des données (Règle 15 — nayopro-backups-vault + Firestore sauvegardes_admin)',
        available: true,
        badgeLabel: 'Actif (Cloud Firestore permanent)',
        badgeTone: 'ok',
        scope: 'Données persistantes (comptes, publications, paiements, devis, factures, historiques, paramètres)',
        honestLimit: 'Couvre les données métier (pas le code source). Sur le site publié (serverless), seul Firestore permanent (sauvegardes_admin) survit aux redémarrages : connectez la session Google Boss pour les consulter/répliquer.',
      },
    ],
  };
}

export function renderRegistryMarkdown(registry: CodeVersionRegistry): string {
  const lines: string[] = [
    '# VERSIONS_CODE.md — Registre Officiel des Versions NAYOpro (Règle 19 à Règle 31)',
    '',
    '> **Accès & Sécurité** : Document de suivi du code réservé au Boss. **Aucun secret, clé API, jeton ou mot de passe n’y figure.**',
    '> **Protection des données (Règle 18 + Règle 19 + Règle 30)** : Un retour arrière du code ne touche jamais `data/`, `nayopro-backups-vault/`, Firestore ni Cloudinary. Les comptes, publications, paiements et historiques récents survivent intégralement.',
    '> **Constitution NAYOpro** : Texte complet de la Constitution détenu par le Boss, à intégrer quand il le fournira. Les entrées ci-dessous contiennent uniquement les résumés techniques réels issus de l’audit du code, sans texte normatif inventé.',
    '',
    `- **Dernière mise à jour** : ${registry.updatedAt}`,
    `- **Dernière version stable identifiée** : \`${registry.currentStableVersionId || 'aucune'}\``,
    `- **Dernière version enregistrée** : \`${registry.latestVersionId || 'aucune'}\``,
    `- **Note d’honnêteté historique** : ${registry.honestHistoryNote}`,
    '',
    '## Procédure obligatoire avant toute modification importante',
    '1. Créer un point de restauration versionné (`.restore-points/snapshots/<versionId>/`).',
    '2. Lister précisément les fichiers qui seront touchés.',
    '3. Appliquer des corrections ciblées uniquement sur les fichiers concernés.',
    '4. Avant tout retour arrière vers une version antérieure : afficher le diff complet (fichiers et règles ajoutés depuis), exiger la confirmation explicite du Boss, et créer automatiquement une sauvegarde vérifiée des données + un point de sécurité du code actuel.',
    '',
    '## Journal des versions',
    '',
    '| Version | Date | État | Règles incluses | Point de restauration | Fichiers concernés |',
    '|---|---|---|---|---|---|',
  ];

  for (const v of registry.versions) {
    const filesCell =
      v.filesAffected.length > 0
        ? v.filesAffected.map((f) => `\`${f}\``).join(', ')
        : 'inconnu';
    const snapCell = v.snapshotAvailable
      ? `Oui (${v.fileCount} fichiers · SHA-256 ${v.manifestSha256 ? v.manifestSha256.slice(0, 12) : 'n/a'})`
      : 'Non (absent sur disque / historique antérieur)';
    lines.push(
      `| \`${v.versionId}\` — ${v.label} | ${v.createdAt} | **${v.status}** | ${v.rulesIncluded} | ${snapCell} | ${filesCell} |`
    );
  }

  lines.push('', '## Résumés techniques vérifiés (sans texte normatif inventé)', '');
  for (const v of registry.versions) {
    lines.push(`### \`${v.versionId}\` (${v.createdAt} · **${v.status}**)`);
    lines.push(`- **Périmètre** : ${v.rulesIncluded}`);
    lines.push(`- **Résumé technique** : ${v.summary || 'aucun'}`);
    if (v.notes) {
      lines.push(`- **Note** : ${v.notes}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

function hydrateVersionEntrySnapshotState(
  raw: Partial<CodeVersionEntry> & { versionId: string }
): CodeVersionEntry {
  const safeId = VERSION_ID_REGEX.test(raw.versionId) ? raw.versionId : '';
  const absSnap = safeId ? path.join(SNAPSHOTS_DIR, safeId, 'manifest.json') : '';
  const accessibleHere = Boolean(absSnap && fs.existsSync(absSnap));

  let fileCount = Number(raw.fileCount || 0);
  let manifestSha256 = raw.manifestSha256 || null;

  // Si le manifeste physique est lisible sur ce serveur, on lit le nombre réel et l'empreinte réelle directement depuis le fichier
  if (accessibleHere) {
    try {
      const m = JSON.parse(fs.readFileSync(absSnap, 'utf8')) as Partial<CodeFileManifest>;
      if (typeof m.fileCount === 'number' && m.fileCount > 0) {
        fileCount = m.fileCount;
      }
      if (typeof m.manifestSha256 === 'string' && m.manifestSha256) {
        manifestSha256 = m.manifestSha256;
      }
    } catch {
      // Garde les métadonnées existantes si erreur de lecture transitoire
    }
  }

  const archivedInWorkspace =
    accessibleHere ||
    Boolean(raw.archivedInWorkspace) ||
    Boolean(raw.snapshotDir && fileCount > 0 && manifestSha256);

  const snapshotState: CodeSnapshotState = accessibleHere
    ? 'accessible_ici'
    : archivedInWorkspace
      ? 'archive_atelier_non_accessible'
      : 'inexistant';

  return {
    versionId: raw.versionId,
    label: raw.label || raw.versionId,
    createdAt: raw.createdAt || 'inconnu',
    status: raw.status || 'remplacee',
    rulesIncluded: raw.rulesIncluded || 'inconnu',
    rulesRange: Array.isArray(raw.rulesRange) ? raw.rulesRange : [],
    summary: raw.summary || '',
    filesAffected: Array.isArray(raw.filesAffected) ? raw.filesAffected : [],
    archivedInWorkspace,
    snapshotAvailable: accessibleHere,
    snapshotAccessibleOnThisServer: accessibleHere,
    snapshotState,
    snapshotDir: raw.snapshotDir || (archivedInWorkspace && safeId ? `.restore-points/snapshots/${safeId}` : null),
    fileCount,
    manifestSha256,
    createdBy: raw.createdBy || 'inconnu',
    ...(raw.notes ? { notes: raw.notes } : {}),
  };
}

export function readCodeVersionRegistry(): CodeVersionRegistry {
  let baseRegistry: {
    schemaVersion: number;
    updatedAt: string;
    currentStableVersionId: string | null;
    latestVersionId: string | null;
    honestHistoryNote: string;
    versions: Array<Partial<CodeVersionEntry> & { versionId: string }>;
  } | null = null;

  try {
    if (fs.existsSync(REGISTRY_JSON_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(REGISTRY_JSON_PATH, 'utf8')) as CodeVersionRegistry;
      if (parsed && Array.isArray(parsed.versions) && parsed.versions.length > 0) {
        baseRegistry = parsed;
      }
    }
  } catch (err) {
    console.error('[RÈGLE 19] Erreur lecture VERSION_REGISTRY.json, utilisation du manifeste embarqué:', err);
  }

  // Fallback garanti vers le manifeste embarqué dans le code déployé (Vercel / aperçu publié)
  if (!baseRegistry) {
    baseRegistry = structuredClone(BUNDLED_CODE_VERSION_MANIFEST);
  }

  return {
    schemaVersion: baseRegistry.schemaVersion || 1,
    updatedAt: baseRegistry.updatedAt || new Date().toISOString(),
    currentStableVersionId: baseRegistry.currentStableVersionId || null,
    latestVersionId: baseRegistry.latestVersionId || null,
    honestHistoryNote:
      baseRegistry.honestHistoryNote ||
      'Les numéros de version et dates exactes antérieurs à la mise en place du registre (avant la règle 13) sont inconnus dans cet environnement sans dépôt Git et sont marqués « inconnu ».',
    versions: baseRegistry.versions.map((v) => hydrateVersionEntrySnapshotState(v)),
  };
}

function renderBundledManifestTs(registry: CodeVersionRegistry): string {
  const cleanPayload = {
    schemaVersion: registry.schemaVersion,
    updatedAt: registry.updatedAt,
    currentStableVersionId: registry.currentStableVersionId,
    latestVersionId: registry.latestVersionId,
    honestHistoryNote: registry.honestHistoryNote,
    versions: registry.versions.map((v) => ({
      versionId: v.versionId,
      label: v.label,
      createdAt: v.createdAt,
      status: v.status,
      rulesIncluded: v.rulesIncluded,
      rulesRange: v.rulesRange,
      summary: v.summary,
      filesAffected: v.filesAffected,
      archivedInWorkspace: v.archivedInWorkspace,
      snapshotDir: v.snapshotDir,
      fileCount: v.fileCount,
      manifestSha256: v.manifestSha256,
      createdBy: v.createdBy,
      ...(v.notes ? { notes: v.notes } : {}),
    })),
  };

  return `// Manifeste embarqué généré automatiquement depuis les vrais fichiers .restore-points/snapshots/*/manifest.json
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

export const BUNDLED_CODE_VERSION_MANIFEST: BundledCodeVersionRegistry = ${JSON.stringify(cleanPayload, null, 2)};
`;
}

export function writeCodeVersionRegistry(registry: CodeVersionRegistry): void {
  if (!isWorkspaceCodeWritable()) {
    throw new Error('Système de fichiers en lecture seule : impossible d’écrire VERSION_REGISTRY.json ici.');
  }
  registry.updatedAt = new Date().toISOString();
  const tmpJson = `${REGISTRY_JSON_PATH}.${process.pid}.tmp`;
  fs.writeFileSync(tmpJson, JSON.stringify(registry, null, 2) + '\n', 'utf8');
  fs.renameSync(tmpJson, REGISTRY_JSON_PATH);

  const md = renderRegistryMarkdown(registry);
  const tmpMd = `${REGISTRY_MD_PATH}.${process.pid}.tmp`;
  fs.writeFileSync(tmpMd, md, 'utf8');
  fs.renameSync(tmpMd, REGISTRY_MD_PATH);

  // Maintenir le manifeste embarqué synchronisé pour les environnements déployés (Vercel / aperçu publié)
  try {
    const tmpBundledTs = `${BUNDLED_MANIFEST_TS_PATH}.${process.pid}.tmp`;
    fs.writeFileSync(tmpBundledTs, renderBundledManifestTs(registry), 'utf8');
    fs.renameSync(tmpBundledTs, BUNDLED_MANIFEST_TS_PATH);

    const tmpBundledJson = `${BUNDLED_MANIFEST_JSON_PATH}.${process.pid}.tmp`;
    fs.writeFileSync(tmpBundledJson, JSON.stringify(registry, null, 2) + '\n', 'utf8');
    fs.renameSync(tmpBundledJson, BUNDLED_MANIFEST_JSON_PATH);
  } catch (err) {
    console.warn('[RÈGLE 19] Synchronisation shared/codeVersionManifest non bloquante:', err);
  }
}

export function createCodeRestorePoint(params: {
  versionId: string;
  label: string;
  status: CodeVersionStatus;
  rulesIncluded: string;
  rulesRange: string[];
  summary: string;
  filesAffected: string[];
  createdBy: string;
  notes?: string;
}): CodeVersionEntry {
  if (!isWorkspaceCodeWritable()) {
    throw new Error(
      'Création de point de restauration code indisponible sur cet environnement en lecture seule (serverless).'
    );
  }
  const safeId = assertSafeVersionId(params.versionId);
  const snapDir = resolveSnapshotDir(safeId);
  const filesRoot = path.join(snapDir, 'files');

  fs.mkdirSync(filesRoot, { recursive: true, mode: 0o755 });

  const trackedFiles = collectTrackedCodeFiles();
  const manifestFiles: Record<string, { sha256: string; sizeBytes: number }> = {};

  for (const rel of trackedFiles) {
    const srcAbs = resolveWorkspaceCodeFile(rel);
    const dstAbs = path.resolve(filesRoot, rel);
    if (!dstAbs.startsWith(filesRoot + path.sep)) {
      throw new Error(`Chemin snapshot invalide : ${rel}`);
    }
    fs.mkdirSync(path.dirname(dstAbs), { recursive: true, mode: 0o755 });
    const content = fs.readFileSync(srcAbs);
    fs.writeFileSync(dstAbs, content);
    manifestFiles[rel] = {
      sha256: sha256Buffer(content),
      sizeBytes: content.length,
    };
  }

  const manifestSha256 = computeManifestDigest(manifestFiles);
  const createdAt = new Date().toISOString();
  const manifest: CodeFileManifest = {
    versionId: safeId,
    createdAt,
    rulesIncluded: params.rulesIncluded,
    fileCount: trackedFiles.length,
    manifestSha256,
    files: manifestFiles,
  };
  fs.writeFileSync(path.join(snapDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  const registry = readCodeVersionRegistry();
  const entry: CodeVersionEntry = {
    versionId: safeId,
    label: params.label.trim().slice(0, 120),
    createdAt,
    status: params.status,
    rulesIncluded: params.rulesIncluded.trim().slice(0, 120),
    rulesRange: params.rulesRange,
    summary: params.summary.trim().slice(0, 500),
    filesAffected: params.filesAffected
      .map((f) => normalizeRelPath(f))
      .filter((f) => f && !isSecretOrDataPath(f)),
    archivedInWorkspace: true,
    snapshotAvailable: true,
    snapshotAccessibleOnThisServer: true,
    snapshotState: 'accessible_ici',
    snapshotDir: `.restore-points/snapshots/${safeId}`,
    fileCount: trackedFiles.length,
    manifestSha256,
    createdBy: params.createdBy.trim().slice(0, 80) || 'Boss Admin',
    ...(params.notes ? { notes: params.notes.trim().slice(0, 500) } : {}),
  };

  if (entry.status === 'stable') {
    for (const prev of registry.versions) {
      if (prev.status === 'stable' && prev.versionId !== safeId) {
        prev.status = 'remplacee';
      }
    }
    registry.currentStableVersionId = safeId;
  }

  const existingIdx = registry.versions.findIndex((v) => v.versionId === safeId);
  if (existingIdx >= 0) {
    registry.versions[existingIdx] = entry;
  } else {
    registry.versions.unshift(entry);
  }
  registry.latestVersionId = safeId;

  writeCodeVersionRegistry(registry);
  return entry;
}

export function computeDiffSinceVersion(versionId: string): CodeVersionDiffResult {
  const safeId = assertSafeVersionId(versionId);
  const registry = readCodeVersionRegistry();
  const target = registry.versions.find((v) => v.versionId === safeId);
  if (!target) {
    throw new Error(`Version introuvable dans le registre : ${safeId}`);
  }

  const snapDir = resolveSnapshotDir(safeId);
  const manifestPath = path.join(snapDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Aucun point de restauration fichiers disponible pour ${safeId}.`);
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as CodeFileManifest;
  const currentHashes = computeCurrentWorkspaceFileHashes();

  const addedSinceTarget: string[] = [];
  const modifiedSinceTarget: string[] = [];
  const removedSinceTarget: string[] = [];

  for (const [rel, cur] of Object.entries(currentHashes)) {
    const old = manifest.files[rel];
    if (!old) {
      addedSinceTarget.push(rel);
    } else if (old.sha256 !== cur.sha256) {
      modifiedSinceTarget.push(rel);
    }
  }
  for (const rel of Object.keys(manifest.files)) {
    if (!currentHashes[rel]) {
      removedSinceTarget.push(rel);
    }
  }

  addedSinceTarget.sort((a, b) => a.localeCompare(b));
  modifiedSinceTarget.sort((a, b) => a.localeCompare(b));
  removedSinceTarget.sort((a, b) => a.localeCompare(b));

  const targetTime = Date.parse(target.createdAt) || 0;
  const versionsAddedAfterTarget = registry.versions
    .filter((v) => v.versionId !== safeId && (Date.parse(v.createdAt) || 0) > targetTime)
    .map((v) => ({
      versionId: v.versionId,
      label: v.label,
      createdAt: v.createdAt,
      rulesIncluded: v.rulesIncluded,
      status: v.status,
    }));

  const diffDigestPayload = JSON.stringify({
    targetVersionId: safeId,
    addedSinceTarget,
    modifiedSinceTarget,
    removedSinceTarget,
  });
  const diffHash = crypto.createHash('sha256').update(diffDigestPayload).digest('hex').slice(0, 24);

  return {
    targetVersionId: target.versionId,
    targetLabel: target.label,
    targetCreatedAt: target.createdAt,
    targetStatus: target.status,
    snapshotAvailable: true,
    diffHash,
    comparedAt: new Date().toISOString(),
    addedSinceTarget,
    modifiedSinceTarget,
    removedSinceTarget,
    totalChangedFiles: addedSinceTarget.length + modifiedSinceTarget.length + removedSinceTarget.length,
    versionsAddedAfterTarget,
    dataProtectionGuarantee:
      'Garantie Règle 18 + Règle 19 : un retour arrière du code ne modifie et ne supprime JAMAIS data/nayopro-db.json, nayopro-backups-vault/, Firestore ni Cloudinary. Tous les comptes, publications, paiements et historiques récents restent 100 % intacts.',
  };
}

export function executeControlledCodeRollback(params: {
  versionId: string;
  acknowledgedDiffHash: string;
  executedBy: string;
}): {
  restoredVersionId: string;
  preRollbackCodePoint: CodeVersionEntry;
  restoredFilesCount: number;
  removedAddedFilesCount: number;
  dataDirectoryUntouched: boolean;
} {
  if (!isWorkspaceCodeWritable()) {
    throw new Error(
      'Retour arrière du code impossible en environnement lecture seule (serverless). Utilisez le workspace éditable ou GitHub.'
    );
  }
  const safeId = assertSafeVersionId(params.versionId);
  const diff = computeDiffSinceVersion(safeId);

  if (!params.acknowledgedDiffHash || params.acknowledgedDiffHash !== diff.diffHash) {
    throw new Error(
      'Le diff récent a changé ou n’a pas été vérifié : veuillez relire la liste exacte des changements récents avant de confirmer.'
    );
  }

  const snapDir = resolveSnapshotDir(safeId);
  const filesRoot = path.join(snapDir, 'files');
  const manifestPath = path.join(snapDir, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as CodeFileManifest;

  // 1. Créer d'abord un point de restauration du code ACTUEL avant d'écraser quoi que ce soit
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const preRollbackCodePoint = createCodeRestorePoint({
    versionId: `pre-rollback-${stamp}`,
    label: `Sauvegarde automatique code avant retour vers ${safeId}`,
    status: 'remplacee',
    rulesIncluded: 'État avant retour arrière',
    rulesRange: [],
    summary: `Point de sécurité créé automatiquement avant retour arrière contrôlé vers ${safeId}.`,
    filesAffected: [...diff.modifiedSinceTarget, ...diff.addedSinceTarget],
    createdBy: params.executedBy,
  });

  // 2. Restaurer strictement les fichiers code présents dans le snapshot (jamais data/ ni secrets)
  let restoredFilesCount = 0;
  for (const rel of Object.keys(manifest.files)) {
    if (!isTrackedCodePath(rel)) continue;
    const srcAbs = path.resolve(filesRoot, rel);
    if (!srcAbs.startsWith(filesRoot + path.sep) || !fs.existsSync(srcAbs)) continue;
    const dstAbs = resolveWorkspaceCodeFile(rel);
    fs.mkdirSync(path.dirname(dstAbs), { recursive: true });
    fs.copyFileSync(srcAbs, dstAbs);
    restoredFilesCount += 1;
  }

  // 3. Retirer uniquement les fichiers code ajoutés depuis la cible (strictement dans la liste code)
  let removedAddedFilesCount = 0;
  for (const rel of diff.addedSinceTarget) {
    if (!isTrackedCodePath(rel)) continue;
    const targetAbs = resolveWorkspaceCodeFile(rel);
    if (fs.existsSync(targetAbs)) {
      fs.unlinkSync(targetAbs);
      removedAddedFilesCount += 1;
    }
  }

  return {
    restoredVersionId: safeId,
    preRollbackCodePoint,
    restoredFilesCount,
    removedAddedFilesCount,
    dataDirectoryUntouched: true,
  };
}

export function updateCodeVersionStatus(
  versionId: string,
  nextStatus: CodeVersionStatus
): CodeVersionEntry {
  const safeId = assertSafeVersionId(versionId);
  const registry = readCodeVersionRegistry();
  const target = registry.versions.find((v) => v.versionId === safeId);
  if (!target) {
    throw new Error(`Version introuvable : ${safeId}`);
  }
  if (nextStatus === 'stable') {
    for (const v of registry.versions) {
      if (v.status === 'stable' && v.versionId !== safeId) {
        v.status = 'remplacee';
      }
    }
    registry.currentStableVersionId = safeId;
  } else if (registry.currentStableVersionId === safeId) {
    const otherStable = registry.versions.find((v) => v.versionId !== safeId && v.status === 'stable');
    registry.currentStableVersionId = otherStable?.versionId || null;
  }
  target.status = nextStatus;
  writeCodeVersionRegistry(registry);
  return target;
}
