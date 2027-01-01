// VERROU BOSS - NE JAMAIS MODIFIER SANS ORDRE DU BOSS - Voir ADMIN_LOCK.md - Ne jamais perdre fichiers, clients, vues, visites, panneaux, TV.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { registerNayoProCoreRoutes } from './server/nayoproCoreRoutes.ts';
import { recordServerRuntimeError } from './server/controlCenterRule28.ts';
import { registerAdminOpsRoutes } from './server/routes-admin-ops.ts';
import { registerAdminRoutes } from './server/routes-admin.ts';
import { registerBibliothequeRoutes } from './server/routes-bibliotheque.ts';
import { registerPhase3Routes } from './server/routes-phase3.ts';
import { registerPhase4Routes } from './server/routes-phase4.ts';
import { registerPhase5Routes } from './server/routes-phase5.ts';
import { registerChatRoutes } from './server/routes-chat.ts';
import { registerCielOuvertRoutes } from './server/routes-ciel-ouvert.ts';
import { registerCommerceRoutes } from './server/routes-commerce.ts';
import { registerEmployeeRoutes } from './server/routes-employees.ts';
import { registerPubsRoutes } from './server/routes-pubs.ts';
import { registerR32SettingsRoutes } from './server/routes-r32-settings.ts';
import { registerRule33MeritRoutes } from './server/routes-r33-merit.ts';
import { registerStripeRoutes } from './server/routes-stripe.ts';
import { registerUsersRoutes } from './server/routes-users.ts';
import {
  PORT,
  apiRateLimiter,
  autoMigrateResendKeyToDb,
  detectCountryHeaderSync,
  getClientIp,
  isSecretAdminRequestPath,
  notifyAdminClientEvent,
  optionalAuth,
  planetarySecurityMiddleware,
  requireAuth,
  requireRole,
  sanitizeText,
  sendResendEmail,
  startDailyBackupScheduler,
  unblockBossOnStartup,
} from './server/serverContext.ts';
import { ensureAdminAccount, getDb, recordTraceability } from './server/store.ts';

export async function createApp(
  options: { includeFrontend?: boolean; httpServer?: http.Server } = {}
): Promise<express.Express> {
  const { includeFrontend = true, httpServer } = options;
  const app = express();
  const trustProxyEnv = process.env.TRUST_PROXY?.trim();
  if (trustProxyEnv === 'false' || trustProxyEnv === '0') {
    app.set('trust proxy', false);
  } else if (trustProxyEnv && /^\d+$/.test(trustProxyEnv)) {
    app.set('trust proxy', Number(trustProxyEnv));
  } else {
    app.set('trust proxy', 1);
  }
  app.disable('x-powered-by');

  try {
    const initialDb = getDb();
    ensureAdminAccount();
    unblockBossOnStartup(initialDb);
    autoMigrateResendKeyToDb(initialDb);
  } catch (err) {
    console.error('Erreur initialisation db/migration:', err);
  }

  // Redirection HTTPS en production & en-têtes de sécurité stricts
  app.use((req, res, next) => {
    if (
      process.env.NODE_ENV === 'production' &&
      req.headers['x-forwarded-proto'] === 'http' &&
      (req.method === 'GET' || req.method === 'HEAD') &&
      !req.path.startsWith('/api')
    ) {
      const host = req.headers.host;
      if (host) {
        res.redirect(301, `https://${host}${req.originalUrl}`);
        return;
      }
    }
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self)');
    if (isSecretAdminRequestPath(req.path)) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    }
    next();
  });

  const LARGE_JSON_PREFIXES = [
    '/api/auth/register',
    '/api/client/upgrade',
    '/api/admin/data/import',
    '/api/admin/ads',
    '/api/admin/posters',
    '/api/admin/site-settings',
    '/api/admin/partners',
    '/api/admin/materials',
    '/api/provider/ads',
    '/api/provider/subscription-proof',
    '/api/provider/level2-verify',
    '/api/seller/products',
    '/api/quotes',
    '/api/problem-requests',
    '/api/espace',
    '/api/jobs/',
    '/api/ciel-ouvert',
    '/api/admin/ciel-ouvert',
    '/api/admin/r32-settings',
  ];
  const standardJsonParser = express.json({ limit: '2mb' });
  const largeJsonParser = express.json({ limit: '60mb' });
  const stripeRawParser = express.raw({ type: 'application/json', limit: '2mb' });
  app.use((req, res, next) => {
    if (req.path === '/api/stripe/webhook') {
      if (req.readableEnded && req.body !== undefined) {
        (req as Request & { rawBody?: Buffer }).rawBody = Buffer.isBuffer(req.body)
          ? req.body
          : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body));
        next();
        return;
      }
      stripeRawParser(req, res, (err) => {
        if (err) {
          res.status(400).json({ error: 'Corps webhook Stripe invalide.' });
          return;
        }
        if (Buffer.isBuffer(req.body)) {
          (req as Request & { rawBody?: Buffer }).rawBody = req.body;
        }
        next();
      });
      return;
    }
    if (req.path === '/api/admin/media/upload/chunk' || req.path === '/api/media/upload/chunk') {
      next();
      return;
    }
    // Compatibilité Vercel/proxy si le corps JSON a déjà été lu en amont
    if (req.body !== undefined && req.readableEnded) {
      if (typeof req.body === 'string' && req.body.trim()) {
        try {
          req.body = JSON.parse(req.body);
        } catch {
          res.status(400).json({ error: 'Corps JSON invalide.' });
          return;
        }
      }
      next();
      return;
    }
    const useLarge = LARGE_JSON_PREFIXES.some((prefix) => req.path.startsWith(prefix));
    (useLarge ? largeJsonParser : standardJsonParser)(req, res, (err) => {
      if (err) {
        const status =
          (err as { status?: number; type?: string }).status === 413 ||
          (err as { type?: string }).type === 'entity.too.large'
            ? 413
            : 400;
        res.status(status).json({
          error:
            status === 413
              ? 'Fichier photo trop lourd pour le serveur (max 10 Mo par photo). Veuillez choisir une photo plus légère.'
              : 'Corps JSON invalide.',
        });
        return;
      }
      next();
    });
  });
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    next();
  });
  app.use('/api', planetarySecurityMiddleware);
  app.use('/api', apiRateLimiter);

  // ========================
  // SANTÉ SERVEUR (HEALTHCHECK)
  // ========================
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      status: 'healthy',
      service: 'nayopro-api',
      timestamp: new Date().toISOString(),
    });
  });

  const serverStartupBuildId =
    process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) ||
    process.env.GITHUB_SHA?.slice(0, 12) ||
    `srv-${Date.now()}`;
  const serverStartupTime = new Date().toISOString();
  app.get('/api/version', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    try {
      const versionFile = path.resolve(process.cwd(), 'dist', 'version.json');
      if (fs.existsSync(versionFile)) {
        const parsed = JSON.parse(fs.readFileSync(versionFile, 'utf8')) as {
          buildId?: string;
          buildTime?: string;
        };
        if (parsed?.buildId) {
          res.json({ ok: true, buildId: parsed.buildId, buildTime: parsed.buildTime || serverStartupTime });
          return;
        }
      }
    } catch {
      // fallback to startup id
    }
    res.json({ ok: true, buildId: serverStartupBuildId, buildTime: serverStartupTime });
  });

  // Routes intégrées NAYO.PRO : Assistant Chat (Double Gardien + 3 coups) + Commerce Mondial Escrow 80/20
  registerNayoProCoreRoutes(app, {
    requireAuth,
    optionalAuth,
    requireRole,
    getClientIp,
    sanitizeText,
    detectCountryHeader: detectCountryHeaderSync,
    sendEmail: sendResendEmail,
    notifyAdminEvent: notifyAdminClientEvent,
    recordTrace: recordTraceability,
  });

  // Modules applicatifs découpés (< 200 Ko par fichier)
  registerUsersRoutes(app);
  registerChatRoutes(app);
  registerPubsRoutes(app);
  registerCommerceRoutes(app);
  registerAdminRoutes(app);
  registerAdminOpsRoutes(app);
  registerEmployeeRoutes(app);
  registerCielOuvertRoutes(app, httpServer);
  registerR32SettingsRoutes(app);
  registerRule33MeritRoutes(app);
  registerBibliothequeRoutes(app);
  registerPhase3Routes(app);
  registerPhase4Routes(app);
  registerPhase5Routes(app);
  registerStripeRoutes(app);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Route API introuvable.' });
  });

  if (includeFrontend) {
    // Vite Dev Middleware ou Serveur Statique Production
    if (process.env.NODE_ENV !== 'production') {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        plugins: [
          {
            name: 'nayopro-disable-hmr-ws-client',
            enforce: 'post',
            transform(code, id) {
              const cleanId = id.split('?')[0].replace(/\\/g, '/');
              if (cleanId.endsWith('/vite/dist/client/client.mjs') || cleanId.endsWith('/@vite/client')) {
                const startMarker = 'const transport = normalizeModuleRunnerTransport((() => {';
                const endMarker = 'let willUnload = false;';
                const startIdx = code.indexOf(startMarker);
                const endIdx = code.indexOf(endMarker, startIdx);
                if (startIdx !== -1 && endIdx !== -1) {
                  const replacement =
                    'const transport = normalizeModuleRunnerTransport({\n' +
                    '  async connect() {},\n' +
                    '  async disconnect() {},\n' +
                    '  send() {},\n' +
                    '});\n';
                  return {
                    code: code.slice(0, startIdx) + replacement + code.slice(endIdx),
                    map: null,
                  };
                }
              }
              return null;
            },
          },
        ],
        server: {
          middlewareMode: true,
          hmr: false,
          ws: false,
          allowedHosts: true,
        },
        appType: 'spa',
      });
      // Sécurité Règle 26/27/29 : bloquer l'accès HTTP direct aux dossiers/fichiers privés serveur avant Vite dev middleware
      const BLOCKED_DEV_PATH_RE =
        /^\/(?:data|server|backups|\.backups|\.restore-points|nayopro-backups-vault|uploads|private_uploads|scripts|\.aistudio)(?:\/|$)|^\/(?:server\.ts|firestore\.rules\.test\.ts|ADMIN_LOCK\.md|BOSS_RULES\.md|VERSIONS_CODE\.md|security_spec\.md|walkthrough\.md|Dockerfile|eslint\.config\.js|firebase\.json)$|^\/\.env|^\/(?:firestore|storage)\.rules$|^\/firebase-blueprint\.json$|^\/(?:package|tsconfig|vercel|VERSION_REGISTRY)(?:-lock)?\.json$|^\/bun\.lockb?$/i;
      app.use((req, res, next) => {
        let decodedPath = req.path;
        try {
          decodedPath = decodeURIComponent(req.path);
        } catch {
          res.status(400).type('text/plain').send('Requête invalide');
          return;
        }
        if (BLOCKED_DEV_PATH_RE.test(decodedPath) || decodedPath.includes('..')) {
          res.status(403).type('text/plain').send('Accès interdit');
          return;
        }
        next();
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(process.cwd(), 'dist');
      const distIndexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(distIndexPath)) {
        app.use(
          express.static(distDir, {
            setHeaders: (res, filePath) => {
              if (
                filePath.endsWith('index.html') ||
                filePath.endsWith('sw.js') ||
                filePath.endsWith('version.json')
              ) {
                res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
                res.setHeader('Pragma', 'no-cache');
                res.setHeader('Expires', '0');
              } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
                res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
              }
            },
          })
        );
        app.get('*', (req, res) => {
          if (req.path.startsWith('/api/')) {
            res.status(404).json({ error: 'API non trouvée' });
            return;
          }
          if (
            req.path.startsWith('/assets/') ||
            /\.(?:css|js|mjs|map|woff2?|ttf|png|jpe?g|svg|webp|ico|webmanifest)$/i.test(req.path)
          ) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
            res.status(404).type('text/plain').send('Ressource statique introuvable');
            return;
          }
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
          res.setHeader('Pragma', 'no-cache');
          res.setHeader('Expires', '0');
          if (isSecretAdminRequestPath(req.path)) {
            res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
            try {
              const html = fs.readFileSync(distIndexPath, 'utf8');
              const injected = html.replace(
                '</head>',
                '    <meta name="nayopro-admin-gate" content="1" />\n    <meta name="robots" content="noindex, nofollow, noarchive" />\n  </head>'
              );
              res.type('html').send(injected);
              return;
            } catch {
              // fallback to static sendFile
            }
          }
          res.sendFile(distIndexPath);
        });
      } else {
        app.get('/', (_req, res) => {
          res.json({ ok: true, status: 'healthy', service: 'nayopro-api' });
        });
        app.use((_req, res) => {
          res.status(404).json({ error: 'Ressource introuvable.' });
        });
      }
    }
  } else {
    app.get('/', (_req, res) => {
      res.json({ ok: true, status: 'healthy', service: 'nayopro-api' });
    });
    app.use((_req, res) => {
      res.status(404).json({ error: 'Ressource introuvable.' });
    });
  }

  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    recordServerRuntimeError(`HTTP ${req.method} ${req.path}`, err);
    console.error('Unhandled Express error:', req.method, req.path, err);
    if (res.headersSent) return;
    if (req.path.startsWith('/api')) {
      res.status(500).json({ error: 'Erreur interne du serveur.' });
      return;
    }
    res.status(500).send('Erreur interne du serveur.');
  });

  return app;
}

async function startServer(): Promise<void> {
  const includeFrontend = process.env.INCLUDE_FRONTEND !== 'false';
  const httpServer = http.createServer();
  const app = await createApp({ includeFrontend, httpServer });
  httpServer.on('request', app);
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`NAYOpro serveur actif sur http://0.0.0.0:${PORT}`);
    const bootTimer = setTimeout(() => {
      startDailyBackupScheduler();
    }, 100);
    if (typeof bootTimer.unref === 'function') bootTimer.unref();
  });

  process.on('unhandledRejection', (reason) => {
    recordServerRuntimeError('unhandledRejection', reason);
    console.error('[NAYOPRO] unhandledRejection:', reason);
  });
  process.on('uncaughtExceptionMonitor', (err) => {
    recordServerRuntimeError('uncaughtException', err);
  });
}

if (process.env.NAYOPRO_NO_LISTEN !== '1') {
  startServer().catch((err) => {
    console.error('Échec démarrage serveur NAYOpro:', err);
    process.exit(1);
  });
}
