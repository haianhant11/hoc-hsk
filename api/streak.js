/* POST /api/streak, đồng bộ chuỗi ngày học của chính người chơi lên database.
   Body: {playerId, token, data:{days:[], recovered:[], recoverUses:{}}}
   Server gộp lịch sử local với lịch sử đã lưu, tính lại chuỗi hiện tại và kỷ
   lục theo ngày Asia/Ho_Chi_Minh, rồi trả bản đã gộp để client nhập ngược.
   Chưa chạy SQL thêm cột thì trả 503 streak_not_ready, client bỏ qua lặng lẽ. */
'use strict';
const { rest, patch, send, guard } = require('./_supabase');
const { UUID_RE } = require('./_policy');
const { checkToken } = require('./_token');
const { checkRateLimit } = require('./_ratelimit');

const TOKEN_STATUS = { missing_token: 401, invalid_token: 403, not_found: 404, token_check_unavailable: 503 };
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY = 86400000;

function todayKey() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date());
  const m = {};
  parts.forEach((p) => { m[p.type] = p.value; });
  return m.year + '-' + m.month + '-' + m.day;
}
function dayMs(key) {
  const p = key.split('-');
  return Date.UTC(+p[0], +p[1] - 1, +p[2]);
}
function addDays(key, n) {
  const t = new Date(dayMs(key) + n * DAY);
  const pad = (x) => (x < 10 ? '0' : '') + x;
  return t.getUTCFullYear() + '-' + pad(t.getUTCMonth() + 1) + '-' + pad(t.getUTCDate());
}
function cleanDates(list, today) {
  if (!Array.isArray(list)) return [];
  const seen = {};
  const out = [];
  list.slice(0, 2000).forEach((k) => {
    if (typeof k !== 'string' || !DATE_RE.test(k) || k > today || seen[k]) return;
    const t = new Date(dayMs(k));
    const pad = (x) => (x < 10 ? '0' : '') + x;
    const roundTrip = t.getUTCFullYear() + '-' + pad(t.getUTCMonth() + 1) + '-' + pad(t.getUTCDate());
    if (roundTrip !== k) return;
    seen[k] = 1;
    out.push(k);
  });
  return out.sort();
}
function cleanData(raw, today) {
  const d = raw && typeof raw === 'object' ? raw : {};
  const recoverUses = {};
  if (d.recoverUses && typeof d.recoverUses === 'object') {
    Object.keys(d.recoverUses).slice(0, 120).forEach((mk) => {
      if (!/^\d{4}-\d{2}$/.test(mk)) return;
      const vals = cleanDates(d.recoverUses[mk], today);
      if (vals.length) recoverUses[mk] = vals;
    });
  }
  return {
    days: cleanDates(d.days, today),
    recovered: cleanDates(d.recovered, today),
    recoverUses
  };
}
function mergeData(a, b) {
  const days = Array.from(new Set([].concat(a.days, b.days))).sort();
  const recovered = Array.from(new Set([].concat(a.recovered, b.recovered))).sort();
  const recoverUses = {};
  [a.recoverUses, b.recoverUses].forEach((src) => {
    Object.keys(src || {}).forEach((mk) => {
      recoverUses[mk] = Array.from(new Set([].concat(recoverUses[mk] || [], src[mk]))).sort();
    });
  });
  return { days, recovered, recoverUses };
}
function summarize(days, today) {
  const set = {};
  days.forEach((d) => { set[d] = 1; });
  let anchor = null;
  if (set[today]) anchor = today;
  else if (set[addDays(today, -1)]) anchor = addDays(today, -1);
  let current = 0;
  let k = anchor;
  while (k && set[k]) { current++; k = addDays(k, -1); }
  let record = 0;
  let run = 0;
  let prev = null;
  days.forEach((d) => {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    if (run > record) record = run;
    prev = d;
  });
  return { current, record, lastDay: days.length ? days[days.length - 1] : null };
}

module.exports = async function handler(req, res) {
  if (!guard(req, res, 'POST')) return;
  if (!(await checkRateLimit(req, res, 'me'))) return;
  const b = req.body || {};
  if (!UUID_RE.test(b.playerId || '')) { send(res, 400, { error: 'invalid_player' }); return; }
  const tokenErr = await checkToken(b.playerId, b.token);
  if (tokenErr) { send(res, TOKEN_STATUS[tokenErr] || 503, { error: tokenErr }); return; }
  const today = todayKey();
  const incoming = cleanData(b.data, today);
  try {
    const rows = await rest(
      'players?id=eq.' + encodeURIComponent(b.playerId) +
      '&select=id,streak_days,streak_record,streak_last_day,streak_data&limit=1'
    );
    if (!rows.length) { send(res, 404, { error: 'not_found' }); return; }
    const merged = mergeData(cleanData(rows[0].streak_data, today), incoming);
    const sum = summarize(merged.days, today);
    const updated = await patch('players?id=eq.' + encodeURIComponent(b.playerId), {
      streak_days: sum.current,
      streak_record: Math.max(sum.record, rows[0].streak_record || 0),
      streak_last_day: sum.lastDay,
      streak_data: merged,
      streak_updated_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    });
    const p = updated && updated[0] ? updated[0] : {};
    send(res, 200, {
      streak: typeof p.streak_days === 'number' ? p.streak_days : sum.current,
      streakRecord: typeof p.streak_record === 'number' ? p.streak_record : sum.record,
      streakLastDay: p.streak_last_day || sum.lastDay,
      data: merged
    });
  } catch (e) {
    send(res, 503, { error: 'streak_not_ready' });
  }
};
