import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { createZipArchive, type ZipEntryInput } from './src/utils/zipBuilder.ts';
import { getAndroidGitHubTemplateFiles } from './src/data/androidProjectTemplate.ts';
import { resolveTranslatePair, type TranslateSourceLang } from './src/engine/releaseNotes.ts';
import {
  parseGoogleTranslateResponse,
  type TranslatorProviderId,
} from './src/engine/translatorProviders.ts';
import {
  buildGeminiModelChain,
  extractGeminiFallbackReason,
  getGeminiModelOption,
  isFallbackableGeminiError,
  type GeminiModelId,
} from './src/engine/geminiModels.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getGeminiAudioClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const sharedAi = getGeminiClient();
const audioAi = getGeminiAudioClient();

interface PredictBody {
  textBeforeCursor?: string;
  currentWord?: string;
  lastIncomingMessage?: string;
  scenarioTitle?: string;
  language?: 'ru' | 'en';
  tone?: 'casual' | 'work' | 'concise';
  model?: string;
  autoFallback?: boolean;
}

interface RewriteBody {
  text?: string;
  language?: 'ru' | 'en';
  tone?: 'casual' | 'work' | 'concise';
  model?: string;
  autoFallback?: boolean;
}

interface TranslateBody {
  text?: string;
  sourceLang?: TranslateSourceLang;
  targetLang?: 'ru' | 'en';
  providers?: TranslatorProviderId[];
  model?: string;
  autoFallback?: boolean;
}

interface VoiceDictateBody {
  rawTranscript?: string;
  audioBase64?: string;
  audioMimeType?: string;
  textBeforeCursor?: string;
  lastIncomingMessage?: string;
  language?: 'ru' | 'en';
  tone?: 'casual' | 'work' | 'concise';
  contactNames?: string[];
  model?: string;
  autoFallback?: boolean;
}

interface PredictPayload {
  nextWords: string[];
  smartCorrection: string | null;
  quickReplies: string[];
  usedModel?: GeminiModelId;
  fallbackFromModel?: GeminiModelId | null;
  fallbackReason?: string | null;
}

const PREDICT_CACHE_TTL_MS = 5 * 60 * 1000;
const PREDICT_CACHE_MAX_ENTRIES = 100;
const predictCache = new Map<string, { expiresAt: number; data: PredictPayload }>();

function readPredictCache(key: string): PredictPayload | null {
  const entry = predictCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    predictCache.delete(key);
    return null;
  }
  return entry.data;
}

function writePredictCache(key: string, data: PredictPayload): void {
  if (predictCache.size >= PREDICT_CACHE_MAX_ENTRIES) {
    const oldestKey = predictCache.keys().next().value;
    if (oldestKey !== undefined) {
      predictCache.delete(oldestKey);
    }
  }
  predictCache.set(key, {
    expiresAt: Date.now() + PREDICT_CACHE_TTL_MS,
    data,
  });
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  let extracted = raw;
  try {
    const parsed = JSON.parse(raw) as { error?: { code?: number; message?: string } };
    if (parsed?.error?.message) {
      extracted = parsed.error.message;
    }
  } catch {
    // not JSON, keep raw
  }

  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('high demand')) {
    return {
      status: 503,
      message: 'Сервер ИИ временно перегружен — работает локальный словарь',
    };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Превышена квота ИИ-запросов — работает локальный словарь',
    };
  }
  if (raw.includes('403') || raw.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'Проверьте GEMINI_API_KEY в Settings > Secrets',
    };
  }
  if (raw.includes('400') || raw.includes('INVALID_ARGUMENT')) {
    return {
      status: 400,
      message: 'Некорректные параметры запроса к ИИ',
    };
  }
  void extracted;
  return {
    status: 502,
    message: 'Ошибка обращения к сервису ИИ — работает локальный словарь',
  };
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const RATE_CLEANUP_INTERVAL_MS = 60_000;
let lastRateCleanup = Date.now();

function createRateLimiter(maxRequests: number, windowMs: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const now = Date.now();
    if (now - lastRateCleanup > RATE_CLEANUP_INTERVAL_MS) {
      lastRateCleanup = now;
      for (const [k, v] of rateBuckets.entries()) {
        if (now > v.resetAt) rateBuckets.delete(k);
      }
    }
    const clientKey = `${req.path}:${req.ip || req.socket.remoteAddress || 'unknown'}`;
    const existing = rateBuckets.get(clientKey);
    if (!existing || now > existing.resetAt) {
      rateBuckets.set(clientKey, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (existing.count >= maxRequests) {
      res.status(429).json({
        error: 'Слишком много запросов — попробуйте чуть позже',
        code: 'RATE_LIMITED',
      });
      return;
    }
    existing.count += 1;
    next();
  };
}

async function generateWithRetry(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI['models']['generateContent']>[0]
) {
  try {
    return await ai.models.generateContent(params);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('503') || msg.includes('UNAVAILABLE')) {
      await new Promise((r) => setTimeout(r, 450));
      return await ai.models.generateContent(params);
    }
    throw err;
  }
}

async function runWithModelFallback<T>(
  rawModel: unknown,
  autoFallback: boolean,
  runner: (modelId: GeminiModelId) => Promise<T>
): Promise<{
  result: T;
  usedModel: GeminiModelId;
  fallbackFromModel: GeminiModelId | null;
  fallbackReason: string | null;
}> {
  const chain = buildGeminiModelChain(rawModel, autoFallback);
  let lastErr: unknown = new Error('No Gemini model available');
  let fallbackFromModel: GeminiModelId | null = null;
  let fallbackReason: string | null = null;
  for (let i = 0; i < chain.length; i += 1) {
    const modelId = chain[i];
    try {
      const result = await runner(modelId);
      return {
        result,
        usedModel: modelId,
        fallbackFromModel: i > 0 ? fallbackFromModel : null,
        fallbackReason: i > 0 ? fallbackReason : null,
      };
    } catch (err: unknown) {
      lastErr = err;
      const formatted = formatGeminiError(err);
      const rawMsg = err instanceof Error ? err.message : String(err ?? '');
      const hasNext = i < chain.length - 1;
      if (!hasNext || !isFallbackableGeminiError(formatted.status, rawMsg)) {
        throw err;
      }
      if (!fallbackFromModel) {
        fallbackFromModel = modelId;
        fallbackReason = extractGeminiFallbackReason(formatted.status, rawMsg);
      }
    }
  }
  throw lastErr;
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), payment=()');
    next();
  });

  const smallJson = express.json({ limit: '64kb' });
  const audioJson = express.json({ limit: '4mb' });
  const predictLimiter = createRateLimiter(60, 60_000);
  const rewriteLimiter = createRateLimiter(20, 60_000);
  const translateLimiter = createRateLimiter(30, 60_000);
  const voiceLimiter = createRateLimiter(20, 60_000);
  const exportLimiter = createRateLimiter(6, 60_000);

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(getGeminiClient()),
    });
  });

  app.post('/api/predict', predictLimiter, smallJson, async (req, res) => {
    const body = (req.body ?? {}) as PredictBody;
    const textBeforeCursor = String(body.textBeforeCursor ?? '').slice(-400);
    const currentWord = String(body.currentWord ?? '').slice(0, 48);
    const lastIncomingMessage = String(body.lastIncomingMessage ?? '').slice(0, 400);
    const scenarioTitle = String(body.scenarioTitle ?? 'Диалог').slice(0, 80);
    const language = body.language === 'en' ? 'en' : 'ru';
    const tone = body.tone === 'work' || body.tone === 'concise' ? body.tone : 'casual';

    const autoFallback = body.autoFallback !== false;
    const modelChainKey = buildGeminiModelChain(body.model, autoFallback).join(',');

    const cacheKey = JSON.stringify([
      language,
      tone,
      modelChainKey,
      scenarioTitle,
      lastIncomingMessage,
      textBeforeCursor,
      currentWord,
    ]);
    const cached = readPredictCache(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY не настроен. Локальный движок предиктивного ввода продолжает работу.',
        code: 'AI_NOT_CONFIGURED',
      });
      return;
    }

    const langLabel = language === 'ru' ? 'Russian' : 'English';
    const toneLabel =
      tone === 'work'
        ? 'polite and professional'
        : tone === 'concise'
          ? 'brief and direct'
          : 'natural everyday conversational';

    const prompt = [
      `Active keyboard language: ${langLabel}.`,
      `Desired writing style: ${toneLabel}.`,
      `App context: ${scenarioTitle}.`,
      lastIncomingMessage ? `Incoming message being replied to: "${lastIncomingMessage}"` : '',
      `Text already typed before cursor: "${textBeforeCursor}"`,
      currentWord ? `Partial word currently being typed: "${currentWord}"` : 'Cursor is at the start of a new word.',
      '',
      'Generate:',
      '1) nextWords: 5 distinct single-word predictions in the active language that naturally complete currentWord (if non-empty, every item MUST start with currentWord or be its exact typo correction) OR naturally follow textBeforeCursor.',
      '2) smartCorrection: if currentWord or the immediately preceding word has an obvious typo or wrong keyboard layout, return the single corrected word; otherwise null.',
      '3) quickReplies: 2 short natural reply continuations (2-5 words each) in the active language suitable for the incoming message.',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const {
        result: response,
        usedModel,
        fallbackFromModel,
        fallbackReason,
      } = await runWithModelFallback(
        body.model,
        autoFallback,
        (modelId) => {
          const level =
            getGeminiModelOption(modelId).thinkingLevel === 'minimal'
              ? ThinkingLevel.MINIMAL
              : ThinkingLevel.LOW;
          return generateWithRetry(ai, {
            model: modelId,
            contents: prompt,
            config: {
              systemInstruction:
                'You are an ultra-fast Android mobile keyboard predictive typing engine (BlackBerry Keyboard successor). Return strictly valid JSON matching the schema. Never include punctuation inside nextWords unless essential, keep words crisp and natural.',
              thinkingConfig: { thinkingLevel: level },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  nextWords: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: 'Up to 5 single-word predictions in active language.',
                  },
                  smartCorrection: {
                    type: Type.STRING,
                    nullable: true,
                    description: 'Corrected spelling of current/last word if misspelled, else null.',
                  },
                  quickReplies: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: 'Up to 2 short contextual continuations (2-5 words).',
                  },
                },
                required: ['nextWords', 'quickReplies'],
              },
            },
          });
        }
      );

      const raw = (response.text ?? '{}').trim();
      const parsed = JSON.parse(raw) as {
        nextWords?: string[];
        smartCorrection?: string | null;
        quickReplies?: string[];
      };

      const payload: PredictPayload = {
        nextWords: Array.isArray(parsed.nextWords)
          ? parsed.nextWords.map((w) => String(w).trim()).filter(Boolean).slice(0, 5)
          : [],
        smartCorrection:
          typeof parsed.smartCorrection === 'string' && parsed.smartCorrection.trim()
            ? parsed.smartCorrection.trim()
            : null,
        quickReplies: Array.isArray(parsed.quickReplies)
          ? parsed.quickReplies.map((r) => String(r).trim()).filter(Boolean).slice(0, 2)
          : [],
        usedModel,
        fallbackFromModel,
        fallbackReason,
      };
      writePredictCache(cacheKey, payload);
      res.json(payload);
    } catch (err: unknown) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
        code: 'AI_UPSTREAM_ERROR',
      });
    }
  });

  app.post('/api/rewrite', rewriteLimiter, smallJson, async (req, res) => {
    const body = (req.body ?? {}) as RewriteBody;
    const text = String(body.text ?? '').trim().slice(0, 800);
    const language = body.language === 'en' ? 'en' : 'ru';
    const tone = body.tone === 'work' || body.tone === 'concise' ? body.tone : 'casual';

    if (!text) {
      res.status(400).json({ error: 'Введите текст для ИИ-корректуры.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY не настроен. Настройте ключ в Settings > Secrets.',
      });
      return;
    }

    const langLabel = language === 'ru' ? 'Russian' : 'English';
    const toneDesc =
      tone === 'work'
        ? 'clean, polite professional tone'
        : tone === 'concise'
          ? 'tight, clear and concise phrasing'
          : 'natural, warm conversational tone';

    try {
      const autoFallback = body.autoFallback !== false;
      const {
        result: response,
        usedModel,
        fallbackFromModel,
        fallbackReason,
      } = await runWithModelFallback(
        body.model,
        autoFallback,
        (modelId) => {
          const level =
            getGeminiModelOption(modelId).thinkingLevel === 'minimal'
              ? ThinkingLevel.MINIMAL
              : ThinkingLevel.LOW;
          return generateWithRetry(ai, {
            model: modelId,
            contents: `Proofread, fix typos/punctuation, and lightly polish this message in ${langLabel} with a ${toneDesc}. Preserve the exact intent and keep length similar:\n\n"${text}"`,
            config: {
              systemInstruction:
                'You are a mobile keyboard smart proofreader. Return JSON with improvedText only.',
              thinkingConfig: { thinkingLevel: level },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  improvedText: { type: Type.STRING },
                },
                required: ['improvedText'],
              },
            },
          });
        }
      );

      const parsed = JSON.parse((response.text ?? '{}').trim()) as { improvedText?: string };
      res.json({
        improvedText: parsed.improvedText?.trim() || text,
        usedModel,
        fallbackFromModel,
        fallbackReason,
      });
    } catch (err: unknown) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/translate', translateLimiter, smallJson, async (req, res) => {
    const body = (req.body ?? {}) as TranslateBody;
    const text = String(body.text ?? '').trim().slice(0, 800);
    if (!text) {
      res.status(400).json({ error: 'Введите текст для перевода.' });
      return;
    }

    const rawSource: TranslateSourceLang =
      body.sourceLang === 'ru' || body.sourceLang === 'en' ? body.sourceLang : 'auto';
    const rawTarget = body.targetLang === 'ru' || body.targetLang === 'en' ? body.targetLang : undefined;
    const pair = resolveTranslatePair(text, rawSource, rawTarget);
    const srcName = pair.source === 'ru' ? 'Russian' : 'English';
    const dstName = pair.target === 'ru' ? 'Russian' : 'English';

    const allowedWebProviders = new Set<TranslatorProviderId>(['ai', 'google_web']);
    const requestedChain: TranslatorProviderId[] = Array.isArray(body.providers)
      ? Array.from(
          new Set(
            body.providers.filter(
              (p): p is TranslatorProviderId => typeof p === 'string' && allowedWebProviders.has(p as TranslatorProviderId)
            )
          )
        )
      : ['ai', 'google_web'];

    if (requestedChain.length === 0) {
      res.status(400).json({
        error: 'Все веб-движки перевода отключены. Включите Gemini или Google онлайн в «Расширениях».',
        code: 'NO_PROVIDER_ENABLED',
      });
      return;
    }

    const translateWithGoogleWeb = async (): Promise<string | null> => {
      const endpoint = new URL('https://translate.googleapis.com/translate_a/single');
      endpoint.searchParams.set('client', 'gtx');
      endpoint.searchParams.set('sl', pair.source);
      endpoint.searchParams.set('tl', pair.target);
      endpoint.searchParams.set('dt', 't');
      endpoint.searchParams.set('q', text);
      const upstream = await fetch(endpoint.toString(), {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(6000),
      });
      if (!upstream.ok) return null;
      const json = (await upstream.json()) as unknown;
      return parseGoogleTranslateResponse(json);
    };

    let lastError = 'Не удалось перевести текст.';
    let lastStatus = 502;
    let firstFailureReason: string | null = null;

    for (const provider of requestedChain) {
      if (provider === 'ai') {
        const ai = getGeminiClient();
        if (!ai) {
          firstFailureReason ??= 'ai_not_configured';
          lastError = 'GEMINI_API_KEY не настроен.';
          lastStatus = 503;
          continue;
        }
        try {
          const autoFallback = body.autoFallback !== false;
          const {
            result: interaction,
            usedModel,
            fallbackFromModel,
            fallbackReason: modelFallbackReason,
          } = await runWithModelFallback(
            body.model,
            autoFallback,
            (modelId) =>
              ai.interactions.create({
                model: modelId,
                system_instruction:
                  'You are a fast, accurate mobile keyboard translator for Russian and English. Translate naturally preserving tone, punctuation, numbers, emojis, and proper names. Return strict JSON with translatedText only.',
                input: `Translate from ${srcName} to ${dstName}:\n\n${text}`,
                response_format: {
                  type: 'text',
                  mime_type: 'application/json',
                  schema: {
                    type: 'object',
                    properties: {
                      translatedText: { type: 'string' },
                    },
                    required: ['translatedText'],
                  },
                },
                generation_config: {
                  thinking_level: getGeminiModelOption(modelId).thinkingLevel,
                },
                store: false,
              })
          );

          const parsed = JSON.parse((interaction.output_text ?? '{}').trim()) as {
            translatedText?: string;
          };
          const translatedText = parsed.translatedText?.trim();
          if (translatedText) {
            res.json({
              translatedText,
              detectedSourceLang: pair.source,
              targetLang: pair.target,
              usedProvider: 'ai',
              usedModel,
              fallbackFromModel,
              modelFallbackReason,
              fallbackReason: firstFailureReason,
            });
            return;
          }
          firstFailureReason ??= 'ai_empty';
          lastError = 'Пустой ответ от переводчика ИИ.';
          lastStatus = 502;
        } catch (err: unknown) {
          const formatted = formatGeminiError(err);
          firstFailureReason ??= formatted.status === 429 ? 'ai_rate_limited' : 'ai_error';
          lastError = formatted.message;
          lastStatus = formatted.status;
        }
      } else if (provider === 'google_web') {
        try {
          const translatedText = await translateWithGoogleWeb();
          if (translatedText) {
            res.json({
              translatedText,
              detectedSourceLang: pair.source,
              targetLang: pair.target,
              usedProvider: 'google_web',
              fallbackReason: firstFailureReason,
            });
            return;
          }
          firstFailureReason ??= 'google_web_unavailable';
          lastError = 'Google Переводчик временно недоступен.';
          lastStatus = 502;
        } catch {
          firstFailureReason ??= 'google_web_error';
          lastError = 'Не удалось связаться с Google Переводчиком.';
          lastStatus = 502;
        }
      }
    }

    res.status(lastStatus).json({
      error: lastError,
      code: 'TRANSLATE_FAILED',
    });
  });

  app.post('/api/voice-dictate', voiceLimiter, audioJson, async (req, res) => {
    const body = (req.body ?? {}) as VoiceDictateBody;
    const rawTranscriptInput = String(body.rawTranscript ?? '').trim().slice(0, 1200);
    const audioBase64 = String(body.audioBase64 ?? '').replace(/^data:[^;]+;base64,/, '').trim();
    if (audioBase64 && !/^[A-Za-z0-9+/=\r\n]+$/.test(audioBase64)) {
      res.status(400).json({ error: 'Некорректный формат аудиоданных.' });
      return;
    }
    const audioMimeTypeRaw = String(body.audioMimeType ?? 'audio/webm').split(';')[0].trim();
    const allowedAudioMimes = new Set([
      'audio/webm',
      'audio/wav',
      'audio/mp3',
      'audio/mpeg',
      'audio/ogg',
      'audio/mp4',
      'audio/aac',
    ]);
    const audioMimeType = allowedAudioMimes.has(audioMimeTypeRaw) ? audioMimeTypeRaw : 'audio/webm';
    const textBeforeCursor = String(body.textBeforeCursor ?? '').slice(-400);
    const lastIncomingMessage = String(body.lastIncomingMessage ?? '').slice(0, 400);
    const language = body.language === 'en' ? 'en' : 'ru';
    const tone = body.tone === 'work' || body.tone === 'concise' ? body.tone : 'casual';
    const contactNames = Array.isArray(body.contactNames)
      ? body.contactNames.map((n) => String(n).trim()).filter(Boolean).slice(0, 30)
      : [];

    if (!rawTranscriptInput && !audioBase64) {
      res.status(400).json({ error: 'Нет текста или аудио для голосовой диктовки.' });
      return;
    }

    const ai = sharedAi ?? getGeminiClient();
    const audioClient = audioAi ?? getGeminiAudioClient();
    if (!ai || !audioClient) {
      res.status(503).json({
        error: 'GEMINI_API_KEY не настроен. Работает локальный голосовой ввод.',
        code: 'AI_NOT_CONFIGURED',
      });
      return;
    }

    const langLabel = language === 'ru' ? 'Russian' : 'English';
    const toneDesc =
      tone === 'work'
        ? 'polite professional tone'
        : tone === 'concise'
          ? 'brief and direct tone'
          : 'natural everyday conversational tone';

    try {
      let transcript = rawTranscriptInput;
      if (audioBase64) {
        const transcribeInteraction = await audioClient.interactions.create({
          model: 'gemini-3.5-transcribe',
          input: [
            {
              type: 'audio',
              data: audioBase64,
              mime_type: audioMimeType,
            },
            {
              type: 'text',
              text: `Transcribe the spoken ${langLabel} dictation verbatim. Preserve proper names if present: ${contactNames.join(', ') || 'none'}. Return only the recognized speech text.`,
            },
          ],
          store: false,
        });
        transcript = (transcribeInteraction.output_text ?? '').trim();
        if (!transcript) {
          res.json({ rawTranscript: '', refinedText: '' });
          return;
        }
      }

      const contextPrompt = [
        `Target language: ${langLabel}.`,
        `Style: ${toneDesc}.`,
        lastIncomingMessage ? `Incoming chat message context: "${lastIncomingMessage}"` : '',
        textBeforeCursor ? `Text already before cursor: "${textBeforeCursor}"` : 'Field is empty before cursor.',
        contactNames.length > 0 ? `Known contact names (prefer exact spelling if spoken): ${contactNames.join(', ')}` : '',
        `Raw dictated speech: "${transcript}"`,
        '',
        'Instructions:',
        '1. Convert spoken punctuation commands (e.g., "запятая", "точка", "вопросительный знак", "новая строка", "comma", "period", "question mark") into punctuation marks.',
        '2. Restore proper punctuation, sentence capitalization, and fix speech recognition homophones/typos using the message context and contact names.',
        '3. Keep the speaker meaning and wording faithful without adding extra sentences. Keep capitalization natural for continuing from textBeforeCursor.',
      ]
        .filter(Boolean)
        .join('\n');

      const autoFallback = body.autoFallback !== false;
      const {
        result: polishInteraction,
        usedModel,
        fallbackFromModel,
        fallbackReason,
      } = await runWithModelFallback(
        body.model,
        autoFallback,
        (modelId) =>
          ai.interactions.create({
            model: modelId,
            system_instruction:
              'You are a Pixel-grade Gemini Voice Typing formatter inside a mobile keyboard. Return strict JSON matching the schema with refinedText only.',
            input: contextPrompt,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  refinedText: { type: 'string' },
                },
                required: ['refinedText'],
              },
            },
            generation_config: {
              thinking_level: getGeminiModelOption(modelId).thinkingLevel,
            },
            store: false,
          })
      );

      const parsed = JSON.parse((polishInteraction.output_text ?? '{}').trim()) as {
        refinedText?: string;
      };
      const refinedText = parsed.refinedText?.trim() || transcript;

      res.json({
        rawTranscript: transcript,
        refinedText,
        usedModel,
        fallbackFromModel,
        fallbackReason,
      });
    } catch (err: unknown) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
        code: 'AI_UPSTREAM_ERROR',
      });
    }
  });

  app.get('/api/export-project', exportLimiter, (_req, res) => {
    try {
      const entries: ZipEntryInput[] = getAndroidGitHubTemplateFiles().map((entry) => {
        const abs = path.join(__dirname, entry.path);
        return fs.existsSync(abs)
          ? { path: entry.path, content: fs.readFileSync(abs) }
          : entry;
      });
      const rootFiles = [
        '.env.example',
        '.gitignore',
        'index.html',
        'metadata.json',
        'package.json',
        'server.ts',
        'tsconfig.json',
        'vite.config.ts',
      ];
      for (const rel of rootFiles) {
        const abs = path.join(__dirname, rel);
        if (fs.existsSync(abs)) {
          entries.push({ path: rel, content: fs.readFileSync(abs) });
        }
      }

      const collectDir = (dirAbs: string, prefix: string) => {
        if (!fs.existsSync(dirAbs)) return;
        const items = fs.readdirSync(dirAbs, { withFileTypes: true });
        for (const item of items) {
          if (item.name.startsWith('.') || item.name === 'node_modules') continue;
          const full = path.join(dirAbs, item.name);
          const relPath = `${prefix}/${item.name}`;
          if (item.isDirectory()) {
            collectDir(full, relPath);
          } else {
            entries.push({ path: relPath, content: fs.readFileSync(full) });
          }
        }
      };

      collectDir(path.join(__dirname, 'src'), 'src');
      const zipBytes = createZipArchive(entries);

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="berrytype-github-project-v0.0.33.zip"'
      );
      res.send(Buffer.from(zipBytes));
    } catch {
      res.status(500).json({ error: 'Ошибка сборки архива проекта' });
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`BerryType server listening on http://0.0.0.0:${PORT}`);
  });
}

createApp();
