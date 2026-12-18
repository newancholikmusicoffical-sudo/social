import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import {
  handleBackupRequest,
  handleMediaRequest,
  handleStatusRequest,
  handleUploadRequest,
} from './api/_telefyHandlers.ts';

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');
  app.set('trust proxy', true);

  // Mount Telefy multipart upload route BEFORE express.json() so multipart stream stays intact
  app.post('/api/telefy/upload', (req, res) => {
    void handleUploadRequest(req, res);
  });

  app.use(express.json({ limit: '20mb' }));

  app.get('/api/telefy/status', (req, res) => {
    void handleStatusRequest(req, res);
  });

  app.get('/api/telefy/backup', (req, res) => {
    void handleBackupRequest(req, res);
  });

  app.post('/api/telefy/backup', (req, res) => {
    void handleBackupRequest(req, res);
  });

  app.get('/api/telefy/media/:fileId', (req, res) => {
    void handleMediaRequest(req, res, req.params.fileId);
  });

  app.head('/api/telefy/media/:fileId', (req, res) => {
    void handleMediaRequest(req, res, req.params.fileId);
  });

  app.delete('/api/telefy/media/:fileId', (req, res) => {
    void handleMediaRequest(req, res, req.params.fileId);
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Esomaz server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
