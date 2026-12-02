const { TIERS, sign, pinOk, clean, body, send, wait } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { ok: false });
  const b = body(req);
  if (!pinOk(b.pin)) {
    await wait(800);
    return send(res, 401, { ok: false, reason: 'pin' });
  }
  if (b.check) return send(res, 200, { ok: true });
  const name = clean(b.name, 60);
  const phone = clean(b.phone, 20).replace(/[^\d+]/g, '');
  const months = [1, 6, 12].includes(Number(b.months)) ? Number(b.months) : 1;
  if (!TIERS[b.tier] || !name) return send(res, 400, { ok: false, reason: 'fields' });
  const exp = new Date();
  exp.setMonth(exp.getMonth() + months);
  const payload = { n: name, p: phone, t: b.tier, e: exp.toISOString().slice(0, 10) };
  return send(res, 200, { ok: true, code: sign(payload), exp: payload.e, tier: b.tier });
};
