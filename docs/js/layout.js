// Xếp skin vào khung: ô nào hiện skin nào, skin dư nằm ở dải nào, dải đặt ở đâu.
import { sortSkins } from './data.js?v=7';

export const W = 1872, H = 1061;
const col = (c, x, rows) => rows.map(([weapon, y, h]) => ({ key: weapon, weapon, col: c, x, y, w: 300, h }));

export const SLOTS = [
  ...col(0, 127, [['Classic', 178, 121], ['Shorty', 314, 121], ['Frenzy', 450, 121], ['Ghost', 587, 121], ['Bandit', 723, 121], ['Sheriff', 859, 121]]),
  ...col(1, 467, [['Stinger', 178, 122], ['Spectre', 315, 122], ['Bucky', 518, 122], ['Judge', 655, 122], ['Melee', 857, 123]]),
  ...col(2, 807, [['Bulldog', 178, 147], ['Guardian', 341, 147], ['Warden', 505, 147], ['Phantom', 668, 147], ['Vandal', 832, 147]]),
  ...col(3, 1147, [['Marshal', 178, 135], ['Outlaw', 329, 135], ['Operator', 479, 135], ['Ares', 694, 135], ['Odin', 844, 135]]),
];
export const HEADINGS = [
  ['SÚNG PHỤ', 277, 153], ['SMG', 617, 153], ['SÚNG SĂN', 617, 486], ['CẬN CHIẾN', 617, 826], ['SÚNG TRƯỜNG', 957, 153],
  ['SÚNG BẮN TỈA', 1297, 153], ['SÚNG MÁY', 1297, 662], ['THẺ NGƯỜI CHƠI', 1623, 153], ['CẢM XÚC', 1623, 722],
];

export const isValued = (s) => !!s && !s.isDefault && !s.random && !s.bp;

export function compose(D, st) {
  const owned = sortSkins(st.owned.map((id) => D.skins.get(id)).filter(Boolean));
  const of = (w) => owned.filter((s) => s.weapon === w);
  const used = new Set();
  const cells = [];

  for (const slot of SLOTS) {
    const ov = st.slots[slot.key];
    const eq = st.equipped[slot.weapon];
    let skin, chroma = 0, buddy = eq?.buddy || null, frame;
    if (ov?.skin && D.skins.has(ov.skin)) {
      skin = D.skins.get(ov.skin); chroma = ov.chroma || 0;
    } else {
      const list = of(slot.weapon);
      const cur = eq && D.skins.get(eq.skin);
      // Đang trang bị skin nạp tiền → giữ nguyên như trong game; không thì lấy skin xịn nhất acc có
      if (isValued(cur)) { skin = cur; chroma = eq.chroma || 0; }
      else skin = list.find(isValued) || (cur && !cur.random && !cur.isDefault ? cur : list[0]) || D.weapons.get(slot.weapon);
      if (cur && skin === cur) chroma = eq.chroma || 0;
    }
    if (ov && 'buddy' in ov) buddy = ov.buddy;
    if (ov && 'frame' in ov) frame = ov.frame;
    if (skin && !skin.isDefault) used.add(skin.id);
    cells.push({ slot, skin, chroma, buddy, frame: frame ?? isValued(skin), manual: !!ov?.skin });
  }

  // Ô súng mặc định → thay bằng skin dư cùng cột (đúng cách đang ghép tay)
  if (st.opts.fill) {
    for (let c = 0; c < 4; c++) {
      const inCol = cells.filter((x) => x.slot.col === c);
      const weapons = new Set(inCol.map((x) => x.slot.weapon));
      const extra = owned.filter((s) => weapons.has(s.weapon) && isValued(s) && !used.has(s.id));
      for (const cell of inCol) {
        if (!extra.length) break;
        if (cell.manual || !cell.skin?.isDefault) continue;
        cell.skin = extra.shift(); cell.chroma = 0; cell.filled = true;
        cell.frame = st.slots[cell.slot.key]?.frame ?? true;
        used.add(cell.skin.id);
      }
    }
  }

  const strips = [];
  if (st.opts.strips) {
    for (const slot of SLOTS) {
      if (st.hideStrip[slot.weapon]) continue;
      const pool = of(slot.weapon).filter((s) => st.opts.bp || isValued(s) || used.has(s.id));
      const rest = pool.filter((s) => !used.has(s.id));
      if (!rest.length) continue;
      const items = st.opts.shown ? [...pool.filter((s) => used.has(s.id)), ...rest] : rest;
      const perRow = Math.min(items.length, 17);
      const iw = Math.min(74, 1360 / perRow), ih = 64;
      strips.push({ weapon: slot.weapon, slot, items, used, perRow, iw, ih, w: iw * perRow, h: ih * Math.ceil(items.length / perRow) });
    }
    place(strips, cells, st.stripPos);
    const where = st.opts.where || 'auto';
    const moved = Object.keys(st.stripPos).length > 0; // đã tự kéo dải thì tôn trọng chỗ người dùng đặt
    if (strips.length && (where === 'below' || (where === 'auto' && !moved && crowded(strips, cells)))) return { cells, strips, owned, below: true, H: shelve(strips) };
  }
  return { cells, strips, owned, below: false, H };
}

const gunBox = ({ slot: s }) => ({ x: s.x + 35, y: s.y + s.h * 0.2, w: s.w - 70, h: s.h * 0.52 });
/** Có súng nào bị dải che quá 1/4, hoặc hai dải đè nhau không? */
function crowded(strips, cells) {
  if (cells.some((c) => { const b = gunBox(c); return strips.reduce((n, s) => n + hit(s.x, s.y, s.w, s.h, b), 0) > b.w * b.h * 0.25; })) return true;
  return strips.some((s, i) => strips.slice(i + 1).some((d) => hit(s.x, s.y, s.w, s.h, d) > 0));
}

export const SHELF = { top: 1040, x0: 56, x1: W - 56, label: 30, gapX: 26, gapY: 22 };
/** Kho lớn: xếp các dải thành hàng bên dưới khung súng. Trả về chiều cao ảnh mới */
function shelve(strips) {
  const { top, x0, x1, label, gapX, gapY } = SHELF, full = x1 - x0;
  for (const s of strips) {
    s.perRow = Math.min(s.items.length, Math.floor(full / 74)); s.iw = 74; s.ih = 64;
    s.rows = Math.ceil(s.items.length / s.perRow); s.w = s.perRow * s.iw; s.h = s.rows * s.ih;
  }
  strips.sort((a, b) => b.rows - a.rows || b.w - a.w);
  const shelves = [];
  for (const s of strips) {
    let r = shelves.find((q) => q.rows === s.rows && q.x + s.w <= x1);
    if (!r) shelves.push(r = { rows: s.rows, x: x0, list: [] });
    s.x = r.x; r.x += s.w + gapX; r.list.push(s);
  }
  let y = top;
  for (const r of shelves) {
    const shift = Math.round((x1 - (r.x - gapX)) / 2); // canh giữa từng hàng
    for (const s of r.list) { s.x += shift; s.y = y + label; }
    y += label + r.rows * 64 + gapY;
  }
  return y + 62; // chừa chỗ cho thanh liên hệ
}

const LIMIT = { x0: 30, x1: 1492, y0: 134, y1: 1000 };
export const clampStrip = (s, x, y) => ({ x: Math.max(LIMIT.x0, Math.min(W - 30 - s.w, x)), y: Math.max(LIMIT.y0, Math.min(LIMIT.y1 + 20 - s.h, y)) });
const hit = (ax, ay, aw, ah, b) => Math.max(0, Math.min(ax + aw, b.x + b.w) - Math.max(ax, b.x)) * Math.max(0, Math.min(ay + ah, b.y + b.h) - Math.max(ay, b.y));

/** Tìm chỗ cho từng dải: gần ô của nó, ít che súng nhất, không đè dải khác */
function place(strips, cells, saved) {
  const guns = cells.map(({ slot: s, frame, skin }) => ({ x: s.x + 35, y: s.y + s.h * 0.2, w: s.w - 70, h: s.h * 0.52, k: frame ? 3 : skin?.isDefault ? 0.4 : 1.5 }));
  const heads = HEADINGS.map(([t, x, y]) => ({ x: x - t.length * 6, y: y - 24, w: t.length * 12, h: 40, k: 9 }));
  const boxes = [...guns, ...heads];
  const done = [];
  for (const s of strips) if (saved[s.weapon]) { Object.assign(s, clampStrip(s, saved[s.weapon].x, saved[s.weapon].y)); done.push(s); }
  for (const s of strips.filter((x) => !saved[x.weapon]).sort((a, b) => b.w - a.w)) {
    const ax = s.slot.x + s.slot.w / 2 - s.w / 2, ay = s.slot.y + s.slot.h - s.h * 0.62;
    let best = null;
    const x1 = Math.max(LIMIT.x0, LIMIT.x1 - s.w), y1 = LIMIT.y1 - s.h;
    for (let y = LIMIT.y0; y <= y1; y += 6) {
      if (Math.abs(y - ay) > 260) continue;
      for (let x = LIMIT.x0; x <= x1; x += 18) {
        let c = Math.abs(y - ay) * 45 + Math.abs(x - ax) * 14;
        if (best && c >= best.c) continue;
        for (const b of boxes) c += hit(x, y, s.w, s.h, b) * b.k;
        for (const d of done) c += hit(x - 8, y - 8, s.w + 16, s.h + 16, d) * 400;
        if (!best || c < best.c) best = { x, y, c };
      }
    }
    Object.assign(s, best ? { x: best.x, y: best.y } : clampStrip(s, ax, ay));
    done.push(s);
  }
  strips.sort((a, b) => a.y - b.y);
}
