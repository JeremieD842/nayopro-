import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { clearActiveVideoIfMatches, notifyVideoWillPlay } from '../lib/mediaUpload.ts';

interface NetflixVideoPlayerProps {
  src: string;
  poster?: string;
  muted: boolean;
  onToggleMute: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  canSwitchMedia?: boolean;
  isFirstMedia?: boolean;
  loopVideo?: boolean;
  onPlayingChange?: (playing: boolean) => void;
  onScrubbingChange?: (seeking: boolean) => void;
  onEnded?: () => void;
  onError?: () => void;
  onOpenFullscreenFallback?: () => void;
  onControlsVisibilityChange?: (visible: boolean) => void;
  externalVideoRef?: React.MutableRefObject<HTMLVideoElement | null>;
  pausedByHost?: boolean;
  initialShowControls?: boolean;
  className?: string;
  videoClassName?: string;
}

function formatVideoTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export const NetflixVideoPlayer: React.FC<NetflixVideoPlayerProps> = ({
  src,
  poster,
  muted,
  onToggleMute,
  onPrev,
  onNext,
  canSwitchMedia = false,
  isFirstMedia = false,
  loopVideo = true,
  onPlayingChange,
  onScrubbingChange,
  onEnded,
  onError,
  onOpenFullscreenFallback,
  onControlsVisibilityChange,
  externalVideoRef,
  pausedByHost = false,
  initialShowControls = true,
  className = 'relative w-full h-full bg-black flex items-center justify-center overflow-hidden select-none',
  videoClassName = 'w-full h-full max-h-full object-contain bg-black',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const internalVideoRef = useRef<HTMLVideoElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const isSeekingRef = useRef<boolean>(false);

  const [controlsVisible, setControlsVisible] = useState<boolean>(initialShowControls);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const setVideoNode = useCallback(
    (node: HTMLVideoElement | null) => {
      internalVideoRef.current = node;
      if (externalVideoRef) {
        externalVideoRef.current = node;
      }
    },
    [externalVideoRef]
  );

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleHideAfter3s = useCallback(() => {
    clearHideTimer();
    hideTimerRef.current = window.setTimeout(() => {
      if (!isSeekingRef.current) {
        setControlsVisible(false);
      }
    }, 3000);
  }, [clearHideTimer]);

  const revealControlsFor3s = useCallback(() => {
    setControlsVisible(true);
    scheduleHideAfter3s();
  }, [scheduleHideAfter3s]);

  useEffect(() => {
    onControlsVisibilityChange?.(controlsVisible);
  }, [controlsVisible, onControlsVisibilityChange]);

  useEffect(() => {
    onPlayingChange?.(isPlaying);
  }, [isPlaying, onPlayingChange]);

  // Au chargement / changement de source : affiche 3 secondes puis disparaît automatiquement
  useEffect(() => {
    setCurrentTime(0);
    setDuration(0);
    if (initialShowControls) {
      revealControlsFor3s();
    } else {
      setControlsVisible(false);
    }
    return () => {
      clearHideTimer();
    };
  }, [src, initialShowControls, revealControlsFor3s, clearHideTimer]);

  // Lecture automatique immédiate muted + playsInline (Android & iOS)
  useEffect(() => {
    const vid = internalVideoRef.current;
    if (!vid) return;

    if (pausedByHost) {
      if (!vid.paused) {
        try {
          vid.pause();
        } catch {
          // ignore
        }
      }
      clearActiveVideoIfMatches(vid);
      return;
    }

    vid.defaultMuted = true;
    vid.muted = muted;
    vid.playsInline = true;
    vid.loop = loopVideo;
    notifyVideoWillPlay(vid);
    const playPromise = vid.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise
        .then(() => setIsPlaying(true))
        .catch(() => {
          vid.muted = true;
          vid.play()
            .then(() => setIsPlaying(true))
            .catch(() => setIsPlaying(false));
        });
    }
  }, [src, muted, loopVideo, pausedByHost]);

  // Fallback premier geste utilisateur si le navigateur bloque encore l'autoplay
  useEffect(() => {
    const ensurePlayOnGesture = () => {
      const vid = internalVideoRef.current;
      if (vid && vid.paused && !pausedByHost) {
        vid.defaultMuted = true;
        vid.muted = muted;
        vid.playsInline = true;
        vid.loop = loopVideo;
        vid.play()
          .then(() => setIsPlaying(true))
          .catch(() => {
            vid.muted = true;
            vid.play().then(() => setIsPlaying(true)).catch(() => {});
          });
      }
    };
    window.addEventListener('touchstart', ensurePlayOnGesture, { passive: true, once: true });
    window.addEventListener('pointerdown', ensurePlayOnGesture, { passive: true, once: true });
    return () => {
      window.removeEventListener('touchstart', ensurePlayOnGesture);
      window.removeEventListener('pointerdown', ensurePlayOnGesture);
    };
  }, [muted, loopVideo, pausedByHost]);

  useEffect(() => {
    const handleFsChange = () => {
      const fsEl =
        document.fullscreenElement ||
        (document as unknown as { webkitFullscreenElement?: Element | null }).webkitFullscreenElement;
      setIsFullscreen(Boolean(fsEl && containerRef.current && fsEl === containerRef.current));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('webkitfullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('webkitfullscreenchange', handleFsChange);
    };
  }, []);

  const handleTogglePlayPause = useCallback(
    (e: React.MouseEvent | React.TouchEvent) => {
      e.stopPropagation();
      const vid = internalVideoRef.current;
      if (!vid) return;
      if (vid.paused) {
        vid.defaultMuted = true;
        vid.muted = muted;
        vid.playsInline = true;
        notifyVideoWillPlay(vid);
        vid.play()
          .then(() => setIsPlaying(true))
          .catch(() => {
            vid.muted = true;
            vid.play().then(() => setIsPlaying(true)).catch(() => {});
          });
      } else {
        vid.pause();
        clearActiveVideoIfMatches(vid);
        setIsPlaying(false);
      }
      revealControlsFor3s();
    },
    [muted, revealControlsFor3s]
  );

  const handleSeekBy = useCallback(
    (deltaSec: number, e: React.MouseEvent | React.TouchEvent) => {
      e.stopPropagation();
      const vid = internalVideoRef.current;
      if (!vid) return;
      const maxDur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : duration;
      const next = Math.max(0, Math.min(maxDur || 0, vid.currentTime + deltaSec));
      vid.currentTime = next;
      setCurrentTime(next);
      revealControlsFor3s();
    },
    [duration, revealControlsFor3s]
  );

  const handlePrevButton = useCallback(
    (e: React.MouseEvent | React.TouchEvent) => {
      e.stopPropagation();
      revealControlsFor3s();
      if (!isFirstMedia && canSwitchMedia && onPrev) {
        onPrev();
        return;
      }
      const vid = internalVideoRef.current;
      if (vid) {
        vid.currentTime = 0;
        setCurrentTime(0);
        if (vid.paused && !pausedByHost) {
          vid.play().then(() => setIsPlaying(true)).catch(() => {});
        }
      }
    },
    [canSwitchMedia, isFirstMedia, onPrev, pausedByHost, revealControlsFor3s]
  );

  const handleNextButton = useCallback(
    (e: React.MouseEvent | React.TouchEvent) => {
      e.stopPropagation();
      revealControlsFor3s();
      if (canSwitchMedia && onNext) {
        onNext();
        return;
      }
      const vid = internalVideoRef.current;
      if (vid) {
        vid.currentTime = 0;
        setCurrentTime(0);
        if (vid.paused && !pausedByHost) {
          vid.play().then(() => setIsPlaying(true)).catch(() => {});
        }
      }
    },
    [canSwitchMedia, onNext, pausedByHost, revealControlsFor3s]
  );

  const handleScrubStart = useCallback(
    (e: React.SyntheticEvent) => {
      e.stopPropagation();
      isSeekingRef.current = true;
      onScrubbingChange?.(true);
      clearHideTimer();
      setControlsVisible(true);
    },
    [clearHideTimer, onScrubbingChange]
  );

  const handleScrubChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation();
    const val = Number(e.target.value);
    const vid = internalVideoRef.current;
    if (vid && Number.isFinite(val)) {
      vid.currentTime = val;
    }
    setCurrentTime(val);
  }, []);

  const handleScrubEnd = useCallback(
    (e: React.SyntheticEvent) => {
      e.stopPropagation();
      isSeekingRef.current = false;
      onScrubbingChange?.(false);
      revealControlsFor3s();
    },
    [onScrubbingChange, revealControlsFor3s]
  );

  const handleMuteButton = useCallback(
    (e: React.MouseEvent | React.TouchEvent) => {
      e.stopPropagation();
      onToggleMute();
      revealControlsFor3s();
    },
    [onToggleMute, revealControlsFor3s]
  );

  const handleFullscreen = useCallback(
    async (e: React.MouseEvent | React.TouchEvent) => {
      e.stopPropagation();
      revealControlsFor3s();
      const box = containerRef.current;
      const vid = internalVideoRef.current as (HTMLVideoElement & {
        webkitEnterFullscreen?: () => void;
      }) | null;

      try {
        const fsDoc = document as unknown as {
          fullscreenElement?: Element | null;
          webkitFullscreenElement?: Element | null;
          webkitExitFullscreen?: () => Promise<void> | void;
        };
        const activeFs = fsDoc.fullscreenElement || fsDoc.webkitFullscreenElement;
        if (activeFs) {
          if (document.exitFullscreen) await document.exitFullscreen();
          else if (fsDoc.webkitExitFullscreen) await fsDoc.webkitExitFullscreen();
          return;
        }
        if (box) {
          const fsBox = box as HTMLDivElement & {
            webkitRequestFullscreen?: () => Promise<void> | void;
          };
          if (fsBox.requestFullscreen) {
            await fsBox.requestFullscreen();
            return;
          }
          if (fsBox.webkitRequestFullscreen) {
            await fsBox.webkitRequestFullscreen();
            return;
          }
        }
        if (vid?.webkitEnterFullscreen) {
          vid.webkitEnterFullscreen();
          return;
        }
      } catch {
        // Fallback si bloqué par iframe
      }
      onOpenFullscreenFallback?.();
    },
    [onOpenFullscreenFallback, revealControlsFor3s]
  );

  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <div
      ref={containerRef}
      onClick={(e) => {
        e.stopPropagation();
        revealControlsFor3s();
      }}
      className={className}
    >
      <video
        ref={setVideoNode}
        key={src}
        src={src}
        poster={poster}
        autoPlay
        muted={muted}
        loop={loopVideo}
        playsInline
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onDurationChange={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onTimeUpdate={(e) => {
          if (!isSeekingRef.current) {
            setCurrentTime(e.currentTarget.currentTime || 0);
          }
        }}
        onEnded={() => onEnded?.()}
        onPlay={(e) => {
          notifyVideoWillPlay(e.currentTarget);
          setIsPlaying(true);
        }}
        onPause={(e) => {
          clearActiveVideoIfMatches(e.currentTarget);
          setIsPlaying(false);
        }}
        onError={() => onError?.()}
        className={videoClassName}
      />

      {/* Contrôles Netflix / YouTube : visibles 3s au toucher puis disparaissent totalement */}
      <div
        aria-hidden={!controlsVisible}
        className={`absolute inset-0 z-20 flex flex-col justify-between bg-gradient-to-t from-black/75 via-black/20 to-black/35 transition-opacity duration-200 ${
          controlsVisible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="h-3" />

        {/* Centre : [ PREV ⏮️ ] [ -10s ] [ PLAY / PAUSE ] [ +10s ] [ NEXT ⏭️ ] */}
        <div className="flex items-center justify-center gap-2.5 sm:gap-5 px-2">
          <button
            type="button"
            aria-label={isFirstMedia || !canSwitchMedia ? 'Recommencer la vidéo' : 'Vidéo précédente'}
            onClick={handlePrevButton}
            className="w-10 h-10 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center transition-transform active:scale-95"
          >
            <SkipBack className="w-5 h-5 fill-current" />
          </button>

          <button
            type="button"
            aria-label="Reculer 10 secondes"
            onClick={(e) => handleSeekBy(-10, e)}
            className="h-10 px-2.5 rounded-full bg-black/55 hover:bg-black/80 text-white inline-flex items-center gap-1 text-[11px] font-bold transition-transform active:scale-95"
          >
            <RotateCcw className="w-4 h-4" />
            <span>-10s</span>
          </button>

          <button
            type="button"
            aria-label={isPlaying ? 'Pause' : 'Lecture'}
            onClick={handleTogglePlayPause}
            className="w-12 h-12 rounded-full bg-white/25 hover:bg-white/35 backdrop-blur-xs text-white flex items-center justify-center border border-white/40 transition-transform active:scale-95"
          >
            {isPlaying ? (
              <Pause className="w-6 h-6 fill-current" />
            ) : (
              <Play className="w-6 h-6 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            aria-label="Avancer 10 secondes"
            onClick={(e) => handleSeekBy(10, e)}
            className="h-10 px-2.5 rounded-full bg-black/55 hover:bg-black/80 text-white inline-flex items-center gap-1 text-[11px] font-bold transition-transform active:scale-95"
          >
            <span>+10s</span>
            <RotateCw className="w-4 h-4" />
          </button>

          <button
            type="button"
            aria-label="Vidéo suivante"
            onClick={handleNextButton}
            className="w-10 h-10 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center transition-transform active:scale-95"
          >
            <SkipForward className="w-5 h-5 fill-current" />
          </button>
        </div>

        {/* Bas : Barre de progression glissable + Temps + Son On/Off + Plein écran */}
        <div
          className="px-3 pb-2.5 pt-2 flex flex-col gap-1.5"
          onClick={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
        >
          <div className="relative flex items-center w-full h-5">
            <div className="w-full h-1.5 rounded-full bg-white/30 overflow-hidden pointer-events-none">
              <div
                className="h-full bg-[#00C2A8] transition-none"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <input
              type="range"
              aria-label="Progression vidéo"
              min={0}
              max={duration > 0 ? duration : 100}
              step={0.1}
              value={duration > 0 ? Math.min(currentTime, duration) : 0}
              onMouseDown={handleScrubStart}
              onTouchStart={handleScrubStart}
              onChange={handleScrubChange}
              onMouseUp={handleScrubEnd}
              onTouchEnd={handleScrubEnd}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-white text-[11px] font-mono-num">
            <span className="tabular-nums opacity-90">
              {formatVideoTime(currentTime)} / {formatVideoTime(duration)}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label={muted ? 'Activer le son' : 'Couper le son'}
                onClick={handleMuteButton}
                className="w-8 h-8 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center transition-transform active:scale-95"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-[#00C2A8]" />}
              </button>
              <button
                type="button"
                aria-label={isFullscreen ? 'Quitter plein écran' : 'Plein écran'}
                onClick={(e) => void handleFullscreen(e)}
                className="w-8 h-8 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center transition-transform active:scale-95"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
