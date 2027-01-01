import crypto from 'node:crypto';
import type http from 'node:http';
import type { Express } from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { BRAND_INFO } from '../src/data/kinshasaData.ts';
import { normalizeKinshasaPhone } from '../src/lib/geo.ts';
import {
  acquirePaymentRefLock,
  findPaymentRefAcrossCollections,
  normalizePaymentRefKey,
  releasePaymentRefLock,
} from '../shared/paymentValidation.ts';
import {
  DEFAULT_CIEL_OUVERT_PRICES_USD,
  addAdminLog,
  computeCielOuvertMarketWindow,
  convertCurrencyAmountToUsd,
  encryptSecretCode,
  expireOutdatedSubscriptions,
  generateNextMatricule,
  getCielOuvertDailyWindowMinutes,
  getCielOuvertFormulasList,
  getDb,
  getDefaultCielOuvertLimits,
  getDefaultCielOuvertSchedule,
  getEffectiveCielOuvertFormulaDef,
  hashPassword,
  recordAccountActivationLog,
  recordTraceability,
  sanitizePublicCielOuvertTable,
  sanitizePublicProvider,
  sanitizeUser,
  sanitizeUserForAdmin,
  saveDatabase,
} from './store.ts';
import type {
  CielOuvertFormulaId,
  CielOuvertLiveComment,
  CielOuvertLiveSessionSummary,
  CielOuvertOrderRecord,
  CielOuvertProduct,
  CielOuvertScheduleConfig,
  CielOuvertTableRecord,
  ExpertProfile,
  InvoiceRecord,
} from '../src/types.ts';
import {
  extractFirebaseIdTokenFromRequest,
  hydrateCielOuvertOrderByCodeFromFirestore,
  hydrateCielOuvertOrderByIdFromFirestore,
  hydrateCielOuvertTableByIdFromFirestore,
  resolveAuthoritativeCielOuvertSchedule,
  syncCielOuvertOrdersFromFirestore,
  syncCielOuvertTablesFromFirestore,
  writeCielOuvertOrderToFirestore,
  writeCielOuvertScheduleToFirestore,
  writeCielOuvertTableToFirestore,
  writeCielOuvertTablesBatchToFirestore,
} from './cielOuvertFirestore.ts';
import {
  appendR32AuditJournalEntry,
  extractR32ActorFromRequest,
} from './r32SettingsFirestore.ts';
import {
  type AuthenticatedRequest,
  MEMBER_MAX_SESSION_AGE_MS,
  checkPublicActionRateLimit,
  clearCodeLoginFailuresForUser,
  getClientIp,
  getUserSessionVersion,
  hydrateAuthenticatedMemberFromFirestore,
  isSafeAttachmentDataUrl,
  isSafeRemoteMediaUrl,
  optionalAuth,
  recordPlanetaryAttack,
  requireAuth,
  requireRole,
  sanitizeText,
  signSessionToken,
  verifySessionToken,
} from './serverContext.ts';

export function registerCielOuvertRoutes(app: Express, httpServer?: http.Server): void {
  // =========================================================================
  // CIEL OUVERT 2026 : MARCHÉ PROGRAMMABLE, 4 FORMULES, STOCK AUTO, CODE+FACTURE, VRAI LIVE WEBSOCKET/WEBRTC
  // =========================================================================
  const CIEL_OUVERT_CLOSED_MESSAGE = 'Marché Ciel Ouvert temporairement fermé.';

  function isCielOuvertAutoPayVerifyEnabled(): boolean {
    return process.env.CIEL_OUVERT_AUTO_PAY_VERIFY_ENABLED === 'true';
  }

  function isBossCaller(req: AuthenticatedRequest): boolean {
    return Boolean(
      req.authUser &&
      req.authUser.role === 'ADMIN' &&
      req.authUser.isBoss &&
      !req.authUser.isClientPreview
    );
  }

  function isCielOuvertDisabled(schedule?: ReturnType<typeof getDefaultCielOuvertSchedule> | null): boolean {
    if (!schedule) return true;
    return !schedule.enabled || schedule.mode === 'FERME';
  }

  async function blockIfCielOuvertClosed(
    req: AuthenticatedRequest,
    res: import('express').Response,
    db: ReturnType<typeof getDb>
  ): Promise<boolean> {
    const { schedule } = await resolveAuthoritativeCielOuvertSchedule(db);
    if (!isBossCaller(req) && isCielOuvertDisabled(schedule)) {
      res.status(403).json({
        closed: true,
        code: 'CIEL_OUVERT_CLOSED',
        error: CIEL_OUVERT_CLOSED_MESSAGE,
      });
      return true;
    }
    return false;
  }

  function reconcileTableLiveTime(
    table: CielOuvertTableRecord,
    schedule: CielOuvertScheduleConfig | undefined,
    isAdminActor = false
  ): { changed: boolean; limitReached: boolean; marketClosedReason?: string } {
    if (!table.isLiveNow || !table.liveStartedAt) {
      return {
        changed: false,
        limitReached: (table.maxLiveMinutes || 0) > 0 && (table.usedLiveMinutes || 0) >= table.maxLiveMinutes,
      };
    }
    const startedMs = Date.parse(table.liveStartedAt);
    const elapsedMin = Number.isFinite(startedMs) ? Math.max(0, (Date.now() - startedMs) / 60000) : 0;
    const totalMin = (table.usedLiveMinutes || 0) + elapsedMin;
    const marketWindow = computeCielOuvertMarketWindow(schedule || getDefaultCielOuvertSchedule());
    if (totalMin >= table.maxLiveMinutes || (!isAdminActor && !marketWindow.isOpen)) {
      table.usedLiveMinutes = Math.min(table.maxLiveMinutes, Math.round(totalMin * 100) / 100);
      table.isLiveNow = false;
      table.liveStartedAt = null;
      return {
        changed: true,
        limitReached: totalMin >= table.maxLiveMinutes,
        marketClosedReason: !isAdminActor && !marketWindow.isOpen ? marketWindow.reason : undefined,
      };
    }
    return { changed: false, limitReached: false };
  }

  interface LiveRoomRuntime {
    tableId: string;
    tableNumber: string;
    sellerName: string;
    sellerPhotoUrl: string;
    formulaId: CielOuvertFormulaId;
    title: string;
    isLive: boolean;
    startedAt: string;
    startedAtMs: number;
    maxLiveMinutes: number;
    broadcaster: WebSocket | null;
    viewers: Map<string, { ws: WebSocket; viewerName: string }>;
    comments: CielOuvertLiveComment[];
    latestFrame?: string;
  }

  const liveRooms = new Map<string, LiveRoomRuntime>();
  const lobbySubscribers = new Set<WebSocket>();

  function getOrCreateLiveRoom(table: CielOuvertTableRecord): LiveRoomRuntime {
    let room = liveRooms.get(table.id);
    if (!room) {
      room = {
        tableId: table.id,
        tableNumber: table.tableNumber,
        sellerName: table.sellerName,
        sellerPhotoUrl: table.sellerPhotoUrl,
        formulaId: table.formulaId,
        title: table.liveTitle || `Live ${table.tableNumber} — ${table.sellerName}`,
        isLive: Boolean(table.isLiveNow),
        startedAt: table.liveStartedAt || new Date().toISOString(),
        startedAtMs: table.liveStartedAt ? Date.parse(table.liveStartedAt) || Date.now() : Date.now(),
        maxLiveMinutes: table.maxLiveMinutes,
        broadcaster: null,
        viewers: new Map(),
        comments: [],
      };
      liveRooms.set(table.id, room);
    }
    return room;
  }

  function computeRoomSummary(table: CielOuvertTableRecord, room?: LiveRoomRuntime): CielOuvertLiveSessionSummary {
    const activeRoom = room || liveRooms.get(table.id);
    const isLive = Boolean(table.isLiveNow || activeRoom?.isLive);
    const startedAt = table.liveStartedAt || activeRoom?.startedAt || new Date().toISOString();
    const elapsedMin = isLive && startedAt ? Math.max(0, (Date.now() - Date.parse(startedAt)) / 60000) : 0;
    const totalUsedMin = (table.usedLiveMinutes || 0) + elapsedMin;
    const remainingSec = Math.max(0, Math.round((table.maxLiveMinutes - totalUsedMin) * 60));
    return {
      tableId: table.id,
      tableNumber: table.tableNumber,
      sellerName: table.sellerName,
      sellerPhotoUrl: table.sellerPhotoUrl,
      formulaId: table.formulaId,
      title: activeRoom?.title || table.liveTitle || `Live ${table.tableNumber}`,
      isLive,
      viewerCount: activeRoom ? activeRoom.viewers.size : 0,
      likesCount: table.likesCount || 0,
      followersCount: table.followersCount || 0,
      startedAt,
      maxLiveMinutes: table.maxLiveMinutes,
      remainingSeconds: remainingSec,
    };
  }

  function wsSendJson(ws: WebSocket | null | undefined, payload: unknown): void {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // ignore closed socket send error
    }
  }

  function broadcastToLiveRoom(room: LiveRoomRuntime, payload: unknown, excludeWs?: WebSocket): void {
    if (room.broadcaster && room.broadcaster !== excludeWs) {
      wsSendJson(room.broadcaster, payload);
    }
    for (const v of room.viewers.values()) {
      if (v.ws !== excludeWs) {
        wsSendJson(v.ws, payload);
      }
    }
  }

  function broadcastLiveLobbyUpdate(): void {
    const db = getDb();
    const sessions = (db.cielOuvertTables || [])
      .filter((t) => t.status === 'ACTIF' && (t.isLiveNow || liveRooms.get(t.id)?.isLive))
      .map((t) => computeRoomSummary(t));
    for (const client of lobbySubscribers) {
      wsSendJson(client, { type: 'live:lobby', liveSessions: sessions });
    }
  }

  function isAiGeneratedPhotoHeuristic(urlOrName: string): boolean {
    const lower = (urlOrName || '').toLowerCase();
    return /(midjourney|dall[-_ ]?e|stable[-_ ]?diffusion|chatgpt|openai|gemini[-_ ]?imagen|ai[-_ ]?generated|generated[-_ ]?image|comfyui|invokeai|leonardo\.ai)/i.test(
      lower
    );
  }

  function generateUniquePickupCode(orders: CielOuvertOrderRecord[]): string {
    const existing = new Set(orders.map((o) => o.pickupCode));
    for (let i = 0; i < 20; i += 1) {
      const candidate = `NYP-${String(crypto.randomInt(100000, 999999))}`;
      if (!existing.has(candidate)) return candidate;
    }
    return `NYP-${Date.now().toString().slice(-6)}`;
  }

  if (httpServer) {
    const wss = new WebSocketServer({ server: httpServer, path: '/ws/live' });
    wss.on('connection', (ws) => {
      let joinedRoomId: string | null = null;
      let joinedPeerId: string | null = null;
      let isBroadcaster = false;

      ws.on('message', async (raw) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(raw || '{}')) as Record<string, unknown>;
        } catch {
          return;
        }
        const type = typeof msg.type === 'string' ? msg.type : '';
        const tableId = typeof msg.tableId === 'string' ? msg.tableId : '';
        const db = getDb();
        const { schedule: authSchedule } = await resolveAuthoritativeCielOuvertSchedule(db);

        if (type === 'live:subscribe-lobby') {
          lobbySubscribers.add(ws);
          const disabled = isCielOuvertDisabled(authSchedule);
          if (!disabled) {
            await syncCielOuvertTablesFromFirestore(db);
          }
          const sessions = disabled
            ? []
            : (db.cielOuvertTables || [])
                .filter((t) => t.status === 'ACTIF' && (t.isLiveNow || liveRooms.get(t.id)?.isLive))
                .map((t) => computeRoomSummary(t));
          wsSendJson(ws, { type: 'live:lobby', liveSessions: sessions, closed: disabled });
          return;
        }

        if (isCielOuvertDisabled(authSchedule) && type !== 'live:stop' && type !== 'live:start') {
          wsSendJson(ws, {
            type: 'live:error',
            code: 'CIEL_OUVERT_CLOSED',
            error: CIEL_OUVERT_CLOSED_MESSAGE,
          });
          return;
        }

        const table = await hydrateCielOuvertTableByIdFromFirestore(tableId, db);
        if (!table) {
          wsSendJson(ws, { type: 'live:error', error: 'Table introuvable.' });
          return;
        }
        const room = getOrCreateLiveRoom(table);

        if (type === 'live:start') {
          const token = typeof msg.token === 'string' ? msg.token : '';
          const payload = token ? verifySessionToken(token) : null;
          if (!payload) {
            wsSendJson(ws, { type: 'live:error', error: 'Authentification requise pour démarrer le live.' });
            return;
          }
          if (payload.role !== 'ADMIN') {
            const now = Date.now();
            const originIat =
              typeof payload.originIat === 'number' && Number.isFinite(payload.originIat)
                ? payload.originIat
                : payload.iat || now;
            if (now - originIat > MEMBER_MAX_SESSION_AGE_MS) {
              wsSendJson(ws, { type: 'live:error', error: 'Session expirée. Veuillez vous reconnecter.' });
              return;
            }
          }
          let actor = db.users.find((u) => u.id === payload.sub && !u.suspended);
          if (!actor && payload.role !== 'ADMIN') {
            const hydrated = await hydrateAuthenticatedMemberFromFirestore(payload.sub, db);
            if (hydrated.status === 'FOUND') {
              actor = hydrated.user;
            } else if (hydrated.status === 'UNAVAILABLE') {
              wsSendJson(ws, { type: 'live:error', error: 'Vérification de session momentanément indisponible. Réessayez.' });
              return;
            }
          }
          if (!actor || (payload.v ?? 1) !== getUserSessionVersion(actor) || (actor.id !== table.userId && actor.role !== 'ADMIN')) {
            wsSendJson(ws, { type: 'live:error', error: 'Accès refusé à cette table.' });
            return;
          }
          const marketWindow = computeCielOuvertMarketWindow(authSchedule);
          if ((isCielOuvertDisabled(authSchedule) || !marketWindow.isOpen) && actor.role !== 'ADMIN') {
            wsSendJson(ws, {
              type: 'live:error',
              code: 'CIEL_OUVERT_CLOSED',
              error: isCielOuvertDisabled(authSchedule) ? CIEL_OUVERT_CLOSED_MESSAGE : marketWindow.reason,
            });
            return;
          }
          if (table.status !== 'ACTIF' && actor.role !== 'ADMIN') {
            wsSendJson(ws, {
              type: 'live:error',
              error: 'Cette table n’est pas encore activée.',
            });
            return;
          }
          if ((table.maxLiveMinutes || 0) <= 0) {
            wsSendJson(ws, { type: 'live:error', code: 'LIVE_NOT_ALLOWED', error: 'Le Live n’est pas inclus dans cette formule.' });
            return;
          }
          const reconciled = reconcileTableLiveTime(table, authSchedule, actor.role === 'ADMIN');
          if (reconciled.changed) {
            saveDatabase();
            void writeCielOuvertTableToFirestore(table);
          }
          if ((table.usedLiveMinutes || 0) >= table.maxLiveMinutes || reconciled.limitReached) {
            wsSendJson(ws, { type: 'live:error', code: 'UPGRADE_REQUIRED', error: 'Passe à 6h, 10h ou 24h' });
            return;
          }
          const title = sanitizeText(msg.title, 120) || table.liveTitle || `Live ${table.tableNumber} — ${table.sellerName}`;
          if (table.isLiveNow && table.liveStartedAt && room.broadcaster !== ws) {
            const elapsed = Math.max(0, (Date.now() - Date.parse(table.liveStartedAt)) / 60000);
            table.usedLiveMinutes = Math.min(
              table.maxLiveMinutes,
              Math.round(((table.usedLiveMinutes || 0) + elapsed) * 100) / 100
            );
            table.liveStartedAt = new Date().toISOString();
          } else {
            table.liveStartedAt = table.liveStartedAt || new Date().toISOString();
          }
          table.isLiveNow = true;
          table.liveTitle = title;
          room.isLive = true;
          room.title = title;
          room.startedAt = table.liveStartedAt;
          room.startedAtMs = Date.parse(table.liveStartedAt) || Date.now();
          room.broadcaster = ws;
          joinedRoomId = table.id;
          isBroadcaster = true;
          saveDatabase();
          void writeCielOuvertTableToFirestore(table);
          const summary = computeRoomSummary(table, room);
          wsSendJson(ws, { type: 'live:state', summary, comments: room.comments });
          broadcastToLiveRoom(room, { type: 'live:state', summary, comments: room.comments });
          broadcastLiveLobbyUpdate();
          return;
        }

        if (type === 'live:join') {
          const peerId = sanitizeText(msg.peerId, 80) || `viewer-${crypto.randomBytes(4).toString('hex')}`;
          const viewerName = sanitizeText(msg.viewerName, 80) || 'Client NAYOpro';
          joinedRoomId = table.id;
          joinedPeerId = peerId;
          isBroadcaster = false;
          room.viewers.set(peerId, { ws, viewerName });
          const summary = computeRoomSummary(table, room);
          wsSendJson(ws, {
            type: 'live:joined',
            peerId,
            summary,
            comments: room.comments,
            latestFrame: room.latestFrame || null,
          });
          if (room.broadcaster) {
            wsSendJson(room.broadcaster, {
              type: 'live:viewer-joined',
              tableId: table.id,
              peerId,
              viewerName,
              viewerCount: room.viewers.size,
            });
          }
          broadcastToLiveRoom(room, {
            type: 'live:stats',
            tableId: table.id,
            viewerCount: room.viewers.size,
            likesCount: table.likesCount,
            followersCount: table.followersCount,
            remainingSeconds: summary.remainingSeconds,
          });
          broadcastLiveLobbyUpdate();
          return;
        }

        if (type === 'live:rtc-offer' || type === 'live:rtc-answer' || type === 'live:rtc-ice') {
          const targetPeerId = typeof msg.targetPeerId === 'string' ? msg.targetPeerId : '';
          if (targetPeerId === 'broadcaster') {
            wsSendJson(room.broadcaster, {
              type,
              tableId: table.id,
              fromPeerId: typeof msg.fromPeerId === 'string' ? msg.fromPeerId : joinedPeerId,
              payload: msg.payload,
            });
          } else if (targetPeerId) {
            const targetViewer = room.viewers.get(targetPeerId);
            if (targetViewer) {
              wsSendJson(targetViewer.ws, {
                type,
                tableId: table.id,
                fromPeerId: 'broadcaster',
                payload: msg.payload,
              });
            }
          }
          return;
        }

        if (type === 'live:frame') {
          if (ws !== room.broadcaster) return;
          const frame = typeof msg.frameDataUrl === 'string' ? msg.frameDataUrl : '';
          if (!frame.startsWith('data:image/') || frame.length > 450000) return;
          room.latestFrame = frame;
          for (const v of room.viewers.values()) {
            wsSendJson(v.ws, { type: 'live:frame', tableId: table.id, frameDataUrl: frame });
          }
          return;
        }

        if (type === 'live:comment') {
          const text = sanitizeText(msg.text, 240);
          if (!text) return;
          const authorName = sanitizeText(msg.authorName, 80) || 'Client NAYOpro';
          const comment: CielOuvertLiveComment = {
            id: `cm-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
            userId: typeof msg.userId === 'string' ? sanitizeText(msg.userId, 80) : undefined,
            authorName,
            text,
            createdAt: new Date().toISOString(),
          };
          room.comments.push(comment);
          if (room.comments.length > 120) {
            room.comments = room.comments.slice(-120);
          }
          broadcastToLiveRoom(room, { type: 'live:comment', tableId: table.id, comment });
          return;
        }

        if (type === 'live:like') {
          table.likesCount = (table.likesCount || 0) + 1;
          saveDatabase();
          void writeCielOuvertTableToFirestore(table);
          const summary = computeRoomSummary(table, room);
          broadcastToLiveRoom(room, {
            type: 'live:stats',
            tableId: table.id,
            viewerCount: room.viewers.size,
            likesCount: table.likesCount,
            followersCount: table.followersCount,
            remainingSeconds: summary.remainingSeconds,
          });
          broadcastLiveLobbyUpdate();
          return;
        }

        if (type === 'live:follow') {
          const followerKey = sanitizeText(msg.followerKey || msg.userId || joinedPeerId || '', 80) || `anon-${Date.now()}`;
          if (!Array.isArray(table.followerUserIds)) table.followerUserIds = [];
          if (!table.followerUserIds.includes(followerKey)) {
            table.followerUserIds.push(followerKey);
            table.followersCount = Math.max(table.followersCount || 0, table.followerUserIds.length);
            saveDatabase();
            void writeCielOuvertTableToFirestore(table);
          }
          const summary = computeRoomSummary(table, room);
          broadcastToLiveRoom(room, {
            type: 'live:stats',
            tableId: table.id,
            viewerCount: room.viewers.size,
            likesCount: table.likesCount,
            followersCount: table.followersCount,
            remainingSeconds: summary.remainingSeconds,
            followed: true,
          });
          broadcastLiveLobbyUpdate();
          return;
        }

        if (type === 'live:stop') {
          if (ws !== room.broadcaster && joinedRoomId !== table.id) return;
          if (table.liveStartedAt) {
            const elapsed = Math.max(0, (Date.now() - Date.parse(table.liveStartedAt)) / 60000);
            table.usedLiveMinutes = Math.min(
              table.maxLiveMinutes || Number.MAX_SAFE_INTEGER,
              Math.round(((table.usedLiveMinutes || 0) + elapsed) * 100) / 100
            );
          }
          table.isLiveNow = false;
          table.liveStartedAt = null;
          room.isLive = false;
          room.latestFrame = undefined;
          saveDatabase();
          void writeCielOuvertTableToFirestore(table);
          broadcastToLiveRoom(room, { type: 'live:stopped', tableId: table.id });
          broadcastLiveLobbyUpdate();
        }
      });

      ws.on('close', () => {
        lobbySubscribers.delete(ws);
        if (joinedRoomId) {
          const room = liveRooms.get(joinedRoomId);
          if (room) {
            if (isBroadcaster && room.broadcaster === ws) {
              room.broadcaster = null;
            } else if (joinedPeerId) {
              room.viewers.delete(joinedPeerId);
              const db = getDb();
              const tbl = (db.cielOuvertTables || []).find((t) => t.id === joinedRoomId);
              if (tbl) {
                const summary = computeRoomSummary(tbl, room);
                broadcastToLiveRoom(room, {
                  type: 'live:stats',
                  tableId: joinedRoomId,
                  viewerCount: room.viewers.size,
                  likesCount: tbl.likesCount,
                  followersCount: tbl.followersCount,
                  remainingSeconds: summary.remainingSeconds,
                });
              }
            }
          }
        }
      });
    });

    const liveLimitTimer = setInterval(() => {
      const db = getDb();
      const marketWindow = computeCielOuvertMarketWindow(db.cielOuvertSchedule);
      const stoppedTables: CielOuvertTableRecord[] = [];
      for (const table of db.cielOuvertTables || []) {
        if (!table.isLiveNow || !table.liveStartedAt) continue;
        const elapsedMin = Math.max(0, (Date.now() - Date.parse(table.liveStartedAt)) / 60000);
        const totalMin = (table.usedLiveMinutes || 0) + elapsedMin;
        if (totalMin >= table.maxLiveMinutes || !marketWindow.isOpen) {
          table.usedLiveMinutes = Math.min(table.maxLiveMinutes, Math.round(totalMin * 100) / 100);
          table.isLiveNow = false;
          table.liveStartedAt = null;
          stoppedTables.push(table);
          const room = liveRooms.get(table.id);
          if (room) {
            room.isLive = false;
            room.latestFrame = undefined;
            broadcastToLiveRoom(room, {
              type: 'live:limit-reached',
              tableId: table.id,
              error: totalMin >= table.maxLiveMinutes ? 'Passe à 6h, 10h ou 24h' : marketWindow.reason,
            });
          }
        }
      }
      if (stoppedTables.length > 0) {
        saveDatabase();
        void writeCielOuvertTablesBatchToFirestore(stoppedTables);
        broadcastLiveLobbyUpdate();
      }
    }, 10000);
    liveLimitTimer.unref?.();
  }

  app.get('/api/ciel-ouvert/access', optionalAuth, async (req: AuthenticatedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const db = getDb();
    const { schedule, source } = await resolveAuthoritativeCielOuvertSchedule(db);
    const closed = isCielOuvertDisabled(schedule);
    if (!isBossCaller(req) && closed) {
      res.status(403).json({
        closed: true,
        open: false,
        code: 'CIEL_OUVERT_CLOSED',
        error: CIEL_OUVERT_CLOSED_MESSAGE,
        source,
      });
      return;
    }
    const marketWindow = computeCielOuvertMarketWindow(schedule);
    res.json({
      closed,
      open: !closed,
      enabled: Boolean(schedule.enabled),
      mode: schedule.mode,
      marketWindow,
      usdToCdf: db.exchangeRates?.usdToCdf || 2300,
      source,
    });
  });

  app.get('/api/ciel-ouvert/state', optionalAuth, async (req: AuthenticatedRequest, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const db = getDb();
    const usdToCdf = db.exchangeRates?.usdToCdf || 2300;
    const { schedule, source } = await resolveAuthoritativeCielOuvertSchedule(db);
    const marketWindow = computeCielOuvertMarketWindow(schedule);
    const closed = isCielOuvertDisabled(schedule);
    const boss = isBossCaller(req);

    if (!boss && closed) {
      res.json({
        closed: true,
        source,
        message: CIEL_OUVERT_CLOSED_MESSAGE,
        schedule: {
          enabled: false,
          mode: 'FERME',
          dailyStartTime: schedule.dailyStartTime,
          dailyEndTime: schedule.dailyEndTime,
          startDateIso: schedule.startDateIso,
          durationDays: schedule.durationDays,
          title: schedule.title,
          subtitle: schedule.subtitle,
          formulaPricesUsd: schedule.formulaPricesUsd,
          updatedAt: schedule.updatedAt,
        },
        marketWindow,
        formulas: [],
        tables: [],
        myTables: [],
        liveSessions: [],
        myOrders: [],
        sellerOrders: [],
        usdToCdf,
      });
      return;
    }

    const authId = req.authUser?.id;
    await Promise.all([
      syncCielOuvertTablesFromFirestore(db),
      authId || (Array.isArray(db.cielOuvertOrders) && db.cielOuvertOrders.length > 0)
        ? syncCielOuvertOrdersFromFirestore(db)
        : Promise.resolve(),
    ]);

    expireOutdatedSubscriptions();
    const reconciledTables: CielOuvertTableRecord[] = [];
    for (const tbl of db.cielOuvertTables || []) {
      const rec = reconcileTableLiveTime(tbl, schedule, false);
      if (rec.changed) reconciledTables.push(tbl);
    }
    if (reconciledTables.length > 0) {
      saveDatabase();
      void writeCielOuvertTablesBatchToFirestore(reconciledTables);
    }

    const formulas = getCielOuvertFormulasList(schedule, usdToCdf);
    const activeTables = (db.cielOuvertTables || [])
      .filter((t) => t.status === 'ACTIF')
      .map((t) => sanitizePublicCielOuvertTable(t));
    const myTables = authId
      ? (db.cielOuvertTables || []).filter((t) => t.userId === authId || boss)
      : [];
    const liveSessions = closed
      ? []
      : (db.cielOuvertTables || [])
          .filter((t) => t.status === 'ACTIF' && (t.isLiveNow || liveRooms.get(t.id)?.isLive))
          .map((t) => computeRoomSummary(t));
    const allOrders = db.cielOuvertOrders || [];
    const myOrders = authId ? allOrders.filter((o) => o.buyerUserId === authId) : [];
    const sellerOrders = authId
      ? allOrders.filter((o) => boss || o.sellerUserId === authId)
      : [];
    res.json({
      closed,
      source,
      message: closed ? CIEL_OUVERT_CLOSED_MESSAGE : undefined,
      schedule,
      marketWindow,
      formulas,
      tables: activeTables,
      myTables,
      liveSessions,
      myOrders,
      sellerOrders,
      usdToCdf,
    });
  });

  app.put('/api/admin/ciel-ouvert/schedule', requireAuth, requireRole('ADMIN'), async (req, res) => {
    const db = getDb();
    const { schedule: prev } = await resolveAuthoritativeCielOuvertSchedule(db);
    const rawMode = sanitizeText(req.body?.mode, 20).toUpperCase();
    const incomingMode = rawMode === 'PROGRAMME' || rawMode === 'FERME' || rawMode === 'OUVERT' ? rawMode : undefined;
    const enabled =
      req.body?.enabled !== undefined
        ? Boolean(req.body.enabled)
        : incomingMode !== undefined
          ? incomingMode !== 'FERME'
          : prev.enabled;
    const mode = !enabled
      ? 'FERME'
      : incomingMode !== undefined
        ? (incomingMode === 'FERME' ? 'OUVERT' : incomingMode)
        : (prev.mode === 'FERME' ? 'OUVERT' : prev.mode);
    const dailyStartTime = /^\d{2}:\d{2}$/.test(String(req.body?.dailyStartTime || ''))
      ? String(req.body.dailyStartTime)
      : prev.dailyStartTime;
    const dailyEndTime = /^\d{2}:\d{2}$/.test(String(req.body?.dailyEndTime || ''))
      ? String(req.body.dailyEndTime)
      : prev.dailyEndTime;
    const startDateIso = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.startDateIso || ''))
      ? String(req.body.startDateIso)
      : prev.startDateIso;
    const durationDays = Math.max(1, Math.min(30, Math.round(Number(req.body?.durationDays ?? prev.durationDays) || 1)));
    const exchangeRates = db.exchangeRates || { usdToCdf: 2300, eurToCdf: 2650 };
    const priceCurrency = sanitizeText(req.body?.priceCurrency || prev.priceCurrency || 'USD', 10).toUpperCase() || 'USD';
    const incomingCurrencies = (req.body?.formulaPriceCurrencies || {}) as Record<string, unknown>;
    const prevCurrencies = prev.formulaPriceCurrencies || {
      '2H': prev.priceCurrency || 'USD',
      '6H': prev.priceCurrency || 'USD',
      '10H': prev.priceCurrency || 'USD',
      '24H': prev.priceCurrency || 'USD',
    };
    const formulaPriceCurrencies: Record<CielOuvertFormulaId, string> = {
      '2H': sanitizeText(incomingCurrencies['2H'] || req.body?.priceCurrency || prevCurrencies['2H'] || priceCurrency, 10).toUpperCase() || priceCurrency,
      '6H': sanitizeText(incomingCurrencies['6H'] || req.body?.priceCurrency || prevCurrencies['6H'] || priceCurrency, 10).toUpperCase() || priceCurrency,
      '10H': sanitizeText(incomingCurrencies['10H'] || req.body?.priceCurrency || prevCurrencies['10H'] || priceCurrency, 10).toUpperCase() || priceCurrency,
      '24H': sanitizeText(incomingCurrencies['24H'] || req.body?.priceCurrency || prevCurrencies['24H'] || priceCurrency, 10).toUpperCase() || priceCurrency,
    };
    const incomingPricesUsd = (req.body?.formulaPricesUsd || {}) as Record<string, unknown>;
    const incomingSourcePrices = (req.body?.formulaPrices || {}) as Record<string, unknown>;
    const formulaIds: CielOuvertFormulaId[] = ['2H', '6H', '10H', '24H'];
    const hasSourcePrices = formulaIds.some((id) => incomingSourcePrices[id] !== undefined && Number(incomingSourcePrices[id]) > 0);
    const formulaPrices: Record<CielOuvertFormulaId, number> = {
      '2H': Math.max(0.01, Number(hasSourcePrices ? incomingSourcePrices['2H'] : (prev.formulaPrices?.['2H'] ?? incomingPricesUsd['2H'] ?? prev.formulaPricesUsd?.['2H'] ?? DEFAULT_CIEL_OUVERT_PRICES_USD['2H'])) || DEFAULT_CIEL_OUVERT_PRICES_USD['2H']),
      '6H': Math.max(0.01, Number(hasSourcePrices ? incomingSourcePrices['6H'] : (prev.formulaPrices?.['6H'] ?? incomingPricesUsd['6H'] ?? prev.formulaPricesUsd?.['6H'] ?? DEFAULT_CIEL_OUVERT_PRICES_USD['6H'])) || DEFAULT_CIEL_OUVERT_PRICES_USD['6H']),
      '10H': Math.max(0.01, Number(hasSourcePrices ? incomingSourcePrices['10H'] : (prev.formulaPrices?.['10H'] ?? incomingPricesUsd['10H'] ?? prev.formulaPricesUsd?.['10H'] ?? DEFAULT_CIEL_OUVERT_PRICES_USD['10H'])) || DEFAULT_CIEL_OUVERT_PRICES_USD['10H']),
      '24H': Math.max(0.01, Number(hasSourcePrices ? incomingSourcePrices['24H'] : (prev.formulaPrices?.['24H'] ?? incomingPricesUsd['24H'] ?? prev.formulaPricesUsd?.['24H'] ?? DEFAULT_CIEL_OUVERT_PRICES_USD['24H'])) || DEFAULT_CIEL_OUVERT_PRICES_USD['24H']),
    };
    const formulaPricesUsd: Record<CielOuvertFormulaId, number> = hasSourcePrices
      ? {
          '2H': Math.max(0.01, convertCurrencyAmountToUsd(formulaPrices['2H'], formulaPriceCurrencies['2H'], exchangeRates)),
          '6H': Math.max(0.01, convertCurrencyAmountToUsd(formulaPrices['6H'], formulaPriceCurrencies['6H'], exchangeRates)),
          '10H': Math.max(0.01, convertCurrencyAmountToUsd(formulaPrices['10H'], formulaPriceCurrencies['10H'], exchangeRates)),
          '24H': Math.max(0.01, convertCurrencyAmountToUsd(formulaPrices['24H'], formulaPriceCurrencies['24H'], exchangeRates)),
        }
      : {
          '2H': Math.max(0.01, Number(incomingPricesUsd['2H'] ?? prev.formulaPricesUsd?.['2H'] ?? DEFAULT_CIEL_OUVERT_PRICES_USD['2H'])),
          '6H': Math.max(0.01, Number(incomingPricesUsd['6H'] ?? prev.formulaPricesUsd?.['6H'] ?? DEFAULT_CIEL_OUVERT_PRICES_USD['6H'])),
          '10H': Math.max(0.01, Number(incomingPricesUsd['10H'] ?? prev.formulaPricesUsd?.['10H'] ?? DEFAULT_CIEL_OUVERT_PRICES_USD['10H'])),
          '24H': Math.max(0.01, Number(incomingPricesUsd['24H'] ?? prev.formulaPricesUsd?.['24H'] ?? DEFAULT_CIEL_OUVERT_PRICES_USD['24H'])),
        };
    const defaultLimits = getDefaultCielOuvertLimits();
    const prevLimits = prev.formulaLimits || defaultLimits;
    const incomingLimits = (req.body?.formulaLimits || {}) as Record<string, Record<string, unknown> | undefined>;
    const sanitizeLimit = (id: CielOuvertFormulaId) => {
      const inc = incomingLimits[id];
      const base = prevLimits[id] || defaultLimits[id];
      const rawLive = inc?.maxLiveMinutes !== undefined ? Number(inc.maxLiveMinutes) : Number(base.maxLiveMinutes);
      const maxLiveMinutes = Number.isFinite(rawLive)
        ? Math.max(0, Math.min(10080, Math.round(rawLive)))
        : defaultLimits[id].maxLiveMinutes;
      const liveAllowed =
        inc?.liveAllowed !== undefined
          ? Boolean(inc.liveAllowed) && maxLiveMinutes > 0
          : base.liveAllowed !== undefined
            ? Boolean(base.liveAllowed) && maxLiveMinutes > 0
            : maxLiveMinutes > 0;
      const next: NonNullable<CielOuvertScheduleConfig['formulaLimits']>[CielOuvertFormulaId] = {
        maxPhotos: Math.max(1, Math.min(500, Math.round(Number(inc?.maxPhotos ?? base.maxPhotos) || base.maxPhotos))),
        maxVideos: Math.max(0, Math.min(100, Math.round(Number(inc?.maxVideos ?? base.maxVideos) ?? base.maxVideos))),
        maxLiveMinutes: liveAllowed ? maxLiveMinutes : 0,
        liveAllowed,
      };
      if (inc?.bannerIncluded !== undefined) {
        next.bannerIncluded = Boolean(inc.bannerIncluded);
      } else if (base.bannerIncluded !== undefined) {
        next.bannerIncluded = Boolean(base.bannerIncluded);
      }
      if (inc?.bannerLabel !== undefined) {
        const cleaned = sanitizeText(inc.bannerLabel, 120);
        if (cleaned) next.bannerLabel = cleaned;
      } else if (base.bannerLabel) {
        next.bannerLabel = base.bannerLabel;
      }
      if (inc?.commissionPercent !== undefined && inc.commissionPercent !== '' && inc.commissionPercent !== null) {
        const cNum = Number(inc.commissionPercent);
        if (Number.isFinite(cNum)) {
          next.commissionPercent = Math.max(0, Math.min(50, Math.round(cNum * 100) / 100));
        }
      } else if (base.commissionPercent !== undefined && inc?.commissionPercent !== '') {
        next.commissionPercent = base.commissionPercent;
      }
      return next;
    };
    const formulaLimits = {
      '2H': sanitizeLimit('2H'),
      '6H': sanitizeLimit('6H'),
      '10H': sanitizeLimit('10H'),
      '24H': sanitizeLimit('24H'),
    };
    const commissionRaw = req.body?.commissionPercent !== undefined ? Number(req.body.commissionPercent) : (prev.commissionPercent ?? 0);
    const commissionPercent = Number.isFinite(commissionRaw) ? Math.max(0, Math.min(50, Math.round(commissionRaw * 100) / 100)) : 0;
    const bannerText = req.body?.bannerText !== undefined
      ? (sanitizeText(req.body.bannerText, 120) || 'MARCHÉ CIEL OUVERT - EN DIRECT')
      : (prev.bannerText || 'MARCHÉ CIEL OUVERT - EN DIRECT');
    const nextSchedule: CielOuvertScheduleConfig = {
      enabled,
      mode,
      dailyStartTime,
      dailyEndTime,
      startDateIso,
      durationDays,
      title: sanitizeText(req.body?.title, 140) || prev.title,
      subtitle: sanitizeText(req.body?.subtitle, 240) || prev.subtitle,
      bannerText,
      commissionPercent,
      priceCurrency,
      formulaPriceCurrencies,
      formulaPrices,
      formulaPricesUsd,
      formulaLimits,
      updatedAt: new Date().toISOString(),
      updatedBy: BRAND_INFO.founder,
    };

    const writeRes = await writeCielOuvertScheduleToFirestore(nextSchedule, {
      firebaseIdToken: extractFirebaseIdTokenFromRequest(req),
    });
    if (!writeRes.ok) {
      res.status(writeRes.httpStatus || 503).json({
        error: writeRes.error || 'Enregistrement Firestore non confirmé.',
        code: writeRes.code,
        firestoreConfirmed: false,
      });
      return;
    }

    db.cielOuvertSchedule = nextSchedule;
    await syncCielOuvertTablesFromFirestore(db);
    // Propagation immédiate et non-destructive des limites sur les tables actives (aucune donnée supprimée)
    const updatedTables: CielOuvertTableRecord[] = [];
    if (Array.isArray(db.cielOuvertTables)) {
      for (const tbl of db.cielOuvertTables) {
        if (tbl.status === 'ACTIF' && formulaLimits[tbl.formulaId]) {
          tbl.maxPhotos = formulaLimits[tbl.formulaId].maxPhotos;
          tbl.maxVideos = formulaLimits[tbl.formulaId].maxVideos;
          tbl.maxLiveMinutes = Math.max(
            tbl.usedLiveMinutes || 0,
            tbl.formulaId === '24H' ? formulaLimits['24H'].maxLiveMinutes * (tbl.durationDays || 1) : formulaLimits[tbl.formulaId].maxLiveMinutes
          );
          updatedTables.push(tbl);
        }
      }
    }
    if (updatedTables.length > 0) {
      await writeCielOuvertTablesBatchToFirestore(updatedTables);
    }
    addAdminLog(
      'Modification Marché Ciel Ouvert (Firestore)',
      `Ancien: ${prev.enabled ? 'ACTIVÉ' : 'DÉSACTIVÉ'} (${prev.mode}) -> Nouveau: ${enabled ? 'ACTIVÉ' : 'DÉSACTIVÉ'} (${mode}) · ${dailyStartTime}→${dailyEndTime} · ${priceCurrency} (${formulaPrices['2H']}/${formulaPrices['6H']}/${formulaPrices['10H']}/${formulaPrices['24H']}) · Comm: ${commissionPercent}%`,
      BRAND_INFO.founder,
      getClientIp(req)
    );
    saveDatabase();
    broadcastLiveLobbyUpdate();
    await appendR32AuditJournalEntry(
      {
        settingKey: 'ciel_ouvert',
        settingLabel: 'Marché Ciel Ouvert (Configuration)',
        firestorePath: 'parametres/ciel_ouvert',
        oldValue: `${prev.enabled ? 'ACTIVÉ' : 'DÉSACTIVÉ'} (${prev.mode}) · ${prev.dailyStartTime}→${prev.dailyEndTime}`,
        newValue: `${enabled ? 'ACTIVÉ' : 'DÉSACTIVÉ'} (${mode}) · ${dailyStartTime}→${dailyEndTime}`,
        actor: extractR32ActorFromRequest(req),
        source: 'admin_ciel_ouvert_schedule',
      },
      { firebaseIdToken: extractFirebaseIdTokenFromRequest(req) }
    ).catch(() => {});
    res.json({
      schedule: nextSchedule,
      marketWindow: computeCielOuvertMarketWindow(nextSchedule),
      formulas: getCielOuvertFormulasList(nextSchedule, db.exchangeRates?.usdToCdf || 2300),
      firestoreConfirmed: true,
      confirmedAtIso: writeRes.confirmedAtIso,
    });
  });

  // BOUTON MARCHÉ CIEL OUVERT : [ ACTIVER / DÉSACTIVER ] (Interrupteur Maître Boss -> Firestore parametres/ciel_ouvert)
  app.post('/api/admin/ciel-ouvert/toggle', requireAuth, requireRole('ADMIN'), async (req, res) => {
    const db = getDb();
    const { schedule: prev } = await resolveAuthoritativeCielOuvertSchedule(db);
    const enabled = req.body?.enabled !== undefined ? Boolean(req.body.enabled) : !prev.enabled;
    const requestedModeRaw = sanitizeText(req.body?.mode, 20).toUpperCase();
    const requestedMode =
      requestedModeRaw === 'OUVERT' || requestedModeRaw === 'PROGRAMME' || requestedModeRaw === 'FERME'
        ? requestedModeRaw
        : undefined;
    let mode: 'OUVERT' | 'PROGRAMME' | 'FERME';
    if (!enabled) {
      mode = 'FERME';
    } else if (requestedMode && requestedMode !== 'FERME') {
      mode = requestedMode;
    } else if (prev.mode === 'FERME' || !prev.mode) {
      // Règle 32 : un clic explicite sur ACTIVER ouvre le marché durablement jusqu'à désactivation explicite
      // (aucune expiration silencieuse sur date ou heure tant que le Boss n'a pas choisi PROGRAMME).
      mode = 'OUVERT';
    } else {
      mode = prev.mode;
    }
    const nextSchedule: CielOuvertScheduleConfig = {
      ...prev,
      enabled,
      mode,
      updatedAt: new Date().toISOString(),
      updatedBy: BRAND_INFO.founder,
    };

    const writeRes = await writeCielOuvertScheduleToFirestore(nextSchedule, {
      firebaseIdToken: extractFirebaseIdTokenFromRequest(req),
    });
    if (!writeRes.ok) {
      res.status(writeRes.httpStatus || 503).json({
        error: writeRes.error || 'Enregistrement Firestore non confirmé.',
        code: writeRes.code,
        firestoreConfirmed: false,
      });
      return;
    }

    db.cielOuvertSchedule = nextSchedule;
    if (!enabled) {
      await syncCielOuvertTablesFromFirestore(db);
      const stoppedTables: CielOuvertTableRecord[] = [];
      // Arrêter proprement les directs en cours sans supprimer ni table ni commande ni historique
      for (const tbl of db.cielOuvertTables || []) {
        if (tbl.isLiveNow) {
          if (tbl.liveStartedAt) {
            const elapsed = Math.max(0, (Date.now() - Date.parse(tbl.liveStartedAt)) / 60000);
            tbl.usedLiveMinutes = Math.min(
              tbl.maxLiveMinutes || Number.MAX_SAFE_INTEGER,
              Math.round(((tbl.usedLiveMinutes || 0) + elapsed) * 100) / 100
            );
          }
          tbl.isLiveNow = false;
          tbl.liveStartedAt = null;
          stoppedTables.push(tbl);
          const room = liveRooms.get(tbl.id);
          if (room) {
            room.isLive = false;
            room.latestFrame = undefined;
            broadcastToLiveRoom(room, {
              type: 'live:stopped',
              tableId: tbl.id,
              error: CIEL_OUVERT_CLOSED_MESSAGE,
            });
          }
        }
      }
      if (stoppedTables.length > 0) {
        await writeCielOuvertTablesBatchToFirestore(stoppedTables);
      }
    }
    broadcastLiveLobbyUpdate();
    addAdminLog(
      'Bouton Marché Ciel Ouvert (Firestore parametres/ciel_ouvert)',
      `Ancien: ${prev.enabled ? 'ACTIVÉ' : 'DÉSACTIVÉ'} (${prev.mode}) -> Nouveau: ${enabled ? `ACTIVÉ (${mode})` : 'DÉSACTIVÉ (FERME)'}`,
      BRAND_INFO.founder,
      getClientIp(req)
    );
    saveDatabase();
    await appendR32AuditJournalEntry(
      {
        settingKey: 'ciel_ouvert',
        settingLabel: 'Marché Ciel Ouvert (Interrupteur)',
        firestorePath: 'parametres/ciel_ouvert',
        oldValue: `${prev.enabled ? 'ACTIVÉ' : 'DÉSACTIVÉ'} (${prev.mode})`,
        newValue: `${enabled ? `ACTIVÉ (${mode})` : 'DÉSACTIVÉ (FERME)'}`,
        actor: extractR32ActorFromRequest(req),
        source: 'admin_ciel_ouvert_toggle',
      },
      { firebaseIdToken: extractFirebaseIdTokenFromRequest(req) }
    ).catch(() => {});
    res.json({
      schedule: nextSchedule,
      marketWindow: computeCielOuvertMarketWindow(nextSchedule),
      formulas: getCielOuvertFormulasList(nextSchedule, db.exchangeRates?.usdToCdf || 2300),
      usdToCdf: db.exchangeRates?.usdToCdf || 2300,
      firestoreConfirmed: true,
      confirmedAtIso: writeRes.confirmedAtIso,
    });
  });

  // Boss Compte Moteur : création GRATUITE de Vendeur ou Client (matricule + Code Secret + Table + Photo)
  app.post('/api/admin/ciel-ouvert/create-member', requireAuth, requireRole('ADMIN'), async (req, res) => {
    const db = getDb();
    await syncCielOuvertTablesFromFirestore(db);
    const name = sanitizeText(req.body?.name, 120);
    const phoneRaw = sanitizeText(req.body?.phone, 40) || `+2438${crypto.randomInt(10000000, 99999999)}`;
    const emailRaw = sanitizeText(req.body?.email, 160).toLowerCase();
    const province = sanitizeText(req.body?.province, 60) || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || 'Gombe';
    const targetRoleRaw = sanitizeText(req.body?.targetRole, 30).toUpperCase();
    const isSeller = targetRoleRaw !== 'CLIENT';
    const rawFormula = sanitizeText(req.body?.formulaId, 10).toUpperCase();
    const formulaId: CielOuvertFormulaId =
      rawFormula === '2H' || rawFormula === '6H' || rawFormula === '10H' || rawFormula === '24H' ? rawFormula : '10H';
    const durationDays = formulaId === '24H' ? Math.max(1, Math.min(30, Math.round(Number(req.body?.durationDays) || 1))) : 1;
    const photoUrl =
      isSafeRemoteMediaUrl(req.body?.photoUrl) ||
      isSafeAttachmentDataUrl(req.body?.photoUrl) ||
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80';
    const voterCardRef = sanitizeText(req.body?.voterCardRef, 80) || `ADMIN-VERIFIE-${Date.now().toString().slice(-4)}`;
    const requestedCode = sanitizeText(req.body?.secretCode, 10).replace(/\s+/g, '');
    const secretCode = /^\d{4}$/.test(requestedCode) ? requestedCode : String(crypto.randomInt(1000, 10000));

    if (!name) {
      res.status(400).json({ error: 'Le nom complet est obligatoire.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const normPhone = normalizeKinshasaPhone(phoneRaw);
    const canonicalPhone = normPhone.length >= 9 ? `+${normPhone}` : phoneRaw;
    let user = db.users.find(
      (u) =>
        !u.inactiveCleanedAt &&
        u.role !== 'ADMIN' &&
        ((emailRaw && u.email?.toLowerCase() === emailRaw) ||
          (normPhone.length >= 8 && normalizeKinshasaPhone(u.phone) === normPhone))
    );

    const matricule = user?.matricule || generateNextMatricule(isSeller ? 'VD' : 'CL', db);
    if (!user) {
      user = {
        id: `usr-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        role: isSeller ? 'PRESTATAIRE' : 'CLIENT',
        name,
        email: emailRaw,
        phone: canonicalPhone,
        matricule,
        province,
        commune,
        currentProvince: province,
        currentCommune: commune,
        avatarDataUrl: photoUrl,
        whatsappVerified: true,
        hasSecretCode: true,
        conditionsAccepted: true,
        conditionsAcceptedAt: nowIso,
        suspended: false,
        lastActiveAt: nowIso,
        createdAt: nowIso,
        passwordHash: hashPassword(secretCode),
        secretCodeHash: hashPassword(secretCode),
        secretCodeEnc: encryptSecretCode(secretCode),
        sessionVersion: 1,
      };
      db.users.push(user);
    } else {
      user.name = name;
      user.phone = canonicalPhone || user.phone;
      user.role = isSeller ? 'PRESTATAIRE' : 'CLIENT';
      user.province = province;
      user.commune = commune;
      user.avatarDataUrl = photoUrl;
      user.suspended = false;
      user.secretCodeHash = hashPassword(secretCode);
      user.secretCodeEnc = encryptSecretCode(secretCode);
      user.hasSecretCode = true;
    }

    let provider: ExpertProfile | null = null;
    let table: CielOuvertTableRecord | null = null;
    if (isSeller) {
      provider = user.providerId ? db.providers.find((p) => p.id === user!.providerId) || null : null;
      const endIso = new Date(Date.now() + Math.max(1, durationDays) * 86400000 * 30).toISOString();
      if (!provider) {
        provider = {
          id: `prv-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          userId: user.id,
          accountType: 'PRESTATAIRE',
          accountCategory: 'VENDEUR',
          matricule: user.matricule || matricule,
          name: user.name,
          profession: sanitizeText(req.body?.profession, 100) || 'Vendeur Marché Ciel Ouvert',
          departmentId: 'dept-02',
          province,
          commune,
          currentProvince: province,
          currentCommune: commune,
          zones: [commune],
          canTravel: true,
          dispoNow: true,
          deliveryToday: true,
          priceCdf: null,
          priceLabel: 'Marché Ciel Ouvert',
          description: 'Stand officiel créé gratuitement par le Fondateur NAYOpro.',
          // Règle 33 : aucun profil créé automatiquement n'est vérifié ni noté 5★ d'office
          verified: false,
          idVerified: false,
          whatsappVerified: true,
          verificationTier: 'NIVEAU_1',
          availability: 'Disponible',
          rating: 0,
          reviewCount: 0,
          viewsCount: 0,
          requestsCount: 0,
          declaredRevenueCdf: 0,
          phone: user.phone,
          email: user.email,
          photoUrl,
          avatarDataUrl: photoUrl,
          avatarKey: 'vendeur',
          hasContact: true,
          realizations: [],
          subscriptionStatus: 'ACTIF',
          subscriptionCategory: 'C',
          subscriptionStartAt: nowIso,
          subscriptionEndAt: endIso,
          createdAt: nowIso,
        };
        db.providers.unshift(provider);
        user.providerId = provider.id;
      } else {
        provider.accountCategory = 'VENDEUR';
        provider.subscriptionStatus = 'ACTIF';
        provider.activationSource = provider.activationSource === 'AUTO_PAIEMENT' ? 'AUTO_PAIEMENT' : 'MANUEL_BOSS';
        provider.photoUrl = photoUrl;
        provider.avatarDataUrl = photoUrl;
      }

      const fDef = getEffectiveCielOuvertFormulaDef(db.cielOuvertSchedule, formulaId);
      const requestedTableNumber = sanitizeText(req.body?.tableNumber, 24).toUpperCase();
      const seqNum = (db.matriculeCounters.TBL || 0) + 1;
      db.matriculeCounters.TBL = seqNum;
      const tableNumber = requestedTableNumber || `TBL-${String(seqNum).padStart(3, '0')}`;
      const liveMinutes = formulaId === '24H' ? fDef.maxLiveMinutes * durationDays : fDef.maxLiveMinutes;
      const expiresAt = new Date(Date.now() + liveMinutes * 60000).toISOString();
      table = {
        id: `co-tbl-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        tableNumber,
        userId: user.id,
        providerId: provider.id,
        sellerName: user.name,
        sellerMatricule: user.matricule || matricule,
        sellerPhone: user.phone,
        sellerEmail: user.email,
        sellerPhotoUrl: photoUrl,
        voterCardRef,
        province,
        commune,
        formulaId,
        formulaLabel: fDef.label,
        durationDays,
        maxPhotos: fDef.maxPhotos,
        maxVideos: fDef.maxVideos,
        maxLiveMinutes: liveMinutes,
        usedLiveMinutes: 0,
        pricePaidUsd: 0,
        pricePaidCdf: 0,
        isFreeFounderReservation: true,
        conditionsAccepted: true,
        conditionsAcceptedAt: nowIso,
        status: 'ACTIF',
        assignedAt: nowIso,
        expiresAt,
        photos: [photoUrl],
        videos: [],
        products: [],
        likesCount: 0,
        followersCount: 0,
        followerUserIds: [],
        isLiveNow: false,
        liveStartedAt: null,
      };
      db.cielOuvertTables.unshift(table);
    }

    if (table) {
      await writeCielOuvertTableToFirestore(table);
    }

    addAdminLog('Inscription Gratuite Boss (Compte Moteur)', `${user.name} (${user.matricule}) — ${isSeller ? `Vendeur + ${table?.tableNumber}` : 'Client'} · 0 FC`);
    saveDatabase();
    res.status(201).json({
      user: sanitizeUserForAdmin(user),
      provider,
      table,
      newCode: secretCode,
    });
  });

  // Boss Compte Moteur : attribuer une table, changer formule/rôle, débloquer GRATUITEMENT (0 FC)
  app.post('/api/admin/ciel-ouvert/assign-table', requireAuth, requireRole('ADMIN'), async (req, res) => {
    const db = getDb();
    await syncCielOuvertTablesFromFirestore(db);
    const rawId = sanitizeText(req.body?.identifier || req.body?.userId || req.body?.matricule, 128);
    if (!rawId) {
      res.status(400).json({ error: 'Identifiant / Matricule requis.' });
      return;
    }
    const normUpper = rawId.replace(/\s+/g, '').toUpperCase();
    const normLower = rawId.toLowerCase();
    const user = db.users.find(
      (u) =>
        u.id === rawId ||
        (u.matricule && u.matricule.toUpperCase() === normUpper) ||
        (u.email && u.email.toLowerCase() === normLower)
    );
    if (!user) {
      res.status(404).json({ error: 'Membre introuvable.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const rawFormula = sanitizeText(req.body?.formulaId, 10).toUpperCase();
    const formulaId: CielOuvertFormulaId =
      rawFormula === '2H' || rawFormula === '6H' || rawFormula === '10H' || rawFormula === '24H' ? rawFormula : '10H';
    const durationDays = formulaId === '24H' ? Math.max(1, Math.min(30, Math.round(Number(req.body?.durationDays) || 1))) : 1;
    const fDef = getEffectiveCielOuvertFormulaDef(db.cielOuvertSchedule, formulaId);
    const requestedRole = sanitizeText(req.body?.targetRole, 30).toUpperCase();
    const category =
      requestedRole === 'EXPERT' || requestedRole === 'FOURNISSEUR' || requestedRole === 'ENTREPRISE'
        ? requestedRole
        : 'VENDEUR';

    if (user.role !== 'ADMIN') {
      user.role = category === 'ENTREPRISE' ? 'ENTREPRISE' : requestedRole === 'CLIENT' ? 'CLIENT' : 'PRESTATAIRE';
    }
    user.suspended = false;
    user.inactiveCleanedAt = undefined;
    clearCodeLoginFailuresForUser({ rawIdentifier: rawId, user });

    let provider = user.providerId ? db.providers.find((p) => p.id === user.providerId) || null : null;
    if (!provider && requestedRole !== 'CLIENT') {
      provider = {
        id: `prv-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        userId: user.id,
        accountType: category === 'ENTREPRISE' ? 'ENTREPRISE' : 'PRESTATAIRE',
        accountCategory: category,
        matricule: user.matricule || generateNextMatricule('VD', db),
        name: user.name,
        profession: `${category} Marché Ciel Ouvert`,
        departmentId: 'dept-02',
        province: user.province || 'Kinshasa',
        commune: user.commune || 'Gombe',
        zones: [user.commune || 'Gombe'],
        canTravel: true,
        dispoNow: true,
        deliveryToday: true,
        priceCdf: null,
        priceLabel: 'Marché Ciel Ouvert',
        description: 'Profil activé gratuitement par le Fondateur NAYOpro.',
        // Règle 33 : aucun profil créé automatiquement n'est vérifié ni noté 5★ d'office
        verified: false,
        idVerified: false,
        whatsappVerified: true,
        verificationTier: 'NIVEAU_1',
        availability: 'Disponible',
        rating: 0,
        reviewCount: 0,
        viewsCount: 0,
        requestsCount: 0,
        declaredRevenueCdf: 0,
        phone: user.phone,
        email: user.email,
        photoUrl: user.avatarDataUrl || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80',
        avatarDataUrl: user.avatarDataUrl,
        avatarKey: category.toLowerCase(),
        hasContact: true,
        realizations: [],
        subscriptionStatus: 'ACTIF',
        subscriptionCategory: 'C',
        subscriptionStartAt: nowIso,
        subscriptionEndAt: new Date(Date.now() + 365 * 86400000).toISOString(),
        createdAt: nowIso,
      };
      db.providers.unshift(provider);
      user.providerId = provider.id;
    } else if (provider) {
      provider.accountCategory = category;
      provider.subscriptionStatus = 'ACTIF';
      provider.activationSource = provider.activationSource === 'AUTO_PAIEMENT' ? 'AUTO_PAIEMENT' : 'MANUEL_BOSS';
    }

    const liveMinutes =
      formulaId === '24H'
        ? (db.cielOuvertSchedule?.formulaLimits?.['24H']?.maxLiveMinutes
            ? fDef.maxLiveMinutes * durationDays
            : getCielOuvertDailyWindowMinutes(db.cielOuvertSchedule) * durationDays)
        : fDef.maxLiveMinutes;
    const expiresAt = new Date(Date.now() + liveMinutes * 60000).toISOString();
    let table = (db.cielOuvertTables || []).find((t) => t.userId === user.id && t.status === 'ACTIF');
    const customTblNum = sanitizeText(req.body?.tableNumber, 24).toUpperCase();
    if (!table) {
      const seqNum = (db.matriculeCounters.TBL || 0) + 1;
      db.matriculeCounters.TBL = seqNum;
      table = {
        id: `co-tbl-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        tableNumber: customTblNum || `TBL-${String(seqNum).padStart(3, '0')}`,
        userId: user.id,
        providerId: provider?.id,
        sellerName: user.name,
        sellerMatricule: user.matricule || '',
        sellerPhone: user.phone,
        sellerEmail: user.email,
        sellerPhotoUrl: user.avatarDataUrl || provider?.photoUrl || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80',
        voterCardRef: sanitizeText(req.body?.voterCardRef, 80) || 'ADMIN-VERIFIE',
        province: user.province || 'Kinshasa',
        commune: user.commune || 'Gombe',
        formulaId,
        formulaLabel: fDef.label,
        durationDays,
        maxPhotos: fDef.maxPhotos,
        maxVideos: fDef.maxVideos,
        maxLiveMinutes: liveMinutes,
        usedLiveMinutes: 0,
        pricePaidUsd: 0,
        pricePaidCdf: 0,
        isFreeFounderReservation: true,
        conditionsAccepted: true,
        conditionsAcceptedAt: nowIso,
        status: 'ACTIF',
        assignedAt: nowIso,
        expiresAt,
        photos: [],
        videos: [],
        products: [],
        likesCount: 0,
        followersCount: 0,
        followerUserIds: [],
        isLiveNow: false,
        liveStartedAt: null,
      };
      db.cielOuvertTables.unshift(table);
    } else {
      if (customTblNum) table.tableNumber = customTblNum;
      table.formulaId = formulaId;
      table.formulaLabel = fDef.label;
      table.durationDays = durationDays;
      table.maxPhotos = fDef.maxPhotos;
      table.maxVideos = fDef.maxVideos;
      table.maxLiveMinutes = liveMinutes;
      table.expiresAt = expiresAt;
      table.status = 'ACTIF';
      table.isFreeFounderReservation = true;
    }

    await writeCielOuvertTableToFirestore(table);

    addAdminLog('Attribution Table Gratuite (Compte Moteur)', `${user.name} (${user.matricule}) -> ${table.tableNumber} · Formule ${formulaId}`);
    saveDatabase();
    res.json({ user: sanitizeUserForAdmin(user), provider, table });
  });

  // RÉSERVER UNE TABLE = DEVENIR VENDEUR AUTOMATIQUEMENT (avec carte d'électeur, vraie photo, conditions cochées, paiement)
  app.post('/api/ciel-ouvert/reserve-table', requireAuth, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    if (await blockIfCielOuvertClosed(req, res, db)) return;
    await Promise.all([
      syncCielOuvertTablesFromFirestore(db),
      syncCielOuvertOrdersFromFirestore(db),
    ]);
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }
    if (req.body?.conditionsAccepted !== true) {
      res.status(400).json({ error: "Veuillez lire et accepter les Conditions NAYOpro avant de payer et réserver votre table." });
      return;
    }
    const sellerName = sanitizeText(req.body?.sellerName, 120) || user.name;
    const sellerPhone = sanitizeText(req.body?.sellerPhone, 40) || user.phone;
    const province = sanitizeText(req.body?.province, 60) || user.province || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || user.commune || 'Gombe';
    const voterCardRef = sanitizeText(req.body?.voterCardRef, 80);
    if (!voterCardRef || voterCardRef.length < 4) {
      res.status(400).json({ error: "La référence de votre carte d'électeur est obligatoire pour réserver une table." });
      return;
    }
    const rawPhoto = req.body?.sellerPhotoUrl || user.avatarDataUrl;
    const sellerPhotoUrl = isSafeRemoteMediaUrl(rawPhoto) || isSafeAttachmentDataUrl(rawPhoto);
    const photoFileNameHint = sanitizeText(req.body?.photoFileName, 140);
    if (!sellerPhotoUrl) {
      res.status(400).json({ error: 'Une vraie photo prise avec votre appareil photo est obligatoire.' });
      return;
    }
    if (isAiGeneratedPhotoHeuristic(photoFileNameHint) || isAiGeneratedPhotoHeuristic(sellerPhotoUrl)) {
      res.status(400).json({ error: 'Veuillez mettre une vraie photo prise avec votre appareil photo, pas une image générée par IA' });
      return;
    }

    const rawFormula = sanitizeText(req.body?.formulaId, 10).toUpperCase();
    const formulaId: CielOuvertFormulaId =
      rawFormula === '2H' || rawFormula === '6H' || rawFormula === '10H' || rawFormula === '24H' ? rawFormula : '2H';
    const durationDays = formulaId === '24H' ? Math.max(1, Math.min(30, Math.round(Number(req.body?.durationDays) || 1))) : 1;
    const fDef = getEffectiveCielOuvertFormulaDef(db.cielOuvertSchedule, formulaId);
    const schedule = db.cielOuvertSchedule || getDefaultCielOuvertSchedule();
    const usdToCdf = db.exchangeRates?.usdToCdf || 2300;
    const baseUsd = schedule.formulaPricesUsd?.[formulaId] ?? DEFAULT_CIEL_OUVERT_PRICES_USD[formulaId];
    const isFounderFree = user.role === 'ADMIN';
    const pricePaidUsd = isFounderFree ? 0 : baseUsd * durationDays;
    const pricePaidCdf = isFounderFree ? 0 : Math.round(pricePaidUsd * usdToCdf);
    const operator = sanitizeText(req.body?.operator, 40) || (isFounderFree ? 'COMPTE_MOTEUR_GRATUIT' : 'M-Pesa');
    const transactionRef = sanitizeText(req.body?.transactionRef, 80) || (isFounderFree ? `BOSS-FREE-${Date.now()}` : '');
    if (!isFounderFree && transactionRef.length < 3) {
      res.status(400).json({ error: 'Référence de paiement Mobile Money requise pour confirmer la réservation.' });
      return;
    }
    const normTblRef = isFounderFree ? transactionRef : normalizePaymentRefKey(transactionRef);
    let tblRefLock: string | null = null;
    if (!isFounderFree) {
      tblRefLock = acquirePaymentRefLock(normTblRef);
      if (!tblRefLock) {
        res.status(409).json({
          error: 'Cette référence de paiement est déjà en cours de traitement.',
          code: 'DUPLICATE_REF_IN_FLIGHT',
        });
        return;
      }
      const existingRef = findPaymentRefAcrossCollections(db, normTblRef);
      if (existingRef) {
        releasePaymentRefLock(tblRefLock);
        recordPlanetaryAttack(req, `Réutilisation référence paiement réservation Ciel Ouvert (${transactionRef})`, false);
        res.status(409).json({
          error: `Cette référence de paiement a déjà été utilisée (${existingRef.collection}). Paiement refusé.`,
          code: 'DUPLICATE_REF',
        });
        return;
      }
    }

    const nowIso = new Date().toISOString();
    user.name = sellerName;
    user.phone = sellerPhone;
    user.province = province;
    user.commune = commune;
    user.avatarDataUrl = sellerPhotoUrl;
    user.conditionsAccepted = true;
    user.conditionsAcceptedAt = user.conditionsAcceptedAt || nowIso;

    // Conversion automatique CLIENT -> VENDEUR (sans rétrograder ADMIN / ENTREPRISE)
    if (user.role === 'CLIENT') {
      user.role = 'PRESTATAIRE';
      if (!user.matricule || user.matricule.startsWith('NAYO-CL-')) {
        // Conserver le matricule existant pour ne jamais casser les connexions existantes
        user.matricule = user.matricule || generateNextMatricule('VD', db);
      }
    }

    let provider = user.providerId ? db.providers.find((p) => p.id === user.providerId) || null : null;
    if (!provider) {
      provider = {
        id: `prv-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        userId: user.id,
        accountType: user.role === 'ENTREPRISE' ? 'ENTREPRISE' : 'PRESTATAIRE',
        accountCategory: 'VENDEUR',
        matricule: user.matricule || generateNextMatricule('VD', db),
        name: sellerName,
        profession: sanitizeText(req.body?.profession, 100) || 'Vendeur Marché Ciel Ouvert',
        departmentId: 'dept-02',
        province,
        commune,
        currentProvince: province,
        currentCommune: commune,
        zones: [commune],
        canTravel: true,
        dispoNow: true,
        deliveryToday: true,
        priceCdf: null,
        priceLabel: 'Marché Ciel Ouvert',
        description: 'Boutique Vendeur officielle avec Table Ciel Ouvert NAYOpro.',
        // Règle 33 : aucun profil créé automatiquement n'est vérifié ni noté 5★ d'office
        verified: false,
        idVerified: false,
        whatsappVerified: true,
        verificationTier: 'NIVEAU_1',
        availability: 'Disponible',
        rating: 0,
        reviewCount: 0,
        viewsCount: 0,
        requestsCount: 0,
        declaredRevenueCdf: 0,
        phone: sellerPhone,
        email: user.email,
        photoUrl: sellerPhotoUrl,
        avatarDataUrl: sellerPhotoUrl,
        avatarKey: 'vendeur',
        hasContact: true,
        realizations: [],
        subscriptionStatus: isFounderFree ? 'ACTIF' : 'EN ATTENTE',
        subscriptionCategory: 'C',
        subscriptionStartAt: isFounderFree ? nowIso : null,
        subscriptionEndAt: isFounderFree ? new Date(Date.now() + 30 * 86400000).toISOString() : null,
        activationSource: isFounderFree ? 'EXEMPT_ADMIN' : 'EN_ATTENTE',
        createdAt: nowIso,
      };
      db.providers.unshift(provider);
      user.providerId = provider.id;
    } else {
      provider.accountCategory = provider.accountCategory === 'EXPERT' ? 'VENDEUR' : provider.accountCategory;
      if (isFounderFree) {
        provider.subscriptionStatus = 'ACTIF';
      }
      provider.photoUrl = sellerPhotoUrl;
      provider.avatarDataUrl = sellerPhotoUrl;
    }

    const liveMinutes =
      formulaId === '24H'
        ? (db.cielOuvertSchedule?.formulaLimits?.['24H']?.maxLiveMinutes
            ? fDef.maxLiveMinutes * durationDays
            : getCielOuvertDailyWindowMinutes(db.cielOuvertSchedule) * durationDays)
        : fDef.maxLiveMinutes;
    const expiresAt = new Date(Date.now() + liveMinutes * 60000).toISOString();
    const seqNum = (db.matriculeCounters.TBL || 0) + 1;
    db.matriculeCounters.TBL = seqNum;
    const tableNumber = `TBL-${String(seqNum).padStart(3, '0')}`;

    const table: CielOuvertTableRecord = {
      id: `co-tbl-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      tableNumber,
      userId: user.id,
      providerId: provider.id,
      sellerName,
      sellerMatricule: user.matricule || provider.matricule || '',
      sellerPhone,
      sellerEmail: user.email,
      sellerPhotoUrl,
      voterCardRef,
      province,
      commune,
      formulaId,
      formulaLabel: fDef.label,
      durationDays,
      maxPhotos: fDef.maxPhotos,
      maxVideos: fDef.maxVideos,
      maxLiveMinutes: liveMinutes,
      usedLiveMinutes: 0,
      pricePaidUsd,
      pricePaidCdf,
      isFreeFounderReservation: isFounderFree,
      conditionsAccepted: true,
      conditionsAcceptedAt: nowIso,
      operator,
      transactionRef: normTblRef,
      paymentStatus: isFounderFree ? 'PAYÉ' : 'EN ATTENTE',
      activationSource: isFounderFree ? 'EXEMPT_ADMIN' : 'EN_ATTENTE',
      status: isFounderFree ? 'ACTIF' : 'EN ATTENTE',
      assignedAt: nowIso,
      expiresAt,
      photos: [sellerPhotoUrl],
      videos: [],
      products: [],
      likesCount: 0,
      followersCount: 0,
      followerUserIds: [],
      isLiveNow: false,
      liveStartedAt: null,
    };
    db.cielOuvertTables.unshift(table);
    try {
      const fsWrite = await writeCielOuvertTableToFirestore(table);
      if (!fsWrite.ok && fsWrite.code !== 'SERVICE_ACCOUNT_MISSING' && fsWrite.code !== 'FIREBASE_CONFIG_MISSING') {
        db.cielOuvertTables = db.cielOuvertTables.filter((t) => t.id !== table.id);
        res.status(fsWrite.httpStatus || 503).json({
          error: fsWrite.error || 'Enregistrement Firestore de la table non confirmé. Réessayez.',
          code: fsWrite.code,
        });
        return;
      }

      recordTraceability({
        category: 'ABONNEMENT',
        actorUserId: user.id,
        actorName: sellerName,
        actorMatricule: user.matricule,
        province,
        commune,
        summary: isFounderFree
          ? `Réservation Table Fondateur ${tableNumber} (${formulaId}) — gratuite.`
          : `Demande réservation Table ${tableNumber} (${formulaId}) — EN ATTENTE de validation Admin (${pricePaidUsd} USD / ${pricePaidCdf} CDF).`,
        refCode: normTblRef,
      });
      saveDatabase();
    } finally {
      if (tblRefLock) releasePaymentRefLock(tblRefLock);
    }

    const refreshedToken =
      user.role === 'ADMIN'
        ? undefined
        : signSessionToken(user.id, user.role, getUserSessionVersion(user));

    res.status(201).json({
      token: refreshedToken,
      user: sanitizeUser(user),
      provider: sanitizePublicProvider(provider),
      table,
      paymentStatus: table.paymentStatus,
      message: isFounderFree
        ? 'Table Fondateur activée.'
        : 'Réservation enregistrée : en attente de validation manuelle Admin après vérification du paiement.',
    });
  });

  app.post('/api/ciel-ouvert/tables/:tableId/media', requireAuth, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    if (await blockIfCielOuvertClosed(req, res, db)) return;
    const table = await hydrateCielOuvertTableByIdFromFirestore(req.params.tableId, db);
    if (!table) {
      res.status(404).json({ error: 'Table introuvable.' });
      return;
    }
    if (table.userId !== req.authUser!.id && req.authUser!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Accès refusé à cette table.' });
      return;
    }
    const mediaType = sanitizeText(req.body?.type, 20).toUpperCase();
    const url = isSafeRemoteMediaUrl(req.body?.url) || isSafeAttachmentDataUrl(req.body?.url);
    const title = sanitizeText(req.body?.title, 120) || 'Présentation produit';
    if (!url) {
      res.status(400).json({ error: 'Média photo ou vidéo valide requis.' });
      return;
    }
    if (mediaType === 'VIDEO') {
      if (table.videos.length >= table.maxVideos) {
        res.status(403).json({ error: 'Passe à 6h, 10h ou 24h', code: 'QUOTA_EXCEEDED' });
        return;
      }
      table.videos.push({
        id: `vid-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        title,
        videoUrl: url,
        createdAt: new Date().toISOString(),
      });
    } else {
      if (table.photos.length >= table.maxPhotos) {
        res.status(403).json({ error: 'Passe à 6h, 10h ou 24h', code: 'QUOTA_EXCEEDED' });
        return;
      }
      if (isAiGeneratedPhotoHeuristic(sanitizeText(req.body?.fileName, 140)) || isAiGeneratedPhotoHeuristic(url)) {
        res.status(400).json({ error: 'Veuillez mettre une vraie photo prise avec votre appareil photo, pas une image générée par IA' });
        return;
      }
      table.photos.push(url);
    }
    saveDatabase();
    await writeCielOuvertTableToFirestore(table);
    res.json({ table });
  });

  app.post('/api/ciel-ouvert/tables/:tableId/products', requireAuth, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    if (await blockIfCielOuvertClosed(req, res, db)) return;
    const table = await hydrateCielOuvertTableByIdFromFirestore(req.params.tableId, db);
    if (!table) {
      res.status(404).json({ error: 'Table introuvable.' });
      return;
    }
    if (table.userId !== req.authUser!.id && req.authUser!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Accès refusé à cette table.' });
      return;
    }
    const name = sanitizeText(req.body?.name, 140);
    const priceCdf = Math.max(0, Math.round(Number(req.body?.priceCdf) || 0));
    const description = sanitizeText(req.body?.description, 400);
    const rawQty = req.body?.stockQuantity;
    const stockQuantity =
      rawQty === null || rawQty === undefined || rawQty === ''
        ? null
        : Math.max(0, Math.round(Number(rawQty) || 0));
    const photoUrl = req.body?.photoUrl
      ? isSafeRemoteMediaUrl(req.body.photoUrl) || isSafeAttachmentDataUrl(req.body.photoUrl)
      : undefined;

    if (!name || priceCdf <= 0) {
      res.status(400).json({ error: 'Nom de marchandise et prix (CDF) requis.' });
      return;
    }
    if (photoUrl && !table.photos.includes(photoUrl)) {
      if (table.photos.length >= table.maxPhotos) {
        res.status(403).json({ error: 'Passe à 6h, 10h ou 24h', code: 'QUOTA_EXCEEDED' });
        return;
      }
      table.photos.push(photoUrl);
    }
    const nowIso = new Date().toISOString();
    const product: CielOuvertProduct = {
      id: `co-prod-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      name,
      priceCdf,
      description,
      photoUrl,
      stockQuantity,
      soldQuantity: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    table.products.unshift(product);
    saveDatabase();
    await writeCielOuvertTableToFirestore(table);
    res.status(201).json({ product, table });
  });

  app.patch('/api/ciel-ouvert/tables/:tableId/products/:productId', requireAuth, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    if (await blockIfCielOuvertClosed(req, res, db)) return;
    const table = await hydrateCielOuvertTableByIdFromFirestore(req.params.tableId, db);
    if (!table) {
      res.status(404).json({ error: 'Table introuvable.' });
      return;
    }
    if (table.userId !== req.authUser!.id && req.authUser!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }
    const product = table.products.find((p) => p.id === req.params.productId);
    if (!product) {
      res.status(404).json({ error: 'Article introuvable.' });
      return;
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      product.name = sanitizeText(req.body.name, 140);
    }
    if (req.body?.priceCdf !== undefined) {
      product.priceCdf = Math.max(1, Math.round(Number(req.body.priceCdf) || product.priceCdf));
    }
    if (req.body?.stockQuantity !== undefined) {
      product.stockQuantity =
        req.body.stockQuantity === null || req.body.stockQuantity === ''
          ? null
          : Math.max(product.soldQuantity, Math.round(Number(req.body.stockQuantity) || 0));
    }
    if (typeof req.body?.description === 'string') {
      product.description = sanitizeText(req.body.description, 400);
    }
    product.updatedAt = new Date().toISOString();
    saveDatabase();
    await writeCielOuvertTableToFirestore(table);
    res.json({ product, table });
  });

  app.delete('/api/ciel-ouvert/tables/:tableId/products/:productId', requireAuth, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    if (await blockIfCielOuvertClosed(req, res, db)) return;
    const table = await hydrateCielOuvertTableByIdFromFirestore(req.params.tableId, db);
    if (!table) {
      res.status(404).json({ error: 'Table introuvable.' });
      return;
    }
    if (table.userId !== req.authUser!.id && req.authUser!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }
    table.products = table.products.filter((p) => p.id !== req.params.productId);
    saveDatabase();
    await writeCielOuvertTableToFirestore(table);
    res.json({ table });
  });

  app.post('/api/ciel-ouvert/tables/:tableId/live/start', requireAuth, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    if (await blockIfCielOuvertClosed(req, res, db)) return;
    const table = await hydrateCielOuvertTableByIdFromFirestore(req.params.tableId, db);
    if (!table) {
      res.status(404).json({ error: 'Table introuvable.' });
      return;
    }
    if (table.userId !== req.authUser!.id && req.authUser!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Accès refusé à cette table.' });
      return;
    }
    if (table.status !== 'ACTIF' && req.authUser!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Cette table n’est pas encore activée.' });
      return;
    }
    const marketWindow = computeCielOuvertMarketWindow(db.cielOuvertSchedule);
    if (!marketWindow.isOpen && req.authUser!.role !== 'ADMIN') {
      res.status(403).json({ error: marketWindow.reason });
      return;
    }
    if ((table.maxLiveMinutes || 0) <= 0) {
      res.status(403).json({ error: 'Le Live n’est pas inclus dans cette formule.', code: 'LIVE_NOT_ALLOWED' });
      return;
    }
    const reconciled = reconcileTableLiveTime(table, db.cielOuvertSchedule, req.authUser!.role === 'ADMIN');
    if (reconciled.changed) {
      saveDatabase();
      await writeCielOuvertTableToFirestore(table);
    }
    if ((table.usedLiveMinutes || 0) >= table.maxLiveMinutes || reconciled.limitReached) {
      res.status(403).json({ error: 'Passe à 6h, 10h ou 24h', code: 'QUOTA_EXCEEDED' });
      return;
    }
    const title = sanitizeText(req.body?.title, 120) || table.liveTitle || `Live ${table.tableNumber} — ${table.sellerName}`;
    if (table.isLiveNow && table.liveStartedAt) {
      const elapsed = Math.max(0, (Date.now() - Date.parse(table.liveStartedAt)) / 60000);
      table.usedLiveMinutes = Math.min(
        table.maxLiveMinutes,
        Math.round(((table.usedLiveMinutes || 0) + elapsed) * 100) / 100
      );
      table.liveStartedAt = new Date().toISOString();
    } else {
      table.liveStartedAt = new Date().toISOString();
    }
    table.isLiveNow = true;
    table.liveTitle = title;
    const room = getOrCreateLiveRoom(table);
    room.isLive = true;
    room.title = title;
    room.startedAt = table.liveStartedAt;
    room.startedAtMs = Date.parse(table.liveStartedAt) || Date.now();
    saveDatabase();
    await writeCielOuvertTableToFirestore(table);
    broadcastLiveLobbyUpdate();
    res.json({ table, summary: computeRoomSummary(table, room) });
  });

  // LIVEKIT TOKEN GENERATION ENDPOINT FOR WEB/MOBILE VIDEO SFU
  app.post('/api/ciel-ouvert/tables/:tableId/livekit-token', requireAuth, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const table = await hydrateCielOuvertTableByIdFromFirestore(req.params.tableId, db);
    if (!table) {
      res.status(404).json({ error: 'Table introuvable.' });
      return;
    }
    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;
    const livekitUrl = process.env.LIVEKIT_URL;

    if (!apiKey || !apiSecret || !livekitUrl) {
      res.status(503).json({ error: 'LiveKit Cloud non configuré sur ce serveur (LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET requis).' });
      return;
    }

    const authUser = db.users.find((u) => u.id === req.authUser!.id);
    const now = Date.now();
    const isExpired =
      (table.usedLiveMinutes || 0) >= table.maxLiveMinutes ||
      (table.expiresAt && Date.parse(table.expiresAt) < now);

    // Seul le propriétaire de la table peut publier (canPublish). L'Admin non propriétaire modère en spectateur sans publier sa caméra.
    const isBroadcaster = Boolean(
      authUser &&
      authUser.id === table.userId &&
      table.status === 'ACTIF' &&
      !isExpired
    );

    if (authUser && authUser.id === table.userId && (table.status !== 'ACTIF' || isExpired)) {
      res.status(403).json({
        error: table.status !== 'ACTIF' ? 'Cette table n’est pas active.' : 'Formule expirée ou épuisée. Passez à 6h, 10h ou 24h.',
        code: 'EXPIRED_OR_INACTIVE',
      });
      return;
    }

    const elapsedMin = table.isLiveNow && table.liveStartedAt ? Math.max(0, (now - Date.parse(table.liveStartedAt)) / 60000) : 0;
    const totalUsedMin = (table.usedLiveMinutes || 0) + elapsedMin;
    const remainingSec = Math.max(60, Math.round((table.maxLiveMinutes - totalUsedMin) * 60));
    // TTL explicite : minimum entre temps de formule restant et 2h (7200s) pour vendeur, 2h max pour spectateur
    const tokenTtlSec = isBroadcaster ? Math.min(7200, remainingSec) : 7200;

    const roomName = `ciel-ouvert-${table.id}`;
    const participantIdentity = authUser ? `user-${authUser.id}` : `viewer-${crypto.randomBytes(4).toString('hex')}`;
    const participantName = authUser?.name || 'Client NAYOpro';

    try {
      const { AccessToken } = await import('livekit-server-sdk');
      const at = new AccessToken(apiKey, apiSecret, {
        identity: participantIdentity,
        name: participantName,
        ttl: tokenTtlSec,
      });
      at.addGrant({
        roomJoin: true,
        room: roomName,
        canPublish: isBroadcaster,
        canSubscribe: true,
        canPublishData: true,
      });
      const token = await at.toJwt();
      res.json({ url: livekitUrl, token, isBroadcaster });
    } catch (err) {
      console.error('LiveKit token generation error:', err);
      res.status(500).json({ error: 'Impossible de générer le jeton LiveKit.' });
    }
  });

  app.post('/api/ciel-ouvert/tables/:tableId/live/stop', requireAuth, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const table = await hydrateCielOuvertTableByIdFromFirestore(req.params.tableId, db);
    if (!table) {
      res.status(404).json({ error: 'Table introuvable.' });
      return;
    }
    if (table.userId !== req.authUser!.id && req.authUser!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }
    if (table.liveStartedAt) {
      const elapsed = Math.max(0, (Date.now() - Date.parse(table.liveStartedAt)) / 60000);
      table.usedLiveMinutes = Math.min(
        table.maxLiveMinutes || Number.MAX_SAFE_INTEGER,
        Math.round(((table.usedLiveMinutes || 0) + elapsed) * 100) / 100
      );
    }
    table.isLiveNow = false;
    table.liveStartedAt = null;
    const room = liveRooms.get(table.id);
    if (room) {
      room.isLive = false;
      room.latestFrame = undefined;
      broadcastToLiveRoom(room, { type: 'live:stopped', tableId: table.id });
    }
    saveDatabase();
    await writeCielOuvertTableToFirestore(table);
    broadcastLiveLobbyUpdate();
    res.json({ table });
  });

  // COMMANDE + PAIEMENT EN LIGNE + STOCK AUTOMATIQUE + CODE UNIQUE + FACTURE OFFICIELLE
  app.post('/api/ciel-ouvert/orders', optionalAuth, async (req: AuthenticatedRequest, res) => {
    const ip = getClientIp(req);
    const ordLimit = checkPublicActionRateLimit(`co-order:${ip}`, 10, 15 * 60 * 1000);
    if (!ordLimit.allowed) {
      res.setHeader('Retry-After', String(ordLimit.retryAfterSec));
      res.status(429).json({ error: 'Trop de commandes soumises. Patientez quelques minutes.' });
      return;
    }
    const db = getDb();
    if (await blockIfCielOuvertClosed(req, res, db)) return;
    const tableId = sanitizeText(req.body?.tableId, 128);
    const productId = sanitizeText(req.body?.productId, 128);
    const quantity = Math.max(1, Math.min(500, Math.round(Number(req.body?.quantity) || 1)));
    const hydratedTable = await hydrateCielOuvertTableByIdFromFirestore(tableId, db);
    const table = hydratedTable && hydratedTable.status === 'ACTIF' ? hydratedTable : null;
    if (!table) {
      res.status(404).json({ error: 'Stand / Table vendeur introuvable.' });
      return;
    }
    const product = table.products.find((p) => p.id === productId);
    if (!product) {
      res.status(404).json({ error: 'Marchandise introuvable sur cette table.' });
      return;
    }

    if (product.stockQuantity !== null) {
      const remaining = Math.max(0, product.stockQuantity - (product.soldQuantity || 0));
      if (remaining <= 0) {
        res.status(400).json({ error: 'Quantité vide / Épuisé' });
        return;
      }
      if (quantity > remaining) {
        res.status(400).json({ error: `Stock insuffisant : seulement ${remaining} disponible(s).` });
        return;
      }
    }

    await syncCielOuvertOrdersFromFirestore(db);

    const ALLOWED_OPERATORS = new Set([
      'M-Pesa',
      'Orange Money',
      'Airtel Money',
      'MTN MoMo',
      'Wave',
      'Carte',
      'PayPal',
      'Apple Pay',
      'Mobile Money',
    ]);
    const rawOperator = sanitizeText(req.body?.operator, 40) || 'M-Pesa';
    const operator = ALLOWED_OPERATORS.has(rawOperator) ? rawOperator : 'Mobile Money';
    const submittedRef = sanitizeText(req.body?.transactionRef, 80);
    const transactionRef = submittedRef || `CO-PAY-${Date.now().toString(36).toUpperCase()}`;

    // Anti-faux paiement : une référence ne peut JAMAIS être réutilisée dans aucune collection
    const normRef = normalizePaymentRefKey(transactionRef);
    let orderRefLock: string | null = null;
    if (submittedRef) {
      orderRefLock = acquirePaymentRefLock(normRef);
      if (!orderRefLock) {
        res.status(409).json({
          error: 'Cette référence de paiement est déjà en cours de traitement.',
          code: 'DUPLICATE_REF_IN_FLIGHT',
        });
        return;
      }
      const existingGlobal = findPaymentRefAcrossCollections(db, normRef);
      const existingLocalOrder = (db.cielOuvertOrders || []).some(
        (o) => normalizePaymentRefKey(o.transactionRef) === normRef
      );
      if (existingGlobal || existingLocalOrder) {
        releasePaymentRefLock(orderRefLock);
        recordPlanetaryAttack(req, `Réutilisation référence paiement Ciel Ouvert (${submittedRef})`, false);
        res.status(409).json({
          error: 'Cette référence de paiement a déjà été utilisée. Paiement refusé.',
          code: 'DUPLICATE_REF',
        });
        return;
      }
    }

    let order!: CielOuvertOrderRecord;
    let invoice!: InvoiceRecord;
    let remainingAfterOrder: number | null = null;
    try {
      const authUser = req.authUser ? db.users.find((u) => u.id === req.authUser!.id) : undefined;
      const buyerName = sanitizeText(req.body?.buyerName, 120) || authUser?.name || 'Client NAYOpro';
      const buyerPhone = sanitizeText(req.body?.buyerPhone, 40) || authUser?.phone || '+243000000000';

      const totalAmountCdf = product.priceCdf * quantity;
      // Vérification paiement côté serveur : désactivée par défaut jusqu'à intégration vérifiée
      const matchedReceipt =
        submittedRef && isCielOuvertAutoPayVerifyEnabled()
          ? (db.payments || []).find(
              (r) =>
                r.status === 'Validé' &&
                normalizePaymentRefKey(r.referenceTransaction || r.transactionRef) === normRef &&
                Number(r.paidAmountCdf || r.amountCdf || 0) >= totalAmountCdf
            )
          : undefined;
      const verifiedPaymentStatus: 'PAYÉ' | 'EN ATTENTE' = matchedReceipt ? 'PAYÉ' : 'EN ATTENTE';

      if (verifiedPaymentStatus === 'PAYÉ') {
        product.soldQuantity = (product.soldQuantity || 0) + quantity;
        product.updatedAt = new Date().toISOString();
      }
      remainingAfterOrder =
        product.stockQuantity === null
          ? null
          : Math.max(0, product.stockQuantity - (product.soldQuantity || 0));

      const isClientPreview = Boolean(req.authUser?.isClientPreview);
      const nowIso = new Date().toISOString();
      const rawOrderNumber = generateNextMatricule('COCMD', db);
      const rawInvoiceNumber = generateNextMatricule('COFAC', db);
      const orderNumber = isClientPreview ? `TEST-${rawOrderNumber}` : rawOrderNumber;
      const invoiceNumber = isClientPreview ? `TEST-${rawInvoiceNumber}` : rawInvoiceNumber;
      const pickupCode = isClientPreview ? `TEST-${generateUniquePickupCode(db.cielOuvertOrders)}` : generateUniquePickupCode(db.cielOuvertOrders);

      invoice = {
        id: `${isClientPreview ? 'test-inv-co' : 'inv-co'}-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        invoiceNumber,
        quoteId: orderNumber,
        clientId: authUser?.id || buyerPhone,
        clientName: buyerName,
        clientMatricule: authUser?.matricule || (isClientPreview ? 'TEST-CL-APERCU' : 'CLIENT-CO'),
        clientPhone: buyerPhone,
        providerId: table.providerId || table.userId,
        providerName: table.sellerName,
        providerMatricule: table.sellerMatricule,
        providerPhone: isClientPreview ? '' : table.sellerPhone,
        service: `[Ciel Ouvert ${table.tableNumber}] ${product.name}`,
        description: `${isClientPreview ? '[SIMULATION TEST] ' : ''}Achat Marché Ciel Ouvert · ${product.name} × ${quantity} · Code retrait ${pickupCode} · Statut paiement: ${isClientPreview ? 'EN ATTENTE' : verifiedPaymentStatus}`,
        quantity,
        unitPriceCdf: product.priceCdf,
        amountCdf: totalAmountCdf,
        currency: 'CDF',
        paymentMethod: operator === 'M-Pesa' || operator === 'Orange Money' || operator === 'Airtel Money' ? operator : 'Mobile Money',
        tvaApplicable: false,
        beforePhotos: [],
        afterPhotos: [],
        locked: true,
        createdAt: nowIso,
      };
      db.invoices.unshift(invoice);

      order = {
        id: `${isClientPreview ? 'test-co-ord' : 'co-ord'}-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        orderNumber,
        tableId: table.id,
        tableNumber: table.tableNumber,
        sellerUserId: table.userId,
        sellerName: table.sellerName,
        sellerMatricule: table.sellerMatricule,
        sellerPhone: isClientPreview ? '' : table.sellerPhone,
        productId: product.id,
        productName: product.name,
        quantity,
        unitPriceCdf: product.priceCdf,
        totalAmountCdf,
        remainingAfterOrder,
        buyerUserId: authUser?.id,
        buyerName,
        buyerPhone,
        operator,
        transactionRef: isClientPreview ? `TEST-${transactionRef}` : transactionRef,
        paymentStatus: isClientPreview ? 'EN ATTENTE' : verifiedPaymentStatus,
        pickupCode,
        codeStatus: 'VALIDE',
        invoiceId: invoice.id,
        invoiceNumber,
        createdAt: nowIso,
        paidAt: !isClientPreview && verifiedPaymentStatus === 'PAYÉ' ? nowIso : '',
      };
      db.cielOuvertOrders.unshift(order);

      const fsOrdWrite = await writeCielOuvertOrderToFirestore(order);
      if (!fsOrdWrite.ok && fsOrdWrite.code !== 'SERVICE_ACCOUNT_MISSING' && fsOrdWrite.code !== 'FIREBASE_CONFIG_MISSING') {
        db.cielOuvertOrders = db.cielOuvertOrders.filter((o) => o.id !== order.id);
        db.invoices = db.invoices.filter((inv) => inv.id !== invoice.id);
        res.status(fsOrdWrite.httpStatus || 503).json({
          error: fsOrdWrite.error || 'Enregistrement Firestore de la commande non confirmé. Réessayez.',
          code: fsOrdWrite.code,
        });
        return;
      }
      if (verifiedPaymentStatus === 'PAYÉ') {
        await writeCielOuvertTableToFirestore(table);
      }

      recordTraceability({
        category: 'FACTURE',
        actorUserId: authUser?.id,
        actorName: buyerName,
        actorMatricule: authUser?.matricule,
        targetName: table.sellerName,
        targetMatricule: table.sellerMatricule,
        province: table.province,
        commune: table.commune,
        summary: `Achat Ciel Ouvert (${table.tableNumber}) : ${product.name} × ${quantity} (${totalAmountCdf.toLocaleString('fr-FR')} CDF) — Statut: ${order.paymentStatus} · Code ${pickupCode} · Facture ${invoiceNumber}.`,
        refCode: pickupCode,
      });
      saveDatabase();
    } finally {
      if (orderRefLock) releasePaymentRefLock(orderRefLock);
    }

    res.status(201).json({
      order,
      invoice,
      table: sanitizePublicCielOuvertTable(table),
      stockSummary:
        order.paymentStatus !== 'PAYÉ'
          ? 'En attente de validation du paiement (stock non débité)'
          : remainingAfterOrder === null
            ? `${product.soldQuantity} payé(s)`
            : remainingAfterOrder === 0
              ? 'Quantité vide / Épuisé'
              : `${product.soldQuantity} payés, ${remainingAfterOrder} restants`,
    });
  });

  // VÉRIFIER UN CODE (fonctionne MÊME APRÈS la fin du marché) -> 1re fois "Code valide", 2e fois "Code déjà utilisé"
  app.post('/api/ciel-ouvert/verify-code', requireAuth, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const rawCode = sanitizeText(req.body?.code || req.body?.pickupCode, 40).replace(/\s+/g, '').toUpperCase();
    if (!rawCode) {
      res.status(400).json({ valid: false, message: 'Entrez le code à vérifier.' });
      return;
    }
    const actor = db.users.find((u) => u.id === req.authUser!.id);
    const isAdmin = req.authUser!.role === 'ADMIN';
    const order = await hydrateCielOuvertOrderByCodeFromFirestore(rawCode, db);
    if (!order) {
      res.status(404).json({ valid: false, status: 'INCONNU', message: 'Code introuvable.' });
      return;
    }
    if (!isAdmin && order.sellerUserId !== req.authUser!.id) {
      res.status(403).json({ valid: false, message: 'Ce code appartient à une autre table vendeur.' });
      return;
    }
    if (order.codeStatus === 'UTILISÉ') {
      res.json({
        valid: false,
        alreadyUsed: true,
        status: 'DÉJÀ UTILISÉ',
        message: 'Code déjà utilisé',
        order,
      });
      return;
    }
    order.codeStatus = 'UTILISÉ';
    order.verifiedAt = new Date().toISOString();
    order.verifiedByName = actor?.name || 'Vendeur NAYOpro';
    saveDatabase();
    await writeCielOuvertOrderToFirestore(order);
    res.json({
      valid: true,
      alreadyUsed: false,
      status: 'VALIDE',
      message: 'Code valide',
      order,
    });
  });

  // ROUTE ADMIN 1/2 : VALIDATION MANUELLE RÉSERVATION DE TABLE CIEL OUVERT EN ATTENTE
  app.post(
    '/api/admin/ciel-ouvert/tables/:tableId/validate-payment',
    requireAuth,
    requireRole('ADMIN'),
    async (req: AuthenticatedRequest, res) => {
      if (!isBossCaller(req)) {
        res.status(403).json({ error: 'Action réservée exclusivement au Boss Admin.' });
        return;
      }
      const db = getDb();
      const table = await hydrateCielOuvertTableByIdFromFirestore(req.params.tableId, db);
      if (!table) {
        res.status(404).json({ error: 'Réservation de table introuvable.' });
        return;
      }
      const rawDecision = String(req.body?.decision || '').trim().toUpperCase();
      if (rawDecision !== 'VALIDER' && rawDecision !== 'REFUSER') {
        res.status(400).json({ error: 'Décision explicite requise : VALIDER ou REFUSER.' });
        return;
      }
      const refInput = sanitizeText(req.body?.transactionRef, 80) || table.transactionRef || '';
      const normRef = normalizePaymentRefKey(refInput);
      const adminNote = sanitizeText(req.body?.note, 260);
      const nowIso = new Date().toISOString();

      if (rawDecision === 'REFUSER') {
        table.status = 'SUSPENDU';
        table.paymentStatus = 'REFUSÉ';
        table.validatedAt = nowIso;
        table.validatedBy = 'Boss NAYOpro';
        addAdminLog(
          'Refus réservation Ciel Ouvert',
          `Table ${table.tableNumber} (${table.sellerName}) — ${adminNote || 'Paiement non confirmé'}`,
          'Boss NAYOpro',
          getClientIp(req)
        );
        recordTraceability({
          category: 'ABONNEMENT',
          actorName: 'Boss NAYOpro',
          actorMatricule: 'ADMIN-NAYO',
          targetName: table.sellerName,
          targetMatricule: table.sellerMatricule,
          summary: `Refus manuel réservation Table ${table.tableNumber} (${normRef || 'sans réf'}). ${adminNote}`.trim(),
          refCode: normRef || table.tableNumber,
        });
        saveDatabase();
        await writeCielOuvertTableToFirestore(table);
        broadcastLiveLobbyUpdate();
        res.json({ ok: true, table, decision: 'REFUSER' });
        return;
      }

      if (table.paymentStatus === 'PAYÉ' && table.status === 'ACTIF') {
        res.status(409).json({ error: 'Cette réservation de table est déjà validée.' });
        return;
      }
      if (!normRef || normRef.length < 4) {
        res.status(400).json({ error: 'Référence de paiement valide requise avant validation.' });
        return;
      }
      await Promise.all([
        syncCielOuvertTablesFromFirestore(db),
        syncCielOuvertOrdersFromFirestore(db),
      ]);
      const refLock = acquirePaymentRefLock(normRef);
      if (!refLock) {
        res.status(409).json({ error: 'Cette référence est déjà en cours de validation.' });
        return;
      }
      try {
        const conflict = findPaymentRefAcrossCollections(db, normRef, {
          excludeCollection: 'cielOuvertTables',
          excludeId: table.id,
        });
        if (conflict) {
          res.status(409).json({
            error: `Référence déjà utilisée dans ${conflict.collection} (${conflict.recordId}). Validation refusée.`,
            code: 'DUPLICATE_REF',
          });
          return;
        }
        const fDef = getEffectiveCielOuvertFormulaDef(db.cielOuvertSchedule, table.formulaId);
        const liveMinutes =
          table.formulaId === '24H' ? fDef.maxLiveMinutes * (table.durationDays || 1) : fDef.maxLiveMinutes;
        table.transactionRef = normRef;
        table.paymentStatus = 'PAYÉ';
        table.status = 'ACTIF';
        table.activationSource = 'ADMIN_MANUAL';
        table.validatedAt = nowIso;
        table.validatedBy = 'Boss NAYOpro';
        table.expiresAt = new Date(Date.now() + liveMinutes * 60000).toISOString();

        const provider = table.providerId
          ? db.providers.find((p) => p.id === table.providerId)
          : db.providers.find((p) => p.userId === table.userId);
        const linkedUser = db.users.find((u) => u.id === table.userId);
        const paidEndIso = new Date(Date.now() + 30 * 86400000).toISOString();
        if (provider) {
          provider.subscriptionStatus = 'ACTIF';
          provider.subscriptionStartAt = nowIso;
          provider.subscriptionEndAt = paidEndIso;
          provider.activationSource = 'ADMIN_MANUAL';
          provider.activatedAt = nowIso;
          provider.activatedBy = 'Admin NAYOpro (validation manuelle)';
        }
        if (linkedUser) {
          linkedUser.subscriptionStatus = 'ACTIF';
          linkedUser.subscriptionStartAt = nowIso;
          linkedUser.subscriptionEndAt = paidEndIso;
          linkedUser.activationSource = 'ADMIN_MANUAL';
          linkedUser.activatedAt = nowIso;
          linkedUser.activatedBy = 'Admin NAYOpro (validation manuelle)';
        }
        recordAccountActivationLog({
          targetUserId: table.userId,
          targetProviderId: provider?.id,
          targetName: table.sellerName,
          targetCategory: provider?.accountCategory || 'VENDEUR',
          source: 'ADMIN_MANUAL',
          actorName: 'Boss NAYOpro',
          reference: normRef,
          note: `Validation manuelle Table Ciel Ouvert ${table.tableNumber} (${table.pricePaidCdf} CDF)${adminNote ? ` — ${adminNote}` : ''}`,
        });
        addAdminLog(
          'Validation manuelle Table Ciel Ouvert',
          `Table ${table.tableNumber} (${table.sellerName}) — Réf ${normRef} [ADMIN_MANUAL]`,
          'Boss NAYOpro',
          getClientIp(req)
        );
        recordTraceability({
          category: 'ABONNEMENT',
          actorName: 'Boss NAYOpro',
          actorMatricule: 'ADMIN-NAYO',
          targetName: table.sellerName,
          targetMatricule: table.sellerMatricule,
          summary: `Validation manuelle ADMIN_MANUAL Table ${table.tableNumber} (${table.pricePaidCdf} CDF, Réf ${normRef}).`,
          refCode: normRef,
        });
        saveDatabase();
        await writeCielOuvertTableToFirestore(table);
        broadcastLiveLobbyUpdate();
        res.json({ ok: true, table, decision: 'VALIDER', validationSource: 'ADMIN_MANUAL' });
      } finally {
        releasePaymentRefLock(refLock);
      }
    }
  );

  // ROUTE ADMIN 2/2 : VALIDATION MANUELLE COMMANDE CIEL OUVERT EN ATTENTE
  app.post(
    '/api/admin/ciel-ouvert/orders/:orderId/validate-payment',
    requireAuth,
    requireRole('ADMIN'),
    async (req: AuthenticatedRequest, res) => {
      if (!isBossCaller(req)) {
        res.status(403).json({ error: 'Action réservée exclusivement au Boss Admin.' });
        return;
      }
      const db = getDb();
      const order = await hydrateCielOuvertOrderByIdFromFirestore(req.params.orderId, db);
      if (!order) {
        res.status(404).json({ error: 'Commande Ciel Ouvert introuvable.' });
        return;
      }
      const rawDecision = String(req.body?.decision || '').trim().toUpperCase();
      if (rawDecision !== 'VALIDER' && rawDecision !== 'REFUSER') {
        res.status(400).json({ error: 'Décision explicite requise : VALIDER ou REFUSER.' });
        return;
      }
      const refInput = sanitizeText(req.body?.transactionRef, 80) || order.transactionRef || '';
      const normRef = normalizePaymentRefKey(refInput);
      const adminNote = sanitizeText(req.body?.note, 260);
      const nowIso = new Date().toISOString();

      if (rawDecision === 'REFUSER') {
        if (order.paymentStatus === 'PAYÉ') {
          res.status(409).json({ error: 'Impossible de refuser une commande déjà validée PAYÉ.' });
          return;
        }
        order.paymentStatus = 'REFUSÉ';
        order.validatedAt = nowIso;
        order.validatedBy = 'Boss NAYOpro';
        order.validationSource = 'ADMIN_MANUAL';
        addAdminLog(
          'Refus commande Ciel Ouvert',
          `Commande ${order.orderNumber} (${order.buyerName}) — ${adminNote || 'Paiement non confirmé'}`,
          'Boss NAYOpro',
          getClientIp(req)
        );
        recordTraceability({
          category: 'FACTURE',
          actorName: 'Boss NAYOpro',
          actorMatricule: 'ADMIN-NAYO',
          targetName: order.buyerName,
          summary: `Refus manuel commande Ciel Ouvert ${order.orderNumber} (${normRef || 'sans réf'}). ${adminNote}`.trim(),
          refCode: order.orderNumber,
        });
        saveDatabase();
        await writeCielOuvertOrderToFirestore(order);
        res.json({ ok: true, order, decision: 'REFUSER' });
        return;
      }

      if (order.paymentStatus === 'PAYÉ') {
        res.status(409).json({ error: 'Cette commande est déjà validée PAYÉ.' });
        return;
      }
      if (!normRef || normRef.length < 4) {
        res.status(400).json({ error: 'Référence de paiement valide requise avant validation.' });
        return;
      }
      await Promise.all([
        syncCielOuvertTablesFromFirestore(db),
        syncCielOuvertOrdersFromFirestore(db),
      ]);
      const refLock = acquirePaymentRefLock(normRef);
      if (!refLock) {
        res.status(409).json({ error: 'Cette référence est déjà en cours de validation.' });
        return;
      }
      try {
        const conflict = findPaymentRefAcrossCollections(db, normRef, {
          excludeCollection: 'cielOuvertOrders',
          excludeId: order.id,
        });
        if (conflict) {
          res.status(409).json({
            error: `Référence déjà utilisée dans ${conflict.collection} (${conflict.recordId}). Validation refusée.`,
            code: 'DUPLICATE_REF',
          });
          return;
        }
        const table = await hydrateCielOuvertTableByIdFromFirestore(order.tableId, db);
        const product = table?.products.find((p) => p.id === order.productId);
        if (product && product.stockQuantity !== null) {
          const remaining = Math.max(0, product.stockQuantity - (product.soldQuantity || 0));
          if (order.quantity > remaining) {
            res.status(409).json({
              error: `Stock insuffisant pour valider la commande (${remaining} disponible(s) pour ${order.quantity} demandé(s)).`,
            });
            return;
          }
          product.soldQuantity = (product.soldQuantity || 0) + order.quantity;
          product.updatedAt = nowIso;
          order.remainingAfterOrder = Math.max(0, product.stockQuantity - product.soldQuantity);
        } else if (product) {
          product.soldQuantity = (product.soldQuantity || 0) + order.quantity;
          product.updatedAt = nowIso;
        }

        order.transactionRef = normRef;
        order.paymentStatus = 'PAYÉ';
        order.paidAt = nowIso;
        order.validatedAt = nowIso;
        order.validatedBy = 'Boss NAYOpro';
        order.validationSource = 'ADMIN_MANUAL';

        const inv = db.invoices.find((i) => i.id === order.invoiceId);
        if (inv) {
          inv.description = `${inv.description.replace(/Statut paiement:.*$/i, '').trim()} Statut paiement: PAYÉ (ADMIN_MANUAL)`;
        }

        addAdminLog(
          'Validation manuelle Commande Ciel Ouvert',
          `Commande ${order.orderNumber} (${order.totalAmountCdf.toLocaleString('fr-FR')} CDF) — Réf ${normRef} [ADMIN_MANUAL]`,
          'Boss NAYOpro',
          getClientIp(req)
        );
        recordTraceability({
          category: 'FACTURE',
          actorName: 'Boss NAYOpro',
          actorMatricule: 'ADMIN-NAYO',
          targetName: order.buyerName,
          summary: `Validation manuelle ADMIN_MANUAL commande ${order.orderNumber} (${order.totalAmountCdf.toLocaleString('fr-FR')} CDF, Réf ${normRef}).`,
          refCode: normRef,
        });
        saveDatabase();
        await Promise.all([
          writeCielOuvertOrderToFirestore(order),
          table && product ? writeCielOuvertTableToFirestore(table) : Promise.resolve(),
        ]);
        res.json({ ok: true, order, decision: 'VALIDER', validationSource: 'ADMIN_MANUAL' });
      } finally {
        releasePaymentRefLock(refLock);
      }
    }
  );
}
