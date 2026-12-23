import React, { useRef, useState } from 'react';
import { Camera, Image as ImageIcon, AlertTriangle, RefreshCw } from 'lucide-react';
import { tx } from './i18n.tsx';

interface DirectCameraPickerProps {
  onCapture: (file: File) => void;
  lang?: string;
  buttonLabel?: string;
  galleryLabel?: string;
  className?: string;
}

export const DirectCameraPicker: React.FC<DirectCameraPickerProps> = ({
  onCapture,
  lang = 'fr',
  buttonLabel = 'Prendre une photo',
  galleryLabel = 'Galerie',
  className = '',
}) => {
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [useFallbackPicker, setUseFallbackPicker] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMessage(null);
    onCapture(file);
  };

  const handleTriggerCamera = async () => {
    setErrorMessage(null);
    try {
      if (navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function') {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
          stream.getTracks().forEach((track) => track.stop());
        } catch (permErr: any) {
          if (permErr?.name === 'NotAllowedError' || permErr?.name === 'PermissionDeniedError') {
            setErrorMessage(
              lang === 'en'
                ? "Camera permission denied. Please allow camera access in your browser settings."
                : "Autorise l'appareil photo dans ton navigateur (Paramètres du site -> Caméra -> Autoriser)."
            );
            setUseFallbackPicker(true);
            return;
          }
        }
      }
      if (cameraInputRef.current) {
        cameraInputRef.current.click();
      }
    } catch {
      setUseFallbackPicker(true);
      if (cameraInputRef.current) {
        cameraInputRef.current.click();
      }
    }
  };

  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex flex-wrap items-center gap-2">
        {/* INPUT CAMÉRA DIRECTE STRICT */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
          aria-label="Prendre une photo directe par la caméra"
        />

        {/* INPUT GALERIE SÉPARÉ SANS CAPTURE */}
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
          aria-label="Choisir depuis la galerie"
        />

        <button
          type="button"
          onClick={handleTriggerCamera}
          className="flex-1 min-h-[46px] px-4 py-2.5 rounded-2xl bg-[#071A3E] hover:bg-[#0D3678] text-[#FFC107] font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md active:scale-95 transition-transform cursor-pointer"
        >
          <Camera className="w-4 h-4 text-[#00C2A8]" />
          <span>{buttonLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => galleryInputRef.current?.click()}
          className="min-h-[46px] px-4 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 border border-slate-300 active:scale-95 transition-transform cursor-pointer"
        >
          <ImageIcon className="w-4 h-4 text-slate-600" />
          <span>{galleryLabel}</span>
        </button>
      </div>

      {errorMessage && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-300 text-red-900 text-xs space-y-2">
          <div className="flex items-center gap-2 font-black">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={handleTriggerCamera}
              className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold text-[11px] inline-flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Réessayer</span>
            </button>
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="px-3 py-1.5 rounded-lg bg-white border border-red-300 text-red-800 font-bold text-[11px] inline-flex items-center gap-1"
            >
              <ImageIcon className="w-3 h-3" />
              <span>Utiliser la Galerie en secours</span>
            </button>
          </div>
        </div>
      )}

      {useFallbackPicker && !errorMessage && (
        <p className="text-[11px] text-amber-700 font-bold">
          Si la caméra ne s'ouvre pas directement sur votre téléphone, vérifiez que vous êtes en HTTPS et utilisez le bouton Galerie en secours.
        </p>
      )}
    </div>
  );
};
