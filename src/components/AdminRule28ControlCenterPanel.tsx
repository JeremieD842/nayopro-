import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  CheckCircle2,
  Database,
  FileText,
  HardDrive,
  HelpCircle,
  Lock,
  Megaphone,
  RefreshCw,
  Server,
  ShieldAlert,
  Tag,
  XCircle,
} from 'lucide-react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import type {
  Rule28CardSnapshot,
  Rule28ControlCenterReport,
  Rule28Status,
} from '../../server/controlCenterRule28.ts';
import { api } from '../lib/api.ts';
import type { PlatformBackupRecord } from '../lib/backupModel.ts';
import {
  firebaseAuth,
  firestoreDb,
  isFirebaseAdminSignedIn,
  waitForFirebaseAuthReady,
} from '../lib/firebase.ts';
import { listCloudBackupsFromFirestore } from '../lib/firestoreBackupService.ts';

interface ClientCloudChecks {
  checkedAt: string;
  authSignedIn: boolean;
  authEmail: string | null;
  firestoreStatus: Rule28Status;
  firestoreHeadline: string;
  firestoreDetail: string;
  communityPubsCount: number | null;
  communityGroupsCount: number | null;
  communityNote: string;
  cloudBackupsAvailable: boolean;
  cloudBackups: PlatformBackupRecord[];
  cloudBackupsError: string | null;
}

function formatDateKinshasa(iso?: string | null): string {
  if (!iso) return 'inconnue';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('fr-FR', {
    timeZone: 'Africa/Kinshasa',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatKb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 Ko';
  return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
}

function statusBadgeStyle(status: Rule28Status): {
  label: string;
  classes: string;
  border: string;
  Icon: React.FC<{ className?: string }>;
} {
  if (status === 'OK') {
    return {
      label: 'OK',
      classes: 'bg-emerald-100 text-emerald-900',
      border: 'border-emerald-200 bg-white',
      Icon: CheckCircle2,
    };
  }
  if (status === 'NON_ACTIVE') {
    return {
      label: 'Non activé',
      classes: 'bg-orange-100 text-orange-900',
      border: 'border-orange-300 bg-orange-50/40',
      Icon: AlertTriangle,
    };
  }
  if (status === 'ECHEC') {
    return {
      label: 'Échec',
      classes: 'bg-red-100 text-red-900',
      border: 'border-red-300 bg-red-50/40',
      Icon: XCircle,
    };
  }
  return {
    label: 'Inconnu',
    classes: 'bg-amber-100 text-amber-900',
    border: 'border-amber-200 bg-amber-50/30',
    Icon: HelpCircle,
  };
}

function cardIcon(id: Rule28CardSnapshot['id']) {
  switch (id) {
    case 'firebase_auth':
      return Lock;
    case 'firestore':
      return Database;
    case 'server_db':
      return Server;
    case 'storage':
      return HardDrive;
    case 'publications':
      return Megaphone;
    case 'files':
      return FileText;
    case 'backups':
      return Archive;
    case 'version':
      return Tag;
    case 'errors':
      return ShieldAlert;
  }
}

async function runClientCloudChecks(): Promise<ClientCloudChecks> {
  const checkedAt = new Date().toISOString();
  await waitForFirebaseAuthReady();
  const user = firebaseAuth.currentUser;
  const isBossSignedIn = isFirebaseAdminSignedIn(user);

  if (!isBossSignedIn) {
    return {
      checkedAt,
      authSignedIn: false,
      authEmail: user?.email || null,
      firestoreStatus: 'INCONNU',
      firestoreHeadline: 'Inconnu sans session Boss',
      firestoreDetail:
        'Aucune session Google Boss Firebase active dans ce navigateur. Connectez le compte Boss pour mesurer Firestore, Communauté et les sauvegardes cloud.',
      communityPubsCount: null,
      communityGroupsCount: null,
      communityNote: 'Inconnu sans session Boss.',
      cloudBackupsAvailable: false,
      cloudBackups: [],
      cloudBackupsError: 'Session Google Boss Firebase non connectée.',
    };
  }

  let firestoreStatus: Rule28Status = 'OK';
  let firestoreHeadline = 'Firestore accessible (session Boss)';
  let firestoreDetail = '';
  let communityPubsCount: number | null = null;
  let communityGroupsCount: number | null = null;
  let communityNote = '';

  const [usersRes, pubsRes, groupsRes, cloudBakRes] = await Promise.allSettled([
    getDocs(query(collection(firestoreDb, 'utilisateurs'), limit(1))),
    getDocs(query(collection(firestoreDb, 'communaute_publications'), limit(50))),
    getDocs(query(collection(firestoreDb, 'communaute_groupes'), limit(50))),
    listCloudBackupsFromFirestore(),
  ]);

  if (usersRes.status === 'fulfilled') {
    firestoreStatus = 'OK';
    firestoreHeadline = 'Firestore lisible (session Boss)';
    firestoreDetail = `Lecture réelle collection utilisateurs réussie (${usersRes.value.size} doc testé avec limit(1)).`;
  } else {
    firestoreStatus = 'ECHEC';
    firestoreHeadline = 'Lecture Firestore refusée ou en erreur';
    firestoreDetail =
      usersRes.reason instanceof Error ? usersRes.reason.message : 'Erreur lecture utilisateurs Firestore.';
  }

  if (pubsRes.status === 'fulfilled') {
    communityPubsCount = pubsRes.value.size;
  }
  if (groupsRes.status === 'fulfilled') {
    communityGroupsCount = groupsRes.value.size;
  }
  if (pubsRes.status === 'fulfilled' && groupsRes.status === 'fulfilled') {
    communityNote = `Firestore mesuré : ${communityPubsCount} publication(s) (plafond 50), ${communityGroupsCount} groupe(s) (plafond 50).`;
  } else {
    const errs: string[] = [];
    if (pubsRes.status === 'rejected') {
      errs.push(
        `publications : ${pubsRes.reason instanceof Error ? pubsRes.reason.message : 'inaccessible'}`
      );
    }
    if (groupsRes.status === 'rejected') {
      errs.push(
        `groupes : ${groupsRes.reason instanceof Error ? groupsRes.reason.message : 'inaccessible'}`
      );
    }
    communityNote = `Lecture partielle Firestore (${errs.join(' · ')}).`;
  }

  const cloudBackupsAvailable = cloudBakRes.status === 'fulfilled' && cloudBakRes.value.available;
  const cloudBackups = cloudBakRes.status === 'fulfilled' ? cloudBakRes.value.backups : [];
  const cloudBackupsError =
    cloudBakRes.status === 'fulfilled'
      ? cloudBakRes.value.error || null
      : cloudBakRes.reason instanceof Error
        ? cloudBakRes.reason.message
        : 'Lecture sauvegardes_admin impossible.';

  return {
    checkedAt,
    authSignedIn: true,
    authEmail: user?.email || null,
    firestoreStatus,
    firestoreHeadline,
    firestoreDetail,
    communityPubsCount,
    communityGroupsCount,
    communityNote,
    cloudBackupsAvailable,
    cloudBackups,
    cloudBackupsError,
  };
}

export const AdminRule28ControlCenterPanel: React.FC = () => {
  const [report, setReport] = useState<Rule28ControlCenterReport | null>(null);
  const [cloud, setCloud] = useState<ClientCloudChecks | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [serverReport, clientCloud] = await Promise.all([
        api.adminGetRule28ControlCenter(),
        runClientCloudChecks(),
      ]);
      setReport(serverReport);
      setCloud(clientCloud);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de mesurer le Centre de contrôle Règle 28.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const mergedCards: Rule28CardSnapshot[] = report
    ? report.cards.map((card) => {
        if (!cloud) return card;
        if (card.id === 'firebase_auth') {
          if (cloud.authSignedIn) {
            return {
              ...card,
              status: 'OK',
              headline: `Session Boss active (${cloud.authEmail || 'email vérifié'})`,
              detail: `${card.detail} · Auth navigateur vérifiée en direct.`,
              source: 'firebaseAuth.currentUser (navigateur) + config serveur',
              checkedAt: cloud.checkedAt,
            };
          }
          return {
            ...card,
            status: 'INCONNU',
            headline: 'Session Google Boss non connectée',
            detail: 'Config serveur présente, mais aucune session Google Boss Firebase active dans ce navigateur.',
            source: 'firebaseAuth.currentUser (navigateur) + config serveur',
            checkedAt: cloud.checkedAt,
          };
        }
        if (card.id === 'firestore') {
          return {
            ...card,
            status: cloud.firestoreStatus,
            headline: cloud.firestoreHeadline,
            detail: cloud.firestoreDetail || card.detail,
            source: cloud.authSignedIn
              ? 'Lecture réelle Firestore (session Boss navigateur)'
              : card.source,
            checkedAt: cloud.checkedAt,
          };
        }
        if (card.id === 'publications') {
          return {
            ...card,
            detail: `${card.detail} ${cloud.communityNote}`,
            source: `${card.source}${cloud.authSignedIn ? ' + Firestore (navigateur)' : ''}`,
          };
        }
        return card;
      })
    : [];

  const latestCloudBackup = cloud?.cloudBackups?.[0] || null;

  return (
    <section
      id="rule28-control-center"
      className="bg-white rounded-3xl border-2 border-[#071A3E] p-5 sm:p-6 shadow-md space-y-4 text-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-teal-800">
            <Activity className="w-4 h-4 text-[#00C2A8]" />
            Règle 28 — Centre de contrôle Admin (mesures réelles)
          </div>
          <h2 className="font-display font-black text-base sm:text-lg text-[#071A3E]">
            État en direct : Firebase, base, Storage, publications, fichiers, sauvegardes, version &amp; erreurs
          </h2>
          <p className="text-slate-600 leading-relaxed max-w-3xl">
            Chaque carte affiche uniquement l’état mesuré réellement à l’instant (aucun pourcentage ni indicateur
            fictif). Ce panneau réutilise les diagnostics Règle 27 existants sans duplication.
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void refreshAll()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#071A3E] hover:bg-[#0D3678] text-[#FFC107] font-black disabled:opacity-50 cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Mesure en cours…' : 'Actualiser'}
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-300 px-3.5 py-2.5 text-red-900 font-bold flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {report && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {mergedCards.map((card) => {
              const style = statusBadgeStyle(card.status);
              const StatusIcon = style.Icon;
              const HeaderIcon = cardIcon(card.id);
              return (
                <article
                  key={card.id}
                  className={`rounded-2xl border p-3.5 flex flex-col justify-between gap-2.5 ${style.border}`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-black text-[#071A3E]">
                        <HeaderIcon className="w-4 h-4 shrink-0 text-[#071A3E]" />
                        <span>{card.label}</span>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-extrabold text-[10px] whitespace-nowrap shrink-0 ${style.classes}`}
                      >
                        <StatusIcon className="w-3 h-3 shrink-0" />
                        {style.label}
                      </span>
                    </div>
                    <div className="font-bold text-slate-900 leading-snug">{card.headline}</div>
                    <p className="text-[11px] text-slate-600 leading-relaxed break-words">{card.detail}</p>
                  </div>
                  <div className="pt-2 border-t border-slate-200/80 text-[10px] text-slate-500 space-y-0.5">
                    <div className="break-words">
                      <strong className="text-slate-600">Source :</strong> {card.source}
                    </div>
                    <div className="font-mono-num">
                      <strong className="text-slate-600">Vérifié :</strong> {formatDateKinshasa(card.checkedAt)}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-1">
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
              <div className="font-black text-[#071A3E]">
                Détail sauvegardes (coffre serveur &amp; Firestore séparés)
              </div>
              <div className="text-[11px] text-slate-700 space-y-1">
                <div>
                  <strong>Coffre serveur ({report.backupsDetail.vaultDir}) :</strong>{' '}
                  {report.backupsDetail.lastServerSuccess ? (
                    <span>
                      dernière réussie le{' '}
                      <span className="font-mono-num font-bold">
                        {formatDateKinshasa(report.backupsDetail.lastServerSuccess.createdAt)}
                      </span>{' '}
                      ({report.backupsDetail.lastServerSuccess.filename},{' '}
                      {formatKb(report.backupsDetail.lastServerSuccess.sizeBytes)})
                    </span>
                  ) : (
                    <span className="text-amber-800 font-bold">
                      aucune sauvegarde locale trouvée sur cet environnement
                    </span>
                  )}
                </div>
                {report.backupsDetail.readError && (
                  <div className="text-red-700 font-bold">
                    Erreur lecture coffre : {report.backupsDetail.readError}
                  </div>
                )}
                {report.backupsDetail.failedServerBackups.length > 0 && (
                  <ul className="list-disc pl-4 text-red-700 space-y-0.5">
                    {report.backupsDetail.failedServerBackups.map((f) => (
                      <li key={f.filename}>
                        <span className="font-mono">{f.filename}</span> — {f.reason}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="pt-1 border-t border-slate-200">
                  <strong>Firestore (sauvegardes_admin) :</strong>{' '}
                  {cloud?.cloudBackupsAvailable ? (
                    latestCloudBackup ? (
                      <span>
                        {cloud.cloudBackups.length} sauvegarde(s) — dernière le{' '}
                        <span className="font-mono-num font-bold">
                          {formatDateKinshasa(latestCloudBackup.createdAt)}
                        </span>{' '}
                        ({latestCloudBackup.filename}, {formatKb(latestCloudBackup.sizeBytes)})
                      </span>
                    ) : (
                      <span className="text-amber-800 font-bold">0 sauvegarde trouvée dans sauvegardes_admin</span>
                    )
                  ) : (
                    <span className="text-amber-800 font-bold">
                      Inconnu sans session Boss ({cloud?.cloudBackupsError || report.backupsDetail.firestoreNote})
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
              <div className="font-black text-[#071A3E]">Journal des erreurs réelles du serveur</div>
              {report.errorsDetail.runtimeErrors.length === 0 &&
              !report.errorsDetail.dbPersistenceError &&
              report.errorsDetail.backupFailures.length === 0 ? (
                <div className="text-[11px] font-bold text-emerald-800">
                  Aucune erreur enregistrée.
                </div>
              ) : (
                <div className="space-y-1.5 text-[11px] text-red-900">
                  {report.errorsDetail.dbPersistenceError && (
                    <div className="rounded-lg bg-red-50 border border-red-200 px-2.5 py-1.5">
                      <span className="font-mono text-[10px] mr-1.5">
                        {formatDateKinshasa(report.errorsDetail.dbPersistenceError.atIso)}
                      </span>
                      <strong>Persistance base :</strong> {report.errorsDetail.dbPersistenceError.message}
                    </div>
                  )}
                  {report.errorsDetail.backupFailures.map((b) => (
                    <div key={b.filename} className="rounded-lg bg-red-50 border border-red-200 px-2.5 py-1.5">
                      <span className="font-mono text-[10px] mr-1.5">{formatDateKinshasa(b.createdAt)}</span>
                      <strong>Sauvegarde {b.filename} :</strong> {b.reason}
                    </div>
                  ))}
                  {report.errorsDetail.runtimeErrors.map((err, idx) => (
                    <div
                      key={`${err.atIso}-${idx}`}
                      className="rounded-lg bg-red-50 border border-red-200 px-2.5 py-1.5"
                    >
                      <span className="font-mono text-[10px] mr-1.5">{formatDateKinshasa(err.atIso)}</span>
                      <strong>{err.source} :</strong> {err.message}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
};
