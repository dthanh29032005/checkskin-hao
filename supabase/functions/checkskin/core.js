// Đọc kho đồ MỘT acc của shop từ link đăng nhập Riot. Chạy được trên Deno (Supabase) lẫn Node (server/local.mjs).
// Token chỉ nằm trong bộ nhớ lúc xử lý: không ghi log, không lưu, không trả về. Riot ID / PUUID cũng không trả về.
const TYPES = {
  skins: 'e7c63390-eda7-46e0-bb7a-a6abdacd2433',
};
const VP = '85ad13f7-3d1b-5128-9eb2-7cd8ee0b5741', RP = 'e59aa87c-4cbf-517a-5983-6e81511be9b7';
const REGIONS = ['ap', 'na', 'eu', 'kr'];

class UserError extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }

async function getJson(url, opts) {
  const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw Object.assign(new Error(`${new URL(url).host} HTTP ${r.status}`), { http: r.status });
  return r.json();
}

export async function readAccount(link, region) {
  const s = String(link || '').trim();
  const token = new URLSearchParams(s.slice(s.indexOf('#') + 1)).get('access_token');
  if (!token) throw new UserError('Không thấy access_token trong link.');
  const auth = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  let ent, puuid;
  try {
    [ent, puuid] = await Promise.all([
      getJson('https://entitlements.auth.riotgames.com/api/token/v1', { method: 'POST', headers: auth, body: '{}' }).then((d) => d.entitlements_token),
      getJson('https://auth.riotgames.com/userinfo', { headers: auth }).then((d) => d.sub),
    ]);
  } catch (e) {
    if ([400, 401, 403].includes(e.http)) throw new UserError('Link đã hết hạn hoặc sai (chỉ dùng được khoảng 1 giờ). Đăng nhập lại để lấy link mới.');
    throw new UserError('Riot không phản hồi, thử lại sau ít phút.', 502);
  }

  const version = await getJson('https://valorant-api.com/v1/version').then((d) => d.data.riotClientVersion).catch(() => '');
  const headers = {
    ...auth, 'X-Riot-Entitlements-JWT': ent, 'X-Riot-ClientVersion': version,
    'X-Riot-ClientPlatform': btoa(JSON.stringify({ platformType: 'PC', platformOS: 'Windows', platformOSVersion: '10.0.19042.1.256.64bit', platformChipset: 'Unknown' })),
  };
  const pd = `https://pd.${region}.a.pvp.net`;
  const get = (p) => getJson(pd + p, { headers });
  const maybe = (p) => get(p).catch(() => null);

  const [skins, xp, wallet, mmr, load3, load2] = await Promise.all([
    get(`/store/v1/entitlements/${puuid}/${TYPES.skins}`).then((d) => (d.Entitlements || []).map((e) => e.ItemID)).catch((e) => {
      throw e.http === 404 ? new UserError('Không thấy acc ở khu vực này. Chọn khu vực khác.') : new UserError('Riot không trả về kho skin, thử lại sau ít phút.', 502);
    }),
    maybe(`/account-xp/v1/players/${puuid}`), maybe(`/store/v1/wallet/${puuid}`), maybe(`/mmr/v1/players/${puuid}`),
    maybe(`/personalization/v3/players/${puuid}/playerloadout`), maybe(`/personalization/v2/players/${puuid}/playerloadout`),
  ]);

  return {
    skins,
    level: xp?.Progress?.Level ?? null,
    vp: wallet?.Balances?.[VP] ?? null,
    rp: wallet?.Balances?.[RP] ?? null,
    tier: mmr ? await currentTier(mmr) : null,
    loadout: loadout(load3, load2),
  };
}

/** Bậc rank của act đang diễn ra; chưa đánh đủ trận xếp hạng → 0 */
async function currentTier(mmr) {
  const seasons = await getJson('https://valorant-api.com/v1/seasons').then((d) => d.data).catch(() => []);
  const now = Date.now(), lc = (x) => String(x || '').toLowerCase();
  const act = seasons.find((x) => x.type === 'EAresSeasonType::Act' && Date.parse(x.startTime) <= now && now < Date.parse(x.endTime));
  const last = mmr.LatestCompetitiveUpdate;
  if (!act) return last?.TierAfterUpdate || 0;
  const all = mmr.QueueSkills?.competitive?.SeasonalInfoBySeasonID || {};
  const cur = Object.entries(all).find(([id]) => lc(id) === lc(act.uuid))?.[1]?.CompetitiveTier || 0;
  return cur >= 3 ? cur : lc(last?.SeasonID) === lc(act.uuid) ? last.TierAfterUpdate || 0 : 0;
}

function loadout(a, b) {
  const l = a?.Guns ? a : b;
  if (!l) return null;
  const SPRAY = 'd5f120f8-ff8c-4aac-92ea-f2b5acbe9475';
  const sprays = (a?.ActiveExpressions || []).filter((e) => String(e.TypeID).toLowerCase() === SPRAY).map((e) => e.AssetID);
  return {
    guns: (l.Guns || []).map((g) => ({ skin: g.SkinID, chroma: g.ChromaID, buddy: g.CharmID || null })),
    card: l.Identity?.PlayerCardID || null,
    sprays: sprays.length ? sprays : (b?.Sprays || l.Sprays || []).map((x) => x.SprayID).filter(Boolean),
  };
}

const digest = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
async function sameKey(a, b) {
  const [x, y] = await Promise.all([digest(a), digest(b)]);
  return x.reduce((d, v, i) => d | (v ^ y[i]), 0) === 0;
}

// Chặn dò mật khẩu: mỗi IP sai tối đa 8 lần, cả máy chủ sai tối đa 60 lần trong 15 phút (đếm trong bộ nhớ từng instance)
const WINDOW = 15 * 60_000, MAX_IP = 8, MAX_ALL = 60;
let wrong = [];
const recent = () => (wrong = wrong.filter((w) => Date.now() - w.t < WINDOW));
const blocked = (ip) => { const l = recent(); return l.length >= MAX_ALL || l.filter((w) => w.ip === ip).length >= MAX_IP; };

/** env: { SHOP_KEY, ALLOWED_ORIGINS } — bắt buộc cả hai khi chạy trên mạng */
export async function handle(req, env) {
  const origin = req.headers.get('origin') || '';
  const ok = String(env.ALLOWED_ORIGINS || '').split(/[\s,]+/).filter(Boolean).includes(origin);
  const head = { Vary: 'Origin', 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8',
    ...(ok && { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'content-type, x-shop-key', 'Access-Control-Allow-Methods': 'POST' }) };
  const send = (status, body) => new Response(body ? JSON.stringify(body) : null, { status, headers: head });

  if (!ok) return send(403, { error: 'Tên miền này không được phép gọi máy chủ.' });
  if (req.method === 'OPTIONS') return send(204);
  if (req.method !== 'POST') return send(405, { error: 'Sai phương thức.' });
  if (!env.SHOP_KEY) return send(503, { error: 'Máy chủ chưa đặt CHECKSKIN_KEY.' });
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || '?';
  if (blocked(ip)) return send(429, { error: 'Nhập sai mật khẩu quá nhiều lần. Đợi 15 phút rồi thử lại.' });
  if (!(await sameKey(req.headers.get('x-shop-key') || '', env.SHOP_KEY))) {
    wrong.push({ ip, t: Date.now() });
    return send(401, { error: 'Sai mật khẩu shop.' });
  }
  try {
    const raw = await req.text();
    if (raw.length > 20000) throw new UserError('Dữ liệu quá lớn.', 413);
    let body; try { body = JSON.parse(raw); } catch { throw new UserError('Dữ liệu gửi lên không hợp lệ.'); }
    return send(200, await readAccount(body.link, REGIONS.includes(body.region) ? body.region : 'ap'));
  } catch (e) {
    return e instanceof UserError ? send(e.status, { error: e.message }) : send(500, { error: 'Máy chủ gặp lỗi khi đọc acc.' });
  }
}
