const crypto = require('crypto');

const TIERS = { valideyn: 'Valideyn', mutexessis: 'Mütəxəssis', merkez: 'Mərkəz' };

const b64 = buf => Buffer.from(buf).toString('base64url');

function secret() {
  const s = process.env.LICENSE_SECRET;
  if (!s || s.length < 24) throw new Error('LICENSE_SECRET is not configured');
  return s;
}

function sign(payload) {
  const body = b64(JSON.stringify(payload));
  const mac = crypto.createHmac('sha256', secret()).update(body).digest('base64url').slice(0, 24);
  return `${body}.${mac}`;
}

function verify(code) {
  if (typeof code !== 'string' || code.length > 600) return null;
  const [body, mac] = code.trim().split('.');
  if (!body || !mac) return null;
  const want = crypto.createHmac('sha256', secret()).update(body).digest('base64url').slice(0, 24);
  const a = Buffer.from(mac);
  const b = Buffer.from(want);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!TIERS[p.t] || !/^\d{4}-\d{2}-\d{2}$/.test(p.e)) return null;
    return p;
  } catch {
    return null;
  }
}

function pinOk(pin) {
  const real = process.env.ADMIN_PIN || '';
  if (!real || typeof pin !== 'string') return false;
  const a = crypto.createHash('sha256').update(pin).digest();
  const b = crypto.createHash('sha256').update(real).digest();
  return crypto.timingSafeEqual(a, b);
}

const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);

async function telegram(text) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) throw new Error('Telegram is not configured');
  const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true }),
  });
  if (!r.ok) throw new Error(`Telegram ${r.status}`);
}

async function whatsapp(text) {
  const phone = process.env.WHATSAPP_PHONE;
  const key = process.env.CALLMEBOT_APIKEY;
  if (!phone || !key) throw new Error('WhatsApp is not configured');
  const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(phone)}&apikey=${encodeURIComponent(key)}&text=${encodeURIComponent(text)}`;
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`CallMeBot ${r.status}`);
}

function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch { return {}; }
}

function send(res, status, data) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(status).json(data);
}

const wait = ms => new Promise(r => setTimeout(r, ms));

const siteOf = req => `https://${String(req.headers['x-forwarded-host'] || req.headers.host || 'sehrli-doseme.vercel.app').split(',')[0].trim()}`;

module.exports = { TIERS, siteOf, sign, verify, pinOk, clean, telegram, whatsapp, body, send, wait };
