import React, { useEffect, useRef, useState } from 'react';
import {
  Clock,
  Eye,
  Heart,
  Mic,
  MicOff,
  Radio,
  RefreshCw,
  Send,
  ShoppingBag,
  UserPlus,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { api, getAuthToken } from '../lib/api.ts';
import type {
  CielOuvertLiveComment,
  CielOuvertProduct,
  CielOuvertTableRecord,
  UserAccount,
} from '../types.ts';

interface CielOuvertLiveModalProps {
  mode: 'BROADCASTER' | 'VIEWER';
  table: CielOuvertTableRecord;
  currentUser?: UserAccount | null;
  onClose: () => void;
  onBuyProduct?: (table: CielOuvertTableRecord, product: CielOuvertProduct) => void;
  onUpgradeFormulaNeeded?: (table: CielOuvertTableRecord) => void;
  onStatsUpdated?: () => void;
}

interface FloatingHeart {
  id: number;
  left: number;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

function formatSecondsCountdown(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const CielOuvertLiveModal: React.FC<CielOuvertLiveModalProps> = ({
  mode,
  table,
  currentUser,
  onClose,
  onBuyProduct,
  onUpgradeFormulaNeeded,
  onStatsUpdated,
}) => {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const peerConnsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const viewerPcRef = useRef<RTCPeerConnection | null>(null);
  const viewerPeerIdRef = useRef<string>(`v-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  const frameCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const heartSeqRef = useRef(0);
  const wsOpenedRef = useRef(false);
  const wsUnavailableRef = useRef(false);
  const endedExplicitlyRef = useRef(false);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('user');
  const [micMuted, setMicMuted] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [liveTitle, setLiveTitle] = useState(table.liveTitle || `Live ${table.tableNumber} — ${table.sellerName}`);
  const [isStreaming, setIsStreaming] = useState(true);
  const [wsConnected, setWsConnected] = useState(false);
  const [wsUnavailable, setWsUnavailable] = useState(false);
  const [remoteFrameUrl, setRemoteFrameUrl] = useState<string | null>(null);
  const [hasWebRtcStream, setHasWebRtcStream] = useState(false);
  const [viewerCount, setViewerCount] = useState(0);
  const [likesCount, setLikesCount] = useState(table.likesCount || 0);
  const [followersCount, setFollowersCount] = useState(table.followersCount || 0);
  const [followed, setFollowed] = useState(() =>
    Boolean(currentUser?.id && table.followerUserIds?.includes(currentUser.id))
  );
  const [remainingSeconds, setRemainingSeconds] = useState(() =>
    Math.max(0, Math.round(((table.maxLiveMinutes || 120) - (table.usedLiveMinutes || 0)) * 60))
  );
  const [comments, setComments] = useState<CielOuvertLiveComment[]>([]);
  const [commentInput, setCommentInput] = useState('');
  const [floatingHearts, setFloatingHearts] = useState<FloatingHeart[]>([]);
  const [limitError, setLimitError] = useState<string | null>(null);

  const spawnFloatingHeart = () => {
    heartSeqRef.current += 1;
    const id = heartSeqRef.current;
    const left = 12 + Math.floor(Math.random() * 64);
    setFloatingHearts((prev) => [...prev.slice(-14), { id, left }]);
    window.setTimeout(() => {
      setFloatingHearts((prev) => prev.filter((h) => h.id !== id));
    }, 1500);
  };

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (isStreaming) {
        setRemainingSeconds((prev) => Math.max(0, prev - 1));
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isStreaming]);

  useEffect(() => {
    let active = true;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/live`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    const createBroadcasterPeer = async (peerId: string) => {
      const stream = streamRef.current;
      if (!stream || typeof RTCPeerConnection === 'undefined') return;
      const prevPc = peerConnsRef.current.get(peerId);
      if (prevPc) prevPc.close();
      const pc = new RTCPeerConnection(RTC_CONFIG);
      peerConnsRef.current.set(peerId, pc);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      pc.onicecandidate = (ev) => {
        if (ev.candidate && ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: 'live:rtc-ice',
              tableId: table.id,
              targetPeerId: peerId,
              fromPeerId: 'broadcaster',
              payload: ev.candidate,
            })
          );
        }
      };
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: 'live:rtc-offer',
              tableId: table.id,
              targetPeerId: peerId,
              fromPeerId: 'broadcaster',
              payload: offer,
            })
          );
        }
      } catch {
        // fallback canvas frame relay remains active
      }
    };

    const handleViewerOffer = async (offer: RTCSessionDescriptionInit) => {
      if (typeof RTCPeerConnection === 'undefined') return;
      if (viewerPcRef.current) viewerPcRef.current.close();
      const pc = new RTCPeerConnection(RTC_CONFIG);
      viewerPcRef.current = pc;
      pc.ontrack = (ev) => {
        const [remoteStream] = ev.streams;
        if (remoteStream && remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = remoteStream;
          setHasWebRtcStream(true);
        }
      };
      pc.onicecandidate = (ev) => {
        if (ev.candidate && ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: 'live:rtc-ice',
              tableId: table.id,
              targetPeerId: 'broadcaster',
              fromPeerId: viewerPeerIdRef.current,
              payload: ev.candidate,
            })
          );
        }
      };
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: 'live:rtc-answer',
              tableId: table.id,
              targetPeerId: 'broadcaster',
              fromPeerId: viewerPeerIdRef.current,
              payload: answer,
            })
          );
        }
      } catch {
        // frame fallback handles visual feed
      }
    };

    wsOpenedRef.current = false;
    wsUnavailableRef.current = false;

    ws.onopen = () => {
      if (!active) return;
      wsOpenedRef.current = true;
      wsUnavailableRef.current = false;
      setWsUnavailable(false);
      setWsConnected(true);
      if (mode === 'VIEWER') {
        ws.send(
          JSON.stringify({
            type: 'live:join',
            tableId: table.id,
            peerId: viewerPeerIdRef.current,
            viewerName: currentUser?.name || 'Client NAYOpro',
          })
        );
      } else {
        const token = getAuthToken();
        ws.send(
          JSON.stringify({
            type: 'live:start',
            tableId: table.id,
            token,
            title: liveTitle,
          })
        );
      }
    };

    ws.onmessage = async (event) => {
      if (!active) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(event.data || '{}')) as Record<string, unknown>;
      } catch {
        return;
      }
      const type = String(msg.type || '');
      if (type === 'live:joined' || type === 'live:state') {
        const summary = msg.summary as {
          viewerCount?: number;
          likesCount?: number;
          followersCount?: number;
          remainingSeconds?: number;
          title?: string;
        } | undefined;
        if (summary) {
          if (typeof summary.viewerCount === 'number') setViewerCount(summary.viewerCount);
          if (typeof summary.likesCount === 'number') setLikesCount(summary.likesCount);
          if (typeof summary.followersCount === 'number') setFollowersCount(summary.followersCount);
          if (typeof summary.remainingSeconds === 'number') setRemainingSeconds(summary.remainingSeconds);
          if (summary.title) setLiveTitle(summary.title);
        }
        if (Array.isArray(msg.comments)) {
          setComments(msg.comments as CielOuvertLiveComment[]);
        }
        if (typeof msg.latestFrame === 'string' && msg.latestFrame) {
          setRemoteFrameUrl(msg.latestFrame);
        }
        if (type === 'live:state' && mode === 'BROADCASTER') {
          setIsStreaming(true);
        }
      } else if (type === 'live:viewer-joined' && mode === 'BROADCASTER') {
        if (typeof msg.viewerCount === 'number') setViewerCount(msg.viewerCount);
        if (typeof msg.peerId === 'string') {
          void createBroadcasterPeer(msg.peerId);
        }
      } else if (type === 'live:rtc-offer' && mode === 'VIEWER' && msg.payload) {
        void handleViewerOffer(msg.payload as RTCSessionDescriptionInit);
      } else if (type === 'live:rtc-answer' && mode === 'BROADCASTER' && msg.fromPeerId && msg.payload) {
        const pc = peerConnsRef.current.get(String(msg.fromPeerId));
        if (pc) {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.payload as RTCSessionDescriptionInit)).catch(() => {});
        }
      } else if (type === 'live:rtc-ice' && msg.payload) {
        const candidate = new RTCIceCandidate(msg.payload as RTCIceCandidateInit);
        if (mode === 'VIEWER' && viewerPcRef.current) {
          await viewerPcRef.current.addIceCandidate(candidate).catch(() => {});
        } else if (mode === 'BROADCASTER' && msg.fromPeerId) {
          const pc = peerConnsRef.current.get(String(msg.fromPeerId));
          if (pc) await pc.addIceCandidate(candidate).catch(() => {});
        }
      } else if (type === 'live:frame' && mode === 'VIEWER' && typeof msg.frameDataUrl === 'string') {
        setRemoteFrameUrl(msg.frameDataUrl);
      } else if (type === 'live:comment' && msg.comment) {
        const c = msg.comment as CielOuvertLiveComment;
        setComments((prev) => [...prev.slice(-119), c]);
      } else if (type === 'live:stats') {
        if (typeof msg.viewerCount === 'number') setViewerCount(msg.viewerCount);
        if (typeof msg.likesCount === 'number') {
          setLikesCount((prev) => {
            if ((msg.likesCount as number) > prev) spawnFloatingHeart();
            return msg.likesCount as number;
          });
        }
        if (typeof msg.followersCount === 'number') setFollowersCount(msg.followersCount);
        if (typeof msg.remainingSeconds === 'number') setRemainingSeconds(msg.remainingSeconds);
      } else if (type === 'live:limit-reached' || type === 'live:error') {
        const errTxt = String(msg.error || 'Passe à 6h, 10h ou 24h');
        setLimitError(errTxt);
        setIsStreaming(false);
      } else if (type === 'live:stopped') {
        setIsStreaming(false);
        setLimitError('Le vendeur a terminé le direct.');
      }
    };

    ws.onerror = () => {
      if (!active || wsOpenedRef.current) return;
      wsUnavailableRef.current = true;
      setWsUnavailable(true);
    };

    ws.onclose = () => {
      if (!active) return;
      setWsConnected(false);
      if (!wsOpenedRef.current) {
        wsUnavailableRef.current = true;
        setWsUnavailable(true);
      }
    };

    return () => {
      active = false;
      for (const pc of peerConnsRef.current.values()) pc.close();
      peerConnsRef.current.clear();
      if (viewerPcRef.current) {
        viewerPcRef.current.close();
        viewerPcRef.current = null;
      }
      if (mode === 'BROADCASTER' && !endedExplicitlyRef.current) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'live:stop', tableId: table.id }));
        } else if (wsUnavailableRef.current) {
          void api.stopCielOuvertLive(table.id).catch(() => {});
        }
      }
      ws.close();
    };
  }, [table.id, mode]);

  // Démarrage caméra + micro réels pour le vendeur (BROADCASTER)
  useEffect(() => {
    if (mode !== 'BROADCASTER') return;
    let cancelled = false;
    let frameTimer: number | null = null;

    const startCamera = async () => {
      setCameraError(null);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError("Votre navigateur ne permet pas l'accès caméra/micro en direct.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode },
          audio: true,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
        // Frame relay adaptatif via WebSocket pour garantir un rendu fluide instantané sur tout réseau
        const canvas = frameCanvasRef.current || document.createElement('canvas');
        frameCanvasRef.current = canvas;
        canvas.width = 360;
        canvas.height = 480;
        const ctx = canvas.getContext('2d');
        frameTimer = window.setInterval(() => {
          const vid = localVideoRef.current;
          const ws = wsRef.current;
          if (!vid || !ctx || !ws || ws.readyState !== WebSocket.OPEN || vid.readyState < 2) return;
          try {
            ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.55);
            ws.send(JSON.stringify({ type: 'live:frame', tableId: table.id, frameDataUrl: dataUrl }));
          } catch {
            // ignore transient frame error
          }
        }, 350);
      } catch (err) {
        setCameraError(
          err instanceof Error
            ? `Caméra / Micro refusé (${err.message}). Autorisez la caméra pour passer en live.`
            : "Impossible d'ouvrir la caméra et le micro."
        );
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      if (frameTimer) window.clearInterval(frameTimer);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [mode, facingMode, table.id]);

  const handleToggleMic = () => {
    const next = !micMuted;
    setMicMuted(next);
    if (streamRef.current) {
      streamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !next;
      });
    }
  };

  const handleEndLive = async () => {
    if (mode === 'BROADCASTER') {
      endedExplicitlyRef.current = true;
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'live:stop', tableId: table.id }));
      }
      await api.stopCielOuvertLive(table.id).catch(() => {});
      onStatsUpdated?.();
    }
    onClose();
  };

  const handleSendLike = () => {
    spawnFloatingHeart();
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'live:like', tableId: table.id }));
    }
  };

  const handleFollow = () => {
    setFollowed(true);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'live:follow',
          tableId: table.id,
          userId: currentUser?.id,
          followerKey: currentUser?.id || viewerPeerIdRef.current,
        })
      );
    }
  };

  const handleSendComment = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = commentInput.trim();
    if (!clean || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(
      JSON.stringify({
        type: 'live:comment',
        tableId: table.id,
        userId: currentUser?.id,
        authorName: currentUser?.name || 'Client NAYOpro',
        text: clean,
      })
    );
    setCommentInput('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-0 pt-safe pb-safe sm:p-4">
      <div className="relative w-full h-full sm:max-w-md sm:h-[88vh] sm:rounded-3xl overflow-hidden bg-slate-950 text-white shadow-2xl border border-white/10 flex flex-col">
        {/* Flux vidéo plein écran style TikTok Live */}
        <div className="relative flex-1 bg-slate-900 overflow-hidden">
          {mode === 'BROADCASTER' ? (
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />
          ) : (
            <>
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                className={`w-full h-full object-cover ${hasWebRtcStream ? 'block' : 'hidden'}`}
              />
              {!hasWebRtcStream && remoteFrameUrl && (
                <img src={remoteFrameUrl} alt={table.sellerName} className="w-full h-full object-cover" />
              )}
              {!hasWebRtcStream && !remoteFrameUrl && (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center gap-3 bg-gradient-to-b from-slate-900 to-black">
                  <img
                    src={table.sellerPhotoUrl}
                    alt={table.sellerName}
                    className="w-24 h-24 rounded-full object-cover border-4 border-rose-500 animate-pulse"
                  />
                  <p className="font-bold text-base">{table.sellerName}</p>
                  <p className="text-xs text-slate-300 max-w-xs">
                    {wsUnavailable
                      ? 'Flux vidéo live temps réel indisponible sur cet hébergement (WebSocket non supporté en serverless).'
                      : table.isLiveNow
                        ? 'Connexion au flux caméra/audio en direct...'
                        : 'En attente de la caméra du vendeur...'}
                  </p>
                </div>
              )}
            </>
          )}

          {cameraError && mode === 'BROADCASTER' && (
            <div className="absolute inset-x-4 top-24 z-30 bg-red-600/95 text-white text-xs font-semibold p-3 rounded-2xl shadow-lg flex items-center gap-2">
              <VideoOff className="w-4 h-4 shrink-0" />
              <span>{cameraError}</span>
            </div>
          )}

          {!cameraError && mode === 'BROADCASTER' && wsUnavailable && (
            <div className="absolute inset-x-4 top-20 z-20 bg-amber-500/90 text-[#071A3E] text-[11px] font-bold px-3 py-2 rounded-xl shadow-md">
              Caméra locale active — la diffusion temps réel aux acheteurs requiert un serveur vidéo/WebSocket dédié (Vercel serverless bloque WebSocket).
            </div>
          )}

          {limitError && (
            <div className="absolute inset-0 z-40 bg-black/85 flex flex-col items-center justify-center p-6 text-center gap-4">
              <Video className="w-12 h-12 text-[#FFC107]" />
              <h3 className="text-lg font-extrabold">{limitError}</h3>
              {limitError.includes('Passe à 6h') && onUpgradeFormulaNeeded && (
                <button
                  type="button"
                  onClick={() => onUpgradeFormulaNeeded(table)}
                  className="px-5 py-3 rounded-2xl bg-[#FFC107] text-[#071A3E] font-extrabold text-sm"
                >
                  Changer de formule (6h, 10h ou 24h)
                </button>
              )}
              <button
                type="button"
                onClick={handleEndLive}
                className="px-4 py-2 rounded-xl bg-white/15 text-white text-xs font-bold"
              >
                Fermer
              </button>
            </div>
          )}

          {/* Barre supérieure TikTok-Live */}
          <div className="absolute top-3 inset-x-3 z-20 flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 bg-black/55 backdrop-blur-md rounded-full pl-1.5 pr-3 py-1 border border-white/15">
              <img
                src={table.sellerPhotoUrl}
                alt={table.sellerName}
                className="w-9 h-9 rounded-full object-cover border-2 border-rose-500"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-extrabold truncate max-w-[120px]">{table.sellerName}</span>
                  <span className="px-1.5 py-0.5 rounded bg-rose-600 text-[9px] font-black uppercase tracking-wider flex items-center gap-1">
                    <Radio className="w-2.5 h-2.5 animate-pulse" />
                    LIVE
                  </span>
                </div>
                <p className="text-[10px] text-slate-300 truncate">
                  {table.tableNumber} · {followersCount} abonnés
                </p>
              </div>
              {mode === 'VIEWER' && (
                <button
                  type="button"
                  onClick={handleFollow}
                  disabled={followed}
                  className={`ml-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold flex items-center gap-1 transition-colors ${
                    followed
                      ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/40'
                      : 'bg-rose-600 hover:bg-rose-500 text-white'
                  }`}
                >
                  <UserPlus className="w-3 h-3" />
                  <span>{followed ? 'Suivi' : 'Suivre'}</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md text-[11px] font-extrabold flex items-center gap-1 border border-white/15">
                <Eye className="w-3.5 h-3.5 text-cyan-300" />
                {viewerCount}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md text-[11px] font-extrabold flex items-center gap-1 border border-white/15">
                <Clock className="w-3.5 h-3.5 text-[#FFC107]" />
                {formatSecondsCountdown(remainingSeconds)}
              </span>
              <button
                type="button"
                onClick={handleEndLive}
                title={mode === 'BROADCASTER' ? 'Arrêter le live' : 'Quitter le live'}
                className="w-8 h-8 rounded-full bg-black/60 hover:bg-red-600 flex items-center justify-center border border-white/15"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Contrôles caméra/micro du vendeur */}
          {mode === 'BROADCASTER' && (
            <div className="absolute top-16 right-3 z-20 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setFacingMode((m) => (m === 'user' ? 'environment' : 'user'))}
                className="w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 flex items-center justify-center border border-white/20"
                title="Changer caméra"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleToggleMic}
                className={`w-10 h-10 rounded-full flex items-center justify-center border border-white/20 ${
                  micMuted ? 'bg-red-600' : 'bg-black/60 hover:bg-black/80'
                }`}
                title={micMuted ? 'Activer micro' : 'Couper micro'}
              >
                {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
            </div>
          )}

          {/* Bouton Cœur / J'aime à droite style TikTok */}
          <div className="absolute right-3 bottom-28 z-20 flex flex-col items-center gap-1.5">
            <div className="relative w-12 h-24 pointer-events-none">
              {floatingHearts.map((h) => (
                <Heart
                  key={h.id}
                  style={{ left: `${h.left}%` }}
                  className="absolute bottom-0 w-5 h-5 text-rose-500 fill-rose-500 animate-bounce"
                />
              ))}
            </div>
            <button
              type="button"
              onClick={handleSendLike}
              className="w-12 h-12 rounded-full bg-rose-600/90 hover:bg-rose-500 active:scale-110 transition-transform flex items-center justify-center shadow-lg border border-white/25"
            >
              <Heart className="w-6 h-6 text-white fill-white" />
            </button>
            <span className="text-xs font-extrabold drop-shadow">{likesCount}</span>
          </div>

          {/* Commentaires en temps réel + Produits épinglés en bas */}
          <div className="absolute inset-x-3 bottom-3 z-20 flex flex-col gap-2 pr-14">
            {/* Liste défilante des commentaires en direct */}
            <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
              {comments.length === 0 ? (
                <div className="inline-block bg-black/45 backdrop-blur-xs text-[11px] text-slate-200 px-3 py-1.5 rounded-xl">
                  Bienvenue sur le Live de {table.sellerName} ({table.tableNumber}) !
                </div>
              ) : (
                comments.slice(-12).map((c) => (
                  <div
                    key={c.id}
                    className="bg-black/50 backdrop-blur-xs px-2.5 py-1.5 rounded-xl text-xs leading-snug border border-white/10"
                  >
                    <span className="font-extrabold text-[#FFC107] mr-1.5">{c.authorName}:</span>
                    <span className="text-white">{c.text}</span>
                  </div>
                ))
              )}
            </div>

            {/* Produits rapides pendant le live */}
            {table.products.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {table.products.slice(0, 5).map((p) => {
                  const remaining =
                    p.stockQuantity === null ? null : Math.max(0, p.stockQuantity - (p.soldQuantity || 0));
                  const soldOut = remaining !== null && remaining <= 0;
                  return (
                    <div
                      key={p.id}
                      className="shrink-0 bg-black/70 backdrop-blur-md border border-white/15 rounded-xl p-2 flex items-center gap-2 max-w-[210px]"
                    >
                      {p.photoUrl ? (
                        <img src={p.photoUrl} alt={p.name} className="w-9 h-9 rounded-lg object-cover shrink-0" />
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                          <ShoppingBag className="w-4 h-4 text-[#FFC107]" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-bold truncate">{p.name}</p>
                        <p className="text-[10px] text-[#00C2A8] font-extrabold">
                          {p.priceCdf.toLocaleString('fr-FR')} FC
                        </p>
                      </div>
                      {mode === 'VIEWER' && onBuyProduct && (
                        <button
                          type="button"
                          disabled={soldOut}
                          onClick={() => onBuyProduct(table, p)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-extrabold shrink-0 ${
                            soldOut
                              ? 'bg-slate-700 text-slate-400 cursor-not-allowed'
                              : 'bg-[#FFC107] text-[#071A3E]'
                          }`}
                        >
                          {soldOut ? 'Épuisé' : 'Acheter'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Saisie commentaire en direct */}
            <form onSubmit={handleSendComment} className="flex items-center gap-2">
              <input
                type="text"
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
                disabled={wsUnavailable}
                placeholder={
                  wsConnected
                    ? 'Écrire un commentaire en direct...'
                    : wsUnavailable
                      ? 'Chat direct indisponible (WebSocket bloqué)'
                      : 'Connexion live...'
                }
                className="flex-1 bg-black/60 backdrop-blur-md border border-white/20 rounded-full px-3.5 py-2 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-[#00C2A8] disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={wsUnavailable}
                className="w-9 h-9 rounded-full bg-[#00C2A8] text-[#071A3E] flex items-center justify-center shrink-0 disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
