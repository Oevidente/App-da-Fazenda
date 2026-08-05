import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { parseNFeQRCode } from './src/lib/nfeParser.ts';

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '15mb' }));

  // API Route: Processamento local e gratuito de notas e comprovantes (SEM chamadas de IA pagas)
  app.post('/api/scan-invoice', async (req, res) => {
    try {
      const { imageBase64, qrText } = req.body;

      let extractedData = await parseNFeQRCode(qrText || '');

      if (imageBase64 && !qrText) {
        extractedData.notes = 'Foto do comprovante de nota fiscal anexada com sucesso';
      }

      return res.json({
        success: true,
        data: extractedData,
      });
    } catch (err: any) {
      console.error('Erro no processamento da nota:', err);
      return res.status(500).json({ error: 'Erro ao processar comprovante.' });
    }
  });

  // Vite Middleware for Dev, Static Serving for Production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Servidor rodando em http://localhost:${PORT}`);
  });
}

startServer();
