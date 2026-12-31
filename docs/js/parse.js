// Chuyển mọi kiểu dữ liệu đầu vào (máy chủ đọc acc, JSON Explorant, JSON của web shop, danh sách tên) về một dạng chung.
import { norm } from './data.js?v=7';

const lc = (s) => String(s ?? '').toLowerCase();
const SHORT = { platinum: 'PLAT', diamond: 'DIA', ascendant: 'ASC', immortal: 'IMM', unranked: 'UNRANK', 'chưa xếp hạng': 'UNRANK' };
export const RANKS = ['UNRANK', ...['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLAT', 'DIA', 'ASC', 'IMM'].flatMap((r) => [1, 2, 3].map((n) => `${r} ${n}`)), 'RADIANT'];

export function shortRank(name) {
  const m = /^(.*?)\s*([123])?$/.exec(String(name ?? '').trim());
  if (!m || !m[1]) return '';
  const base = SHORT[lc(m[1])] || m[1].toUpperCase();
  const r = m[2] ? `${base} ${m[2]}` : base;
  return RANKS.includes(r) ? r : '';
}
/** Số bậc của Riot: 3 = Iron 1 … 27 = Radiant */
export const rankFromTier = (t) => (t >= 3 && t <= 27 ? RANKS[t - 2] : 'UNRANK');

const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const blank = () => ({ owned: [], equipped: {}, card: null, sprays: [null, null, null, null], level: null, vp: null, rp: null, rank: '', missing: [] });

function addSkins(D, out, items) {
  const seen = new Set();
  for (const it of items) {
    const name = typeof it === 'string' ? it : it?.name || it?.displayName || it?.matchedName || '';
    const id = typeof it === 'object' && it ? it.id || it.uuid : null;
    const s = (id && D.byAny.get(lc(id))) || D.byAny.get(lc(name)) || D.byName.get(norm(name));
    if (!s) { if (name) out.missing.push(name); continue; } // chỉ nhận tên khớp chính xác: đoán sai skin là đăng sai hàng
    if (s.isDefault || s.random || seen.has(s.id)) continue;
    seen.add(s.id);
    out.owned.push(s.id);
  }
}

/** Kết quả từ máy chủ đọc acc (chỉ gồm id, xem supabase/functions/checkskin/core.js) */
export function fromServer(D, r) {
  const out = blank();
  for (const id of r.skins || []) {
    const s = D.byAny.get(lc(id));
    if (!s) { out.missing.push(id); continue; }
    if (!s.isDefault && !s.random && !out.owned.includes(s.id)) out.owned.push(s.id);
  }
  for (const g of r.loadout?.guns || []) {
    const s = D.byAny.get(lc(g.skin));
    if (!s) continue;
    const chroma = s.chromas.findIndex((c) => c.id === lc(g.chroma));
    out.equipped[s.weapon] = { skin: s.id, chroma: Math.max(0, chroma), buddy: D.buddies.has(lc(g.buddy)) ? lc(g.buddy) : null };
  }
  out.card = D.cards.has(lc(r.loadout?.card)) ? lc(r.loadout.card) : null;
  (r.loadout?.sprays || []).slice(0, 4).forEach((id, i) => {
    const s = D.sprays.has(lc(id)) ? lc(id) : D.sprayByLevel.get(lc(id));
    if (s) out.sprays[i] = s; else if (id && D.sprays.size) out.missing.push(`cảm xúc ${id}`);
  });
  out.level = num(r.level); out.vp = num(r.vp); out.rp = num(r.rp);
  out.rank = r.tier == null ? '' : rankFromTier(r.tier);
  return out;
}

export function fromText(D, text) {
  const out = blank();
  const t = text.trim();
  if (!t) throw new Error('Chưa có nội dung để đọc.');
  if (!/^[[{]/.test(t)) {
    addSkins(D, out, t.split(/[\n,;]+/).map((x) => x.replace(/^[\s\-•*\d.)]+(?=\D)/, '').trim()).filter(Boolean));
  } else {
    let j;
    try { j = JSON.parse(t); } catch { throw new Error('JSON bị thiếu hoặc sai. Copy lại toàn bộ rồi dán.'); }
    const inv = Array.isArray(j) ? { skins: j } : j.inventory?.skins ? j.inventory : j.data?.skins ? j.data : j;
    if (!Array.isArray(inv.skins)) throw new Error('Không thấy danh sách skin (mục "skins") trong JSON.');
    addSkins(D, out, [...inv.skins, ...(Array.isArray(inv.knives) ? inv.knives : [])]);
    out.level = num(j.details?.level ?? j.level);
    out.vp = num(j.vp ?? j.details?.vp); out.rp = num(j.rp ?? j.details?.rp);
    out.rank = shortRank(j.rank?.name ?? j.rank);
    if (!out.rank && Array.isArray(j.competitive_tiers)) { // Explorant: lấy rank cao nhất, giống web shop
      out.rank = j.competitive_tiers.map((x) => shortRank(x.rank)).reduce((a, b) => (RANKS.indexOf(b) > RANKS.indexOf(a) ? b : a), '');
    }
    const card = /playercards\/([0-9a-f-]{36})/i.exec(j.card?.wide || j.inventory?.card?.wide || '');
    if (card && D.cards.has(lc(card[1]))) out.card = lc(card[1]);
  }
  if (!out.owned.length) throw new Error('Không nhận ra skin nào. Kiểm tra lại tên skin (tiếng Anh hoặc tiếng Việt như trong game).');
  return out;
}
