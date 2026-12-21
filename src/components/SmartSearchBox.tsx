import React, { useState, useRef } from 'react';
import { Search, Camera, Mic, ChevronDown, ArrowRight, Sparkles, X } from 'lucide-react';
import { useCountryLanguage } from '../lib/countryLanguageContext.tsx';
import { tx, useLanguage } from '../lib/i18n.tsx';

interface SmartSearchBoxProps {
  onSearchSubmit: (query: string) => void;
  onOpenPhotoModal?: () => void;
  onOpenDepartmentsDrawer?: () => void;
  placeholder?: string;
  className?: string;
}

export const SmartSearchBox: React.FC<SmartSearchBoxProps> = ({
  onSearchSubmit,
  onOpenPhotoModal,
  onOpenDepartmentsDrawer,
  placeholder,
  className = '',
}) => {
  const { lang } = useLanguage();
  const [query, setQuery] = useState('');
  const [showProposals, setShowProposals] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  // Contextual proposals dictionary
  const getProposals = (q: string): string[] => {
    const text = q.toLowerCase().trim();
    if (!text) {
      return ['Plombier', 'Électricien', 'Sable & Ciment', 'Location voiture', 'Table & Mobilier', 'Mécanicien'];
    }
    if (text.includes('table') || text.includes('tabouret')) {
      return ['table', 'tabouret', 'table basse', 'table à manger', 'table de bureau', 'chaise'];
    }
    if (text.includes('chaise') || text.includes('canapé') || text.includes('fauteuil') || text.includes('banc')) {
      return ['chaise', 'canapé', 'fauteuil', 'tabouret', 'banc', 'salon'];
    }
    if (text.includes('plomb') || text.includes('robinet') || text.includes('eau') || text.includes('tuyau')) {
      return ['plombier', 'fuite d’eau', 'robinet cassé', 'toilette bouchée', 'tuyau PVC'];
    }
    if (text.includes('voiture') || text.includes('auto') || text.includes('mécano') || text.includes('chauffeur')) {
      return ['location voiture', 'mécanicien', 'lavage voiture', 'chauffeur privé', 'garage'];
    }
    if (text.includes('ciment') || text.includes('sable') || text.includes('brique') || text.includes('fer')) {
      return ['ciment', 'sable', 'briques', 'fer à béton', 'gravier', 'matériaux'];
    }
    if (text.includes('electri') || text.includes('courant') || text.includes('ampoule')) {
      return ['électricien', 'panne de courant', 'groupe électrogène', 'installation électrique'];
    }
    return [text, `${text} urgent`, `${text} professionnel`, `expert ${text}`];
  };

  const proposals = getProposals(query);

  const handleVoiceSearch = () => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      alert(tx(lang, 'La recherche vocale n’est pas supportée par ce navigateur.', 'Voice search not supported.', 'Voice search not supported.'));
      return;
    }
    try {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.lang = lang === 'en' ? 'en-US' : lang === 'ln' ? 'ln-CD' : lang === 'sw' ? 'sw-KE' : 'fr-FR';
      recognition.interimResults = false;
      setIsListening(true);
      recognition.onresult = (event: any) => {
        const speechText = event.results[0][0].transcript;
        setQuery(speechText);
        setShowProposals(true);
        setIsListening(false);
        onSearchSubmit(speechText);
      };
      recognition.onerror = () => setIsListening(false);
      recognition.onend = () => setIsListening(false);
      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  return (
    <div ref={searchRef} className={`relative w-full ${className}`}>
      <div className="flex items-center bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 rounded-2xl shadow-lg p-1.5 focus-within:border-[#1490A8] transition-all">
        {/* DEPARTMENTS DROPDOWN BUTTON WITH ARROW */}
        {onOpenDepartmentsDrawer && (
          <button
            type="button"
            onClick={onOpenDepartmentsDrawer}
            className="hidden sm:flex items-center gap-1.5 px-3.5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold transition-colors shrink-0"
          >
            <span>Départements</span>
            <ChevronDown className="w-4 h-4 text-[#1490A8]" />
          </button>
        )}

        <div className="relative flex-1 flex items-center min-w-0">
          <Search className="absolute left-3.5 w-5 h-5 text-slate-400 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShowProposals(true);
            }}
            onFocus={() => setShowProposals(true)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                setShowProposals(false);
                onSearchSubmit(query);
              }
            }}
            placeholder={placeholder || tx(lang, 'Plombier, Électricien, Sable, Table, Voiture...', 'Luka...', 'Search plumber, electrician, table, car...')}
            className="w-full pl-11 pr-4 py-3 bg-transparent text-sm font-bold text-slate-900 dark:text-white focus:outline-none placeholder:text-slate-400"
          />
        </div>

        {/* PHOTO SEARCH BUTTON (CAMERA) */}
        <button
          type="button"
          onClick={onOpenPhotoModal}
          title={tx(lang, 'Recherche par Photo (Prendre en photo)', 'Photo ya Likambo', 'Photo Search')}
          className="p-2.5 rounded-xl bg-[#1490A8]/10 hover:bg-[#1490A8]/20 text-[#1490A8] transition-colors shrink-0 flex items-center gap-1 font-bold text-xs"
        >
          <Camera className="w-4 h-4" />
          <span className="hidden md:inline">Photo</span>
        </button>

        {/* VOICE SEARCH BUTTON (MIC) */}
        <button
          type="button"
          onClick={handleVoiceSearch}
          title={tx(lang, 'Recherche Vocale (Parler)', 'Loba', 'Voice Search')}
          className={`p-2.5 rounded-xl transition-colors shrink-0 flex items-center gap-1 font-bold text-xs ${
            isListening ? 'bg-red-500 text-white animate-pulse' : 'bg-[#FFC107]/20 hover:bg-[#FFC107]/30 text-[#9A7B00]'
          }`}
        >
          <Mic className="w-4 h-4" />
          <span className="hidden md:inline">{isListening ? 'Écoute...' : 'Voix'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setShowProposals(false);
            onSearchSubmit(query);
          }}
          className="bg-[#071A3E] hover:bg-[#0A2A5E] text-[#FFC107] px-5 py-3 rounded-xl font-display font-black text-xs shadow-md transition-all shrink-0 flex items-center gap-1.5"
        >
          <span>Rechercher</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* CONTEXTUAL PROPOSALS DROPDOWN */}
      {showProposals && proposals.length > 0 && (
        <div className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl z-40 p-3 space-y-1.5 animate-in fade-in">
          <div className="flex items-center justify-between px-2 pb-1 border-b border-slate-100 dark:border-slate-800">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-[#FFC107]" />
              Propositions contextuelles instantanées
            </span>
            <button
              type="button"
              onClick={() => setShowProposals(false)}
              className="text-slate-400 hover:text-slate-600 text-xs font-bold"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {proposals.map((prop) => (
              <button
                key={prop}
                type="button"
                onClick={() => {
                  setQuery(prop);
                  setShowProposals(false);
                  onSearchSubmit(prop);
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-[#1490A8] hover:text-white text-slate-700 dark:text-slate-300 text-xs font-bold transition-all inline-flex items-center gap-1 shadow-xs"
              >
                <span>🔍 {prop}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
