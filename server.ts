import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  mapScannerError,
  parseAcademicCalendarImage,
  parseTimetableImage,
} from './api/_lib/scannerService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '20mb' }));

  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/ads.txt', (_req, res) => {
    const raw = String(
      process.env.ADSENSE_PUBLISHER_ID ||
        process.env.VITE_ADSENSE_CLIENT_ID ||
        ''
    ).trim();
    const pubMatch = raw.match(/(?:ca-)?(pub-\d{10,24})/);
    if (!pubMatch) {
      res.status(404).type('text/plain').send('ads.txt not configured.');
      return;
    }
    res
      .status(200)
      .type('text/plain')
      .send(`google.com, ${pubMatch[1]}, DIRECT, f08c47fec0942fa0\n`);
  });

  app.post('/api/parse-timetable', async (req, res) => {
    try {
      const result = await parseTimetableImage(
        (req.body || {}) as {
          imageBase64?: string;
          mimeType?: string;
          hint?: string;
        }
      );
      res.json(result);
    } catch (err: unknown) {
      const mapped = mapScannerError(err, 'Failed to analyze timetable photo.');
      console.error('Timetable parse error:', mapped.error);
      res.status(mapped.status).json({ error: mapped.error });
    }
  });

  app.post('/api/parse-academic-calendar', async (req, res) => {
    try {
      const result = await parseAcademicCalendarImage(
        (req.body || {}) as {
          imageBase64?: string;
          mimeType?: string;
          hint?: string;
        }
      );
      res.json(result);
    } catch (err: unknown) {
      const mapped = mapScannerError(
        err,
        'Failed to analyze academic calendar photo.'
      );
      console.error('Calendar parse error:', mapped.error);
      res.status(mapped.status).json({ error: mapped.error });
    }
  });

  app.use('/api', (req, res) => {
    res.status(405).json({
      error: `Scanner API requires POST (${req.method} received on ${req.originalUrl}). Please refresh this tab or open the app in a new tab.`,
    });
  });

  app.use(
    '/api',
    (
      err: { status?: number; type?: string; message?: string },
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      if (err?.type === 'entity.too.large' || err?.status === 413) {
        res.status(413).json({
          error:
            'Image file is too large to upload. Please crop the timetable or choose a smaller photo.',
        });
        return;
      }
      res.status(err?.status || 500).json({
        error: err?.message || 'Unexpected server error while scanning.',
      });
    }
  );

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const transformed = await vite.transformRequest('/@vite/client');
        if (!transformed) return next();
        const patched = transformed.code.replace(
          /const createWebSocketModuleRunnerTransport = \(options\) => \{[\s\S]*?\n\};\s*(?=\/\/ src\/shared\/pretty-format\.ts)/,
          'const createWebSocketModuleRunnerTransport = () => ({ connect() {}, disconnect() {}, send() {} });\n'
        );
        res.type('application/javascript').send(patched);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BUNK server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
