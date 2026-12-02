const { verify, body, send } = require('./_lib');

module.exports = (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { ok: false });
  const p = verify(body(req).code);
  if (!p) return send(res, 200, { ok: false, reason: 'invalid' });
  const today = new Date().toISOString().slice(0, 10);
  if (p.e < today) return send(res, 200, { ok: false, reason: 'expired', exp: p.e });
  return send(res, 200, { ok: true, tier: p.t, name: p.n, exp: p.e });
};
