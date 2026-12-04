import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import nodemailer from 'nodemailer';
import { fileURLToPath } from 'url';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3100);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STATE_FILE = path.join(__dirname, 'data', 'state.json');

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const SOURCE_CONFIG = {
  threads: {
    label: 'Threads',
    query: '(site:threads.com OR site:threads.net)'
  },
  telegram: {
    label: 'Telegram',
    query: 'site:t.me'
  },
  vk: {
    label: 'VK',
    query: 'site:vk.com'
  },
  freelance: {
    label: 'Freelance',
    query: '(site:freelancehunt.com/project OR site:kwork.ru/projects)'
  },
  jobs: {
    label: 'Jobs',
    query: '(site:hh.kz OR site:linkedin.com/posts)'
  }
};

const INTENT_TERMS = [
  'ищу', 'нужен', 'нужна', 'нужно', 'требуется', 'кто сделает', 'кто может сделать',
  'посоветуйте', 'заказать', 'исполнитель', 'фрилансер', 'разработчик', 'дизайнер', 'монтажер', 'монтажёр',
  'іздеймін', 'керек', 'маман керек', 'жасайтын адам', 'жасап беретін', 'тапсырыс', 'әзірлеуші', 'дизайнер керек'
];

const SERVICE_TERMS = [
  'лендинг', 'landing', 'сайт', 'website', 'web design', 'веб дизайн', 'веб-дизайн', 'дизайн сайта',
  'ai video', 'ии видео', 'нейросеть видео', 'нейровидео', 'reels', 'рилс', 'монтаж', 'video editor',
  'ai фото', 'ии фото', 'нейрофото', 'генерация фото', 'чат бот', 'чат-бот', 'chatbot',
  'автоматизация', 'tilda', 'figma', 'react', 'frontend', 'front-end', 'ai creator', 'ai креатор'
];

const KZ_TERMS = ['казахстан', 'алматы', 'астана', 'шымкент', 'kz', 'қазақстан', 'қазақ'];

const KAZAKH_BUYER_TERMS = [
  'сайт керек', 'лендинг керек', 'дизайнер керек', 'веб дизайнер керек', 'әзірлеуші керек',
  'программист керек', 'монтажер керек', 'монтаж керек', 'ии видео керек', 'ai видео керек',
  'ии видео жасап', 'ai видео жасап', 'кім жасап бере алады', 'кім жасап береді', 'жасап бере аласыз',
  'жасап беретін адам', 'маман іздеймін', 'адам іздеймін', 'тапсырыс бар', 'чат бот керек', 'бот керек'
];

const ONE_OFF_TERMS = [
  'разово', 'разовый', 'разовая', 'на один проект', 'на проект', 'за проект', 'под проект',
  'нужно сделать', 'надо сделать', 'сделать сайт', 'сделать лендинг', 'сделать ролик', 'один ролик',
  '1 ролик', 'проектная работа', 'единоразово', 'срочно', 'сегодня', 'до завтра', 'на этой неделе',
  'бір рет', 'бір жоба', 'жобаға', 'жоба үшін', 'жасап беру', 'жасап беретін', 'бір видео', 'бір ролик',
  'сайт жасап', 'лендинг жасап', 'видео жасап', 'тапсырыс'
];

const FULLTIME_TERMS = [
  'вакансия', 'полная занятость', 'полный рабочий день', 'в штат', 'штатный', 'офисная работа',
  'график 5/2', 'график 6/1', 'зарплата в месяц', 'оклад', 'стажировка', 'трудоустройство',
  'full time', 'full-time', 'permanent position', 'постоянная работа', 'долгосрочная вакансия',
  'тұрақты жұмыс', 'толық жұмыс күні', 'штатқа', 'айлық жалақы'
];

const PROVIDER_TERMS = [
  'мы создаем', 'мы создаём', 'мы делаем', 'разрабатываем сайты', 'разработка сайтов',
  'создаем сайты', 'создаём сайты', 'делаем сайты', 'предлагаем услуги', 'наши услуги',
  'оказываем услуги', 'закажите', 'обращайтесь', 'наша команда', 'продумаем', 'разработаем',
  'сделаем для вас', 'если вам нужно разработать', 'если вам нужен сайт', 'портфолио',
  'пишите в директ', 'пишите нам', 'оставьте заявку', 'заказать сайт'
];

const STRONG_BUYER_TERMS = [
  'ищу ', 'нужен ', 'нужна ', 'нужно ', 'требуется ', 'кто сделает', 'кто может сделать',
  'посоветуйте', 'ищем ', 'ищу человека', 'ищу специалиста', 'ищу разработчика', 'ищу дизайнера',
  'ищу монтажера', 'ищу монтажёра', 'керек', 'іздеймін', 'маман керек'
];

function readState() {
  try {
    const saved = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    const legacySent = Array.isArray(saved.sentUrls) ? saved.sentUrls : [];
    return {
      ...saved,
      sentEmailUrls: Array.isArray(saved.sentEmailUrls) ? saved.sentEmailUrls : legacySent,
      sentTelegramUrls: Array.isArray(saved.sentTelegramUrls) ? saved.sentTelegramUrls : [],
      telegramChatId: saved.telegramChatId || null,
      totalEmailsSent: Number(saved.totalEmailsSent || 0),
      totalTelegramMessages: Number(saved.totalTelegramMessages || 0)
    };
  } catch {
    return {
      sentEmailUrls: [],
      sentTelegramUrls: [],
      telegramChatId: null,
      lastAutoScan: null,
      lastAutoResult: null,
      lastEmail: null,
      lastTelegram: null,
      lastError: null,
      totalEmailsSent: 0,
      totalTelegramMessages: 0
    };
  }
}

function writeState(state) {
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
}

let state = readState();
let autoScanRunning = false;
let nextAutoScanAt = null;

function hasKazakhLanguage(text = '') {
  const t = String(text).toLowerCase();
  return /[әіңғүұқөһ]/i.test(t) || KAZAKH_BUYER_TERMS.some(x => t.includes(x));
}

function projectType(text = '') {
  const t = String(text).toLowerCase();
  const oneOffHits = ONE_OFF_TERMS.filter(x => t.includes(x)).length;
  const fulltimeHits = FULLTIME_TERMS.filter(x => t.includes(x)).length;
  if (oneOffHits > fulltimeHits) return 'Разовый проект';
  if (fulltimeHits > 0) return 'Похоже на вакансию';
  return 'Проект / уточнить';
}

function textScore(text = '') {
  const t = text.toLowerCase();
  let score = 0;
  const intentHits = INTENT_TERMS.filter(x => t.includes(x)).length;
  const serviceHits = SERVICE_TERMS.filter(x => t.includes(x)).length;
  const kzHits = KZ_TERMS.filter(x => t.includes(x)).length;
  const providerHits = PROVIDER_TERMS.filter(x => t.includes(x)).length;
  const strongBuyerHits = STRONG_BUYER_TERMS.filter(x => t.includes(x)).length;
  const kazakhBuyerHits = KAZAKH_BUYER_TERMS.filter(x => t.includes(x)).length;
  const oneOffHits = ONE_OFF_TERMS.filter(x => t.includes(x)).length;
  const fulltimeHits = FULLTIME_TERMS.filter(x => t.includes(x)).length;

  score += Math.min(intentHits * 18, 45);
  score += Math.min(serviceHits * 12, 35);
  score += Math.min(kzHits * 6, 12);
  if (/\b(срочно|сегодня|asap|бюджет|оплата|стоимость|цена|₸|тенге|руб|₽|usd|\$)\b/i.test(t)) score += 8;

  // Казахоязычные запросы имеют специальный приоритет.
  if (hasKazakhLanguage(t)) score += 18;
  score += Math.min(kazakhBuyerHits * 10, 24);

  // Разовые заказы выше постоянных вакансий.
  score += Math.min(oneOffHits * 8, 24);
  if (fulltimeHits) score -= Math.min(30 + fulltimeHits * 10, 60);

  // Сильно понижаем исполнителей, которые сами рекламируют услуги.
  if (providerHits) score -= Math.min(providerHits * 24, 72);
  if (strongBuyerHits >= 2) score += 8;

  return Math.max(1, Math.min(100, score));
}

function parseRelativeAgeMinutes(dateText = '') {
  const raw = String(dateText || '').trim().toLowerCase();
  if (!raw) return null;
  if (/^(just now|now|только что|сейчас|қазір|жаңа ғана|moments? ago)$/.test(raw)) return 0;

  const n = Number((raw.match(/\d+(?:[.,]\d+)?/) || [])[0]?.replace(',', '.'));
  if (!Number.isFinite(n)) return null;

  if (/(sec|second|сек|секунд)/i.test(raw)) return n / 60;
  if (/(min|minute|мин|минут|минут бұрын)/i.test(raw)) return n;
  if (/(hour|hr|час|сағат)/i.test(raw)) return n * 60;
  if (/(day|дн|день|дня|күн)/i.test(raw)) return n * 1440;
  return null;
}

function freshnessLabel(dateText = '', freshness = 'hour') {
  const mins = parseRelativeAgeMinutes(dateText);
  if (mins != null) {
    if (mins < 1) return 'только что';
    if (mins < 60) return `${Math.max(1, Math.round(mins))} мин назад`;
    return `${Math.round(mins / 60 * 10) / 10} ч назад`;
  }
  if (freshness === 'hour') return '≤ 1 часа (Google filter)';
  if (freshness === 'three_hours') return '≤ 3 часов (Google filter)';
  if (freshness === 'day') return '≤ 24 часов';
  return dateText || 'время не указано';
}

function normalizeResult(item, source, freshness = 'hour') {
  const title = item.title || 'Без названия';
  const snippet = item.snippet || item.description || '';
  const date = item.date || '';
  const text = `${title} ${snippet}`;
  const ageMinutes = parseRelativeAgeMinutes(date);
  return {
    id: Buffer.from(item.link || `${source}-${title}`).toString('base64url').slice(0, 24),
    title,
    snippet,
    url: item.link,
    date,
    ageMinutes,
    freshnessLabel: freshnessLabel(date, freshness),
    source,
    sourceLabel: SOURCE_CONFIG[source]?.label || source,
    languagePriority: hasKazakhLanguage(text) ? 'KZ' : 'RU/OTHER',
    projectType: projectType(text),
    score: textScore(text)
  };
}

async function serperSearch(q, num = 10, { tbs = '', hl = 'ru' } = {}) {
  const key = process.env.SERPER_API_KEY;
  if (!key) throw new Error('SERPER_API_KEY не указан в .env');
  const payload = { q, gl: 'kz', hl, num, autocorrect: false };
  if (tbs) payload.tbs = tbs;
  const res = await fetch('https://google.serper.dev/search', {
    method: 'POST',
    headers: {
      'X-API-KEY': key,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Serper ${res.status}: ${txt.slice(0, 250)}`);
  }
  return res.json();
}

function buildKeywordBlock(custom, lang) {
  const customPart = custom?.trim();
  if (customPart) return `(${customPart})`;

  if (lang === 'kk') {
    return '("сайт керек" OR "сайт жасап беретін" OR "сайт жасап бере аласыз" OR "кім сайт жасап бере алады" OR "лендинг керек" OR "веб дизайнер керек" OR "дизайнер іздеймін" OR "әзірлеуші керек" OR "программист керек" OR "ии видео керек" OR "AI видео керек" OR "кім ии видео жасап бере алады" OR "кім AI видео жасап бере алады" OR "монтажер керек" OR "монтаж керек" OR "чат бот керек" OR "бот жасап беретін")';
  }
  if (lang === 'ru') {
    return '("ищу разработчика" OR "нужен сайт" OR "нужен лендинг" OR "кто сделает сайт" OR "кто сможет сделать сайт" OR "ищу веб дизайнера" OR "ищу дизайнера" OR "ищу монтажера" OR "нужно AI видео" OR "нужно ии видео" OR "кто сделает AI видео" OR "ищу AI креатора" OR "нужен чат бот")';
  }
  return '("сайт керек" OR "кім сайт жасап бере алады" OR "лендинг керек" OR "дизайнер керек" OR "әзірлеуші керек" OR "ии видео керек" OR "кім ии видео жасап бере алады" OR "монтажер керек" OR "чат бот керек" OR "ищу разработчика" OR "нужен сайт" OR "нужен лендинг" OR "кто сделает сайт" OR "ищу дизайнера" OR "ищу монтажера" OR "нужно AI видео" OR "ищу AI креатора" OR "нужен чат бот")';
}

function freshnessTbs(freshness) {
  if (freshness === 'hour') return 'qdr:h';
  // Google не имеет отдельного qdr:3h, поэтому для 3 часов используем custom date fallback в пост-фильтре;
  // базовый SERP всё равно ограничиваем сутками.
  if (freshness === 'three_hours') return 'qdr:d';
  if (freshness === 'day') return 'qdr:d';
  if (freshness === 'week') return 'qdr:w';
  if (freshness === 'month') return 'qdr:m';
  return '';
}

function maxAgeMinutesForFreshness(freshness) {
  if (freshness === 'hour') return 60;
  if (freshness === 'three_hours') return 180;
  if (freshness === 'day') return 1440;
  if (freshness === 'week') return 10080;
  if (freshness === 'month') return 44640;
  return null;
}

function passesFreshness(result, freshness) {
  const max = maxAgeMinutesForFreshness(freshness);
  if (max == null) return true;
  // Если Google вернул распознаваемый возраст, применяем строгий контроль.
  // Если даты нет, доверяем tbs-фильтру Google, иначе потеряем много свежих Threads-постов.
  if (result.ageMinutes == null) return true;
  return result.ageMinutes <= max + 5;
}

async function searchLeads({
  query = '',
  sources = ['threads', 'telegram', 'vk', 'freelance'],
  lang = 'all',
  freshness = 'hour',
  minScore = 25,
  maxPerQuery = 10
} = {}) {
  const selected = sources.filter(s => SOURCE_CONFIG[s]);
  if (!selected.length) throw new Error('Выберите хотя бы один источник');

  const locale = '(Казахстан OR Қазақстан OR Алматы OR Астана OR Шымкент OR Kazakhstan OR kz)';
  const tbs = freshnessTbs(freshness);
  const tasks = [];

  for (const source of selected) {
    if (query?.trim()) {
      const fullQuery = `${SOURCE_CONFIG[source].query} ${buildKeywordBlock(query, lang)} ${locale}`;
      tasks.push({ source, language: lang, fullQuery, promise: serperSearch(fullQuery, maxPerQuery, { tbs, hl: lang === 'kk' ? 'kk' : 'ru' }) });
      continue;
    }

    // В RU+KZ режиме делаем отдельный казахский поиск. Это не даёт русским результатам
    // вытеснять казахские из первых позиций Google.
    if (lang === 'all' || lang === 'kk') {
      const qKz = `${SOURCE_CONFIG[source].query} ${buildKeywordBlock('', 'kk')} ${locale}`;
      tasks.push({ source, language: 'kk', fullQuery: qKz, promise: serperSearch(qKz, maxPerQuery, { tbs, hl: 'kk' }) });
    }
    if (lang === 'all' || lang === 'ru') {
      const qRu = `${SOURCE_CONFIG[source].query} ${buildKeywordBlock('', 'ru')} ${locale}`;
      tasks.push({ source, language: 'ru', fullQuery: qRu, promise: serperSearch(qRu, maxPerQuery, { tbs, hl: 'ru' }) });
    }
  }

  const settled = await Promise.allSettled(tasks.map(t => t.promise));
  const results = [];
  const errors = [];

  settled.forEach((out, i) => {
    const meta = tasks[i];
    if (out.status === 'fulfilled') {
      for (const item of out.value.organic || []) results.push(normalizeResult(item, meta.source, freshness));
    } else {
      errors.push({ source: meta.source, query: meta.fullQuery, error: out.reason?.message || 'Ошибка' });
    }
  });

  const map = new Map();
  for (const r of results) {
    if (!r.url) continue;
    const old = map.get(r.url);
    if (!old || r.score > old.score) map.set(r.url, r);
  }

  const filtered = [...map.values()]
    .filter(r => passesFreshness(r, freshness))
    .filter(r => r.score >= Number(minScore || 0))
    .sort((a, b) => {
      // 1) KZ first, 2) one-off projects, 3) newest known age, 4) score.
      const ak = a.languagePriority === 'KZ' ? 1 : 0;
      const bk = b.languagePriority === 'KZ' ? 1 : 0;
      if (ak !== bk) return bk - ak;
      const ao = a.projectType === 'Разовый проект' ? 1 : 0;
      const bo = b.projectType === 'Разовый проект' ? 1 : 0;
      if (ao !== bo) return bo - ao;
      const aa = a.ageMinutes == null ? 999999 : a.ageMinutes;
      const ba = b.ageMinutes == null ? 999999 : b.ageMinutes;
      if (aa !== ba) return aa - ba;
      return b.score - a.score;
    });

  return {
    count: filtered.length,
    results: filtered,
    errors,
    meta: { selectedSources: selected, lang, freshness, minScore, tbs, kzPriority: true, oneOffPriority: true }
  };
}

function emailConfigured() {
  return Boolean(process.env.GMAIL_USER?.trim() && process.env.GMAIL_APP_PASSWORD?.trim());
}

function emailRecipient() {
  return (process.env.ALERT_TO_EMAIL || process.env.GMAIL_USER || '').trim();
}

function mailTransport() {
  if (!emailConfigured()) throw new Error('Gmail не настроен: заполни GMAIL_USER и GMAIL_APP_PASSWORD в .env');
  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.GMAIL_USER.trim(),
      pass: process.env.GMAIL_APP_PASSWORD.replace(/\s+/g, '')
    }
  });
}

function esc(s = '') {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));
}

async function sendLeadEmail(leads, { test = false } = {}) {
  const recipient = emailRecipient();
  if (!recipient) throw new Error('Не указан адрес получателя Gmail');
  const transport = mailTransport();
  const prefix = process.env.EMAIL_SUBJECT_PREFIX || '[Lead Radar KZ]';
  const fromName = process.env.EMAIL_FROM_NAME || 'Lead Radar KZ';

  if (test) {
    await transport.sendMail({
      from: `"${fromName}" <${process.env.GMAIL_USER.trim()}>`,
      to: recipient,
      subject: `${prefix} Тестовое уведомление`,
      text: 'Gmail уведомления Lead Radar KZ работают.',
      html: '<div style="font-family:Arial,sans-serif"><h2>Lead Radar KZ</h2><p>Gmail уведомления работают ✅</p></div>'
    });
    return;
  }

  const maxEmailLeads = Math.max(1, Number(process.env.MAX_EMAIL_LEADS || 15));
  const top = leads.slice(0, maxEmailLeads);
  const rows = top.map((lead, i) => `
    <div style="border:1px solid #e5e7eb;border-radius:14px;padding:16px;margin:12px 0">
      <div style="font-size:12px;color:#6b7280">#${i + 1} · ${esc(lead.sourceLabel)} · SCORE ${lead.score}${lead.date ? ` · ${esc(lead.date)}` : ''}</div>
      <h3 style="margin:8px 0;font-size:18px">${esc(lead.title)}</h3>
      <p style="color:#374151;line-height:1.5">${esc(lead.snippet || 'Без описания')}</p>
      <a href="${esc(lead.url)}" style="display:inline-block;padding:10px 14px;background:#111827;color:#fff;border-radius:10px;text-decoration:none">Открыть лид →</a>
    </div>`).join('');

  const now = new Date().toLocaleString('ru-RU', { timeZone: 'Asia/Almaty' });
  await transport.sendMail({
    from: `"${fromName}" <${process.env.GMAIL_USER.trim()}>`,
    to: recipient,
    subject: `${prefix} ${leads.length} новых лидов`,
    text: top.map(x => `[${x.score}] ${x.title}\n${x.url}`).join('\n\n'),
    html: `<div style="font-family:Arial,sans-serif;max-width:760px;margin:auto">
      <h2 style="margin-bottom:4px">Lead Radar KZ</h2>
      <p style="color:#6b7280">Найдено ${leads.length} новых лидов · ${esc(now)}</p>
      ${rows}
      ${leads.length > top.length ? `<p>Ещё ${leads.length - top.length} лидов доступны в веб-панели.</p>` : ''}
    </div>`
  });
}

function telegramConfigured() {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim());
}

function telegramApiUrl(method) {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) throw new Error('TELEGRAM_BOT_TOKEN не указан в .env');
  return `https://api.telegram.org/bot${token}/${method}`;
}

async function telegramCall(method, payload = {}) {
  const res = await fetch(telegramApiUrl(method), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    throw new Error(`Telegram: ${data.description || `HTTP ${res.status}`}`);
  }
  return data.result;
}

let telegramResolveInFlight = null;

async function fetchTelegramChatIdFromUpdates() {
  const updates = await telegramCall('getUpdates', { limit: 100, timeout: 0, allowed_updates: ['message'] });
  const candidates = (updates || [])
    .map(u => u?.message?.chat)
    .filter(chat => chat?.id && (chat.type === 'private' || !chat.type));
  const chat = candidates.at(-1);
  if (!chat) return null;
  state.telegramChatId = String(chat.id);
  writeState(state);
  console.log(`[TELEGRAM] linked private chat ${state.telegramChatId}`);
  return state.telegramChatId;
}

async function resolveTelegramChatId() {
  const envChatId = process.env.TELEGRAM_CHAT_ID?.trim();
  if (envChatId) return envChatId;
  if (state.telegramChatId) return String(state.telegramChatId);
  if (!telegramConfigured()) throw new Error('Telegram не настроен: укажи TELEGRAM_BOT_TOKEN в .env');

  if (!telegramResolveInFlight) {
    telegramResolveInFlight = fetchTelegramChatIdFromUpdates()
      .finally(() => { telegramResolveInFlight = null; });
  }
  const found = await telegramResolveInFlight;
  if (found) return found;
  throw new Error('Chat ID пока не найден. Открой your configured Telegram bot, нажми START или отправь /start. Сервер проверяет новые сообщения автоматически каждые 5 секунд.');
}


function inferService(lead) {
  const t = `${lead.title || ''} ${lead.snippet || ''}`.toLowerCase();
  const rules = [
    [['лендинг', 'landing'], 'Лендинг / посадочная страница'],
    [['сайт', 'website', 'web design', 'веб дизайн', 'веб-дизайн', 'tilda', 'react', 'frontend'], 'Создание / дизайн сайта'],
    [['ai video', 'ии видео', 'ai видео', 'нейровидео', 'нейросеть видео', 'ai creator', 'ai креатор'], 'AI-видео / AI-контент'],
    [['reels', 'рилс', 'монтаж', 'video editor'], 'Монтаж / Reels'],
    [['ai фото', 'ии фото', 'нейрофото', 'генерация фото'], 'AI-фото / генерация изображений'],
    [['чат бот', 'чат-бот', 'chatbot'], 'Чат-бот'],
    [['автоматизация'], 'Автоматизация бизнеса'],
    [['дизайнер', 'дизайн'], 'Дизайн']
  ];
  for (const [terms, label] of rules) if (terms.some(x => t.includes(x))) return label;
  return 'Digital-услуга / уточнить задачу';
}

function telegramLeadText(lead) {
  const message = (lead.snippet || lead.title || 'Описание отсутствует').trim();
  const safeMessage = message.length > 900 ? `${message.slice(0, 897)}…` : message;
  return [
    `🔥 <b>Новый потенциальный заказ</b>`,
    ``,
    `🎯 <b>Что требуется:</b> ${esc(inferService(lead))}`,
    `📍 <b>Платформа:</b> ${esc(lead.sourceLabel || lead.source || 'Неизвестно')}`,
    `⚡ <b>Свежесть:</b> ${esc(lead.freshnessLabel || lead.date || '≤ 1 часа')}`,
    `🇰🇿 <b>Язык/приоритет:</b> ${lead.languagePriority === 'KZ' ? 'Қазақша — высокий приоритет' : 'RU / другой'}`,
    `🧩 <b>Тип:</b> ${esc(lead.projectType || 'Проект / уточнить')}`,
    `⭐ <b>Lead Score:</b> ${Number(lead.score || 0)}/100`,
    ``,
    `💬 <b>Сообщение клиента:</b>`,
    esc(safeMessage),
    ``,
    `🔗 <b>Ссылка на пост:</b>`,
    `<a href="${esc(lead.url)}">Открыть публикацию</a>`
  ].join('\n');
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function sendTelegramLeads(leads, { test = false } = {}) {
  const chatId = await resolveTelegramChatId();
  if (test) {
    await telegramCall('sendMessage', {
      chat_id: chatId,
      text: '✅ <b>Lead Radar KZ подключён</b>\n\nНовые лиды после сканирования будут приходить сюда автоматически.',
      parse_mode: 'HTML',
      disable_web_page_preview: true
    });
    return { sent: 1, chatId };
  }

  const limit = Math.max(1, Number(process.env.MAX_TELEGRAM_LEADS || 20));
  const top = leads.slice(0, limit);
  let sent = 0;
  for (const lead of top) {
    await telegramCall('sendMessage', {
      chat_id: chatId,
      text: telegramLeadText(lead),
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      reply_markup: {
        inline_keyboard: [[{ text: 'Открыть пост ↗', url: lead.url }]]
      }
    });
    sent += 1;
    if (top.length > 1) await sleep(550);
  }
  return { sent, chatId };
}

function autoLeadEligible(lead) {
  if (!lead?.url) return false;
  if (Number(lead.score || 0) < autoConfig().minScore) return false;
  // Для автодоставки отдаём приоритет заказам/проектам и не шлём очевидные full-time вакансии.
  if (lead.projectType === 'Похоже на вакансию') return false;
  return true;
}

async function deliverHotLeadsToTelegram(results = []) {
  const hot = results.filter(autoLeadEligible);
  const sentSet = new Set(state.sentTelegramUrls || []);
  const fresh = hot.filter(x => !sentSet.has(x.url));
  if (!fresh.length) return { attempted: 0, sent: 0, error: null };
  if (!telegramConfigured()) return { attempted: fresh.length, sent: 0, error: 'Telegram token missing' };

  try {
    const out = await sendTelegramLeads(fresh);
    const deliveredUrls = fresh.slice(0, out.sent).map(x => x.url);
    state.sentTelegramUrls = [...new Set([...(state.sentTelegramUrls || []), ...deliveredUrls])].slice(-5000);
    state.lastTelegram = new Date().toISOString();
    state.totalTelegramMessages = Number(state.totalTelegramMessages || 0) + out.sent;
    writeState(state);
    return { attempted: fresh.length, sent: out.sent, error: null };
  } catch (err) {
    state.lastError = `Telegram: ${err.message || err}`;
    writeState(state);
    return { attempted: fresh.length, sent: 0, error: err.message || String(err) };
  }
}

function startTelegramChatResolver() {
  if (!telegramConfigured()) return;
  const tryResolve = async () => {
    if (state.telegramChatId || process.env.TELEGRAM_CHAT_ID?.trim()) return;
    try { await resolveTelegramChatId(); } catch { /* ждём /start */ }
  };
  setTimeout(tryResolve, 1200);
  setInterval(tryResolve, 5000);
}

function autoConfig() {
  const sources = (process.env.AUTO_SOURCES || 'threads,telegram,vk,freelance')
    .split(',').map(x => x.trim()).filter(Boolean);
  return {
    enabled: String(process.env.AUTO_SCAN_ON_START || 'true').toLowerCase() === 'true',
    minutes: Math.max(1, Number(process.env.AUTO_SCAN_MINUTES || 20)),
    minScore: Number(process.env.AUTO_MIN_SCORE || 55),
    freshness: process.env.AUTO_FRESHNESS || 'hour',
    sources,
    maxPerQuery: Math.max(1, Number(process.env.MAX_PER_QUERY || 10))
  };
}

async function runAutoScan(reason = 'timer') {
  if (autoScanRunning) return { skipped: true, reason: 'already-running' };
  autoScanRunning = true;
  const cfg = autoConfig();
  const startedAt = new Date().toISOString();
  state.lastAutoScan = startedAt;
  state.lastError = null;
  writeState(state);

  try {
    const data = await searchLeads({
      sources: cfg.sources,
      lang: 'all',
      freshness: cfg.freshness,
      minScore: cfg.minScore,
      maxPerQuery: cfg.maxPerQuery
    });

    const emailSentSet = new Set(state.sentEmailUrls || []);
    const telegramSentSet = new Set(state.sentTelegramUrls || []);
    const autoEligible = data.results.filter(autoLeadEligible);
    const emailFresh = autoEligible.filter(x => x.url && !emailSentSet.has(x.url));
    const telegramFresh = autoEligible.filter(x => x.url && !telegramSentSet.has(x.url));
    const newLeadUrls = new Set([...emailFresh, ...telegramFresh].map(x => x.url));

    let emailed = 0;
    let telegramSent = 0;
    const deliveryErrors = [];

    if (emailFresh.length && emailConfigured()) {
      try {
        await sendLeadEmail(emailFresh);
        emailed = emailFresh.length;
        state.sentEmailUrls = [...new Set([...(state.sentEmailUrls || []), ...emailFresh.map(x => x.url)])].slice(-5000);
        state.lastEmail = new Date().toISOString();
        state.totalEmailsSent = Number(state.totalEmailsSent || 0) + 1;
      } catch (err) {
        deliveryErrors.push(`Gmail: ${err.message || err}`);
      }
    }

    if (telegramFresh.length && telegramConfigured()) {
      try {
        const out = await sendTelegramLeads(telegramFresh);
        telegramSent = out.sent;
        const deliveredUrls = telegramFresh.slice(0, telegramSent).map(x => x.url);
        state.sentTelegramUrls = [...new Set([...(state.sentTelegramUrls || []), ...deliveredUrls])].slice(-5000);
        state.lastTelegram = new Date().toISOString();
        state.totalTelegramMessages = Number(state.totalTelegramMessages || 0) + telegramSent;
      } catch (err) {
        deliveryErrors.push(`Telegram: ${err.message || err}`);
      }
    }

    state.lastAutoResult = {
      at: new Date().toISOString(),
      reason,
      found: data.count,
      newLeads: newLeadUrls.size,
      emailed,
      telegramSent,
      errors: data.errors.length + deliveryErrors.length,
      deliveryErrors
    };
    if (deliveryErrors.length) state.lastError = deliveryErrors.join(' | ');
    writeState(state);

    console.log(`[AUTO] ${state.lastAutoResult.at} found=${data.count} new=${newLeadUrls.size} emailed=${emailed} telegram=${telegramSent}`);
    return {
      ok: true,
      ...state.lastAutoResult,
      emailConfigured: emailConfigured(),
      telegramConfigured: telegramConfigured()
    };
  } catch (err) {
    state.lastError = err.message || String(err);
    state.lastAutoResult = { at: new Date().toISOString(), reason, found: 0, newLeads: 0, emailed: 0, telegramSent: 0, errors: 1 };
    writeState(state);
    console.error('[AUTO] scan failed:', err);
    return { ok: false, error: state.lastError };
  } finally {
    autoScanRunning = false;
  }
}

function scheduleNext() {
  const cfg = autoConfig();
  nextAutoScanAt = new Date(Date.now() + cfg.minutes * 60_000).toISOString();
}

function startScheduler() {
  const cfg = autoConfig();
  if (!cfg.enabled) {
    console.log('[AUTO] disabled by AUTO_SCAN_ON_START=false');
    return;
  }
  scheduleNext();
  setInterval(async () => {
    await runAutoScan('timer');
    scheduleNext();
  }, cfg.minutes * 60_000);

  setTimeout(async () => {
    await runAutoScan('startup');
    scheduleNext();
  }, 8_000);

  console.log(`[AUTO] enabled: every ${cfg.minutes} min, minScore=${cfg.minScore}`);
}

app.post('/api/search', async (req, res) => {
  try {
    const data = await searchLeads(req.body || {});
    const telegramDelivery = await deliverHotLeadsToTelegram(data.results || []);
    res.json({ ...data, telegramDelivery });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Server error' });
  }
});

app.post('/api/automation/run', async (_, res) => {
  const out = await runAutoScan('manual');
  res.status(out.ok === false ? 500 : 200).json(out);
});

app.post('/api/email/test', async (_, res) => {
  try {
    await sendLeadEmail([], { test: true });
    res.json({ ok: true, recipient: emailRecipient() });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message || 'Email error' });
  }
});

app.post('/api/telegram/test', async (_, res) => {
  try {
    const out = await sendTelegramLeads([], { test: true });
    res.json({ ok: true, chatId: out.chatId });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message || 'Telegram error' });
  }
});

app.get('/api/automation/status', (_, res) => {
  const cfg = autoConfig();
  res.json({
    enabled: cfg.enabled,
    running: autoScanRunning,
    intervalMinutes: cfg.minutes,
    minScore: cfg.minScore,
    sources: cfg.sources,
    emailConfigured: emailConfigured(),
    recipient: emailRecipient() || null,
    telegramConfigured: telegramConfigured(),
    telegramChatId: state.telegramChatId || process.env.TELEGRAM_CHAT_ID || null,
    nextAutoScanAt,
    state: {
      lastAutoScan: state.lastAutoScan,
      lastAutoResult: state.lastAutoResult,
      lastEmail: state.lastEmail,
      lastTelegram: state.lastTelegram,
      lastError: state.lastError,
      sentEmailLeadCount: (state.sentEmailUrls || []).length,
      sentTelegramLeadCount: (state.sentTelegramUrls || []).length,
      totalEmailsSent: Number(state.totalEmailsSent || 0),
      totalTelegramMessages: Number(state.totalTelegramMessages || 0)
    }
  });
});

app.get('/api/health', (_, res) => {
  const cfg = autoConfig();
  res.json({
    ok: true,
    serperConfigured: Boolean(process.env.SERPER_API_KEY),
    autoScanEnabled: cfg.enabled,
    autoScanMinutes: cfg.minutes,
    emailConfigured: emailConfigured(),
    telegramConfigured: telegramConfigured(),
    telegramChatReady: Boolean(state.telegramChatId || process.env.TELEGRAM_CHAT_ID)
  });
});

app.listen(PORT, () => {
  console.log(`Lead Radar KZ: http://localhost:${PORT}`);
  startTelegramChatResolver();
  startScheduler();
});
