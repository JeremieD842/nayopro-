import React, { useCallback, useEffect, useState } from 'react';
import { addDoc, collection, getDocs, limit, query, Timestamp } from 'firebase/firestore';
import { CheckCircle2, Globe, Mail, Phone, UserPlus, Users, AlertCircle } from 'lucide-react';
import { getAuthToken } from '../lib/api.ts';
import { validateStrictPhone } from '../../shared/phoneValidation.ts';
import {
  firestoreDb,
  handleFirestoreError,
  isFirebaseAdminSignedIn,
  OperationType,
  waitForFirebaseAuthReady,
} from '../lib/firebase.ts';

interface AuteurRecord {
  id: string;
  nom: string;
  email: string;
  telephone: string;
  pays: string;
  role: 'auteur';
  statut: 'actif' | 'inactif';
  vues_total_auteur: number;
  date_inscription: string;
  inscrit_par: 'bureau';
}

function formatDateInscription(raw: unknown): string {
  if (!raw) return '';
  if (typeof raw === 'string') {
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? raw : parsed.toLocaleDateString('fr-FR');
  }
  if (typeof raw === 'object' && raw !== null && 'toDate' in raw && typeof (raw as { toDate: () => Date }).toDate === 'function') {
    return (raw as { toDate: () => Date }).toDate().toLocaleDateString('fr-FR');
  }
  return '';
}

export const AdminInscrireAuteur: React.FC = () => {
  const [nom, setNom] = useState('');
  const [email, setEmail] = useState('');
  const [telephone, setTelephone] = useState('');
  const [pays, setPays] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [msgAuteur, setMsgAuteur] = useState<string>('');
  const [msgType, setMsgType] = useState<'success' | 'error' | ''>('');
  const [auteurs, setAuteurs] = useState<AuteurRecord[]>([]);
  const [loadingList, setLoadingList] = useState(false);

  const loadAuteurs = useCallback(async () => {
    setLoadingList(true);
    const merged = new Map<string, AuteurRecord>();
    try {
      const token = getAuthToken();
      if (token) {
        const res = await fetch('/api/admin/bibliotheque/auteurs', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const list = (await res.json()) as AuteurRecord[];
          if (Array.isArray(list)) {
            for (const item of list) {
              if (item?.email) {
                merged.set(item.email.toLowerCase(), item);
              }
            }
          }
        }
      }
    } catch {
      // ignore server fallback errors
    }

    try {
      await waitForFirebaseAuthReady();
      if (isFirebaseAdminSignedIn()) {
        const q = query(collection(firestoreDb, 'auteurs'), limit(100));
        const snap = await getDocs(q);
        snap.forEach((docSnap) => {
          const d = docSnap.data() || {};
          const emailKey = String(d.email || '').trim().toLowerCase();
          if (!emailKey) return;
          merged.set(emailKey, {
            id: docSnap.id,
            nom: String(d.nom || ''),
            email: String(d.email || ''),
            telephone: String(d.telephone || ''),
            pays: String(d.pays || ''),
            role: 'auteur',
            statut: d.statut === 'inactif' ? 'inactif' : 'actif',
            vues_total_auteur: Number(d.vues_total_auteur) || 0,
            date_inscription: formatDateInscription(d.date_inscription),
            inscrit_par: 'bureau',
          });
        });
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.LIST, 'auteurs');
      } catch {
        // avoid crashing UI; server list still displayed
      }
    } finally {
      setAuteurs(Array.from(merged.values()));
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    void loadAuteurs();
  }, [loadAuteurs]);

  const inscrireAuteur = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanNom = nom.trim().slice(0, 160);
    const cleanEmail = email.trim().slice(0, 160);
    const cleanTel = telephone.trim().slice(0, 60);
    const cleanPays = pays.trim().slice(0, 120);

    if (!cleanNom || !cleanEmail) {
      setMsgType('error');
      setMsgAuteur("Mets le nom et l'email.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setMsgType('error');
      setMsgAuteur('Adresse email invalide.');
      return;
    }
    const telCheck = validateStrictPhone(cleanTel, { required: false });
    if (!telCheck.ok) {
      setMsgType('error');
      setMsgAuteur(telCheck.error || 'Numéro incomplet : 9 chiffres après +243, ex. +243 89 000 00 19');
      return;
    }

    setSubmitting(true);
    setMsgAuteur('');
    setMsgType('');

    const payload = {
      nom: cleanNom,
      email: cleanEmail,
      telephone: telCheck.canonical || cleanTel,
      pays: cleanPays,
      role: 'auteur' as const,
      statut: 'actif' as const,
      vues_total_auteur: 0,
      date_inscription: Timestamp.fromDate(new Date()),
      inscrit_par: 'bureau' as const,
    };

    let firestoreId = '';
    let savedFirestore = false;
    let savedServer = false;
    let lastError = '';

    try {
      await waitForFirebaseAuthReady();
      if (isFirebaseAdminSignedIn()) {
        const docRef = await addDoc(collection(firestoreDb, 'auteurs'), payload);
        firestoreId = docRef.id;
        savedFirestore = true;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Erreur Firestore.';
      try {
        handleFirestoreError(err, OperationType.CREATE, 'auteurs');
      } catch {
        // preserve clean UI message below
      }
    }

    try {
      const token = getAuthToken();
      if (token) {
        const res = await fetch('/api/admin/bibliotheque/auteurs', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            firestoreId: firestoreId || undefined,
            nom: cleanNom,
            email: cleanEmail,
            telephone: cleanTel,
            pays: cleanPays,
          }),
        });
        if (res.ok) {
          savedServer = true;
        } else {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          if (!lastError) lastError = data.error || 'Erreur serveur.';
        }
      }
    } catch (err) {
      if (!lastError) {
        lastError = err instanceof Error ? err.message : 'Erreur serveur.';
      }
    }

    setSubmitting(false);

    if (savedFirestore || savedServer) {
      setNom('');
      setEmail('');
      setTelephone('');
      setPays('');
      setMsgType('success');
      setMsgAuteur('Auteur inscrit avec succès !');
      void loadAuteurs();
    } else {
      setMsgType('error');
      setMsgAuteur(lastError || "Impossible d'inscrire l'auteur. Vérifiez votre session Admin.");
    }
  };

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 md:p-8 shadow-2xl space-y-6">
      <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-600 rounded-xl text-white">
            <UserPlus className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">Inscrire un Auteur au Bureau</h2>
            <p className="text-xs text-slate-400">Admin seulement — enregistrement direct dans la collection auteurs</p>
          </div>
        </div>
        <span className="text-xs px-3 py-1 bg-emerald-500/20 text-emerald-300 font-semibold rounded-full border border-emerald-500/30">
          {auteurs.length} inscrit{auteurs.length > 1 ? 's' : ''}
        </span>
      </div>

      <form onSubmit={(e) => void inscrireAuteur(e)} className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <input
          id="nomAuteur"
          type="text"
          maxLength={160}
          placeholder="Nom complet"
          value={nom}
          onChange={(e) => setNom(e.target.value)}
          className="bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
        />
        <input
          id="emailAuteur"
          type="email"
          maxLength={160}
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
        />
        <input
          id="telAuteur"
          type="tel"
          maxLength={60}
          placeholder="Téléphone / WhatsApp"
          value={telephone}
          onChange={(e) => setTelephone(e.target.value)}
          className="bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
        />
        <input
          id="paysAuteur"
          type="text"
          maxLength={120}
          placeholder="Pays - ex: RDC, Kinshasa"
          value={pays}
          onChange={(e) => setPays(e.target.value)}
          className="bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
        />

        <div className="md:col-span-2 flex flex-wrap items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold rounded-xl text-sm transition flex items-center gap-2 shadow"
          >
            <UserPlus className="w-4 h-4" />
            {submitting ? 'Inscription...' : "Inscrire l'Auteur"}
          </button>

          {msgAuteur && (
            <p
              id="msgAuteur"
              className={`text-sm font-semibold flex items-center gap-1.5 ${
                msgType === 'success' ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {msgType === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{msgAuteur}</span>
            </p>
          )}
        </div>
      </form>

      {/* Liste des auteurs inscrits au Bureau */}
      <div className="pt-4 border-t border-slate-800 space-y-3">
        <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
          <Users className="w-4 h-4 text-emerald-400" />
          Auteurs inscrits au Bureau
        </h3>
        {loadingList ? (
          <p className="text-xs text-slate-400">Chargement des auteurs...</p>
        ) : auteurs.length === 0 ? (
          <p className="text-xs text-slate-500">Aucun auteur inscrit pour le moment.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {auteurs.map((a) => (
              <div
                key={a.id || a.email}
                className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-sm text-white truncate">{a.nom}</strong>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 font-semibold border border-emerald-500/30">
                    {a.statut}
                  </span>
                </div>
                <p className="text-slate-300 flex items-center gap-1.5 truncate">
                  <Mail className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                  <span>{a.email}</span>
                </p>
                {a.telephone && (
                  <p className="text-slate-400 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>{a.telephone}</span>
                  </p>
                )}
                {a.pays && (
                  <p className="text-slate-400 flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>{a.pays}</span>
                  </p>
                )}
                <p className="text-slate-500 pt-1">
                  Vues : {a.vues_total_auteur ?? 0} • Source : {a.inscrit_par}
                  {a.date_inscription ? ` • ${a.date_inscription}` : ''}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminInscrireAuteur;
