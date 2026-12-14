import type { IncomingMessage, ServerResponse } from 'node:http';
import type express from 'express';

process.env.NAYOPRO_NO_LISTEN = '1';

let appPromise: Promise<express.Express> | null = null;

async function getServerlessApp(): Promise<express.Express> {
  if (!appPromise) {
    appPromise = import('../server.ts')
      .then((mod) => mod.createApp({ includeFrontend: false }))
      .catch((err) => {
        appPromise = null;
        throw err;
      });
  }
  return appPromise;
}

type VercelReq = IncomingMessage & {
  url?: string;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
};

function normalizeServerlessRequestUrl(req: VercelReq): string {
  const rawUrl = req.url || '/';
  if (rawUrl.startsWith('/api/') && !rawUrl.startsWith('/api/[...path]')) {
    return rawUrl;
  }
  if (rawUrl.startsWith('/media/')) {
    return rawUrl;
  }

  const headerUrl =
    (typeof req.headers['x-vercel-original-url'] === 'string' && req.headers['x-vercel-original-url']) ||
    (typeof req.headers['x-matched-path'] === 'string' && req.headers['x-matched-path']) ||
    '';
  if (headerUrl && (headerUrl.startsWith('/api/') || headerUrl.startsWith('/media/')) && !headerUrl.includes('[...path]')) {
    const qIdx = rawUrl.indexOf('?');
    const querySuffix = qIdx >= 0 && !headerUrl.includes('?') ? rawUrl.slice(qIdx) : '';
    return `${headerUrl}${querySuffix}`;
  }

  const rawPathParam = req.query?.['...path'] ?? req.query?.path;
  if (rawPathParam) {
    const segments = Array.isArray(rawPathParam) ? rawPathParam : [rawPathParam];
    const cleanSegments = segments.map((s) => String(s).replace(/^\/+|\/+$/g, '')).filter(Boolean);
    if (cleanSegments.length > 0) {
      return `/api/${cleanSegments.join('/')}`;
    }
  }

  return rawUrl;
}

export default async function handler(req: VercelReq, res: ServerResponse): Promise<void> {
  try {
    req.url = normalizeServerlessRequestUrl(req);
    const app = await getServerlessApp();
    await new Promise<void>((resolve, reject) => {
      res.once('finish', resolve);
      res.once('close', resolve);
      (app as unknown as (r: IncomingMessage, s: ServerResponse, next: (err?: unknown) => void) => void)(
        req,
        res,
        (err?: unknown) => {
          if (err) reject(err);
          else resolve();
        }
      );
    });
  } catch (err) {
    console.error('Vercel serverless API handler error:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'Erreur interne du serveur API.' }));
    }
  }
}
