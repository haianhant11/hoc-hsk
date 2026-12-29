/* POST /api/score-history, lịch sử cộng điểm của chính người chơi.
   Body: {playerId, token, limit}
   Bảo mật: kiểm tra token phía server bằng checkToken như /api/streak.
   Người chơi có token mà gửi token sai bị từ chối. Hồ sơ cũ chưa có token
   theo cơ chế grandfathered hiện tại của web vẫn xem được của chính hồ sơ
   đang lưu trên trình duyệt của họ. Không trả playerId, eventId hay token.
   Bảng score_events vẫn bật RLS, trình duyệt không truy Supabase trực tiếp. */
'use strict';
const { rest, send, guard } = require('./_supabase');
const { UUID_RE } = require('./_policy');
const { checkToken, verifyToken } = require('./_token');
const { checkRateLimit } = require('./_ratelimit');

const TOKEN_STATUS = { missing_token: 401, invalid_token: 403, not_found: 404 };

module.exports = async function handler(req, res) {
  if (!guard(req, res, 'POST')) return;
  if (!(await checkRateLimit(req, res, 'me'))) return;
  const b = req.body || {};
  if (!UUID_RE.test(b.playerId || '')) { send(res, 400, { error: 'invalid_player' }); return; }
  const tokenErr = await checkToken(b.playerId, b.token);
  if (tokenErr) { send(res, TOKEN_STATUS[tokenErr] || 503, { error: tokenErr }); return; }
  /* Token đã gửi kèm thì phải đúng, kể cả khi enforcement đang tắt.
     Không có token: hồ sơ cũ grandfathered như score và streak hiện tại. */
  if (b.token && !verifyToken(b.playerId, b.token)) {
    send(res, 403, { error: 'invalid_token' });
    return;
  }
  let limit = parseInt(b.limit, 10);
  if (!Number.isFinite(limit) || limit < 1) limit = 100;
  if (limit > 200) limit = 200;
  try {
    const players = await rest(
      'players?id=eq.' + encodeURIComponent(b.playerId) +
      '&select=total_points&limit=1'
    );
    if (!players.length) { send(res, 404, { error: 'not_found' }); return; }
    const rows = await rest(
      'score_events?player_id=eq.' + encodeURIComponent(b.playerId) +
      '&select=activity_type,activity_id,points_awarded,created_at' +
      '&order=created_at.desc&limit=' + (limit + 1)
    );
    const hasMore = rows.length > limit;
    const events = rows.slice(0, limit).map((r) => ({
      activityType: r.activity_type,
      activityId: r.activity_id,
      points: r.points_awarded,
      createdAt: r.created_at
    }));
    const all = await rest(
      'score_events?player_id=eq.' + encodeURIComponent(b.playerId) +
      '&select=points_awarded&limit=5000'
    );
    let historySum = 0;
    all.forEach((r) => { historySum += Number(r.points_awarded) || 0; });
    send(res, 200, {
      totalPoints: players[0].total_points,
      historySum: historySum,
      eventCount: all.length,
      hasMore: hasMore,
      events: events
    });
  } catch (e) {
    send(res, 503, { error: 'history_not_ready' });
  }
};
