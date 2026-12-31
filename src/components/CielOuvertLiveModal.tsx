import React, { useEffect, useState, useRef } from 'react';
import {
  LiveKitRoom,
  useTracks,
  useRoomContext,
  useParticipants,
  VideoTrack,
} from '@livekit/components-react';
import { Track, RoomEvent } from 'livekit-client';
import '@livekit/components-styles/index.css';
import {
  AlertTriangle,
  Clock,
  Eye,
  Heart,
  Mic,
  MicOff,
  Radio,
  RefreshCw,
  Send,
  ShoppingBag,
  UserCheck,
  UserPlus,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { api } from '../lib/api.ts';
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

interface LiveRoomInnerProps extends CielOuvertLiveModalProps {
  isBroadcaster: boolean;
}

const LiveRoomInner: React.FC<LiveRoomInnerProps> = ({
  table,
  currentUser,
  onClose,
  onBuyProduct,
  onStatsUpdated,
  isBroadcaster,
}) => {
  const room = useRoomContext();
  const participants = useParticipants();
  const tracks = useTracks(
    [{ source: Track.Source.Camera, withPlaceholder: false }],
    { onlySubscribed: false }
  );

  const [micMuted, setMicMuted] = useState(!isBroadcaster);
  const [camMuted, setCamMuted] = useState(!isBroadcaster);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraErrorMsg, setCameraErrorMsg] = useState<string | null>(null);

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
  const heartSeqRef = useRef(0);

  // Co-host state
  const [cohostRequested, setCohostRequested] = useState(false);
  const [isCoHost, setIsCoHost] = useState(false);
  const [cohostRequests, setCohostRequests] = useState<Array<{ peerId: string; viewerName: string }>>([]);

  // Auto-enable camera and mic for broadcaster on mount with permission check
  useEffect(() => {
    if (!room || !isBroadcaster) return;
    let active = true;
    const initBroadcasterMedia = async () => {
      try {
        setCameraErrorMsg(null);
        await room.localParticipant.setMicrophoneEnabled(true);
        await room.localParticipant.setCameraEnabled(true, { facingMode });
      } catch (err) {
        if (!active) return;
        setCamMuted(true);
        setMicMuted(true);
        setCameraErrorMsg(
          'Permission caméra/micro refusée ou appareil indisponible. Veuillez autoriser l’accès dans les paramètres du navigateur.'
        );
      }
    };
    void initBroadcasterMedia();
    return () => {
      active = false;
    };
  }, [room, isBroadcaster, facingMode]);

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
      setRemainingSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!room) return;
    const handleData = (payload: Uint8Array) => {
      try {
        const str = new TextDecoder().decode(payload);
        const data = JSON.parse(str) as {
          type: string;
          comment?: CielOuvertLiveComment;
          peerId?: string;
          viewerName?: string;
          targetPeerId?: string;
        };
        if (data.type === 'comment' && data.comment) {
          setComments((prev) => [...prev.slice(-119), data.comment!]);
        } else if (data.type === 'like') {
          setLikesCount((c) => c + 1);
          spawnFloatingHeart();
        } else if (data.type === 'cohost-request' && isBroadcaster && data.peerId) {
          setCohostRequests((prev) => {
            if (prev.some((r) => r.peerId === data.peerId)) return prev;
            return [...prev, { peerId: data.peerId!, viewerName: data.viewerName || 'Spectateur' }];
          });
        } else if (data.type === 'cohost-accept' && data.targetPeerId === room.localParticipant.identity) {
          setIsCoHost(true);
          setMicMuted(false);
          setCamMuted(false);
          void room.localParticipant.setMicrophoneEnabled(true);
          void room.localParticipant.setCameraEnabled(true, { facingMode });
        } else if (data.type === 'cohost-reject' && data.targetPeerId === room.localParticipant.identity) {
          setCohostRequested(false);
        }
      } catch {
        // ignore
      }
    };
    room.on(RoomEvent.DataReceived, handleData);
    return () => {
      room.off(RoomEvent.DataReceived, handleData);
    };
  }, [room, isBroadcaster, facingMode]);

  const publishCustomData = (payload: unknown) => {
    if (!room) return;
    try {
      const data = new TextEncoder().encode(JSON.stringify(payload));
      void room.localParticipant.publishData(data, { reliable: true });
    } catch {
      // ignore
    }
  };

  const handleToggleMic = async () => {
    const next = !micMuted;
    setMicMuted(next);
    if (room) {
      await room.localParticipant.setMicrophoneEnabled(!next);
    }
  };

  const handleToggleCam = async () => {
    const next = !camMuted;
    setCamMuted(next);
    if (room) {
      try {
        setCameraErrorMsg(null);
        await room.localParticipant.setCameraEnabled(!next, { facingMode });
      } catch {
        setCamMuted(true);
        setCameraErrorMsg(
          'Impossible d’activer la caméra. Vérifiez les permissions de votre navigateur.'
        );
      }
    }
  };

  const handleFlipCamera = async () => {
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextFacing);
    if (room && !camMuted) {
      try {
        setCameraErrorMsg(null);
        await room.localParticipant.setCameraEnabled(false);
        await room.localParticipant.setCameraEnabled(true, { facingMode: nextFacing });
      } catch {
        setCameraErrorMsg('Impossible de basculer la caméra.');
      }
    }
  };

  const handleSendLike = () => {
    spawnFloatingHeart();
    setLikesCount((c) => c + 1);
    publishCustomData({ type: 'like' });
  };

  const handleFollow = () => {
    setFollowed(true);
    setFollowersCount((c) => c + 1);
  };

  const handleRequestCohost = () => {
    if (cohostRequested || isCoHost) return;
    setCohostRequested(true);
    publishCustomData({
      type: 'cohost-request',
      peerId: room?.localParticipant.identity,
      viewerName: currentUser?.name || 'Client NAYOpro',
    });
  };

  const handleAcceptCohost = (peerId: string) => {
    setCohostRequests((prev) => prev.filter((r) => r.peerId !== peerId));
    publishCustomData({ type: 'cohost-accept', targetPeerId: peerId });
  };

  const handleRejectCohost = (peerId: string) => {
    setCohostRequests((prev) => prev.filter((r) => r.peerId !== peerId));
    publishCustomData({ type: 'cohost-reject', targetPeerId: peerId });
  };

  const handleSendComment = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = commentInput.trim();
    if (!clean) return;
    const comment: CielOuvertLiveComment = {
      id: `cm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId: currentUser?.id,
      authorName: currentUser?.name || 'Client NAYOpro',
      text: clean,
      createdAt: new Date().toISOString(),
    };
    setComments((prev) => [...prev.slice(-119), comment]);
    publishCustomData({ type: 'comment', comment });
    setCommentInput('');
  };

  const handleEndLive = async () => {
    if (isBroadcaster) {
      await api.stopCielOuvertLive(table.id).catch(() => {});
      onStatsUpdated?.();
    }
    room.disconnect();
    onClose();
  };

  const primaryTrack = tracks.find(
    (t) => t && t?.publication && t.publication.source === Track.Source.Camera && !t.publication.isMuted
  );
  const otherTracks = tracks.filter((t) => t && t !== primaryTrack && t?.publication && !t.publication.isMuted);

  const viewerCount = Math.max(1, participants.length);

  return (
    <div className="relative w-full h-full bg-slate-950 text-white flex flex-col overflow-hidden flex-1">
      <div className="relative flex-1 bg-slate-900 overflow-hidden flex items-center justify-center">
        {primaryTrack ? (
          <VideoTrack trackRef={primaryTrack as any} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center gap-3 bg-gradient-to-b from-slate-900 to-black">
            <img
              src={table.sellerPhotoUrl}
              alt={table.sellerName}
              className="w-24 h-24 rounded-full object-cover border-4 border-rose-500 animate-pulse"
            />
            <p className="font-bold text-base">{table.sellerName}</p>
            <p className="text-xs text-slate-300">
              {isBroadcaster || isCoHost
                ? camMuted
                  ? 'Votre caméra est actuellement coupée (vous pouvez la réactiver).'
                  : 'Connexion de la caméra en cours...'
                : 'En attente de la vidéo du vendeur...'}
            </p>
          </div>
        )}

        {/* Message d'erreur permission caméra */}
        {cameraErrorMsg && (
          <div className="absolute top-20 inset-x-4 z-40 bg-red-600/90 backdrop-blur-md text-white px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center justify-between gap-2 shadow-lg border border-red-400">
            <span className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {cameraErrorMsg}
            </span>
            <button type="button" onClick={() => setCameraErrorMsg(null)}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Small PiP tiles for co-hosts / other participants */}
        {otherTracks.length > 0 && (
          <div className="absolute top-20 right-3 z-30 flex flex-col gap-2">
            {otherTracks.map((tr, idx) => (
              <div key={idx} className="w-28 h-36 rounded-2xl overflow-hidden border-2 border-white/30 shadow-lg bg-black">
                <VideoTrack trackRef={tr as any} className="w-full h-full object-cover" />
              </div>
            ))}
          </div>
        )}

        {/* Barre supérieure */}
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
            {!isBroadcaster && !isCoHost && (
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
              title={isBroadcaster ? 'Arrêter le live' : 'Quitter le live'}
              className="w-8 h-8 rounded-full bg-black/60 hover:bg-red-600 flex items-center justify-center border border-white/15"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Contrôles Vendeur / Co-host (Caméra, Bascule Avant/Arrière, Micro) */}
        {(isBroadcaster || isCoHost) && (
          <div className="absolute top-16 right-3 z-20 flex flex-col gap-2">
            <button
              type="button"
              onClick={handleToggleCam}
              className={`w-10 h-10 rounded-full flex items-center justify-center border border-white/20 ${
                camMuted ? 'bg-red-600' : 'bg-black/60 hover:bg-black/80'
              }`}
              title={camMuted ? 'Activer caméra' : 'Couper caméra'}
            >
              {camMuted ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleFlipCamera}
              className="w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 flex items-center justify-center border border-white/20 text-[#FFC107]"
              title="Basculer caméra avant / arrière"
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

        {/* Bouton spectateur « Demander à participer » */}
        {!isBroadcaster && !isCoHost && (
          <div className="absolute top-16 right-3 z-20">
            <button
              type="button"
              onClick={handleRequestCohost}
              disabled={cohostRequested}
              className={`px-3.5 py-2 rounded-2xl text-xs font-black shadow-lg flex items-center gap-1.5 border border-white/25 ${
                cohostRequested
                  ? 'bg-amber-500/80 text-white cursor-wait'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white'
              }`}
            >
              <UserPlus className="w-4 h-4" />
              <span>{cohostRequested ? 'Demande envoyée...' : 'Demander à participer'}</span>
            </button>
          </div>
        )}

        {/* Panneau des demandes co-host pour le vendeur */}
        {isBroadcaster && cohostRequests.length > 0 && (
          <div className="absolute top-16 left-3 right-28 z-30 bg-black/85 backdrop-blur-md border border-[#FFC107] rounded-2xl p-3 space-y-2 shadow-xl">
            <p className="text-xs font-black text-[#FFC107] flex items-center gap-1.5">
              <UserCheck className="w-4 h-4" />
              Demandes de co-diffusion ({cohostRequests.length})
            </p>
            <div className="space-y-1.5 max-h-32 overflow-y-auto">
              {cohostRequests.map((req) => (
                <div key={req.peerId} className="flex items-center justify-between gap-2 bg-white/10 p-2 rounded-xl text-xs">
                  <span className="font-bold truncate">{req.viewerName} souhaite diffuser</span>
                  <div className="flex gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleAcceptCohost(req.peerId)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold"
                    >
                      Accepter
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRejectCohost(req.peerId)}
                      className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-bold"
                    >
                      Refuser
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Bouton Cœur */}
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

        {/* Chat & Produits */}
        <div className="absolute inset-x-3 bottom-3 z-20 flex flex-col gap-2 pr-14">
          <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
            {comments.length === 0 ? (
              <div className="inline-block bg-black/45 backdrop-blur-xs text-[11px] text-slate-200 px-3 py-1.5 rounded-xl">
                Bienvenue sur le Live LiveKit de {table.sellerName} ({table.tableNumber}) !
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
                    {!isBroadcaster && onBuyProduct && (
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

          <form onSubmit={handleSendComment} className="flex items-center gap-2">
            <input
              type="text"
              value={commentInput}
              onChange={(e) => setCommentInput(e.target.value)}
              placeholder="Écrire un commentaire LiveKit..."
              className="flex-1 bg-black/60 backdrop-blur-md border border-white/20 rounded-full px-3.5 py-2 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-[#00C2A8]"
            />
            <button
              type="submit"
              className="w-9 h-9 rounded-full bg-[#00C2A8] text-[#071A3E] flex items-center justify-center shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export const CielOuvertLiveModal: React.FC<CielOuvertLiveModalProps> = ({
  mode,
  table,
  currentUser,
  onClose,
  onBuyProduct,
  onUpgradeFormulaNeeded,
  onStatsUpdated,
}) => {
  const [tokenData, setTokenData] = useState<{ url: string; token: string; isBroadcaster: boolean } | null>(null);
  const [loadingToken, setLoadingToken] = useState(true);
  const [tokenError, setTokenError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const fetchToken = async () => {
      setLoadingToken(true);
      setTokenError(null);
      try {
        const res = await api.getLiveKitToken(table.id);
        if (!active) return;
        setTokenData(res);
      } catch (err) {
        if (!active) return;
        setTokenError(
          err instanceof Error
            ? err.message
            : 'Impossible d’obtenir le jeton LiveKit. Vérifiez la configuration du serveur (LIVEKIT_URL).'
        );
      } finally {
        if (active) setLoadingToken(false);
      }
    };
    void fetchToken();
    return () => {
      active = false;
    };
  }, [table.id]);

  return (
    <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-0 pt-safe pb-safe sm:p-4">
      <div className="relative w-full h-full sm:max-w-md sm:h-[88vh] sm:rounded-3xl overflow-hidden bg-slate-950 text-white shadow-2xl border border-white/10 flex flex-col">
        {loadingToken && (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-3">
            <div className="w-10 h-10 border-4 border-[#00C2A8] border-t-transparent rounded-full animate-spin" />
            <p className="text-xs text-slate-300">Connexion au serveur LiveKit Cloud...</p>
          </div>
        )}

        {tokenError && (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-4">
            <VideoOff className="w-12 h-12 text-rose-500" />
            <h3 className="text-base font-bold">Erreur de connexion LiveKit</h3>
            <p className="text-xs text-slate-300 max-w-xs">{tokenError}</p>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl bg-white/15 text-white text-xs font-bold hover:bg-white/25"
            >
              Fermer
            </button>
          </div>
        )}

        {tokenData && (
          <LiveKitRoom
            serverUrl={tokenData.url}
            token={tokenData.token}
            connect={true}
            audio={tokenData.isBroadcaster}
            video={tokenData.isBroadcaster}
            className="w-full h-full flex flex-col flex-1"
            options={{
              publishDefaults: {
                videoSimulcastLayers: [],
                videoEncoding: {
                  maxBitrate: 650_000,
                  maxFramerate: 24,
                },
              },
            }}
          >
            <LiveRoomInner
              mode={mode}
              table={table}
              currentUser={currentUser}
              onClose={onClose}
              onBuyProduct={onBuyProduct}
              onUpgradeFormulaNeeded={onUpgradeFormulaNeeded}
              onStatsUpdated={onStatsUpdated}
              isBroadcaster={tokenData.isBroadcaster}
            />
          </LiveKitRoom>
        )}
      </div>
    </div>
  );
};
