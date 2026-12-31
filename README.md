# Check skin · Việt Hào Valorant

Trang đọc kho skin Valorant và tự ghép vào khung đăng bán 1872×1061 của shop (thay cho ghép tay).
Trang tĩnh nằm trong `docs/`, chạy được trên GitHub Pages. Không cần build.

## Ba cách đưa skin vào khung
1. **Dán JSON / tên**: JSON từ Explorant, JSON của web shopaccvalorant (`last-check.json`), hoặc tên skin mỗi dòng một cái. Chạy ngay trên GitHub Pages.
2. **Chọn tay**: bấm vào ô súng, thẻ người chơi, cảm xúc, hoặc nút *Thêm skin*. Chạy ngay trên GitHub Pages.
3. **Link Riot**: đọc tự động skin, level, VP/RP, rank, súng đang trang bị, móc khoá, thẻ, cảm xúc. Cần máy chủ đọc acc vì Riot chặn trang tĩnh gọi trực tiếp.

Link Riot là chìa khoá của acc trong khoảng 1 giờ. Chỉ dùng cho acc của shop, đừng xin link này từ khách.
Đây là API không chính thức của Riot, có thể bị đổi hoặc chặn bất cứ lúc nào.

## Máy chủ đọc acc: chọn một
**A. Chạy trên máy** (không cần khoá, chỉ máy này dùng được)
```bash
npm start
```
Mở http://127.0.0.1:4700. Cần Node 20 trở lên.

**B. Supabase** (để dùng trên GitHub Pages)
```bash
npx supabase login
npx supabase secrets set CHECKSKIN_KEY="<mật khẩu shop>" CHECKSKIN_ORIGINS="https://<tên>.github.io" --project-ref <ref>
npx supabase functions deploy checkskin --use-api --project-ref <ref>
```
`CHECKSKIN_ORIGINS` không có `/` cuối và không kèm tên repo. Sau đó mở trang › *Máy chủ đọc acc*, điền
`https://<ref>.supabase.co/functions/v1/checkskin` và mật khẩu vừa đặt. Mật khẩu lưu trong trình duyệt, đừng đưa vào mã nguồn.
Địa chỉ mặc định là `API_URL` trong `docs/js/app.js`. Mật khẩu đang dùng nằm ở `.env.checkskin` trên máy cài (không đưa lên git).
Khi sửa file trong `docs/js` hoặc `docs/css`, tăng số `?v=` ở `docs/index.html` và các dòng `import` để máy khác không chạy lẫn bản cũ.
Hai secret này có tên riêng nên cài chung project với shopaccvalorant cũng không ảnh hưởng web shop.

## Cách ghép tự động
- Ô súng: skin nạp tiền đang trang bị; nếu không có thì skin hạng cao nhất acc có. Skin nạp tiền có viền tím, battlepass và mặc định thì không.
- Ô còn súng mặc định được thay bằng skin dư cùng cột. Phần còn lại vào dải skin, tự né tên và súng, kéo được để dời.
- Tên skin phải khớp chính xác. Tên không nhận ra được liệt kê dưới ảnh, không tự đoán.

## Cấu trúc
- `docs/js/data.js` tải skin từ valorant-api.com · `parse.js` đọc dữ liệu vào · `layout.js` xếp ô và dải · `render.js` vẽ khung · `app.js` giao diện
- `supabase/functions/checkskin/core.js` đọc acc, dùng chung cho Supabase và `server/local.mjs`
- `docs/vendor/qrcode.mjs`: qrcode-generator 2.0.4 (MIT)
