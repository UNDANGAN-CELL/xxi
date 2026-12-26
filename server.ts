import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_VOICES = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);
const ALLOWED_LANGUAGES = new Set(['id-ID', 'en-US']);
const MAX_TEXT_LENGTH = 600;
const MAX_STYLE_LENGTH = 120;

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

function getStatusCode(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const record = err as Record<string, unknown>;
  if (typeof record.status === 'number') return record.status;
  if (typeof record.statusCode === 'number') return record.statusCode;
  if (typeof record.code === 'number') return record.code;
  const nested = record.error;
  if (nested && typeof nested === 'object') {
    const code = (nested as Record<string, unknown>).code;
    if (typeof code === 'number') return code;
  }
  return undefined;
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err ?? '');
}

async function generateTtsWithRetry(params: {
  text: string;
  voice: string;
  language: string;
  style: string;
}) {
  const inputItem: {
    type: 'text';
    text: string;
    annotations?: Array<{ type: 'speech_metadata'; style: string }>;
  } = {
    type: 'text',
    text: params.text,
  };
  if (params.style) {
    inputItem.annotations = [{ type: 'speech_metadata', style: params.style }];
  }

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [inputItem],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [{ language: params.language, voice: params.voice }],
        },
        store: false,
      });
    } catch (err) {
      lastError = err;
      const status = getStatusCode(err);
      const isTransient = status === 502 || status === 503 || status === 504;
      if (!isTransient || attempt === 1) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600));
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  app.post('/api/audio-director', express.json({ limit: '18mb' }), async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({ error: 'GEMINI_API_KEY belum diatur. Tambahkan kunci Gemini pada Settings > Secrets.' });
      return;
    }
    const body = req.body && typeof req.body === 'object' ? req.body as Record<string, unknown> : {};
    const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64 : '';
    if (!audioBase64 || audioBase64.length > 17_000_000) {
      res.status(400).json({ error: 'Data audio kosong atau terlalu besar setelah konversi. Coba audio yang lebih pendek.' });
      return;
    }
    const prompt = `Analisis audio berbahasa Indonesia ini sebagai sutradara animasi 2D/2.5D. Dengarkan seluruh audio, jangan mengarang dialog. Buat JSON valid saja dengan bentuk: {"summary": string, "durationSec": number, "segments": [{"start": number, "end": number, "speaker": string, "text": string, "event": string, "emotion": string, "visual": string}], "scriptText": string, "notes": string[]}. Segmen harus berurutan, timestamp dalam detik dari awal audio, mulai dan akhir mendekati waktu ucapan/suara sebenarnya. Pisahkan dialog per pembicara dan efek suara/jeda penting. Jika nama pembicara tidak jelas gunakan "Pembicara 1", jangan menebak identitas. emotion singkat dalam bahasa Indonesia. visual adalah arahan aksi/ekspresi yang bisa dilakukan karakter. Untuk scriptText gunakan hanya nama karakter resmi berikut bila cocok: Sunny, Sari, Budi, Dewi, Raka, Pak Darma, Sapi Moli, Burung Pipit, Ikan Koki, Polisi, Tentara, Dokter, Perawat, Pemadam, Satpam, Guru, Koki, Petani, Pekerja Proyek, Driver Ojol, Hakim, Pedagang, Anak SD, Nenek, Kucing Oren. Latar resmi: depan rumah, dalam rumah, ruang tamu, kamar tidur, dapur, ruang kerja, pinggir jalan, pasar, warung, kelas sekolah, halaman sekolah, taman kota, sawah, pantai, hutan tropis, kelir wayang, langit siang, malam, studio gelap. Jangan gunakan nama karakter/latar/properti di luar daftar. scriptText harus berupa baris parser polos, dimulai satu baris latar:, dialog format Nama: "...", aksi singkat. Jangan menambahkan timestamp di scriptText; timestamp ada di segments. Jika karakter tidak dapat dipastikan, gunakan nama karakter paling netral hanya jika masuk akal dan catat ketidakpastian pada notes. Panjang naskah mengikuti audio, bukan target jumlah baris.`;
    try {
      const interaction = await audioAi.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'audio/wav', data: audioBase64 } }, { text: prompt }] }],
        config: { responseMimeType: 'application/json' },
      });
      const raw = interaction.text || '';
      const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
      const parsed = JSON.parse(cleaned);
      if (!parsed || !Array.isArray(parsed.segments)) throw new Error('Format analisis tidak lengkap.');
      res.json(parsed);
    } catch (err) {
      console.error('[Audio Director error]', getErrorMessage(err));
      const status = getStatusCode(err);
      if (status === 429) res.status(429).json({ error: 'Kuota Gemini sedang penuh. Tunggu sebentar lalu coba lagi.' });
      else if (status === 401 || status === 403) res.status(403).json({ error: 'GEMINI_API_KEY tidak valid atau tidak memiliki akses.' });
      else res.status(502).json({ error: 'Gemini gagal menganalisis audio. Coba lagi atau gunakan audio yang lebih pendek.' });
    }
  });

  app.post('/api/tts', express.json({ limit: '16kb' }), async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'GEMINI_API_KEY belum diatur di server. Tambahkan kunci di Settings > Secrets.',
      });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const rawText = typeof body.text === 'string' ? body.text.trim() : '';
    if (!rawText) {
      res.status(400).json({ error: 'Teks dialog tidak boleh kosong.' });
      return;
    }
    if (rawText.length > MAX_TEXT_LENGTH) {
      res.status(400).json({
        error: `Teks dialog terlalu panjang (maksimal ${MAX_TEXT_LENGTH} karakter).`,
      });
      return;
    }

    const requestedVoice = typeof body.voice === 'string' ? body.voice.trim() : 'Puck';
    const voice = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : 'Puck';

    const requestedLang = typeof body.language === 'string' ? body.language.trim() : 'id-ID';
    const language = ALLOWED_LANGUAGES.has(requestedLang) ? requestedLang : 'id-ID';

    const rawStyle = typeof body.style === 'string' ? body.style : '';
    const style = rawStyle
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .trim()
      .slice(0, MAX_STYLE_LENGTH);

    try {
      const interaction = await generateTtsWithRetry({
        text: rawText,
        voice,
        language,
        style,
      });

      const outputAudio = (interaction as unknown as {
        output_audio?: { data?: string; mime_type?: string };
        outputs?: Array<{ type?: string; data?: string; mime_type?: string }>;
      });

      let audioBase64 = outputAudio.output_audio?.data;
      let mimeType = outputAudio.output_audio?.mime_type || 'audio/wav';

      if (!audioBase64 && Array.isArray(outputAudio.outputs)) {
        const audioPart = outputAudio.outputs.find((o) => o.type === 'audio' && typeof o.data === 'string');
        if (audioPart) {
          audioBase64 = audioPart.data;
          mimeType = audioPart.mime_type || mimeType;
        }
      }

      if (!audioBase64) {
        res.status(502).json({
          error: 'Server suara AI tidak mengembalikan data audio. Silakan coba lagi.',
        });
        return;
      }

      const safeMime = /^audio\/[a-z0-9.+-]+$/i.test(mimeType) ? mimeType : 'audio/wav';
      res.json({
        audioDataUrl: `data:${safeMime};base64,${audioBase64}`,
        mimeType: safeMime,
      });
    } catch (err) {
      const status = getStatusCode(err);
      const msg = getErrorMessage(err).toLowerCase();
      console.error('[TTS error]', status, getErrorMessage(err));

      if (status === 429 || msg.includes('quota') || msg.includes('rate limit')) {
        res.status(429).json({
          error: 'Batas permintaan suara AI tercapai. Tunggu sebentar lalu coba lagi.',
        });
        return;
      }
      if (status === 401 || status === 403 || msg.includes('api key') || msg.includes('api_key_invalid')) {
        res.status(403).json({
          error: 'Kunci API suara AI tidak valid atau ditolak. Periksa GEMINI_API_KEY di Settings > Secrets.',
        });
        return;
      }
      if (status === 400) {
        res.status(400).json({
          error: 'Permintaan suara AI ditolak. Coba persingkat atau ubah kalimat dialog.',
        });
        return;
      }
      res.status(502).json({
        error: 'Gagal membuat suara AI saat ini. Silakan coba lagi beberapa saat lagi.',
      });
    }
  });

  if (IS_PROD) {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
