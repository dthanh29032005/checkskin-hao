// Vẽ khung quảng cáo 1872×1061 lên canvas. Toạ độ, màu đo từ ảnh đang làm tay.
import qrcode from '../vendor/qrcode.mjs';
import { W, HEADINGS } from './layout.js?v=7';

const PURPLE = '#4e3e97', GLOW = '#8a45bd', INK = '#26318f';
const F = { head: '"Fira Sans"', price: 'Electrolize', title: 'Anton', label: '"Noto Sans"' };
export const FONTS = ['900 40px "Fira Sans"', '400 40px Electrolize', '400 30px Anton', '400 14px "Noto Sans"'];
// Bề ngang súng trong ô, theo tỉ lệ ở màn Bộ sưu tập
const GUN_W = { Classic: 94, Shorty: 158, Frenzy: 106, Ghost: 154, Bandit: 108, Sheriff: 134, Stinger: 172, Spectre: 190, Bucky: 238, Judge: 204, Melee: 170, Bulldog: 228, Guardian: 238, Warden: 236, Phantom: 238, Vandal: 236, Marshal: 238, Outlaw: 238, Operator: 238, Ares: 230, Odin: 210 };

// ---------- Ảnh ----------
const cache = new Map();
/** Tải ảnh và cắt bỏ viền trong suốt. Trả về canvas, hoặc null nếu lỗi. */
function load(src, trim) {
  const key = (trim ? 't:' : '') + src;
  if (!cache.has(key)) {
    const once = (url) => new Promise((res, rej) => {
      const im = new Image();
      if (!/^(data|blob):/.test(url)) im.crossOrigin = 'anonymous';
      im.onload = () => res(im); im.onerror = rej; im.src = url;
    });
    // Bản trong bộ nhớ đệm có thể thiếu header CORS → thử lại bằng địa chỉ khác để tải bản mới
    const p = once(src).catch((e) => { if (!/^https:/.test(src)) throw e; return once(`${src}?cors=1`); }).then((im) => (trim ? trimmed(im) : im));
    cache.set(key, p.catch(() => { cache.delete(key); return null; }));
  }
  return cache.get(key);
}
function trimmed(im) {
  const c = document.createElement('canvas');
  c.width = im.naturalWidth; c.height = im.naturalHeight;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 12) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) return im;
  const o = document.createElement('canvas');
  o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
  o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
  return o;
}

const skinImage = (s, chroma) => (chroma && s.chromas[chroma]?.image) || s.image;

/** Tải trước mọi ảnh cần cho lần vẽ. Trả về { images, failed } */
export async function prepare(D, st, comp) {
  const want = new Map();
  const add = (src, trim) => { if (src) want.set((trim ? 't:' : '') + src, [src, trim]); };
  for (const c of comp.cells) { if (c.skin) add(skinImage(c.skin, c.chroma), true); if (c.buddy) add(D.buddies.get(c.buddy)?.image, true); }
  for (const s of comp.strips) for (const i of s.items) add(i.image, true);
  add(D.cards.get(st.card)?.image);
  for (const s of st.sprays) if (s) add(D.sprays.get(s)?.image, true);
  add(st.shop.logo || 'img/logo.png'); add('img/mb.png');
  const images = new Map();
  let failed = 0;
  await Promise.all([...want].map(async ([k, [src, trim]]) => { const im = await load(src, trim); if (im) images.set(k, im); else failed++; }));
  return { images, failed };
}

// ---------- Tiện ích vẽ ----------
const poly = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
const fill = (g, pts, c) => { poly(g, pts); g.fillStyle = c; g.fill(); };
const line = (g, x0, y0, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
function contain(g, im, cx, cy, mw, mh) {
  const k = Math.min(mw / im.width, mh / im.height), w = im.width * k, h = im.height * k;
  g.drawImage(im, cx - w / 2, cy - h / 2, w, h);
}
/** Chữ canh giữa, tự thu ngang khi dài hơn chỗ trống */
function text(g, s, x, y, { font, size, weight = 400, max = 9999, color = '#fff', align = 'center', stroke, sw = 0, spacing = 0, sy = 1 }) {
  g.save();
  g.font = `${weight} ${size}px ${font}`;
  g.letterSpacing = `${spacing}px`;
  g.textAlign = align; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const k = Math.min(1, max / Math.max(1, g.measureText(s).width));
  g.translate(x, y); g.scale(k, sy);
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = sw; g.strokeText(s, 0, 0); }
  g.fillStyle = color; g.fillText(s, 0, 0);
  g.restore();
}

// ---------- Từng phần ----------
function background(g, H) {
  const bg = g.createLinearGradient(0, 110, 0, H);
  bg.addColorStop(0, '#1c212d'); bg.addColorStop(0.55, '#1f2532'); bg.addColorStop(1, '#1e2f43');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const r = g.createRadialGradient(930, 960, 40, 930, 960, 760);
  r.addColorStop(0, 'rgba(38,84,130,.5)'); r.addColorStop(1, 'rgba(38,84,130,0)');
  g.fillStyle = r; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(78,150,196,.13)'; g.lineWidth = 2;
  for (const x of [-300, 130, 790, 1130, 1790]) { line(g, x, 1061, x + 960, 101); line(g, x + 300, 101, x + 1260, 1061); }
}

function cellFrame(g, { x, y, w, h }) {
  const segs = () => {
    g.beginPath();
    g.moveTo(x + 57, y + h - 1); g.lineTo(x + 26, y + h - 1); g.lineTo(x - 2, y + h - 22); g.lineTo(x - 2, y);
    g.lineTo(x + w + 2, y); g.lineTo(x + w + 2, y + h - 22); g.lineTo(x + w - 26, y + h - 1); g.lineTo(x + w - 72, y + h - 1);
    g.moveTo(x + 81, y + h - 1); g.lineTo(x + w - 79, y + h - 1);
  };
  const wedge = [
    [[x - 6, y - 5], [x + 31, y - 5], [x + 36, y - 0.5], [x - 1, y - 0.5]],
    [[x + w + 6, y - 5], [x + w - 31, y - 5], [x + w - 36, y - 0.5], [x + w + 1, y - 0.5]],
    [[x - 3, y + h - 15], [x - 3, y + h], [x + 15, y + h]],
    [[x + w + 3, y + h - 15], [x + w + 3, y + h], [x + w - 15, y + h]],
  ];
  g.save();
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.shadowColor = GLOW; g.shadowBlur = 5;
  g.strokeStyle = GLOW; g.lineWidth = 9; segs(); g.stroke();
  g.lineWidth = 6; for (const p of wedge) { poly(g, p); g.stroke(); }
  g.shadowBlur = 0;
  g.strokeStyle = '#fff'; g.lineWidth = 2.6; segs(); g.stroke();
  for (const p of wedge) fill(g, p, '#fff');
  g.restore();
}

function cell(g, c, get, D) {
  const { x, y, w, h } = c.slot;
  const gr = g.createLinearGradient(0, y, 0, y + h);
  if (c.frame) { gr.addColorStop(0, '#363b58'); gr.addColorStop(1, y > 600 ? '#2c3d63' : '#2e3350'); }
  else { gr.addColorStop(0, 'rgba(58,60,71,.82)'); gr.addColorStop(1, 'rgba(38,42,54,.6)'); }
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  if (!c.frame) {
    g.strokeStyle = '#474b52'; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, w - 2, h - 2);
    g.strokeStyle = '#7c8087'; line(g, x + 81, y + h - 1, x + w - 81, y + h - 1);
    g.fillStyle = '#20242f'; g.fillRect(x + 74, y + h - 3, 7, 5); g.fillRect(x + w - 81, y + h - 3, 7, 5);
  }
  const weapon = c.skin?.weapon || c.slot.weapon;
  text(g, weapon === 'Melee' ? 'CẬN CHIẾN' : weapon.toUpperCase(), x + (c.frame ? 24 : 11), y + h - 15, { font: F.label, size: 13.5, color: 'rgba(170,184,200,.62)', align: 'left' });
  if (c.frame) cellFrame(g, c.slot);
  const im = c.skin && get(skinImage(c.skin, c.chroma), true);
  if (im) contain(g, im, x + w / 2, y + h * 0.47, GUN_W[weapon] || 200, h * (weapon === 'Melee' ? 0.68 : 0.62));
  const b = c.buddy && get(D.buddies.get(c.buddy)?.image, true);
  if (b) contain(g, b, x + w - 23, y + h - 37, 34, 52);
}

function star(g, x, y, r) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  g.closePath(); g.fillStyle = '#f0c05a'; g.fill();
}

function strip(g, s, get) {
  const { x, y, w, h, iw, ih } = s;
  g.save();
  g.fillStyle = '#0e1b26'; g.fillRect(x, y, w, h);
  s.items.forEach((it, i) => {
    const ix = x + (i % s.perRow) * iw, iy = y + Math.floor(i / s.perRow) * ih;
    g.save();
    g.beginPath(); g.rect(ix + 1, iy, iw - 2, ih); g.clip();
    const gr = g.createLinearGradient(0, iy, 0, iy + ih);
    gr.addColorStop(0, '#182a36'); gr.addColorStop(1, '#10222f');
    g.fillStyle = gr; g.fillRect(ix, iy, iw, ih);
    const im = get(it.image, true);
    if (im) { // phóng to phần thân sau, xoay chéo như ô chọn skin trong game
      g.translate(ix + iw / 2, iy + ih / 2);
      g.rotate((it.weapon === 'Melee' ? 18 : 30) * Math.PI / 180);
      const short = im.width / im.height < 1.9;
      const zw = it.weapon === 'Melee' ? Math.min(iw * 1.7, (ih * 1.6 * im.width) / im.height) : iw * (short ? 1.45 : 2.35);
      const zh = (zw * im.height) / im.width;
      g.drawImage(im, -zw * (it.weapon === 'Melee' || short ? 0.5 : 0.62), -zh / 2, zw, zh);
    }
    g.restore();
    if (i % s.perRow) { g.strokeStyle = 'rgba(120,150,170,.35)'; g.lineWidth = 1; line(g, ix, iy, ix, iy + ih); }
    star(g, ix + iw - 11, iy + ih - 11, 7.5);
    if (s.used.has(it.id)) {
      g.strokeStyle = '#e9f3f0'; g.lineWidth = 3; g.beginPath(); g.moveTo(ix + 7, iy + 12); g.lineTo(ix + 12, iy + 17); g.lineTo(ix + 21, iy + 7); g.stroke();
    }
  });
  g.lineJoin = 'round';
  g.shadowColor = GLOW; g.shadowBlur = 6; g.strokeStyle = GLOW; g.lineWidth = 8; g.strokeRect(x, y, w, h);
  g.shadowBlur = 0; g.strokeStyle = '#fff'; g.lineWidth = 2.4; g.strokeRect(x, y, w, h);
  g.restore();
}

function playerCard(g, st, get, D) {
  const x = 1520, y = 186, w = 206;
  const im = get(D.cards.get(st.card)?.image);
  g.save();
  g.beginPath(); g.rect(x, y, w, 474); g.clip();
  if (im) g.drawImage(im, x, y, w, (w * im.height) / im.width);
  else { g.fillStyle = '#26303e'; g.fillRect(x, y, w, 474); }
  const f = g.createLinearGradient(0, y + 250, 0, y + 474);
  f.addColorStop(0, 'rgba(31,37,50,0)'); f.addColorStop(1, 'rgba(31,37,50,1)');
  g.fillStyle = f; g.fillRect(x, y, w, 475);
  g.restore();
  fill(g, [[x, y - 1], [x + 74, y - 1], [x + 78, y + 3], [x, y + 5]], '#ece6df');
  fill(g, [[x + w, y - 1], [x + w - 74, y - 1], [x + w - 78, y + 3], [x + w, y + 5]], '#ece6df');
  if (st.level) {
    const cx = x + w / 2, cy = y + 2;
    poly(g, [[cx - 24, cy], [cx - 15, cy - 11], [cx + 15, cy - 11], [cx + 24, cy], [cx + 15, cy + 11], [cx - 15, cy + 11]]);
    g.fillStyle = '#1d1f26'; g.fill(); g.strokeStyle = '#d7d3cc'; g.lineWidth = 2; g.stroke();
    text(g, String(st.level), cx, cy + 1, { font: F.label, size: 13, max: 32 });
  }
}

function wheel(g, st, get, D) {
  const cx = 1623, cy = 872;
  g.strokeStyle = 'rgba(150,165,180,.38)'; g.lineWidth = 2;
  for (const r of [121, 41, 11, 6]) { g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); }
  g.strokeStyle = 'rgba(150,165,180,.2)'; g.beginPath(); g.arc(cx, cy, 78, 0, 7); g.stroke();
  g.strokeStyle = 'rgba(190,200,210,.45)';
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) line(g, cx + a * 31, cy + b * 31, cx + a * 92, cy + b * 92);
  [[0, -78], [78, 0], [0, 78], [-78, 0]].forEach(([dx, dy], i) => { const im = st.sprays[i] && get(D.sprays.get(st.sprays[i])?.image, true); if (im) contain(g, im, cx + dx, cy + dy, 54, 54); });
}

let qrMemo = {};
function qrMatrix(link) {
  if (qrMemo.link !== link) {
    const q = qrcode(0, 'H'); // mức sửa lỗi cao nhất vì có logo ở giữa
    q.addData(link); q.make();
    qrMemo = { link, q };
  }
  return qrMemo.q;
}
function qrBox(g, st) {
  if (!st.shop.qr) return;
  const x = 1528, y = 436, s = 244;
  const seg = [[x - 9, y - 8], [x + 62, y - 8], [x + 70, y - 2], [x + s - 4, y - 2], [x + s + 9, y - 10], [x + s + 9, y + 66], [x + s + 2, y + 74], [x + s + 2, y + s + 0], [x + s + 9, y + s + 9], [x + s - 62, y + s + 9], [x + s - 70, y + s + 3], [x + 2, y + s + 3], [x - 10, y + s + 11], [x - 10, y + s - 68], [x - 3, y + s - 76], [x - 3, y]];
  g.save(); g.lineJoin = 'round';
  g.shadowColor = GLOW; g.shadowBlur = 8; poly(g, seg); g.strokeStyle = GLOW; g.lineWidth = 7; g.stroke();
  g.shadowBlur = 0; g.fillStyle = '#fff'; g.fill();
  g.strokeStyle = GLOW; g.lineWidth = 2.5; g.strokeRect(x + 2, y + 2, s - 4, s - 4);
  g.restore();
  const q = qrMatrix(st.shop.qr), n = q.getModuleCount(), pad = 15, u = (s - pad * 2) / n, ox = x + pad, oy = y + pad;
  const finder = (r, c) => (r < 7 && (c < 7 || c >= n - 7)) || (r >= n - 7 && c < 7);
  const mid = n / 2, hole = n * 0.125;
  g.fillStyle = '#000';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (!q.isDark(r, c) || finder(r, c) || Math.hypot(r + 0.5 - mid, c + 0.5 - mid) < hole + 0.4) continue;
    g.beginPath(); g.arc(ox + (c + 0.5) * u, oy + (r + 0.5) * u, u * 0.5, 0, 7); g.fill();
  }
  for (const [r, c] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
    const a = ox + c * u, b = oy + r * u;
    g.lineWidth = u; g.strokeStyle = '#000';
    g.beginPath(); g.roundRect(a + u / 2, b + u / 2, 6 * u, 6 * u, u * 1.1); g.stroke();
    g.beginPath(); g.roundRect(a + 2 * u, b + 2 * u, 3 * u, 3 * u, u * 0.6); g.fill();
  }
  g.beginPath(); g.arc(x + s / 2, y + s / 2, hole * u, 0, 7); g.fill();
  text(g, 'Zalo', x + s / 2, y + s / 2, { font: F.head, weight: 900, size: 19, max: hole * u * 1.7 });
}

function promo(g, st) {
  const lines = st.shop.promo.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 3);
  const o = { font: F.head, weight: 900, size: 35, max: 376, spacing: 1 };
  g.save(); g.shadowColor = '#8a38c4'; g.shadowBlur = 10;
  lines.forEach((s, i) => text(g, s, 1650, 306 + i * 43, { ...o, stroke: '#7a35ad', sw: 15, color: '#7a35ad' }));
  g.restore();
  lines.forEach((s, i) => text(g, s, 1650, 306 + i * 43, { ...o, stroke: INK, sw: 3 }));
}

export const money = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '.');

function header(g, st, get, H) {
  g.fillStyle = PURPLE;
  g.fillRect(0, 0, W, 117); g.fillRect(0, 0, 20, H); g.fillRect(W - 20, 0, 20, H); g.fillRect(0, H - 10, W, 10);

  const logo = get(st.shop.logo || 'img/logo.png');
  if (logo) contain(g, logo, 66, 56, 72, 72);
  const [b1, b2 = ''] = st.shop.brand.split('\n');
  const brand = (dy, k, color, stroke, sw) => {
    g.save(); g.translate(206, 60 + dy); g.scale(k, k);
    if (b2) { text(g, b1, 0, -22, { font: F.head, weight: 900, size: 35, max: 200, spacing: 1, color, stroke, sw }); text(g, b2, 0, 21, { font: F.head, weight: 900, size: 35, max: 200, spacing: 1, color, stroke, sw }); }
    else text(g, b1, 0, 0, { font: F.head, weight: 900, size: 42, max: 200, color, stroke, sw });
    g.restore();
  };
  g.save(); g.beginPath(); g.rect(90, 0, 236, 101); g.clip(); // tia sáng xanh phía sau tên shop
  for (let i = 26; i >= 1; i--) { const t = i / 26; g.globalAlpha = 0.1 + 0.3 * (1 - t); brand(14 * t, 1 - 0.42 * t, i % 2 ? '#3f86cf' : '#355fb8'); }
  g.restore();
  brand(0, 1, '#fff', INK, 3);

  const big = { font: F.head, weight: 900, stroke: INK, sw: 3 };
  text(g, 'CODE DROP', 498, 34, { ...big, size: 33, max: 196, spacing: 1 });
  text(g, st.code ? `#${st.code.replace(/^#/, '')}` : '#----', 498, 77, { ...big, size: 58, max: 200 });

  // Hộp giá
  const box = [[621, 0], [1251, 0], [1180, 131], [693, 131]];
  g.save(); poly(g, box); g.clip();
  const lg = g.createLinearGradient(640, 0, 1240, 0);
  lg.addColorStop(0, '#3f8f6a'); lg.addColorStop(0.3, '#2d7b6d'); lg.addColorStop(0.55, '#3d4f99'); lg.addColorStop(0.8, '#7a4c93'); lg.addColorStop(1, '#c2618e');
  g.fillStyle = lg; g.fillRect(600, 0, 700, 131);
  for (const [cx, cy, r, c] of [[640, 0, 170, '255,255,255'], [940, -20, 200, '176,214,214'], [700, 130, 120, '45,135,90'], [1240, 0, 130, '214,102,142']]) {
    const rg = g.createRadialGradient(cx, cy, 0, cx, cy, r); rg.addColorStop(0, `rgba(${c},1)`); rg.addColorStop(1, `rgba(${c},0)`); g.fillStyle = rg; g.fillRect(600, 0, 700, 131);
  }
  g.restore();
  const has = st.price > 0, old = has && st.sale > 0 ? st.price / (1 - st.sale / 100) : 0;
  const pf = { font: F.price, stroke: INK };
  const thick = (s, x, y, size, max, sy, sw) => { text(g, s, x, y, { ...pf, size, max, sy, sw: sw + 4 }); text(g, s, x, y, { ...pf, size, max, sy, stroke: '#fff', sw }); };
  if (old) {
    const s = money(Math.round(old / 1000) * 1000);
    thick(s, 939, 24, 34, 260, 0.9, 1);
    g.strokeStyle = '#fff'; g.lineWidth = 3; line(g, 844, 24, 1034, 24);
  }
  thick(has ? money(st.price) : 'LIÊN HỆ', 938, old ? 84 : 68, 82, 400, 1.12, 4);

  const two = (v, x, max) => { const l = v.split('\n').slice(0, 2); l.forEach((s, i) => text(g, s, x, l.length > 1 ? 34 + i * 42 : 56, { ...big, size: 34, max, spacing: 1 })); };
  two(st.mail, 1348, 196);
  text(g, 'RANK', 1578, 40, { ...big, size: 32, spacing: 1 });
  text(g, st.rank || '---', 1578, 78, { ...big, size: 32, max: 126, spacing: 1 });
  text(g, 'LEVEL', 1777, 28, { ...big, size: 34, spacing: 1 });
  text(g, st.level ? String(st.level) : '--', 1777, 65, { ...big, size: 36, max: 126 });
  // VP / RP
  g.strokeStyle = '#fff'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(1707, 93); g.lineTo(1712, 101); g.lineTo(1717, 93); g.stroke();
  text(g, String(st.vp ?? 0), 1743, 98, { font: F.price, size: 17, stroke: '#fff', sw: 0.8, max: 40 });
  g.lineWidth = 1.8; g.beginPath(); g.arc(1788, 97, 8, 0, 7); g.stroke();
  text(g, 'R', 1788, 98, { font: F.label, size: 10, weight: 400, stroke: '#fff', sw: 0.6 });
  text(g, String(st.rp ?? 0), 1818, 98, { font: F.price, size: 17, stroke: '#fff', sw: 0.8, max: 36 });

  g.lineWidth = 3; line(g, 331, 16, 355, 101); line(g, 1501, 16, 1477, 101); line(g, 1689, 16, 1665, 101);

  if (old) { // nhãn giảm giá, thu nhỏ và kéo sang trái để không che chữ SÚNG BẮN TỈA
    g.save(); g.translate(1176, 118); g.rotate(0.23); g.scale(0.78, 0.78);
    g.fillStyle = '#a80f16'; g.beginPath(); g.roundRect(-66, -46, 150, 82, 14); g.fill();
    g.fillStyle = '#ed1c24'; g.beginPath(); g.moveTo(-48, -38); g.lineTo(66, -38); g.quadraticCurveTo(80, -38, 80, -24); g.lineTo(80, 30); g.quadraticCurveTo(80, 44, 66, 44); g.lineTo(-48, 44); g.quadraticCurveTo(-84, 30, -84, 3); g.quadraticCurveTo(-84, -26, -48, -38); g.fill();
    g.fillStyle = '#6a4a9c'; g.beginPath(); g.arc(-66, 0, 8, 0, 7); g.fill();
    text(g, 'SALE', -31, -11, { font: F.price, size: 20, stroke: '#fff', sw: 0.8, max: 46 }); text(g, 'OFF', -31, 12, { font: F.price, size: 20, stroke: '#fff', sw: 0.8 });
    text(g, `${st.sale}%`, 35, 3, { font: F.label, size: 40, max: 74, sy: 1.25, stroke: '#fff', sw: 1.6 });
    g.restore();
  }
}

function footer(g, st, get) {
  const H = 1061; // toạ độ gốc, draw() dời xuống khi ảnh cao hơn
  g.fillStyle = PURPLE;
  g.beginPath(); g.moveTo(363, H); g.quadraticCurveTo(372, 1005, 422, 1005); g.lineTo(1452, 1005); g.quadraticCurveTo(1500, 1005, 1509, H); g.fill();
  const item = (x, a, b) => {
    text(g, a, x, 1020, { font: F.price, size: 15.5, align: 'left', stroke: '#fff', sw: 0.5, max: 180 });
    text(g, b, x, 1040, { font: F.price, size: 21.5, align: 'left', stroke: '#fff', sw: 0.9, max: 184 });
  };
  g.fillStyle = '#fff';
  for (const x of [649, 934, 1219]) g.fillRect(x, 1016, 4, 32);
  // Zalo
  g.fillStyle = '#0068ff'; g.beginPath(); g.arc(419, 1030, 21, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.roundRect(402, 1012, 37, 33, 13); g.fill();
  text(g, 'Zalo', 420.5, 1029, { font: F.head, weight: 900, size: 14, color: '#0068ff' });
  item(447, 'ZALO.ME/', st.shop.zalo);
  // Facebook
  g.fillStyle = '#0866ff'; g.beginPath(); g.arc(694, 1032, 19.5, 0, 7); g.fill();
  g.save(); g.beginPath(); g.arc(694, 1032, 19.5, 0, 7); g.clip(); text(g, 'f', 696, 1035, { font: F.head, weight: 900, size: 40 }); g.restore();
  item(720, 'FACEBOOK.COM/', st.shop.fb);
  // Ngân hàng
  const mb = get('img/mb.png');
  if (mb) { g.save(); g.beginPath(); g.roundRect(962, 1010, 41, 41, 9); g.clip(); g.drawImage(mb, 962, 1010, 41, 41); g.restore(); }
  item(1010, `${st.shop.bank}/`, st.shop.bankNo);
  // Checkscam
  g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.arc(1261, 1025, 9, Math.PI, 0); g.lineTo(1270, 1034); g.moveTo(1252, 1025); g.lineTo(1252, 1034); g.stroke();
  g.fillStyle = '#fff'; g.beginPath(); g.roundRect(1246, 1029, 31, 22, 4); g.fill();
  g.fillStyle = PURPLE; g.beginPath(); g.arc(1261.5, 1038, 3, 0, 7); g.fill(); g.fillRect(1260, 1038, 3, 7);
  item(1285, 'ADMIN.CHECKSCAM.VN/', st.shop.scam);
}

export function draw(canvas, D, st, comp, images, scale = 1) {
  const H = comp.H;
  canvas.width = W * scale; canvas.height = H * scale;
  const g = canvas.getContext('2d');
  g.scale(scale, scale); g.imageSmoothingQuality = 'high';
  const get = (src, trim) => (src ? images.get((trim ? 't:' : '') + src) : null);
  background(g, H);
  for (const [t, x, y] of HEADINGS) text(g, t, x, y, { font: F.title, size: 24, color: '#ece8e1' });
  // ô thường vẽ trước để viền tím không bị ô bên cạnh đè
  for (const c of comp.cells) if (!c.frame) cell(g, c, get, D);
  for (const c of comp.cells) if (c.frame) cell(g, c, get, D);
  playerCard(g, st, get, D);
  wheel(g, st, get, D);
  promo(g, st);
  qrBox(g, st);
  header(g, st, get, H);
  g.save(); g.translate(0, H - 1061); footer(g, st, get); g.restore();
  if (comp.below) {
    text(g, 'KHO SKIN', W / 2, 1012, { font: F.title, size: 30, color: '#ece8e1' });
    g.strokeStyle = 'rgba(138,69,189,.8)'; g.lineWidth = 2; line(g, 56, 1012, W / 2 - 90, 1012); line(g, W / 2 + 90, 1012, W - 56, 1012);
    for (const s of comp.strips) text(g, `${s.weapon === 'Melee' ? 'CẬN CHIẾN' : s.weapon.toUpperCase()} (${s.items.length})`, s.x + s.w / 2, s.y - 15, { font: F.title, size: 18, color: '#cfd3e6', max: Math.max(s.w + 20, 90) });
  }
  for (const s of comp.strips) strip(g, s, get);
}
