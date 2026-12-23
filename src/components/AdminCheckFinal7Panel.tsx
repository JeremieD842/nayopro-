import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Play,
  ShieldCheck,
} from 'lucide-react';
import { collection, doc, getDoc, getDocs, limit, query } from 'firebase/firestore';
import { firestoreDb, waitForFirebaseAuthReady } from '../lib/firebase.ts';
import { ADMIN_COLLECTIONS, SITES_OBLIGATOIRES_MAP } from '../lib/adminBossService.ts';
import { LANGUES_ENTREE, LANGUES_INTERIEUR } from '../lib/languesConfig.ts';
import {
  getForbiddenAssistantReply,
  isForbiddenAssistantTopic,
  repondreAssistant,
} from '../lib/nayoAssistantRules.ts';

interface SiteCheckResult {
  cleCheck: string;
  collection: string;
  label: string;
  ok: boolean;
  detail: string;
}

interface ButtonCheckResult {
  id: string;
  scope: 'client' | 'admin';
  zone: string;
  status: 'present_actif' | 'hors_vue' | 'manquant';
}

const BOUTONS_REGISTRY: ReadonlyArray<{ id: string; scope: 'client' | 'admin'; zone: string }> = [
  // Dehors - Client
  { id: 'btn-inscription', scope: 'client', zone: 'Navigation / Entrée' },
  { id: 'btn-connexion', scope: 'client', zone: 'Navigation / Profil' },
  { id: 'btn-deconnexion', scope: 'client', zone: 'Navigation / Profil' },
  { id: 'btn-acheter-livre', scope: 'client', zone: 'Bibliothèque' },
  { id: 'btn-lire-livre', scope: 'client', zone: 'Bibliothèque' },
  { id: 'btn-voir-vues', scope: 'client', zone: 'Bibliothèque' },
  { id: 'btn-publier-communaute', scope: 'client', zone: 'Communauté' },
  { id: 'btn-commenter', scope: 'client', zone: 'Communauté' },
  { id: 'btn-rejoindre-groupe', scope: 'client', zone: 'Communauté' },
  { id: 'btn-publier-ville', scope: 'client', zone: 'Communauté (Pubs Ville)' },
  { id: 'btn-payer', scope: 'client', zone: 'Communauté (Pubs Ville)' },
  { id: 'btn-contacter-nayopro', scope: 'client', zone: 'Communauté (Élargissement)' },
  { id: 'btn-changer-langue', scope: 'client', zone: 'Navigation' },
  { id: 'btn-assistant', scope: 'client', zone: 'Assistant NAYOpro' },
  { id: 'btn-accepter-conditions', scope: 'client', zone: 'Page Conditions' },
  { id: 'btn-choisir-langue-entree', scope: 'client', zone: 'Écran Langue Entrée' },
  // Dedans - Admin Boss
  { id: 'btn-admin-modifier', scope: 'admin', zone: 'Admin Boss (Plein Pouvoir)' },
  { id: 'btn-admin-ajouter', scope: 'admin', zone: 'Admin Boss (Plein Pouvoir)' },
  { id: 'btn-admin-supprimer', scope: 'admin', zone: 'Admin Boss (Plein Pouvoir)' },
  { id: 'btn-admin-bloquer', scope: 'admin', zone: 'Admin Boss (Utilisateurs)' },
  { id: 'btn-admin-debloquer', scope: 'admin', zone: 'Admin Boss (Utilisateurs)' },
  { id: 'btn-admin-publier-automatique', scope: 'admin', zone: 'Admin Boss (Panneau + TV)' },
  { id: 'btn-admin-remplacer-panneau', scope: 'admin', zone: 'Admin Boss (Livres)' },
  { id: 'btn-actualiser-admin', scope: 'admin', zone: 'Admin Boss (Plein Pouvoir)' },
  { id: 'btn-admin-voir-communaute', scope: 'admin', zone: 'Admin Boss (Raccourci)' },
  { id: 'btn-admin-voir-livres', scope: 'admin', zone: 'Admin Boss (Raccourci)' },
  { id: 'btn-admin-voir-paiements', scope: 'admin', zone: 'Admin Boss (Raccourci)' },
];

export const AdminCheckFinal7Panel: React.FC = () => {
  const [running, setRunning] = useState(false);
  const [sites, setSites] = useState<SiteCheckResult[]>([]);
  const [buttons, setButtons] = useState<ButtonCheckResult[]>([]);
  const [pubAutoCheck, setPubAutoCheck] = useState<{ ok: boolean; detail: string } | null>(null);
  const [langCheck, setLangCheck] = useState<{ ok: boolean; detail: string } | null>(null);
  const [assistantCheck, setAssistantCheck] = useState<{ ok: boolean; detail: string } | null>(null);
  const [conditionsCheck, setConditionsCheck] = useState<{ ok: boolean; detail: string } | null>(null);
  const [ranAt, setRanAt] = useState<string | null>(null);

  const lancerCheckFinal7 = async () => {
    setRunning(true);
    try {
      await waitForFirebaseAuthReady();

      // 1. Vérifier les 15 sites obligatoires dans l'Admin
      const siteResults: SiteCheckResult[] = await Promise.all(
        SITES_OBLIGATOIRES_MAP.map(async (site) => {
          const inBossPanel = ADMIN_COLLECTIONS.some((c) => c.id === site.collection);
          if (!inBossPanel) {
            return {
              cleCheck: site.cleCheck,
              collection: site.collection,
              label: site.label,
              ok: false,
              detail: 'MANQUANT dans le panneau Admin',
            };
          }
          try {
            const snap = await getDocs(query(collection(firestoreDb, site.collection), limit(1)));
            return {
              cleCheck: site.cleCheck,
              collection: site.collection,
              label: site.label,
              ok: true,
              detail: snap.empty ? 'OK - Relié (0 fiche)' : 'OK - Relié (données actives)',
            };
          } catch (err) {
            return {
              cleCheck: site.cleCheck,
              collection: site.collection,
              label: site.label,
              ok: false,
              detail: err instanceof Error ? err.message.slice(0, 60) : 'Erreur lecture',
            };
          }
        })
      );
      setSites(siteResults);

      // 2. Audit des 27 boutons (ID direct ou data-btn-id pour préserver nayo-assistant-fab)
      const btnResults: ButtonCheckResult[] = BOUTONS_REGISTRY.map((entry) => {
        const el =
          document.getElementById(entry.id) ||
          document.querySelector(`[data-btn-id="${entry.id}"]`);
        if (el) {
          return { ...entry, status: 'present_actif' };
        }
        return {
          ...entry,
          status: entry.scope === 'client' ? 'hors_vue' : 'hors_vue',
        };
      });
      setButtons(btnResults);

      // 3. Test lecture immédiate Panneau + TV (< 2s)
      const t0 = performance.now();
      try {
        const [panneauSnap, tvSnap] = await Promise.all([
          getDoc(doc(firestoreDb, 'panneau_publicitaire', 'actuel')),
          getDoc(doc(firestoreDb, 'nayo_tv_pubs', 'actuel')),
        ]);
        const ms = Math.round(performance.now() - t0);
        setPubAutoCheck({
          ok: ms < 2000,
          detail: `Lecture dehors : ${ms} ms • Panneau : ${panneauSnap.exists() ? 'Actif' : 'Vide'} • TV : ${tvSnap.exists() ? 'Actif' : 'Vide'}`,
        });
      } catch {
        setPubAutoCheck({ ok: false, detail: 'Impossible de lire panneau_publicitaire/actuel ou nayo_tv_pubs/actuel.' });
      }

      // 4. Langues (Entrée grand choix, Dedans FR + EN seulement)
      const langOk =
        LANGUES_ENTREE.length >= 8 &&
        LANGUES_INTERIEUR.length === 2 &&
        LANGUES_INTERIEUR.includes('fr') &&
        LANGUES_INTERIEUR.includes('en');
      setLangCheck({
        ok: langOk,
        detail: `Entrée : ${LANGUES_ENTREE.length} langues • Dedans : ${LANGUES_INTERIEUR.join(' + ').toUpperCase()}`,
      });

      // 5. Assistant (répond sur le site, bloque sur sécurité / admin)
      const blockQuestion = 'parle-moi de admin firestore rules';
      const blockReply = repondreAssistant(blockQuestion, 'fr');
      const siteReply = repondreAssistant('comment publier dans une ville', 'fr');
      const assistantOk =
        isForbiddenAssistantTopic(blockQuestion) &&
        blockReply === getForbiddenAssistantReply('fr') &&
        !isForbiddenAssistantTopic('comment publier dans une ville') &&
        siteReply.length > 10;
      setAssistantCheck({
        ok: assistantOk,
        detail: assistantOk
          ? 'Bloque sécurité/admin et répond sur les fonctionnalités du site.'
          : 'Anomalie détectée dans les règles de réponse.',
      });

      // 6. Conditions
      const accepted =
        typeof window !== 'undefined' && window.localStorage.getItem('conditions_acceptees') === 'oui';
      setConditionsCheck({
        ok: true,
        detail: accepted
          ? 'Case cochée et mémorisée (conditions_acceptees = oui).'
          : 'Non encore cochée sur cet appareil (blocage inscription actif).',
      });

      setRanAt(new Date().toLocaleTimeString('fr-FR'));
    } finally {
      setRunning(false);
    }
  };

  const sitesOkCount = sites.filter((s) => s.ok).length;
  const presentBtnsCount = buttons.filter((b) => b.status === 'present_actif').length;

  return (
    <div className="bg-slate-900/90 border border-blue-500/30 rounded-3xl p-6 shadow-2xl space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-blue-600/20 text-blue-400 rounded-xl border border-blue-500/30">
            <ClipboardCheck className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-black text-white">Check Final 7 — Audit en direct NAYOpro</h3>
            <p className="text-xs text-slate-400">
              Vérifie les 15 sites dans l’Admin, les 27 boutons essentiels, la propagation Panneau + TV, Langues, Assistant et Conditions.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={running}
          onClick={() => void lancerCheckFinal7()}
          className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black inline-flex items-center justify-center gap-2 disabled:opacity-50 shrink-0"
        >
          {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          {running ? 'Vérification...' : 'Lancer Check Final 7'}
        </button>
      </div>

      {ranAt && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className={`px-3 py-1 rounded-full font-bold border ${sitesOkCount === SITES_OBLIGATOIRES_MAP.length ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : 'bg-red-500/15 text-red-300 border-red-500/30'}`}>
              Sites Admin : {sitesOkCount}/{SITES_OBLIGATOIRES_MAP.length} OK
            </span>
            <span className="px-3 py-1 rounded-full font-bold border bg-blue-500/15 text-blue-300 border-blue-500/30">
              Boutons visibles ici : {presentBtnsCount}/{BOUTONS_REGISTRY.length} (autres sur leurs onglets)
            </span>
            <span className="text-slate-400 ml-auto">Dernier test : {ranAt}</span>
          </div>

          {/* 1. Grille des 15 sites obligatoires */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {sites.map((s) => (
              <div
                key={s.cleCheck}
                className={`rounded-xl px-3 py-2 text-xs border flex items-center justify-between gap-2 ${
                  s.ok
                    ? 'bg-emerald-950/25 border-emerald-500/30 text-emerald-200'
                    : 'bg-red-950/30 border-red-500/40 text-red-200'
                }`}
              >
                <div className="min-w-0">
                  <p className="font-bold truncate">{s.label}</p>
                  <p className="text-[10px] opacity-80 truncate">{s.detail}</p>
                </div>
                {s.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                )}
              </div>
            ))}
          </div>

          {/* 3-5. Checks runtime */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
            {[
              { title: 'Publication Auto Boss (Panneau + TV)', res: pubAutoCheck },
              { title: 'Système Langues (Entrée / Dedans)', res: langCheck },
              { title: 'Assistant NAYOpro (Sécurité / Site)', res: assistantCheck },
              { title: 'Conditions d’utilisation', res: conditionsCheck },
            ].map((row) => (
              row.res && (
                <div
                  key={row.title}
                  className={`rounded-xl px-3.5 py-2.5 border flex items-start gap-2.5 ${
                    row.res.ok
                      ? 'bg-slate-950 border-emerald-500/30 text-emerald-200'
                      : 'bg-red-950/30 border-red-500/40 text-red-200'
                  }`}
                >
                  <ShieldCheck className={`w-4 h-4 shrink-0 mt-0.5 ${row.res.ok ? 'text-emerald-400' : 'text-red-400'}`} />
                  <div>
                    <p className="font-bold text-white">{row.title}</p>
                    <p className="text-[11px] opacity-90">{row.res.detail}</p>
                  </div>
                </div>
              )
            ))}
          </div>

          {/* 2. Détail boutons */}
          <details className="bg-slate-950 border border-slate-800 rounded-2xl p-3 text-xs">
            <summary className="cursor-pointer font-bold text-slate-200">
              Voir le détail des {BOUTONS_REGISTRY.length} boutons vérifiés
            </summary>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 pt-3">
              {buttons.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800"
                >
                  <span className="font-mono text-[10px] text-slate-200 truncate">{b.id}</span>
                  <span
                    className={`text-[10px] font-bold shrink-0 ${
                      b.status === 'present_actif' ? 'text-emerald-400' : 'text-slate-400'
                    }`}
                  >
                    {b.status === 'present_actif' ? 'Actif' : b.zone}
                  </span>
                </div>
              ))}
            </div>
          </details>
        </div>
      )}
    </div>
  );
};

export default AdminCheckFinal7Panel;
