const { TIERS, siteOf, clean, telegram, whatsapp, body, send } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { ok: false });
  const b = body(req);
  if (b.website) return send(res, 200, { ok: true });
  const name = clean(b.name, 60);
  const phone = clean(b.phone, 20);
  const note = clean(b.note, 300);
  const tierKey = TIERS[b.tier] ? b.tier : 'valideyn';
  const tier = TIERS[b.tier] || 'Seçilməyib';
  if (!name || phone.replace(/\D/g, '').length < 7) return send(res, 400, { ok: false, reason: 'fields' });
  const text = [
    'Sehrli Döşəmə — yeni müraciət',
    `Ad: ${name}`,
    `Telefon: ${phone}`,
    `Paket: ${tier}`,
    note ? `Qeyd: ${note}` : '',
    `Sayt: ${siteOf(req)}`,
    '',
    'Kod yaratmaq üçün (PIN istəyəcək):',
    `${siteOf(req)}/#admin=${Buffer.from(JSON.stringify({ n: name, p: phone, t: tierKey })).toString('base64url')}`,
  ].filter(Boolean).join('\n');
  const sent = await Promise.allSettled([telegram(text), whatsapp(text)]);
  if (sent.some(r => r.status === 'fulfilled')) return send(res, 200, { ok: true });
  return send(res, 502, { ok: false, reason: 'notify' });
};
