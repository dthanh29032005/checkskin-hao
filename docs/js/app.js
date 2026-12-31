import { loadData, norm, sortSkins } from './data.js?v=7';
import { RANKS, fromServer, fromText } from './parse.js?v=7';
import { SLOTS, W, H, clampStrip, compose } from './layout.js?v=7';
import { FONTS, draw, money, prepare } from './render.js?v=7';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter((k) => k != null)); return n; };

// crossOrigin: máy chủ ảnh chỉ gửi header CORS khi có Origin; thiếu nó, ảnh đệm lại sẽ không vẽ được lên canvas
const pic = (src) => el('img', { crossOrigin: 'anonymous', alt: '', loading: 'lazy', src });

const LOGIN = 'https://auth.riotgames.com/authorize?redirect_uri=http%3A%2F%2Flocalhost%2Fredirect&client_id=riot-client&response_type=token%20id_token&nonce=1&scope=openid%20link%20ban%20lol_region%20account';
const API_URL = 'https://pobcexjxxieqhljqbhpc.supabase.co/functions/v1/checkskin';
const SHOP = { brand: 'VIỆT HÀO\nVALORANT', promo: 'THAM GIA BOX ZALO\nĐỂ NHẬN THÊM ƯU ĐÃI\nSĂN ACC GIÁ RẺ', qr: 'https://zaloapp.com/qr/g/vbichxbptalumqczniyr?src=qr', zalo: '0379 748 152', fb: 'ShopAccVietHao', bank: 'MB BANK', bankNo: '323 1611 2003', scam: 'viet-hao/', logo: '' };
const MAILS = ['DEAD MAIL\nBẢO HÀNH', 'DROP MAIL\nTHƯ BACK', 'DROP MAIL\nTHƯ WELCOME'];
const emptyAcc = () => ({ code: '', price: 0, rank: '', level: null, vp: null, rp: null, owned: [], equipped: {}, card: null, sprays: [null, null, null, null], slots: {}, stripPos: {}, hideStrip: {}, missing: [] });
const defaults = () => ({ ...emptyAcc(), sale: 50, mail: MAILS[0], opts: { fill: true, strips: true, shown: true, bp: false, where: 'auto' } });

const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(`checkskin.${k}`)) || {}; } catch { return {}; } },
  set(k, v) { try { localStorage.setItem(`checkskin.${k}`, JSON.stringify(v)); return true; } catch { return false; } },
};
const draft = store.get('draft');
const st = { ...defaults(), ...draft, opts: { ...defaults().opts, ...draft.opts }, shop: { ...SHOP, ...store.get('shop') } };
let D = null, comp = null, images = new Map(), drag = null, ticket = 0;

const status = (s) => { $('status').textContent = s; };
const fail = (s) => { $('err').textContent = s || ''; $('err').hidden = !s; };

// ---------- Vẽ ----------
async function render() {
  const { shop, ...rest } = st;
  store.set('draft', rest);
  if (!D) return;
  const mine = ++ticket;
  comp = compose(D, st);
  panel();
  draw($('cv'), D, st, comp, images); // vẽ ngay bằng ảnh đã có, rồi vẽ lại khi tải xong
  status('Đang tải ảnh skin…');
  const r = await prepare(D, st, comp);
  if (mine !== ticket) return;
  images = r.images;
  draw($('cv'), D, st, comp, images);
  status(r.failed ? `${r.failed} ảnh chưa tải được, đổi một mục bất kỳ để thử lại` : `${comp.owned.length} skin trong kho`);
}

function panel() {
  for (const k of ['code', 'level', 'vp', 'rp', 'sale', 'rank']) if (document.activeElement !== $(k)) $(k).value = st[k] ?? '';
  if (document.activeElement !== $('price')) $('price').value = st.price ? money(st.price) : '';
  const preset = MAILS.indexOf(st.mail);
  if (document.activeElement !== $('mail')) { $('mailsel').value = preset < 0 || st.mailCustom ? 'x' : preset; $('mail').value = st.mail; }
  $('mailbox').hidden = $('mailsel').value !== 'x';
  $('oldprice').textContent = st.price && st.sale > 0 ? `Giá gạch ngang: ${money(Math.round(st.price / (1 - st.sale / 100) / 1000) * 1000)}` : '';
  for (const k of ['fill', 'strips', 'shown', 'bp']) $(`o-${k}`).checked = st.opts[k];
  $('o-where').value = st.opts.where;
  [...$('scale').options].forEach((o) => { o.textContent = `${W * o.value} × ${comp.H * o.value}`; });
  $('count').textContent = comp.owned.length ? `(${comp.owned.length})` : '';

  $('missing').hidden = !st.missing.length;
  $('missing').textContent = st.missing.length ? `${st.missing.length} mục không khớp skin nào nên chưa đưa vào ảnh: ${st.missing.join(', ')}` : '';

  const box = $('owned');
  box.replaceChildren();
  if (!comp.owned.length) box.append(el('p', { className: 'note', textContent: 'Chưa có skin. Đọc acc ở trên, hoặc bấm Thêm skin.' }));
  const by = new Map();
  for (const s of comp.owned) by.set(s.weapon, [...(by.get(s.weapon) || []), s]);
  for (const [w, list] of by) {
    const cb = el('input', { type: 'checkbox', checked: !st.hideStrip[w], onchange: (e) => { if (e.target.checked) delete st.hideStrip[w]; else st.hideStrip[w] = true; render(); } });
    box.append(el('div', { className: 'group' }, el('h3', {}, `${w === 'Melee' ? 'Cận chiến' : w} (${list.length})`, el('label', { className: 'check' }, cb, 'Dải')),
      ...list.map((s) => el('div', { className: 'item' }, pic(s.image), el('span', {}, s.name, s.bp ? el('small', { textContent: ' · battlepass' }) : null),
        el('button', { textContent: 'Bỏ', ariaLabel: `Bỏ ${s.name}`, onclick: () => removeSkin(s.id) })))));
  }
}
function removeSkin(id) {
  st.owned = st.owned.filter((x) => x !== id);
  for (const [k, v] of Object.entries(st.slots)) if (v.skin === id) delete st.slots[k];
  for (const [k, v] of Object.entries(st.equipped)) if (v.skin === id) delete st.equipped[k];
  render();
}

// ---------- Đọc acc ----------
function applyAccount(a) {
  Object.assign(st, { ...a, slots: {}, stripPos: {}, hideStrip: {} });
  for (const k of ['level', 'vp', 'rp', 'rank']) if (a[k] == null) st[k] = emptyAcc()[k];
  fail(''); render();
}
const isLocal = ['127.0.0.1', 'localhost'].includes(location.hostname) && location.port === '4700'; // chạy bằng npm start
for (const k of ['link', 'api-key']) $(k).onkeydown = (e) => { if (e.key === 'Enter') $('read').click(); };
$('read').onclick = async () => {
  if (!D) return fail('Đợi tải xong danh sách skin rồi thử lại.');
  const link = $('link').value.trim();
  const url = $('api-url').value.trim() || (isLocal ? '/api' : '');
  if (!/access_token=/.test(link)) return fail('Link chưa đúng. Cần copy cả đường link có chữ access_token trên thanh địa chỉ.');
  if (!url) { $('api').open = true; return fail('Trang này chưa nối máy chủ đọc acc nên chưa đọc được link Riot. Điền địa chỉ ở mục Máy chủ đọc acc phía trên, hoặc chạy npm start trên máy shop rồi mở http://127.0.0.1:4700.'); }
  if (url !== '/api' && !$('api-key').value.trim()) { $('api-key').focus(); return fail('Nhập mật khẩu shop rồi bấm Đọc acc.'); }
  if (!/^(https:\/\/|\/api$|http:\/\/(127\.0\.0\.1|localhost)[:/])/.test(url)) return fail('Địa chỉ máy chủ phải bắt đầu bằng https://');
  $('read').disabled = true; $('read').textContent = 'Đang đọc…'; fail('');
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Shop-Key': encodeURIComponent($('api-key').value.trim()) }, body: JSON.stringify({ link, region: $('region').value }) })
      .catch(() => { throw new Error('Không kết nối được máy chủ đọc acc. Kiểm tra địa chỉ và danh sách tên miền được phép.'); });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `Máy chủ báo lỗi ${r.status}`);
    $('link').value = '';
    applyAccount(fromServer(D, j));
  } catch (e) { fail(e.message); } finally { $('read').disabled = false; $('read').textContent = 'Đọc acc'; }
};
$('import').onclick = () => {
  if (!D) return fail('Đợi tải xong danh sách skin rồi thử lại.');
  try { applyAccount(fromText(D, $('paste').value)); $('paste').value = ''; } catch (e) { fail(e.message); }
};
for (const t of ['link', 'paste']) {
  const tab = $(`t-${t}`), other = t === 'link' ? 'paste' : 'link';
  tab.onclick = () => { for (const [x, on] of [[t, true], [other, false]]) { $(`t-${x}`).ariaSelected = String(on); $(`t-${x}`).tabIndex = on ? 0 : -1; $(`p-${x}`).hidden = !on; } fail(''); };
  tab.onkeydown = (e) => { if (/^Arrow(Left|Right)$/.test(e.key)) { $(`t-${other}`).click(); $(`t-${other}`).focus(); } };
}
$('login').href = LOGIN;
const opened = (t) => { $('opened').textContent = t; $('opened').hidden = false; };
$('logout').onclick = () => opened('Đang đăng xuất ở tab Riot. Trang đó tải xong thì quay lại đây bấm Đăng nhập Riot.');
$('login').onclick = () => opened('Trang đăng nhập đã mở ở tab Riot. Đăng nhập xong, tab đó sẽ trống hoặc báo lỗi localhost, như vậy là đúng: copy cả đường link trên thanh địa chỉ của tab đó rồi dán vào ô dưới.');
const api = store.get('api');
$('api-url').value = api.url || (isLocal ? '' : API_URL); $('api-key').value = api.key || '';
$('pass-row').hidden = isLocal; // chạy trên máy shop thì không cần mật khẩu
for (const k of ['api-url', 'api-key']) $(k).onchange = () => store.set('api', { url: $('api-url').value.trim(), key: $('api-key').value });

// ---------- Ô nhập ----------
$('rank').append(el('option', { value: '', textContent: 'Chưa chọn' }), ...RANKS.map((r) => el('option', { value: r, textContent: r })));
$('mailsel').append(...MAILS.map((m, i) => el('option', { value: i, textContent: m.replace('\n', ' · ') })), el('option', { value: 'x', textContent: 'Tự nhập' }));
$('code').oninput = (e) => { st.code = e.target.value.trim(); render(); };
$('rank').onchange = (e) => { st.rank = e.target.value; render(); };
$('price').oninput = (e) => { st.price = Number(e.target.value.replace(/\D/g, '')) || 0; render(); };
$('price').onblur = () => { $('price').value = st.price ? money(st.price) : ''; };
$('sale').oninput = (e) => { st.sale = Math.max(0, Math.min(90, Number(e.target.value) || 0)); render(); };
for (const k of ['level', 'vp', 'rp']) $(k).oninput = (e) => { st[k] = e.target.value === '' ? null : Math.max(0, Number(e.target.value)); render(); };
$('mailsel').onchange = (e) => { st.mailCustom = e.target.value === 'x'; if (!st.mailCustom) st.mail = MAILS[e.target.value]; render(); };
$('mail').oninput = (e) => { st.mail = e.target.value; render(); };
for (const k of ['fill', 'strips', 'shown', 'bp']) $(`o-${k}`).onchange = (e) => { st.opts[k] = e.target.checked; render(); };
$('o-where').onchange = (e) => { st.opts.where = e.target.value; render(); };
$('relayout').onclick = () => { st.stripPos = {}; st.hideStrip = {}; render(); };

const shopKeys = ['brand', 'promo', 'qr', 'zalo', 'fb', 'bank', 'bankNo', 'scam'];
const showShop = () => shopKeys.forEach((k) => { $(`s-${k}`).value = st.shop[k]; });
showShop();
const saveShop = () => { if (!store.set('shop', st.shop)) fail('Trình duyệt không lưu được thông tin shop (logo quá nặng?).'); render(); };
shopKeys.forEach((k) => { $(`s-${k}`).oninput = (e) => { st.shop[k] = e.target.value; saveShop(); }; });
$('s-logo').onchange = (e) => {
  const f = e.target.files[0]; if (!f) return;
  const r = new FileReader(); r.onload = () => { st.shop.logo = r.result; saveShop(); }; r.readAsDataURL(f);
};
$('s-reset').onclick = () => { st.shop = { ...SHOP }; $('s-logo').value = ''; showShop(); saveShop(); };

// ---------- Xuất ảnh ----------
async function exportBlob(scale) {
  await document.fonts.ready;
  const c = compose(D, st), r = await prepare(D, st, c);
  if (r.failed) throw new Error(`Còn ${r.failed} ảnh skin chưa tải được nên chưa xuất. Kiểm tra mạng rồi bấm lại.`);
  const cv = document.createElement('canvas');
  draw(cv, D, st, c, r.images, scale);
  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('Trình duyệt không tạo được ảnh.'))), 'image/png'));
}
$('save').onclick = async () => {
  if (!D) return;
  try {
    const a = el('a', { href: URL.createObjectURL(await exportBlob(Number($('scale').value))), download: `acc-${(st.code || 'chua-co-ma').replace(/[^\w-]/g, '')}.png` });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); status('Đã tải ảnh');
  } catch (e) { status(e.message); }
};
$('copy').onclick = async () => {
  if (!D) return;
  try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': exportBlob(1) })]); status('Đã copy ảnh'); }
  catch { status('Không copy được ảnh, hãy dùng Tải ảnh PNG'); }
};
$('next').onclick = () => {
  if (st.owned.length && !confirm('Xoá dữ liệu acc này để làm acc tiếp theo?')) return;
  const n = /^\d+$/.test(st.code) ? String(Number(st.code) + 1) : '';
  Object.assign(st, emptyAcc(), { code: n }); render();
};

// ---------- Bảng chọn ----------
let picker = null;
function openPicker(p) { picker = p; $('pick-title').textContent = p.title; $('pick-q').value = ''; fillPicker(); if (!$('pick').open) $('pick').showModal(); $('pick-q').focus(); }
function fillPicker() {
  const q = norm($('pick-q').value);
  $('pick-tools').replaceChildren(...(picker.tools?.() || []));
  const all = picker.items().filter((i) => !q || norm(i.name).includes(q) || norm(i.vi).includes(q));
  $('pick-grid').replaceChildren(...all.slice(0, 240).map((i) => el('button', { className: 'opt', ariaPressed: String(!!picker.active?.(i)), onclick: () => { picker.pick(i); render(); } },
    pic(i.icon || i.image), i.name, picker.owned?.(i) ? el('small', { textContent: 'Đang có' }) : null)));
  if (!all.length) $('pick-grid').append(el('p', { className: 'note', textContent: 'Không có tên nào khớp.' }));
  else if (all.length > 240) $('pick-grid').append(el('p', { className: 'note', textContent: `Còn ${all.length - 240} mục nữa, gõ tên để tìm.` }));
}
$('pick-q').oninput = fillPicker;
$('pick').onclick = (e) => { if (e.target === $('pick')) $('pick').close(); };
const close = () => $('pick').close();
const have = (i) => st.owned.includes(i.id);
const own = (id) => { if (!st.owned.includes(id)) st.owned.push(id); };

function pickSlot(slot) {
  const cell = () => compose(D, st).cells.find((c) => c.slot.key === slot.key);
  const edit = (patch) => { st.slots[slot.key] = { ...st.slots[slot.key], ...patch }; };
  const colWeapons = SLOTS.filter((s) => s.col === slot.col).map((s) => s.weapon);
  openPicker({
    title: `Ô ${slot.weapon === 'Melee' ? 'cận chiến' : slot.weapon}`,
    // skin của đúng súng này (đang có trước), rồi skin đang có của các súng cùng cột
    items: () => { const l = D.byWeapon.get(slot.weapon) || []; return [...l.filter(have), ...colWeapons.filter((w) => w !== slot.weapon).flatMap((w) => D.byWeapon.get(w).filter(have)), ...l.filter((i) => !have(i))]; },
    owned: have,
    active: (i) => cell().skin?.id === i.id,
    pick: (i) => { own(i.id); edit({ skin: i.id, chroma: 0 }); fillPicker(); },
    tools: () => {
      const c = cell();
      const sw = c.skin && !c.skin.isDefault && c.skin.chromas.length > 1 ? c.skin.chromas.map((x, n) => el('button', { className: 'swatch', title: x.name, ariaLabel: `Màu ${n + 1}`, ariaPressed: String(n === c.chroma), onclick: () => { edit({ skin: c.skin.id, chroma: n }); render(); fillPicker(); } }, x.swatch ? pic(x.swatch) : String(n + 1))) : [];
      return [...sw,
        el('label', { className: 'check' }, el('input', { type: 'checkbox', checked: c.frame, onchange: (e) => { edit({ frame: e.target.checked }); render(); } }), 'Viền tím'),
        el('button', { textContent: c.buddy ? 'Đổi móc khoá' : 'Thêm móc khoá', onclick: () => pickOne('Móc khoá', D.buddies, c.buddy, (id) => edit({ buddy: id })) }),
        el('button', { textContent: 'Về tự động', onclick: () => { delete st.slots[slot.key]; render(); fillPicker(); } })];
    },
  });
}
function pickOne(title, map, cur, set) {
  openPicker({ title, items: () => [...map.values()], active: (i) => i.id === cur, pick: (i) => { set(i.id); close(); }, tools: () => (cur ? [el('button', { textContent: 'Bỏ trống', onclick: () => { set(null); close(); render(); } })] : []) });
}
$('add').onclick = () => D && openPicker({
  title: 'Thêm skin vào kho', items: () => sortSkins([...D.byWeapon.values()].flat()), owned: have, active: have,
  pick: (i) => { if (have(i)) st.owned = st.owned.filter((x) => x !== i.id); else own(i.id); fillPicker(); },
});

// ---------- Bấm / kéo trên ảnh ----------
const cv = $('cv');
const at = (e) => { const r = cv.getBoundingClientRect(); return { x: ((e.clientX - r.left) * W) / r.width, y: ((e.clientY - r.top) * (comp?.H || H)) / r.height }; };
const inside = (p, b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
const stripAt = (p) => comp && !comp.below && [...comp.strips].reverse().find((s) => inside(p, s));
function target(p) {
  const c = comp?.cells.find((x) => inside(p, x.slot));
  if (c) return () => pickSlot(c.slot);
  const i = [[0, -78], [78, 0], [0, 78], [-78, 0]].findIndex(([dx, dy]) => Math.hypot(p.x - 1623 - dx, p.y - 872 - dy) < 36);
  if (i >= 0) return () => pickOne('Cảm xúc', D.sprays, st.sprays[i], (id) => { st.sprays[i] = id; });
  if (inside(p, { x: 1520, y: 165, w: 206, h: 495 })) return () => pickOne('Thẻ người chơi', D.cards, st.card, (id) => { st.card = id; });
  return null;
}
cv.onpointerdown = (e) => {
  const p = at(e), s = stripAt(p);
  if (s) { drag = { s, dx: p.x - s.x, dy: p.y - s.y }; cv.setPointerCapture(e.pointerId); }
};
cv.onpointermove = (e) => {
  const p = at(e);
  if (!drag) { cv.style.cursor = stripAt(p) ? 'grab' : target(p) ? 'pointer' : 'default'; return; }
  Object.assign(drag.s, clampStrip(drag.s, p.x - drag.dx, p.y - drag.dy)); drag.moved = true;
  cv.style.cursor = 'grabbing';
  requestAnimationFrame(() => draw(cv, D, st, comp, images));
};
cv.onpointerup = (e) => {
  if (drag) { if (drag.moved) { st.stripPos[drag.s.weapon] = { x: Math.round(drag.s.x), y: Math.round(drag.s.y) }; render(); } drag = null; return; }
  target(at(e))?.();
};
cv.onpointercancel = () => { drag = null; render(); };
// chặn cuộn trang khi đang kéo dải bằng ngón tay
cv.addEventListener('touchstart', (e) => { if (stripAt(at(e.touches[0]))) e.preventDefault(); }, { passive: false });

// ---------- Khởi động ----------
(async () => {
  try {
    const VN = 'VIỆT HÀO ĐỂ NHẬN ƯU ĐÃI SĂN RẺ SÚNG PHỤ TRƯỜNG BẮN TỈA THẺ NGƯỜI CHƠI CẢM XÚC CẬN CHIẾN 0123';
    [D] = await Promise.all([loadData(), Promise.all(FONTS.map((f) => document.fonts.load(f, VN))).catch(() => {})]);
    render();
  } catch (e) {
    status('Không tải được danh sách skin. Kiểm tra mạng rồi tải lại trang.');
    console.error(e);
  }
})();
