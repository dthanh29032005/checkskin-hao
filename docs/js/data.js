// Dữ liệu skin lấy trực tiếp từ valorant-api.com (cho phép CORS) nên skin mới ra là có ngay, không phải cập nhật tay.
const API = 'https://valorant-api.com/v1';

export const TIERS = {
  '411e4a55-4e59-7757-41f0-86a53f101bb5': { name: 'Ultra', rank: 0, color: '#fad663' },
  'e046854e-406c-37f4-6607-19a9ba8426fc': { name: 'Exclusive', rank: 1, color: '#f5955b' },
  '60bca009-4182-7998-dee7-b8a2558dc369': { name: 'Premium', rank: 2, color: '#d1548d' },
  '0cebb8be-46d7-c12a-d306-e9907bfc5a25': { name: 'Deluxe', rank: 3, color: '#009587' },
  '12683d76-48d7-84a3-4e09-6985794f0445': { name: 'Select', rank: 4, color: '#5a9fe2' },
};
export const GUN_ORDER = ['Melee', 'Vandal', 'Phantom', 'Operator', 'Sheriff', 'Ghost', 'Classic', 'Spectre', 'Guardian', 'Warden', 'Bulldog', 'Marshal', 'Outlaw', 'Judge', 'Bucky', 'Stinger', 'Frenzy', 'Shorty', 'Bandit', 'Ares', 'Odin'];

export const norm = (s) => String(s ?? '').toLowerCase().normalize('NFC').replace(/[’`]/g, "'").replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const lc = (s) => String(s ?? '').toLowerCase();

async function get(path) {
  const r = await fetch(`${API}/${path}`);
  if (!r.ok) throw new Error(`valorant-api trả về lỗi ${r.status}`);
  return (await r.json()).data;
}

export async function loadData() {
  const optional = (p) => get(p).catch(() => []);
  const [weapons, vi, cards, sprays, buddies, contracts, flex] = await Promise.all([
    get('weapons'), optional('weapons?language=vi-VN'), optional('playercards'), optional('sprays'), optional('buddies'), optional('contracts'), optional('flex'),
  ]);
  const viName = new Map();
  for (const w of vi) for (const s of w.skins) viName.set(s.uuid, s.displayName);

  // Skin nằm trong phần thưởng battlepass / hợp đồng agent
  const bpLevels = new Set();
  for (const c of contracts) for (const ch of c.content?.chapters || []) {
    for (const r of [...(ch.levels || []).map((l) => l.reward), ...(ch.freeRewards || [])]) {
      if (r?.type === 'EquippableSkinLevel') bpLevels.add(lc(r.uuid));
    }
  }

  const D = { skins: new Map(), byAny: new Map(), byName: new Map(), byWeapon: new Map(), weapons: new Map(), weaponById: new Map(),
    cards: new Map(), sprays: new Map(), sprayByLevel: new Map(), buddies: new Map(), buddyByLevel: new Map() };

  for (const w of weapons) {
    const weapon = /melee/i.test(w.category || '') ? 'Melee' : w.displayName;
    const list = [];
    for (const s of w.skins) {
      const id = lc(s.uuid);
      const random = /random favorite/i.test(s.displayName);
      const isDefault = id === lc(w.defaultSkinUuid);
      const e = {
        id, name: s.displayName, vi: viName.get(s.uuid) || s.displayName, weapon, random, isDefault,
        tier: TIERS[lc(s.contentTierUuid)] || null,
        bp: s.levels.some((l) => bpLevels.has(lc(l.uuid))),
        // displayIcon của súng mặc định và vài skin là ảnh dấu X, còn fullRender thì luôn đúng
        image: s.chromas?.[0]?.fullRender || s.levels?.[0]?.displayIcon || s.displayIcon || null,
        chromas: (s.chromas || []).map((c, i) => ({ id: lc(c.uuid), name: c.displayName, swatch: c.swatch, image: i ? c.fullRender || c.displayIcon : null })),
      };
      D.skins.set(id, e);
      D.byAny.set(id, e);
      for (const l of s.levels) D.byAny.set(lc(l.uuid), e);
      for (const c of s.chromas || []) D.byAny.set(lc(c.uuid), e);
      if (isDefault) D.weapons.set(weapon, e);
      if (isDefault || random) continue;
      list.push(e);
      for (const n of [e.name, e.vi, ...s.levels.map((l) => l.displayName), ...(s.chromas || []).map((c) => c.displayName)]) {
        const k = norm(n);
        if (k && !D.byName.has(k)) D.byName.set(k, e);
      }
    }
    D.byWeapon.set(weapon, sortSkins(list));
    D.weaponById.set(lc(w.uuid), weapon);
  }
  for (const c of cards) D.cards.set(lc(c.uuid), { id: lc(c.uuid), name: c.displayName, icon: c.displayIcon, image: c.largeArt });
  for (const s of sprays) for (const l of s.levels || []) D.sprayByLevel.set(lc(l.uuid), lc(s.uuid));
  for (const f of flex) D.sprays.set(lc(f.uuid), { id: lc(f.uuid), name: f.displayName, icon: f.displayIcon, image: f.displayIcon });
  for (const s of sprays) if (!s.isNullSpray) D.sprays.set(lc(s.uuid), { id: lc(s.uuid), name: s.displayName, icon: s.displayIcon, image: s.fullTransparentIcon || s.displayIcon });
  for (const b of buddies) {
    const e = { id: lc(b.uuid), name: b.displayName, icon: b.displayIcon, image: b.displayIcon };
    D.buddies.set(e.id, e);
    for (const l of b.levels || []) D.buddyByLevel.set(lc(l.uuid), e);
  }
  return D;
}

/** Skin nạp tiền trước battlepass, hạng cao trước, rồi theo độ được ưa chuộng của súng */
export function sortSkins(list) {
  const gun = (s) => { const i = GUN_ORDER.indexOf(s.weapon); return i < 0 ? 99 : i; };
  return [...list].sort((a, b) => a.bp - b.bp || (a.tier?.rank ?? 9) - (b.tier?.rank ?? 9) || gun(a) - gun(b) || a.name.localeCompare(b.name));
}
