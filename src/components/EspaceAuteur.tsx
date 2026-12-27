import React, { useState, useRef, useEffect } from 'react';
import { UserCheck, ShieldCheck, PenTool, CheckCircle, AlertCircle, RefreshCw } from 'lucide-react';
import { INITIAL_DEPARTMENTS } from '../data/kinshasaData.ts';
import { useCurrency } from '../lib/currency.tsx';
import { getAuthToken } from '../lib/api.ts';

interface EspaceAuteurProps {
  onSubmitted?: () => void;
}

export const EspaceAuteur: React.FC<EspaceAuteurProps> = ({ onSubmitted }) => {
  const { rates } = useCurrency();
  const liveUsdRate = rates.usdToCdf > 0 ? rates.usdToCdf : 2300;
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [publisher, setPublisher] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [summary, setSummary] = useState('');
  const [language, setLanguage] = useState('fr');
  const [category, setCategory] = useState('Science & Technologie');
  const [departmentId, setDepartmentId] = useState(INITIAL_DEPARTMENTS[0]?.id || 'dept-01');
  const [subServiceId, setSubServiceId] = useState(INITIAL_DEPARTMENTS[0]?.services[0] || '');
  const [priceUsd, setPriceUsd] = useState<number>(5);
  const [priceCdf, setPriceCdf] = useState<number>(() => Math.round(5 * liveUsdRate));
  const [publicationDate, setPublicationDate] = useState('');
  const [keywordsStr, setKeywordsStr] = useState('');
  const [authorEmail, setAuthorEmail] = useState('');
  const [authorPhone, setAuthorPhone] = useState('');
  const [rightsDeclaration, setRightsDeclaration] = useState(false);

  // Signature manuscrite canvas
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [signatureConfirmed, setSignatureConfirmed] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
  }, []);

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    setIsDrawing(true);
    draw(e);
  };

  const stopDrawing = () => {
    setIsDrawing(false);
    const canvas = canvasRef.current;
    if (canvas) {
      setSignatureDataUrl(canvas.toDataURL('image/png'));
    }
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    let clientX = 0;
    let clientY = 0;

    if ('clientX' in e) {
      clientX = e.clientX;
      clientY = e.clientY;
    } else if (e.touches && e.touches[0]) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    }

    const x = clientX - rect.left;
    const y = clientY - rect.top;

    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.beginPath();
    setSignatureDataUrl(null);
    setSignatureConfirmed(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!title || !authorName || !summary || !rightsDeclaration || !signatureDataUrl || !signatureConfirmed) {
      setErrorMsg('Veuillez remplir tous les champs obligatoires, certifier vos droits et confirmer votre signature manuscrite.');
      return;
    }

    try {
      setSubmitting(true);
      const keywords = keywordsStr ? keywordsStr.split(',').map((k) => k.trim()).filter(Boolean) : [];

      const payload = {
        title,
        subtitle,
        authorName,
        publisher,
        coverUrl,
        summary,
        language,
        category,
        departmentId,
        subServiceId,
        priceCdf: Number(priceCdf) || 0,
        priceUsd: Number(priceUsd) || 0,
        publicationDate,
        keywords,
        rightsDeclaration,
        handwrittenSignatureData: signatureDataUrl,
        authorEmail,
        authorPhone,
      };

      const token = getAuthToken();
      const res = await fetch('/api/bibliotheque/books', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erreur lors du dépôt.');
      }

      setSuccessMsg(`Dépôt effectué avec succès ! Référence unique : ${data.reference}. En attente de validation par l'Administration.`);
      setTimeout(() => {
        if (onSubmitted) onSubmitted();
      }, 3000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Erreur réseau.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 md:p-10 shadow-2xl max-w-4xl mx-auto">
      <div className="flex items-center gap-4 mb-8 pb-6 border-b border-slate-800">
        <div className="p-3.5 bg-blue-600 rounded-2xl text-white shadow-xl shadow-blue-600/30">
          <UserCheck className="w-8 h-8" />
        </div>
        <div>
          <h2 className="text-2xl font-extrabold text-white">Espace Auteur • Dépôt d'Ouvrage (Prix CDF & USD)</h2>
          <p className="text-sm text-slate-400">Soumettez votre livre pour validation par l'Administration (Phase 1 & 2)</p>
        </div>
      </div>

      {errorMsg && (
        <div className="mb-6 p-4 bg-red-950/50 border border-red-500/50 rounded-2xl text-red-200 text-sm flex items-center gap-3">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="mb-6 p-4 bg-emerald-950/50 border border-emerald-500/50 rounded-2xl text-emerald-200 text-sm flex items-center gap-3">
          <CheckCircle className="w-5 h-5 flex-shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Titre de l'ouvrage *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Les Fondations de l'Économie Moderne"
              className="w-full bg-slate-950 border border-slate-700 rounded-2xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Sous-titre (Optionnel)</label>
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Ex: Approche pratique en Afrique Centrale"
              className="w-full bg-slate-950 border border-slate-700 rounded-2xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Auteur / Propriétaire *</label>
            <input
              type="text"
              required
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              placeholder="Ex: Dr. Jérémie Dimbele"
              className="w-full bg-slate-950 border border-slate-700 rounded-2xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Maison d'Édition (Optionnel)</label>
            <input
              type="text"
              value={publisher}
              onChange={(e) => setPublisher(e.target.value)}
              placeholder="Ex: Nayo Pro Éditions"
              className="w-full bg-slate-950 border border-slate-700 rounded-2xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Catégorie *</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-2xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            >
              <option value="Science & Technologie">Science & Technologie</option>
              <option value="Littérature & Romans">Littérature & Romans</option>
              <option value="Économie & Gestion">Économie & Gestion</option>
              <option value="Histoire & Philosophie">Histoire & Philosophie</option>
              <option value="Droit & Politique">Droit & Politique</option>
              <option value="Santé & Sciences Médicales">Santé & Sciences Médicales</option>
              <option value="Jeunesse & Éducation">Jeunesse & Éducation</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Département Nayo Pro relié *</label>
            <select
              value={departmentId}
              onChange={(e) => {
                const newDept = e.target.value;
                setDepartmentId(newDept);
                const deptObj = INITIAL_DEPARTMENTS.find((d) => d.id === newDept);
                if (deptObj && deptObj.services.length > 0) {
                  setSubServiceId(deptObj.services[0]);
                }
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-2xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            >
              {INITIAL_DEPARTMENTS.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Sous-service spécifique *</label>
            <select
              value={subServiceId}
              onChange={(e) => setSubServiceId(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-2xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            >
              {(INITIAL_DEPARTMENTS.find((d) => d.id === departmentId)?.services || []).map((srv) => (
                <option key={srv} value={srv}>
                  {srv}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Langue *</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-2xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            >
              <option value="fr">Français</option>
              <option value="en">Anglais</option>
              <option value="ln">Lingala</option>
              <option value="sw">Swahili</option>
              <option value="pt">Portugais</option>
              <option value="es">Espagnol</option>
              <option value="ar">Arabe</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Prix en USD ($)</label>
            <input
              type="number"
              min="0"
              step="0.5"
              value={priceUsd}
              onChange={(e) => {
                const val = Number(e.target.value);
                setPriceUsd(val);
                setPriceCdf(Math.round(val * liveUsdRate));
              }}
              className="w-full bg-slate-950 border border-slate-700 rounded-2xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Prix en CDF (Francs Congolais)</label>
            <input
              type="number"
              min="0"
              step="100"
              value={priceCdf}
              onChange={(e) => setPriceCdf(Number(e.target.value))}
              className="w-full bg-slate-950 border border-slate-700 rounded-2xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">URL de la Couverture (Image)</label>
            <input
              type="url"
              value={coverUrl}
              onChange={(e) => setCoverUrl(e.target.value)}
              placeholder="https://... (Lien image couverture)"
              className="w-full bg-slate-950 border border-slate-700 rounded-2xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Mots-clés (séparés par virgules)</label>
            <input
              type="text"
              value={keywordsStr}
              onChange={(e) => setKeywordsStr(e.target.value)}
              placeholder="Ex: économie, afrique, développement"
              className="w-full bg-slate-950 border border-slate-700 rounded-2xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Email de l'Auteur *</label>
            <input
              type="email"
              required
              value={authorEmail}
              onChange={(e) => setAuthorEmail(e.target.value)}
              placeholder="auteur@domaine.com"
              className="w-full bg-slate-950 border border-slate-700 rounded-2xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Téléphone / WhatsApp *</label>
            <input
              type="text"
              required
              value={authorPhone}
              onChange={(e) => setAuthorPhone(e.target.value)}
              placeholder="+243..."
              className="w-full bg-slate-950 border border-slate-700 rounded-2xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Résumé officiel de l'ouvrage *</label>
          <textarea
            required
            rows={4}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Présentez le résumé détaillé de l'ouvrage..."
            className="w-full bg-slate-950 border border-slate-700 rounded-2xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
          ></textarea>
        </div>

        {/* Déclaration de droits */}
        <div className="bg-slate-950 border border-slate-800 rounded-3xl p-6">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              required
              checked={rightsDeclaration}
              onChange={(e) => setRightsDeclaration(e.target.checked)}
              className="mt-1 w-4 h-4 rounded bg-slate-900 border-slate-700 text-blue-600 focus:ring-blue-500"
            />
            <span className="text-xs text-slate-300 leading-relaxed">
              <strong className="text-white">Déclaration solennelle de propriété intellectuelle :</strong> Je certifie sur l'honneur être l'auteur / propriétaire légitime de cet ouvrage, détenir tous les droits de diffusion et autoriser la plateforme Nayo Pro à l'héberger et le sécuriser selon les protocoles en vigueur.
            </span>
          </label>
        </div>

        {/* SIGNATURE MANUSCRITE OBLIGATOIRE DE L'AUTEUR / PROPRIÉTAIRE */}
        <div className="bg-slate-950 border border-blue-500/30 rounded-3xl p-6 shadow-inner">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <PenTool className="w-5 h-5 text-blue-400" />
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">Signature manuscrite du propriétaire de l'ouvrage *</h3>
            </div>
            <button
              type="button"
              onClick={clearSignature}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Effacer / Recommencer
            </button>
          </div>
          <p className="text-xs text-slate-400 mb-4">
            Signez ci-dessous au doigt, au stylet ou à la souris. Cette signature atteste de votre engagement et est enregistrée en privé avec horodatage et référence unique.
          </p>

          <div className="border-2 border-dashed border-slate-700 rounded-2xl bg-slate-900 overflow-hidden flex justify-center p-2">
            <canvas
              ref={canvasRef}
              width={600}
              height={160}
              onMouseDown={startDrawing}
              onMouseUp={stopDrawing}
              onMouseMove={draw}
              onMouseLeave={stopDrawing}
              onTouchStart={startDrawing}
              onTouchEnd={stopDrawing}
              onTouchMove={draw}
              className="w-full max-w-[600px] h-[160px] cursor-crosshair touch-none bg-slate-950 rounded-xl"
            />
          </div>

          <div className="mt-4 flex items-center justify-between flex-wrap gap-4">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={signatureConfirmed}
                onChange={(e) => setSignatureConfirmed(e.target.checked)}
                className="w-4 h-4 rounded bg-slate-900 border-slate-700 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-xs font-semibold text-slate-200">
                Je confirme et valide ma signature manuscrite ci-dessus.
              </span>
            </label>
            {signatureDataUrl && (
              <span className="text-xs text-emerald-400 font-semibold flex items-center gap-1">
                <CheckCircle className="w-4 h-4" /> Signature enregistrée (privée)
              </span>
            )}
          </div>
        </div>

        <div className="flex justify-end pt-4">
          <button
            type="submit"
            disabled={submitting}
            className="px-8 py-4 bg-blue-600 hover:bg-blue-500 text-white font-black rounded-2xl text-sm transition shadow-2xl shadow-blue-600/30 flex items-center gap-2 disabled:opacity-50"
          >
            {submitting ? 'Enregistrement en cours...' : 'Soumettre l’ouvrage à l’Administration'}
          </button>
        </div>
      </form>
    </div>
  );
};
export default EspaceAuteur;
