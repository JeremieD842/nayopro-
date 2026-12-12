import React, { useState } from 'react';

export function TestUploadPage() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setSelectedFile(file);
    if (file) {
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
    } else {
      setPreviewUrl(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 text-white p-6 sm:p-12">
      <div className="max-w-xl mx-auto bg-slate-800 border-2 border-emerald-500 rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl">
        <h1 className="text-2xl sm:text-3xl font-black text-amber-400 text-center uppercase tracking-wider">
          TEST UPLOAD SEUL
        </h1>

        <div className="space-y-3">
          <label className="block text-sm font-bold text-slate-200">
            [ 📷 CHOISIR 1 PHOTO ]
          </label>
          <input
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="block w-full p-4 bg-white text-slate-900 rounded-xl font-bold cursor-pointer border-2 border-emerald-400"
          />
        </div>

        <div className="p-4 rounded-xl bg-slate-900 border border-slate-700 text-sm font-semibold">
          <span>Fichier choisi : </span>
          <span className="text-amber-300">
            {selectedFile ? `${selectedFile.name} (${(selectedFile.size / (1024 * 1024)).toFixed(2)} Mo)` : 'Aucun'}
          </span>
        </div>

        {previewUrl && (
          <div className="space-y-2">
            <p className="text-xs font-bold text-emerald-400 uppercase">Aperçu photo :</p>
            <div className="w-full max-h-96 rounded-2xl overflow-hidden bg-black flex items-center justify-center p-2 border border-slate-700">
              <img
                src={previewUrl}
                alt="Aperçu test"
                className="max-w-full max-h-[350px] object-contain rounded-lg"
              />
            </div>
          </div>
        )}

        <div className="pt-4 border-t border-slate-700 text-center">
          <a
            href="/"
            className="inline-block px-6 py-3 rounded-xl bg-[#00C2A8] text-[#071A3E] font-black text-xs sm:text-sm hover:bg-emerald-400 transition-colors"
          >
            ← Retourner sur NAYOPRO
          </a>
        </div>
      </div>
    </div>
  );
}
