import type { Request, Response } from 'express';
import { createApp } from '../src/app.js';
import { connectDatabase } from '../src/config/database.js';
import { seedDatabase } from '../src/seed.js';

let initializedApp: any = null;

async function bootstrap() {
  await connectDatabase();
  await seedDatabase();
  return createApp();
}

export default async function handler(req: Request, res: Response) {
  // Always attach CORS headers so preflights and error responses never trigger CORS blocks in browser
  const origin = (req.headers.origin as string) || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Requested-With,Accept');

  // Immediately respond to OPTIONS preflight without waiting for database bootstrap
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  try {
    if (!initializedApp) {
      initializedApp = await bootstrap();
    }

    // When running under @vercel/node, Vercel pre-consumes the stream and populates req.body.
    // Express's body-parser checks req._body; if falsy, it attempts to read the already-consumed stream.
    if ((req as any).body !== undefined && (req as any).body !== null) {
      (req as any)._body = true;
      if (typeof (req as any).body === 'string') {
        let rawStr = (req as any).body.trim();
        if (rawStr.charCodeAt(0) === 0xFEFF) {
          rawStr = rawStr.slice(1).trim();
        }
        try {
          (req as any).body = JSON.parse(rawStr);
        } catch {
          // Leave as raw string if not JSON
        }
      }
    }

    return initializedApp(req, res);
  } catch (error: any) {
    console.error('[Vercel Serverless Error]:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: error?.message || 'Failed to initialize serverless application',
      },
    });
  }
}
