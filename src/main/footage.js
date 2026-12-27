'use strict';
// ============================================================================
//  footage.js — 1.6.0: tải footage (stock video) cho các cảnh của kịch bản qua API chính thức
//  của Pexels và Pixabay (miễn phí, có khoá API riêng của người dùng).
//
//  Đầu vào: file <tên>_footage.xlsx do skill chia cảnh xuất (sheet FOOTAGE; cột scene, nguon, tu_khoa,
//  giay_can, tranh, ghi_chu). Mỗi cảnh: tìm theo từng cụm từ khoá → lọc clip ngang, đủ dài, không chứa
//  chữ cần tránh, chưa dùng ở cảnh khác → tải bản gần cỡ mong muốn nhất → <thư mục>/<số cảnh>.mp4
//  (CapCut Draft Studio đọc Videos/<số>.mp4 thay cho ảnh của cảnh đó).
//
//  KHÔNG tải Storyblocks hay trang trả phí nào bằng máy: điều khoản của họ cấm script tải hàng loạt.
//  1.6.6 "Tải tay": app chỉ mở trang tìm (Pexels / Pixabay / Storyblocks) đúng từ khoá của cảnh trong cửa sổ HIỆN,
//  bạn tự đăng nhập, tự chọn và tự bấm Download; app chỉ đặt tên + nơi lưu file bạn vừa tải rồi chuyển sang cảnh kế.
//  1.10.0: thêm nguồn Coverr (khoá miễn phí), Wikimedia Commons, NASA (footage-nguon.js) — cảnh hỏi trang nào tuỳ chủ đề của từ
//  khoá, xếp chung theo độ khớp; tải ở một trang hỏng thì tự sang clip của trang khác. Phim Wikimedia / NASA được cắt một đoạn
//  liền thành MP4 (footage-cat.js). Tải tay thêm trang Mixkit (Mixkit cấm tải bằng máy → bạn tự bấm Download).
//  Phần logic chọn clip ở đây thuần (không Electron) để kiểm bằng node; mạng / file truyền vào.
// ============================================================================

const fs = require('fs');
const path = require('path');
const { docXlsx, docCsv } = require('./doc-xlsx');
const N = require('./footage-nguon');

const NGUON = ['pexels', 'pixabay', 'coverr', 'wikimedia', 'nasa'];
const TEN_NGUON = { pexels: 'Pexels', pixabay: 'Pixabay', coverr: 'Coverr', wikimedia: 'Wikimedia Commons', nasa: 'NASA', storyblocks: 'Storyblocks', mixkit: 'Mixkit' };
const FOOTAGE_MAC_DINH = { pexelsKey: '', pixabayKey: '', coverrKey: '', dungWikimedia: true, dungNasa: true, rong: 1920, boQuaDaCo: true, mauTen: '{canh}', boHienDai: true, tayTrang: 'pexels', cachDuAn: 7 };

// ── 1.6.6 Tải tay: trang tìm video của từng trang (chỉ mở trang, không đọc / bấm gì trên trang) ──
const slugTim = (q) => String(q || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const TRANG_TAY = {
  pexels: { ten: 'Pexels', tim: (q) => `https://www.pexels.com/search/videos/${encodeURIComponent(q)}/?orientation=landscape` },
  pixabay: { ten: 'Pixabay', tim: (q) => `https://pixabay.com/videos/search/${encodeURIComponent(q)}/` },
  // 1.10.0: Mixkit chỉ có trang theo thẻ (/free-stock-video/<thẻ>/), cụm dài không ra kết quả → rút còn hai từ chính (đo 27/12/2026).
  mixkit: { ten: 'Mixkit', tim: (q) => `https://mixkit.co/free-stock-video/${slugTim(rutMixkit(q))}/` },
  // Dạng địa chỉ tìm của Storyblocks chưa đo trên trang thật — trang không mở đúng thì bấm "Chép từ khoá" rồi dán vào ô tìm.
  storyblocks: { ten: 'Storyblocks', tim: (q) => `https://www.storyblocks.com/video/search/${slugTim(q)}` }
};
/** "desert dunes aerial" → "desert dunes" (hai từ chính đầu tiên; cụm toàn từ chung thì hai từ đầu). */
function rutMixkit(q) {
  const tu = tachTu(q), chinh = tu.filter((w) => !TU_CHUNG.has(w));
  return (chinh.length ? chinh : tu).slice(0, 2).join(' ') || String(q || '');
}
// ── 1.9.1 Chế độ Tải tay: cảnh nào được mở lần lượt. 'loi' / 'tatCa' mở Pexels hoặc Mixkit (1.10.0) — Pixabay… vẫn tải bằng API. ──
const TRANG_CHE_DO = ['pexels', 'mixkit'];
const CHE_DO_TAY = {
  thieu: { ten: 'cảnh còn thiếu', chiTrang: false },   // Chờ + Lỗi (như trước 1.9.1)
  loi: { ten: 'lại cảnh lỗi', chiTrang: true },         // chỉ cảnh Lỗi
  tatCa: { ten: 'toàn bộ', chiTrang: true }             // mọi cảnh trừ cảnh đã Bỏ, kể cả cảnh đã có clip (clip cũ vào _bo khi tải)
};
// ── 1.8.1 Không dùng lại clip của các dự án gần đây ──
const GIU_LICH_SU = 60;   // số danh sách footage nhớ trong lịch sử clip đã dùng
const laIdThat = (id) => /^(pexels|pixabay|coverr|wikimedia|nasa|mixkit|storyblocks)-./.test(String(id || ''));
/** Mã clip từ địa chỉ trang clip: pexels.com/(vi-vn/)video/<tên>-123/ → pexels-123; pixabay.com/(vi/)videos/<tên>-123/ → pixabay-123. */
function idTuTrang(url) {
  const u = String(url || '');
  let m = u.match(/pexels\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?video\/(?:[^/?#]*-)?(\d+)\/?(?:[?#]|$)/i);
  if (m) return `pexels-${m[1]}`;
  m = u.match(/pixabay\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?videos\/(?:[^/?#]*-)?(\d+)\/?(?:[?#]|$)/i);
  if (m) return `pixabay-${m[1]}`;
  m = u.match(/storyblocks\.com\/video\/stock\/([^/?#]+)/i);
  if (m) return `storyblocks-${m[1].toLowerCase()}`;
  m = u.match(/mixkit\.co\/free-stock-video\/[^/?#]*-(\d+)\/?(?:[?#]|$)/i);
  if (m) return `mixkit-${m[1]}`;
  return '';
}
/** Mã clip từ địa chỉ / tên file tải về (khi bấm Download ngay ở trang tìm, không mở trang clip). Chưa đo trên trang thật. */
function idTuTai(urlTai, tenGoc, trang) {
  const u = String(urlTai || ''), t = String(tenGoc || '');
  let m = u.match(/videos\.pexels\.com\/video-files\/(\d+)\//i) || (trang === 'pexels' && t.match(/^(\d+)-(?:uhd|hd|sd)_/i));
  if (m) return `pexels-${m[1]}`;
  m = u.match(/cdn\.pixabay\.com\/video\/\d{4}\/\d\d\/\d\d\/(\d+)-/i) || u.match(/pixabay\.com\/videos\/download\/video-(\d+)_/i) ||
    (trang === 'pixabay' && (t.match(/^(\d+)-\d+_(?:large|medium|small|tiny)\./i) || t.match(/^video-(\d+)_/i)));
  if (m) return `pixabay-${m[1]}`;
  m = u.match(/assets\.mixkit\.co\/videos\/(\d+)\//i) || u.match(/assets\.mixkit\.co\/videos\/download\/mixkit-[^/?#]*?-(\d{2,})[-.]/i) ||
    (trang === 'mixkit' && t.match(/^mixkit-.*?-(\d{2,})[-.]/i));
  if (m) return `mixkit-${m[1]}`;
  return '';
}
// ── 1.8.1 Đa dạng footage trong một video ──
const TU_CHUNG_DD = new Set(['video', 'videos', 'footage', 'stock', 'free', 'hd', '4k', 'the', 'a', 'an', 'of', 'and', 'in', 'on', 'with', 'at', 'from']);
const tuClip = (c) => new Set(String((c && c.chu) || '').split(/\s+/).filter((w) => w.length > 2 && !/^\d+$/.test(w) && !TU_CHUNG_DD.has(w)));
function giongNhau(a, b) {
  if (!a.size || !b.size) return 0;
  let chung = 0;
  for (const w of a) if (b.has(w)) chung++;
  return chung / (a.size + b.size - chung);
}
/**
 * Xếp lại ứng viên cho đa dạng (giữ thứ tự khớp từ khoá làm gốc): clip cùng tác giả với clip đã dùng ở cảnh khác
 * (thường cùng một buổi quay, nhìn y hệt) và clip có mô tả gần giống clip của cảnh lân cận bị đẩy xuống sau.
 * dung = [{ clip, gan }] — clip đã dùng ở cảnh khác, gan = cảnh đó nằm trong 3 cảnh footage liền trước / sau.
 */
function xepDaDang(ds, dung) {
  if (!dung || !dung.length) return ds;
  const tacGia = new Map();   // "nguon|tác giả" → gần?
  for (const { clip, gan } of dung) {
    if (!clip || !clip.tacGia) continue;
    const k = `${clip.nguon}|${clip.tacGia}`;
    tacGia.set(k, tacGia.get(k) || gan);
  }
  const tuGan = dung.filter((u) => u.gan && u.clip && u.clip.chu).map((u) => tuClip(u.clip));
  return ds.map((c, i) => {
    let phat = 0;
    const k = `${c.nguon}|${c.tacGia}`;
    if (c.tacGia && tacGia.has(k)) phat += tacGia.get(k) ? 20 : 6;
    const tu = tuClip(c);
    if (tuGan.some((t) => giongNhau(tu, t) >= 0.6)) phat += 10;
    return { c, diem: i + phat };
  }).sort((a, b) => a.diem - b.diem).map((v) => v.c);
}
const DUOI_VIDEO = /\.(mp4|mov|m4v|webm|mkv)$/i;
/** Địa chỉ trang tìm của cảnh; mau (bài kiểm) = địa chỉ có {q} dùng thay cho mọi trang. */
function urlTimTay(trang, cau, mau) {
  if (mau) return String(mau).replace(/\{q\}/g, encodeURIComponent(cau)).replace(/\{trang\}/g, trang);
  return (TRANG_TAY[trang] || TRANG_TAY.pexels).tim(cau);
}
const CHO_GIUA_LAN_GOI_MS = 1200;      // giãn lượt gọi API (Pexels mặc định 200 lượt/giờ)
const GIU_TIM_MS = 24 * 3600 * 1000;
const TAI_TOI_DA = 6;                   // 1.10.0: số clip thử tải cho một cảnh trước khi báo Lỗi
const NGHI_NGUON_SAU = 3;               // trang tải hỏng liền nhau từng này lần → xếp sau trang khác tới hết lượt
const GIU_UNG_VIEN = 8;                 // số clip dự phòng giữ cho mỗi cảnh (nút Đổi clip)   // Pixabay yêu cầu giữ kết quả tìm 24 giờ (dùng chung cho cả hai)

// ── Đọc danh sách cảnh ─────────────────────────────────────────────────────
const BI_DANH = {
  canh: ['scene', 'canh', 'cảnh', 'so', 'số'],
  nguon: ['nguon', 'nguồn', 'source'],
  tuKhoa: ['tu_khoa', 'tu khoa', 'từ khoá', 'từ khóa', 'keywords', 'keyword', 'query', 'search'],
  giay: ['giay_can', 'giay', 'giây', 'seconds', 'sec', 'duration', 'dur'],
  tranh: ['tranh', 'tránh', 'avoid', 'exclude'],
  ghiChu: ['ghi_chu', 'ghi chú', 'note', 'notes'],
  cheDo: ['che_do', 'chế độ', 'mode']
};
const chuanTen = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
/** "a; b | c\nd" → ['a','b','c','d'] (dấu phẩy giữ trong cụm). */
const tachCum = (s) => String(s || '').split(/[;|\n\r]+/).map((x) => x.trim()).filter(Boolean);

/**
 * Hàng (dòng đầu là tiêu đề) → { ds, loi }. Mỗi phần tử ds:
 * { canh: '0047', so: 47, nguon: 'auto'|'pexels'|'pixabay'|'coverr'|'wikimedia'|'nasa', tuKhoa: [..], giay: 7, tranh: [..], ghiChu }
 */
function docHang(hang) {
  const loi = [];
  const dauIdx = hang.findIndex((h) => h && h.some((o) => String(o || '').trim()));
  if (dauIdx < 0) return { ds: [], loi: ['File trống'] };
  const dau = hang[dauIdx].map(chuanTen);
  const cot = {};
  for (const [k, ten] of Object.entries(BI_DANH)) cot[k] = dau.findIndex((d) => ten.includes(d));
  if (cot.canh < 0) return { ds: [], loi: ['Thiếu cột "scene" (số cảnh) ở dòng tiêu đề'] };
  if (cot.tuKhoa < 0) return { ds: [], loi: ['Thiếu cột "tu_khoa" (từ khoá tìm, tiếng Anh) ở dòng tiêu đề'] };
  const ds = [];
  const daCo = new Set();
  for (let i = dauIdx + 1; i < hang.length; i++) {
    const h = hang[i] || [];
    const o = (k) => (cot[k] >= 0 ? String(h[cot[k]] == null ? '' : h[cot[k]]).trim() : '');
    if (!h.some((x) => String(x || '').trim())) continue;
    const goc = o('canh').replace(/\.0+$/, '');
    if (!/^\d+$/.test(goc)) { loi.push(`Dòng ${i + 1}: số cảnh "${goc}" không phải số`); continue; }
    const so = parseInt(goc, 10);
    if (daCo.has(so)) { loi.push(`Dòng ${i + 1}: cảnh ${goc} lặp lại — bỏ dòng này`); continue; }
    const tuKhoa = tachCum(o('tuKhoa'));
    if (!tuKhoa.length) { loi.push(`Dòng ${i + 1}: cảnh ${goc} chưa có từ khoá`); continue; }
    const cheDo = o('cheDo').toLowerCase();
    if (cheDo && cheDo !== 'thay') { loi.push(`Dòng ${i + 1}: cảnh ${goc} chế độ "${cheDo}" — tool chỉ tải footage thay cảnh, bỏ dòng này`); continue; }
    let nguon = o('nguon').toLowerCase();
    if (!NGUON.includes(nguon)) nguon = 'auto';
    const giay = Math.max(0, Math.min(120, parseFloat(o('giay').replace(',', '.')) || 0));
    daCo.add(so);
    ds.push({ canh: goc.length >= 4 ? goc : goc.padStart(4, '0'), so, nguon, tuKhoa, giay,
      tranh: tachCum(o('tranh').replace(/,/g, ';')).map((x) => x.toLowerCase()), ghiChu: o('ghiChu') });
  }
  ds.sort((a, b) => a.so - b.so);
  return { ds, loi };
}

/** Đọc file .xlsx (sheet FOOTAGE, không có thì sheet đầu) hoặc .csv. */
function docFileFootage(tep) {
  const buf = fs.readFileSync(tep);
  const hang = /\.csv$/i.test(tep) ? docCsv(buf.toString('utf8')) : docXlsx(buf, { sheet: 'FOOTAGE' }).hang;
  return docHang(hang);
}

/** "Thien_su_footage.xlsx" → "Thien_su". */
const tenDanhSach = (tep) => path.basename(String(tep || ''), path.extname(String(tep || ''))).replace(/[ _-]*footage$/i, '') || 'Footage';

// ── 1.6.2: độ khớp từ khoá + bỏ đồ vật hiện đại ─────────────────────────────
// Pixabay (và Pexels) trả cả clip chỉ khớp chữ phụ: "candle flame close up" → clip thịt xông khói (thẻ "Close Up"),
// "cinema projector beam" → ghế sofa (thẻ "Old", "Books"). Nay chấm khớp theo thẻ / mô tả của clip: phải khớp danh
// từ chính của cụm từ khoá, không đủ thì cảnh báo Lỗi (dùng ảnh AI) thay vì tải clip lạc đề.
const TU_BO_QUA = new Set(['a', 'an', 'the', 'of', 'in', 'on', 'at', 'with', 'and', 'or', 'to', 'from', 'by', 'for', 'into', 'over',
  'close', 'up', 'closeup', 'shot', 'view', 'footage', 'video', 'clip', '4k', 'hd', 'slow', 'motion', 'scene', 'broll', 'roll']);
const TU_CHUNG = new Set(['old', 'ancient', 'aged', 'antique', 'vintage', 'historic', 'historical', 'light', 'lights', 'golden', 'gold',
  'dark', 'night', 'day', 'sunset', 'sunrise', 'dawn', 'dusk', 'evening', 'morning', 'aerial', 'beautiful', 'nature', 'landscape',
  'soft', 'warm', 'cold', 'cinematic', 'dramatic', 'glow', 'glowing', 'shadow', 'shadows', 'rays', 'time', 'lapse', 'timelapse', 'top',
  'overhead', 'detail', 'details', 'texture', 'abstract', 'silhouette', 'big', 'small', 'large', 'empty', 'quiet', 'slowly', 'moving',
  'wide', 'low', 'high', 'angle', 'background', 'color', 'colour', 'red', 'blue', 'green', 'white', 'black', 'brown']);
/** Đồ vật / cảnh hiện đại — bỏ khi bật "Bỏ clip có đồ vật hiện đại" (trừ chữ có trong chính từ khoá của cảnh). */
const TU_HIEN_DAI = ['city', 'cityscape', 'skyline', 'skyscraper', 'downtown', 'urban', 'office', 'car', 'traffic', 'highway', 'road',
  'street', 'bus', 'truck', 'train', 'railway', 'airplane', 'aircraft', 'airport', 'cruise', 'yacht', 'ferry', 'computer', 'laptop',
  'keyboard', 'mouse', 'typing', 'phone', 'smartphone', 'mobile', 'technology', 'screen', 'monitor', 'television', 'tv', 'cinema',
  'projector', 'escalator', 'mall', 'shopping', 'supermarket', 'turbine', 'windmill', 'wind energy', 'electricity', 'power line',
  'solar', 'factory', 'industry', 'industrial', 'neon', 'plastic', 'bacon', 'sofa', 'couch', 'furniture', 'chromakey', 'green screen',
  'greenscreen', 'gaming', 'game', 'business', 'modern', 'motorcycle', 'scooter', 'bicycle', 'bike', 'camera', 'photographer', 'selfie',
  'skateboard', 'gym', 'fitness', 'tourist', 'tourism', 'concert', 'party', 'fireworks', 'headphones', 'microphone', 'robot',
  'christmas', 'santa', 'diwali', 'notebook', 'jeans', 'sneakers', 'glasses', 'apartment', 'hotel', 'pool', 'bar', 'coffee',
  // 1.6.3 (clip lạc đề thật 26/11/2026: thư viện trường học, lật hồ sơ, xích đu, nghĩa trang có bia chữ, đèn phố nhoè, băng từ)
  'school', 'classroom', 'student', 'university', 'reading room', 'file', 'folder', 'spreadsheet', 'cabinet', 'swing', 'porch', 'bench',
  'cemetery', 'gravestone', 'headstone', 'bokeh', 'tape', 'cassette', 'vinyl', 'polaroid', 'marina', 'mandala', 'yoga', 'meditation', 'zen',
  // 1.6.4 (lần soát thứ ba: đường nhựa cho "roman road", Bitcoin cho "old coins", hiệu sách cho "old books shelf")
  'asphalt', 'bitcoin', 'crypto', 'cryptocurrency', 'blockchain', 'finance', 'trading', 'stock market', 'bookstore', 'shop', 'store'];
/** 1.6.3: "people / person / man / woman" trong cột tranh → bỏ cả clip có tay, nam, nữ, trẻ em… (thẻ Pixabay hay ghi "Hand", "Male"). */
const TU_NGUOI = ['man', 'men', 'woman', 'women', 'male', 'female', 'girl', 'boy', 'child', 'children', 'kid', 'hand', 'hands', 'finger',
  'face', 'portrait', 'human', 'adult', 'lady', 'guy', 'couple', 'family', 'businessman', 'worker', 'student', 'tourist',
  'musician', 'music', 'guitar', 'cello', 'violin', 'dancer', 'dance', 'singer', 'runner', 'hiker', 'athlete', 'worshipper', 'pilgrim'];

/** Chữ của cụm từ khoá → danh sách từ (thường, bỏ từ vô nghĩa). */
const tachTu = (cum) => String(cum || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((w) => w && !TU_BO_QUA.has(w));
/** Từ có trong mô tả clip (khớp nguyên từ, số nhiều đơn giản). */
function coTu(chu, w) {
  const c = ` ${chu} `;
  if (c.includes(` ${w} `) || c.includes(` ${w}s `) || c.includes(` ${w}es `)) return true;
  if (w.endsWith('ies') && c.includes(` ${w.slice(0, -3)}y `)) return true;
  if (w.endsWith('s') && w.length > 3 && c.includes(` ${w.slice(0, -1)} `)) return true;
  return false;
}
/**
 * Độ khớp clip ↔ một cụm từ khoá: { dat, diem }. Đạt khi khớp HẾT từ chính nếu cụm có ≤ 2 từ chính, còn lại ≥ một
 * nửa (từ chính = không phải từ chung như old / light / sunset / aerial); cụm toàn từ chung thì phải khớp ≥ một nửa số từ.
 */
function doKhop(c, cum) {
  const tu = [...new Set(tachTu(cum))];
  if (!tu.length) return { dat: false, diem: 0 };
  const chinh = tu.filter((w) => !TU_CHUNG.has(w));
  const khop = tu.filter((w) => coTu(c.chu || '', w));
  const khopChinh = khop.filter((w) => !TU_CHUNG.has(w));
  // 1.6.3: cụm ≤ 2 từ chính phải khớp HẾT ("stone steps" mà clip chỉ có thẻ "Stone" → biển lúc hoàng hôn, 26/11/2026);
  // cụm dài hơn khớp ≥ một nửa.
  const canChinh = chinh.length <= 2 ? chinh.length : Math.ceil(chinh.length / 2);
  const dat = chinh.length ? khopChinh.length >= canChinh : khop.length >= 1 && khop.length * 2 >= tu.length;
  return { dat, diem: khopChinh.length * 2 + (khop.length - khopChinh.length) };
}
/** Từ khoá gửi lên API: bỏ "close up", "shot", "4k"… (chữ đó làm Pixabay trả clip lạc đề). */
const cauTim = (cum) => tachTu(cum).join(' ') || String(cum || '').trim();

// ── Chuẩn hoá kết quả API ──────────────────────────────────────────────────
/** Chọn tệp gần cỡ mong muốn: nhỏ nhất mà rộng ≥ rong; không có thì lớn nhất. */
function chonTep(teps, rong) {
  const ok = teps.filter((t) => t && t.url && t.w > 0 && t.h > 0 && t.w >= t.h);
  if (!ok.length) return null;
  const du = ok.filter((t) => t.w >= rong).sort((a, b) => a.w - b.w);
  return du[0] || ok.sort((a, b) => b.w - a.w)[0];
}

function chuanPexels(json, rong) {
  return ((json && json.videos) || []).map((v) => {
    const tep = chonTep((v.video_files || []).filter((f) => !f.file_type || /mp4/i.test(f.file_type))
      .map((f) => ({ url: f.link, w: +f.width || 0, h: +f.height || 0 })), rong);
    return {
      id: `pexels-${v.id}`, nguon: 'pexels', w: +v.width || 0, h: +v.height || 0, giay: +v.duration || 0,
      trang: v.url || '', tacGia: (v.user && v.user.name) || '', tacGiaUrl: (v.user && v.user.url) || '',
      anh: v.image || ((v.video_pictures || [])[0] || {}).picture || '',
      chu: String(v.url || '').toLowerCase().replace(/[^a-z0-9]+/g, ' '), tep
    };
  }).filter((c) => c.tep);
}

function chuanPixabay(json, rong) {
  return ((json && json.hits) || []).map((v) => {
    const vs = v.videos || {};
    const ds = ['large', 'medium', 'small', 'tiny'].map((k) => vs[k]).filter(Boolean)
      .map((f) => ({ url: f.url, w: +f.width || 0, h: +f.height || 0, anh: f.thumbnail }));
    const tep = chonTep(ds, rong);
    const lon = ds[0] || {};
    return {
      id: `pixabay-${v.id}`, nguon: 'pixabay', w: lon.w || 0, h: lon.h || 0, giay: +v.duration || 0,
      trang: v.pageURL || '', tacGia: v.user || '', tacGiaUrl: v.user_id ? `https://pixabay.com/users/${v.user_id}/` : '',
      anh: (ds.find((f) => f.anh) || {}).anh || '',
      chu: `${String(v.tags || '')} ${String(v.pageURL || '')}`.toLowerCase().replace(/[^a-z0-9]+/g, ' '),
      tep: tep && { url: tep.url, w: tep.w, h: tep.h }
    };
  }).filter((c) => c.tep);
}

/** Chữ cần tránh có trong mô tả clip (khớp nguyên từ, số nhiều đơn giản: person ↔ persons). */
function coChuTranh(c, tranh) {
  const chu = ` ${c.chu || ''} ${c.chuTranh || ''} `;
  return (tranh || []).some((t) => {
    const w = String(t).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').trim();
    if (!w) return false;
    return chu.includes(` ${w} `) || chu.includes(` ${w}s `) || (w.endsWith('s') && chu.includes(` ${w.slice(0, -1)} `));
  });
}

/**
 * Xếp ứng viên cho một cảnh: bỏ clip dọc / vuông, clip đã dùng ở cảnh khác, clip có chữ cần tránh, clip quá ngắn
 * (< 80% số giây cần — CapCut Draft Studio làm chậm tới 0,75× được). Còn lại xếp theo: đủ dài, không dài quá
 * 2,5 lần (dài thì CapCut phải cắt / tua nhanh), đủ cỡ, rồi thứ tự của trang (độ khớp từ khoá).
 */
function xepUngVien(ds, o = {}) {
  const can = +o.giay || 0;
  const rong = +o.rong || 1920;
  const daDung = o.daDung || new Set();
  return ds.map((c, i) => ({ c, i }))
    .filter(({ c }) => c.tep && c.tep.w >= c.tep.h * 1.3 && !daDung.has(c.id) && !coChuTranh(c, o.tranh) &&
      (!can || !c.giay || c.giay >= can * 0.8))
    .map(({ c, i }) => {
      let diem = i;
      if (can && c.giay) {
        if (c.giay < can) diem += 15;
        else if (c.giay > can * 2.5 && !c.canCat) diem += Math.min(30, (c.giay / can - 2.5) * 6);
      }
      if (c.tep.w < Math.min(rong, 1920)) diem += c.tep.w < 1280 ? 40 : 20;
      return { c, diem };
    })
    .sort((a, b) => a.diem - b.diem)
    .map((x) => x.c);
}

/** Tên file theo mẫu: {canh} = số cảnh như trong file (0047), {so} = số không đệm (47). */
function tenFootage(mau, canh) {
  const so = String(parseInt(canh.canh, 10));
  const ten = String(mau || '{canh}').replace(/\{canh\}/g, canh.canh).replace(/\{so\}/g, so).replace(/[<>:"/\\|?*]+/g, '_').trim() || canh.canh;
  return `${ten}.mp4`;
}

/** Danh sách số cảnh để dán vào ô "Chọn số" của app: [3,5,9,10,11] → "3, 5, 9-11". */
function chuoiSo(ds) {
  const so = [...new Set(ds)].sort((a, b) => a - b);
  const ra = [];
  for (let i = 0; i < so.length; i++) {
    let k = i;
    while (k + 1 < so.length && so[k + 1] === so[k] + 1) k++;
    ra.push(k > i ? `${so[i]}-${so[k]}` : String(so[i]));
    i = k;
  }
  return ra.join(', ');
}

/** Số clip khớp theo trang: { pexels: 12, nasa: 3 }. */
function demNguon(ds) { const m = {}; for (const c of ds) m[c.nguon] = (m[c.nguon] || 0) + 1; return m; }
/** 1.10.0: GIU_UNG_VIEN clip đầu + clip đứng đầu của mỗi trang chưa có mặt (để trang này tải hỏng còn trang khác). */
function giuUngVien(ds) {
  const ra = ds.slice(0, GIU_UNG_VIEN), co = new Set(ra.map((c) => c.nguon));
  for (const c of ds.slice(GIU_UNG_VIEN)) if (!co.has(c.nguon)) { co.add(c.nguon); ra.push(c); }
  return ra;
}

/** Bản gọn của danh sách để nhớ theo file (bỏ ứng viên — Đổi clip sẽ tìm lại). */
const gon = (d) => ({ ...d, luuLuc: Date.now(), canh: d.canh.map(({ ungVien, ...x }) => ({ ...x, viTri: -1 })) });

// ── Bộ tải ─────────────────────────────────────────────────────────────────
/**
 * @param o.store     Store app (khoá 'footage' = cài đặt, 'footageDs' = danh sách đang làm)
 * @param o.fetch     (url, {headers}) → Response (Electron net.fetch)
 * @param o.taiVe     async (url, tepDich) → số byte (tải về file tạm rồi đổi tên)
 * @param o.log       (muc, chu)
 * @param o.bao       () → báo giao diện vẽ lại
 * @param o.thuMucGoc thư mục mặc định (Tài liệu/AI Automation Studio)
 * @param o.taiVeCat  async ({ urls, headers, tep, giay, rong, dung }) → { byte, w, h, giay, url } (Wikimedia / NASA: tải + cắt MP4)
 * @param o.goc       { pexels, pixabay, coverr, wikimedia, nasa } địa chỉ API (bài kiểm thay bằng máy chủ giả)
 * @param o.uaWiki    User-Agent ghi tên app + trang liên hệ (Wikimedia yêu cầu)
 * @param o.ngu       ms → Promise (bài kiểm làm nhanh)
 */
class QuanLyFootage {
  constructor(o) {
    this.o = o;
    this.store = o.store;
    this.log = o.log || (() => {});
    this.bao = o.bao || (() => {});
    // 1.6.1: chỉ nhận địa chỉ có giá trị — main truyền { pixabay: undefined } khi không chạy bài kiểm, Object.assign
    // chép cả undefined đè địa chỉ thật → gọi "undefined/api/videos/…" (lỗi "Failed to parse URL" ở 1.6.0).
    this.goc = { pexels: 'https://api.pexels.com', pixabay: 'https://pixabay.com',
      coverr: 'https://api.coverr.co', wikimedia: 'https://commons.wikimedia.org', nasa: 'https://images-api.nasa.gov' };
    for (const [k, v] of Object.entries(o.goc || {})) if (typeof v === 'string' && /^https?:\/\//.test(v)) this.goc[k] = v.replace(/\/+$/, '');
    this.ngu = o.ngu || ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.dangChay = false;
    this.dung = false;
    this.luotXong = 0;   // số lượt Tải footage đã chạy xong (bài kiểm chờ theo số này)
    this.lanGoiCuoi = 0;
    this.loiTai = {};    // 1.10.0: nguồn → số lần tải clip hỏng liền nhau trong lượt này
    this.hetLuot = {};   // nguồn → thời điểm được gọi lại (429 / hết lượt)
    this.boNho = new Map();   // khoá tìm → { luc, json }
    // 1.6.6 Tải tay: { bat, trang, so (cảnh đang chờ bạn tải), k (cụm từ khoá đang mở), boQua:Set, dangTai, xong (số clip phiên này) }
    // 1.9.1: cheDo (CHE_DO_TAY), daLam:Set = cảnh đã tải xong trong phiên (chế độ "toàn bộ" không mở lại).
    this.tay = { bat: false, trang: 'pexels', so: null, k: 0, boQua: new Set(), dangTai: null, xong: 0, cheDo: 'thieu', daLam: new Set() };
    this.lanBaoTienDo = 0;
  }

  get caiDat() { return Object.assign({}, FOOTAGE_MAC_DINH, this.store.data.footage || {}); }
  datCaiDat(m) {
    const c = this.caiDat;
    for (const k of Object.keys(FOOTAGE_MAC_DINH)) if (k in (m || {})) c[k] = m[k];
    c.pexelsKey = String(c.pexelsKey || '').trim();
    c.pixabayKey = String(c.pixabayKey || '').trim();
    c.coverrKey = String(c.coverrKey || '').trim();
    c.dungWikimedia = c.dungWikimedia !== false;
    c.dungNasa = c.dungNasa !== false;
    c.rong = [1280, 1920, 3840].includes(+c.rong) ? +c.rong : 1920;
    c.boQuaDaCo = !!c.boQuaDaCo;
    c.boHienDai = c.boHienDai !== false;
    c.mauTen = String(c.mauTen || '{canh}').trim() || '{canh}';
    if (!TRANG_TAY[c.tayTrang]) c.tayTrang = 'pexels';
    c.cachDuAn = Math.max(0, Math.min(50, Math.round(+c.cachDuAn) || 0));
    this.store.set({ footage: c });
    this.bao();
    return { ok: true, caiDat: this.trangThai().caiDat };
  }
  get ds() { return this.store.data.footageDs || null; }
  luu(ds) { const d = ds || this.ds; this.store.set({ footageDs: d }); this.ghiLichSu(d); this.bao(); }

  // ── 1.8.1 Lịch sử clip đã dùng theo danh sách (dự án) ──
  // store.footageLichSu = { [đường dẫn file footage]: { ten, duAnTen, tao, luc, ids: ['pexels-123', …] } }.
  /** Lịch sử; lần đầu dựng từ các danh sách app đã nhớ (footageLuu + danh sách đang mở) để chặn được cả clip đã tải trước 1.8.1. */
  lichSu() {
    let ls = this.store.data.footageLichSu;
    if (!ls) {
      ls = {};
      const cac = [...Object.values(this.store.data.footageLuu || {}), this.store.data.footageDs].filter((d) => d && d.tep && Array.isArray(d.canh));
      for (const d of cac) {
        const ids = [...new Set(d.canh.filter((x) => x.clip && x.trangThai === 'xong' && laIdThat(x.clip.id)).map((x) => x.clip.id))];
        if (ids.length) ls[d.tep] = { ten: d.ten || '', duAnTen: d.duAnTen || '', thuMuc: d.thuMuc || '', tao: d.napLuc || d.luuLuc || 0, luc: d.luuLuc || d.napLuc || 0, ids };
      }
      this.store.set({ footageLichSu: ls });
    }
    return ls;
  }
  /** Cập nhật clip đang dùng của danh sách d vào lịch sử (gọi mỗi lần lưu danh sách; chỉ ghi khi đổi). */
  ghiLichSu(d) {
    if (!d || !d.tep || !Array.isArray(d.canh)) return;
    const ls = this.lichSu();
    const ids = [...new Set(d.canh.filter((x) => x.clip && x.trangThai === 'xong' && laIdThat(x.clip.id)).map((x) => x.clip.id))];
    const cu = ls[d.tep];
    if (cu ? cu.ids.join('|') === ids.join('|') && cu.duAnTen === (d.duAnTen || cu.duAnTen) && cu.thuMuc === (d.thuMuc || '') : !ids.length) return;
    const moi = { ...ls, [d.tep]: { ten: d.ten || '', duAnTen: d.duAnTen || (cu && cu.duAnTen) || '', thuMuc: d.thuMuc || '', tao: (cu && cu.tao) || d.napLuc || Date.now(), luc: Date.now(), ids } };
    const giu = Object.entries(moi).sort((a, b) => (b[1].tao || 0) - (a[1].tao || 0)).slice(0, GIU_LICH_SU);
    this.store.set({ footageLichSu: Object.fromEntries(giu) });
  }
  /**
   * Các dự án khác danh sách d, mới trước: mỗi thư mục lưu (Videos của một video) là một dự án — hai file footage
   * cùng lưu vào một thư mục (vd bản sửa của cùng video) là một dự án, không chặn nhau. Trả [{ ten, tao, ids }].
   */
  duAnKhac(d) {
    const cung = (x, y) => !!x && !!y && path.resolve(x) === path.resolve(y);
    const nhom = new Map();
    for (const [tep, v] of Object.entries(this.lichSu())) {
      if (tep === (d && d.tep) || !v.ids || !v.ids.length || cung(v.thuMuc, d && d.thuMuc)) continue;
      const khoa = v.thuMuc ? path.resolve(v.thuMuc) : tep;
      const ten = v.duAnTen && v.ten && v.duAnTen !== v.ten ? `${v.duAnTen} · ${v.ten}` : v.duAnTen || v.ten;
      const g = nhom.get(khoa);
      if (!g) nhom.set(khoa, { ten, tao: v.tao || 0, ids: [...v.ids] });
      else { if ((v.tao || 0) > g.tao) { g.tao = v.tao || 0; g.ten = ten; } g.ids.push(...v.ids); }
    }
    return [...nhom.values()].sort((x, y) => y.tao - x.tao);
  }
  /**
   * Clip của N dự án gần nhất KHÁC dự án của danh sách d — N = cài đặt cachDuAn (mặc định 7, 0 = tắt).
   * Trả Map id → { ten, thu } (thu = 1 là dự án gần nhất). Sau N dự án mới, clip được dùng lại.
   */
  clipDuAnGan(d) {
    const n = this.caiDat.cachDuAn;
    const ra = new Map();
    if (!n) return ra;
    this.duAnKhac(d).slice(0, n).forEach((v, i) => { for (const id of v.ids) if (!ra.has(id)) ra.set(id, { ten: v.ten, thu: i + 1 }); });
    return ra;
  }
  /** Tóm tắt cho giao diện: đang tránh bao nhiêu clip của bao nhiêu dự án. */
  tomTatLichSu() {
    const n = this.caiDat.cachDuAn, khac = this.duAnKhac(this.ds);
    return { cachDuAn: n, tongDuAn: khac.length, soDuAn: Math.min(n, khac.length), soClip: this.clipDuAnGan(this.ds).size };
  }
  /** Clip id đã dùng ở cảnh khác của danh sách đang mở hoặc ở dự án gần đây → chữ cảnh báo; không trùng → ''. */
  chuTrungClip(d, x, id) {
    if (!id || !d) return '';
    const y = d.canh.find((z) => z !== x && z.clip && z.trangThai !== 'bo' && z.clip.id === id);
    if (y) return `cảnh ${y.canh} của danh sách này`;
    const t = this.clipDuAnGan(d).get(id);
    return t ? QuanLyFootage.chuTrung(t) : '';
  }
  /** Chữ "dự án X (dự án gần nhất / cách 3 dự án)" cho cảnh báo. */
  static chuTrung(t) { return `dự án "${t.ten}"${t.thu === 1 ? ' (dự án gần nhất)' : ` (${t.thu} dự án trước)`}`; }

  /** Clip đang dùng của mọi cảnh. */
  clipDangDung(d) { return d.canh.filter((x) => x.trangThai === 'xong' && x.clip).map((x) => x.clip); }

  /** Trạng thái cho giao diện — khoá API chỉ báo có / không, không gửi nguyên khoá. */
  trangThai() {
    const c = this.caiDat;
    return {
      caiDat: { coPexels: !!c.pexelsKey, coPixabay: !!c.pixabayKey, coCoverr: !!c.coverrKey, dungWikimedia: c.dungWikimedia, dungNasa: c.dungNasa, rong: c.rong, boQuaDaCo: c.boQuaDaCo, mauTen: c.mauTen, boHienDai: c.boHienDai,
        pexelsDuoi: c.pexelsKey.slice(-4), pixabayDuoi: c.pixabayKey.slice(-4), coverrDuoi: c.coverrKey.slice(-4), tayTrang: c.tayTrang, cachDuAn: c.cachDuAn },
      dangChay: this.dangChay,
      tay: this.trangThaiTay(),
      lichSu: this.tomTatLichSu(),
      ghiCong: this.ds ? N.chuGhiCong(this.clipDangDung(this.ds)) : '',   // 1.10.0: đoạn ghi nguồn dán vào mô tả video
      // Không gửi danh sách ứng viên (có thể vài nghìn mục) — giao diện chỉ cần clip đang dùng.
      ds: this.ds && { ...this.ds, canh: this.ds.canh.map(({ ungVien, ...x }) => ({ ...x, conLuaChon: Math.max(0, (ungVien || []).length - 1 - x.viTri) })) }
    };
  }

  /**
   * 1.6.5: thư mục Videos của dự án (o.thuMucDuAn(duAnId) → { thuMuc, ten, drive }): Drive trên máy bật thì
   * <thư mục Drive>/<Tên dự án>/Videos, không thì <thư mục lưu video>/<Tên dự án>/Videos. Tạo khi tải clip đầu tiên.
   */
  thuMucDuAn(duAnId) {
    try { return (this.o.thuMucDuAn && this.o.thuMucDuAn(duAnId)) || null; } catch (_) { return null; }
  }

  napTep(tep, duAnId) {
    const { ds, loi } = docFileFootage(tep);
    if (!ds.length) return { ok: false, loi: loi.join(' · ') || 'Không có dòng cảnh nào' };
    if (this.dangChay) return { ok: false, loi: 'Đang tải footage — bấm Dừng trước khi mở file khác' };
    if (this.tay.bat) return { ok: false, loi: 'Đang Tải tay — bấm Đóng tải tay trước khi mở file khác' };
    const ten = tenDanhSach(tep);
    // Nhớ danh sách đã mở theo đường dẫn file (tối đa 20 file gần nhất): mở lại file cũ thì giữ clip + thư mục lưu.
    const luu = { ...(this.store.data.footageLuu || {}) };
    if (this.ds && this.ds.tep) luu[this.ds.tep] = gon(this.ds);
    const cu = luu[tep] || null;
    delete luu[tep];
    const giu = Object.entries(luu).sort((a, b) => (b[1].luuLuc || 0) - (a[1].luuLuc || 0)).slice(0, 20);
    this.store.set({ footageLuu: Object.fromEntries(giu) });
    // Mở lại file cũ → giữ thư mục đã dùng; file mới → thư mục Videos của dự án đang mở (1.6.5).
    const da = this.thuMucDuAn(duAnId || (cu && cu.duAn));
    const thuMuc = cu && cu.thuMuc ? cu.thuMuc : (da && da.thuMuc) || path.join(this.o.thuMucGoc || '.', 'Footage', ten);
    const moi = { tep, ten, thuMuc, napLuc: Date.now(), loiDoc: loi, duAn: duAnId || (cu && cu.duAn) || '', duAnTen: (da && da.ten) || (cu && cu.duAnTen) || '',
      canh: ds.map((x) => ({ ...x, trangThai: 'cho', clip: null, ungVien: null, viTri: -1, loi: '', tepRa: '' })) };
    // Mở lại đúng file cũ: giữ clip đã tải của cảnh có cùng từ khoá.
    let chuyen = 0;
    if (cu) {
      for (const x of moi.canh) {
        const y = cu.canh.find((z) => z.so === x.so && z.tuKhoa.join('|') === x.tuKhoa.join('|'));
        if (y && (y.trangThai === 'xong' || y.trangThai === 'bo')) Object.assign(x, { trangThai: y.trangThai, clip: y.clip, ungVien: y.ungVien, viTri: y.viTri, tepRa: y.tepRa });
      }
      // 1.6.3: file sửa lại (bỏ cảnh / đổi từ khoá) → clip APP đã tải cho cảnh đó chuyển vào _bo, kẻo CapCut vẫn dùng clip cũ
      // hoặc "Bỏ qua cảnh đã có file" coi nó là file bạn tự đặt. File bạn tự đặt (coSan, không có clip) giữ nguyên.
      for (const y of cu.canh) {
        if (!y.clip || !y.tepRa || y.trangThai === 'bo') continue;
        const x = moi.canh.find((z) => z.so === y.so);
        if (x && x.clip) continue;
        if (this.chuyenBo(y.tepRa)) chuyen++;
      }
    }
    this.luu(moi);
    if (chuyen) this.log('info', `🎞 File footage đã sửa: ${chuyen} clip của cảnh bị bỏ / đổi từ khoá chuyển vào _bo`);
    this.log('info', `🎞 Mở danh sách footage "${ten}": ${moi.canh.length} cảnh${loi.length ? ` · ${loi.length} dòng bỏ qua (${loi.slice(0, 3).join(' · ')}${loi.length > 3 ? '…' : ''})` : ''}`);
    return { ok: true, so: moi.canh.length, loi, chuyen };
  }

  /** 1.6.5: đặt thư mục lưu về thư mục Videos của dự án (nút "Videos của dự án"). */
  veThuMucDuAn(duAnId) {
    const d = this.ds;
    if (!d) return { ok: false, loi: 'Chưa mở danh sách footage' };
    const da = this.thuMucDuAn(duAnId || d.duAn);
    if (!da || !da.thuMuc) return { ok: false, loi: 'Không xác định được thư mục của dự án' };
    d.thuMuc = da.thuMuc; d.duAn = duAnId || d.duAn; d.duAnTen = da.ten;
    this.luu(d);
    return { ok: true, thuMuc: da.thuMuc };
  }

  datThuMuc(thuMuc) {
    const d = this.ds;
    if (!d) return { ok: false, loi: 'Chưa mở danh sách footage' };
    d.thuMuc = String(thuMuc || '');
    this.luu(d);
    return { ok: true };
  }

  xoaDs() {
    if (this.dangChay) return { ok: false, loi: 'Đang tải — bấm Dừng trước' };
    if (this.tay.bat) return { ok: false, loi: 'Đang Tải tay — bấm Đóng tải tay trước' };
    const d = this.ds;
    if (d && d.tep) this.store.set({ footageLuu: { ...(this.store.data.footageLuu || {}), [d.tep]: gon(d) } });
    this.store.set({ footageDs: null });
    this.bao();
    return { ok: true };
  }

  // ── Gọi API ──
  async goiApi(nguon, tuKhoa, can, trang = 1) {
    const c = this.caiDat;
    const khoa = `${nguon}|${tuKhoa.toLowerCase()}|${c.rong}${trang > 1 ? `|p${trang}` : ''}`;
    const nho = this.boNho.get(khoa);
    if (nho && Date.now() - nho.luc < GIU_TIM_MS) return nho.ds;
    if ((this.hetLuot[nguon] || 0) > Date.now()) throw Object.assign(new Error(`${TEN_NGUON[nguon]} đang hết lượt gọi`), { hetLuot: true });
    const cho = this.lanGoiCuoi + CHO_GIUA_LAN_GOI_MS - Date.now();
    if (cho > 0) await this.ngu(cho);
    this.lanGoiCuoi = Date.now();
    let url, headers = {};
    if (nguon === 'pexels') {
      url = `${this.goc.pexels}/v1/videos/search?query=${encodeURIComponent(cauTim(tuKhoa))}&orientation=landscape&per_page=40${trang > 1 ? `&page=${trang}` : ''}`;
      headers = { Authorization: c.pexelsKey };
    } else if (nguon === 'coverr') {   // trang đếm từ 0; mặc định chỉ clip miễn phí (gói Demo), bỏ clip dọc + clip AI
      url = `${this.goc.coverr}/videos?query=${encodeURIComponent(cauTim(tuKhoa))}&page=${trang - 1}&page_size=40&urls=true&filter=${encodeURIComponent('is_vertical:false,-is_ai_generated:true')}`;
      headers = { 'x-api-key': c.coverrKey };
    } else if (nguon === 'wikimedia') {   // haslicense:unrestricted = Public domain / CC0 (vẫn kiểm lại từng file)
      url = `${this.goc.wikimedia}/w/api.php?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', generator: 'search', gsrnamespace: '6', gsrlimit: '40',
        ...(trang > 1 ? { gsroffset: String((trang - 1) * 40) } : {}), gsrsearch: `filetype:video haslicense:unrestricted ${this.noiWiki(tuKhoa).join(' ') || cauTim(N.chuDe([tuKhoa]) === 'tuLieu' ? N.tuLieu(tuKhoa).cum || tuKhoa : tuKhoa)}`, prop: 'videoinfo|categories', clshow: '!hidden', cllimit: '500',
        viprop: 'url|size|mime|extmetadata|derivatives', viurlwidth: '320', viextmetadatafilter: 'LicenseShortName|License|Restrictions|Artist|Categories' })}`;
      headers = this.headerWiki();
    } else if (nguon === 'nasa') {
      url = `${this.goc.nasa}/search?media_type=video&page_size=40&q=${encodeURIComponent(cauTim(tuKhoa))}${trang > 1 ? `&page=${trang}` : ''}`;
    } else {
      url = `${this.goc.pixabay}/api/videos/?key=${encodeURIComponent(c.pixabayKey)}&q=${encodeURIComponent(cauTim(tuKhoa).slice(0, 100))}&video_type=film&safesearch=true&per_page=50` +
        (can ? `&min_width=1280` : '') + (trang > 1 ? `&page=${trang}` : '');
    }
    let r;
    try { r = await this.o.fetch(url, { headers }); } catch (e) {
      throw Object.assign(new Error(`${TEN_NGUON[nguon]}: không kết nối được (${this.anKhoa(e.message)})`), { matMang: true });
    }
    if (r.status === 429) {
      const dat = parseInt(r.headers.get('x-ratelimit-reset'), 10);
      // Pexels: thời điểm (giây UNIX) đổi tháng; Pixabay: số giây còn lại. Không rõ thì nghỉ 10 phút.
      const den = dat > 1e9 ? dat * 1000 : Date.now() + (dat > 0 ? dat * 1000 : 10 * 60 * 1000);
      this.hetLuot[nguon] = Math.min(den, Date.now() + 3600 * 1000);
      throw Object.assign(new Error(`${TEN_NGUON[nguon]} báo hết lượt gọi (429)`), { hetLuot: true });
    }
    if ((r.status === 401 || r.status === 403) && (nguon === 'wikimedia' || nguon === 'nasa')) throw Object.assign(new Error(`${TEN_NGUON[nguon]} từ chối (${r.status})`), { matMang: true });
    if (r.status === 401 || r.status === 403) throw Object.assign(new Error(`${TEN_NGUON[nguon]} từ chối khoá API (${r.status}) — kiểm tra lại khoá`), { saiKhoa: true });
    if (!r.ok) throw Object.assign(new Error(`${TEN_NGUON[nguon]} lỗi ${r.status}`), { matMang: r.status >= 500 });
    let json;
    try { json = await r.json(); } catch (_) { throw Object.assign(new Error(`${TEN_NGUON[nguon]} trả về trang lạ (không phải dữ liệu API)`), { matMang: true }); }
    if (nguon === 'wikimedia' && json && json.error) throw new Error(`Wikimedia Commons báo lỗi: ${String(json.error.info || json.error.code || '?').slice(0, 120)}`);
    const conLai = parseInt(r.headers.get('x-ratelimit-remaining'), 10);
    if (nguon === 'pexels' && conLai === 0) {
      const dat = parseInt(r.headers.get('x-ratelimit-reset'), 10);
      this.hetLuot.pexels = dat > 1e9 ? Math.min(dat * 1000, Date.now() + 3600 * 1000) : Date.now() + 3600 * 1000;
    }
    const ds = nguon === 'pexels' ? chuanPexels(json, c.rong) : nguon === 'coverr' ? N.chuanCoverr(json)
      : nguon === 'wikimedia' ? N.chuanWikimedia(json, c.rong, chonTep) : nguon === 'nasa' ? N.chuanNasa(json) : chuanPixabay(json, c.rong);
    this.boNho.set(khoa, { luc: Date.now(), ds });
    return ds;
  }

  /** 1.6.1: che khoá API trong chữ lỗi (nhật ký, giao diện, ảnh chụp gửi đi). */
  anKhoa(chu) {
    let s = String(chu || '');
    for (const k of [this.caiDat.pexelsKey, this.caiDat.pixabayKey, this.caiDat.coverrKey]) {
      if (k && k.length >= 4) for (const v of new Set([k, encodeURIComponent(k)])) s = s.split(v).join('•••');
    }
    return s;
  }

  /** Cụm "jerusalem old city" → ['jerusalem']: Wikimedia tìm theo tên nơi (kho nhỏ, tìm đủ cụm thường không ra gì). */
  noiWiki(cum) { return N.noiChung(cum, (w) => TU_CHUNG.has(w) || TU_BO_QUA.has(w)); }
  /** User-Agent có tên app + trang liên hệ (quy định của Wikimedia). */
  headerWiki() { return { 'User-Agent': this.o.uaWiki || 'AIAutomationStudio (https://github.com/RollReus6868/AI-Automation-Studio)' }; }

  /**
   * 1.10.0: nguồn cho một cảnh, theo tầng: [[nguồn tìm chung rồi xếp theo độ khớp], [dự phòng khi tầng trước không có clip], …].
   * Cảnh "auto": Pexels + Pixabay + Coverr cho mọi cảnh; thêm NASA khi từ khoá nói về vũ trụ, thêm Wikimedia khi từ khoá có địa danh
   * thật / phim tư liệu; cảnh khác thì Wikimedia chỉ là dự phòng, không hỏi NASA. Cảnh ghi rõ nguồn: nguồn đó trước, rồi lần lượt nguồn khác.
   * tru = các trang bỏ qua (vừa tải hỏng). Chỉ nguồn đã có khoá / đang bật.
   */
  tangNguon(x, tru) {
    const c = this.caiDat;
    const co = { pexels: !!c.pexelsKey, pixabay: !!c.pixabayKey, coverr: !!c.coverrKey, wikimedia: c.dungWikimedia, nasa: c.dungNasa };
    const cd = N.chuDe(x.tuKhoa || []);
    const chinh = ['pexels', 'pixabay', 'coverr'];
    if (cd === 'vuTru') chinh.push('nasa');
    if (cd === 'tuLieu' || cd === 'diaDanh') chinh.push('wikimedia');
    const phu = chinh.includes('wikimedia') ? [] : ['wikimedia'];
    const tang = NGUON.includes(x.nguon) ? [[x.nguon], ...[...chinh, ...phu].filter((n) => n !== x.nguon).map((n) => [n])] : [chinh, phu];
    return tang.map((t) => t.filter((n) => co[n] && !(tru && tru.has(n)))).filter((t) => t.length);
  }
  /** Các nguồn dùng được cho một cảnh, phẳng, theo thứ tự hỏi. */
  nguonCho(x) { return [].concat(...this.tangNguon(x)); }

  /**
   * Tìm ứng viên cho một cảnh (1.6.2): gọi MỌI cụm từ khoá của nguồn đầu, giữ clip KHỚP từ khoá (doKhop), bỏ clip có
   * chữ cần tránh / đồ vật hiện đại, rồi xếp: cụm đứng trước trước, khớp nhiều hơn trước, rồi độ dài / cỡ (xepUngVien).
   * 1.10.0: các nguồn cùng tầng (tangNguon) gom chung rồi xếp; tầng đầu không có clip khớp → tầng kế. Không có clip khớp nào → trả rỗng (cảnh báo Lỗi, dùng ảnh AI).
   */
  async timUngVien(x, daDung, ganDay, d, tru) {
    const loi = [];
    const tang = this.tangNguon(x, tru);
    if (!tang.length) { if (tru) return { ds: [], loi, trungGan: 0 }; throw new Error('Chưa có khoá API Pexels, Pixabay hay Coverr (nhập ở thẻ Khoá API)'); }
    const cd = N.chuDe(x.tuKhoa);
    const tranh = [...(x.tranh || [])];
    if (tranh.some((w) => ['people', 'person', 'man', 'woman', 'human'].includes(w))) tranh.push(...TU_NGUOI.filter((w) => !tranh.includes(w)));
    const cua = ` ${x.tuKhoa.join(' ').toLowerCase()} `;
    // 1.10.0: Wikimedia / NASA là kho lưu trữ → bỏ thêm tin tức, phỏng vấn, sự kiện… (trừ chữ có trong từ khoá của cảnh).
    const tranhKho = (n) => (n === 'wikimedia' ? [...N.TU_KHO, ...N.TU_KHO_WIKI] : n === 'nasa' ? [...N.TU_KHO, ...N.TU_KHO_NASA] : []).filter((w) => !cua.includes(` ${w} `));
    if (this.caiDat.boHienDai) {
      for (const w of TU_HIEN_DAI) if (!cua.includes(` ${w} `) && !cua.includes(` ${w}s `)) tranh.push(w);
    }
    // 1.8.1: clip đã dùng ở các dự án gần đây (ganDay: Map id → dự án) bị bỏ như clip đã dùng ở cảnh khác.
    const chan = new Set([...(daDung || []), ...((ganDay && ganDay.keys()) || [])]);
    let lac = 0;
    const trungGan = new Map();   // id → dự án (clip khớp nhưng đã dùng gần đây)
    // 1.8.1: cảnh "auto" gom clip của các trang cùng tầng rồi mới xếp (nhiều lựa chọn, đa dạng hơn); cảnh ghi rõ nguồn thì từng trang một.
    for (const nhom of tang) {
      const gom = new Map();   // id → { c, diem, cum, thu }
      for (const n of nhom) {
        // Khớp ngang nhau: NASA đứng trước ở cảnh vũ trụ, Wikimedia đứng trước khi cảnh cần phim tư liệu.
        const uuTien = n === 'nasa' || (n === 'wikimedia' && cd === 'tuLieu') ? 1 : 0;
        // Trang 1 của mọi cụm; còn trống mà có clip khớp bị chặn vì đã dùng gần đây → xem thêm trang 2.
        for (let trang = 1; trang <= 2; trang++) {
          if (trang === 2 && (gom.size || ![...trungGan.keys()].some((id) => id.startsWith(`${n}-`)))) break;
          let dungNguon = false;
          for (let k = 0; k < x.tuKhoa.length; k++) {
            if (this.dung) return { ds: [], loi };
            let kq;
            try { kq = await this.goiApi(n, x.tuKhoa[k], x.giay, trang); } catch (e) {
              loi.push(this.anKhoa(e.message));
              if (e.hetLuot || e.saiKhoa || e.matMang) { dungNguon = true; break; }   // hết lượt / sai khoá / trang hỏng → sang nguồn kế
              continue;
            }
            if (ganDay && ganDay.size) {
              for (const c of kq) if (ganDay.has(c.id) && !(daDung && daDung.has(c.id)) && doKhop(c, x.tuKhoa[k]).dat) trungGan.set(c.id, ganDay.get(c.id));
            }
            let cumKhop = x.tuKhoa[k];
            if (n === 'wikimedia') {
              const tl = N.chuDe([cumKhop]) === 'tuLieu' && N.tuLieu(cumKhop);   // cụm phim tư liệu: chỉ nhận phim quay đúng thời đó
              if (tl) { cumKhop = tl.cum || cumKhop; kq = kq.filter((c) => c.nam >= tl.tu && c.nam <= tl.den); } else kq = kq.filter((c) => c.giay <= N.WIKI_NGAN_GIAY);
            }
            const xep = xepUngVien(kq, { giay: x.giay, tranh: [...tranh, ...tranhKho(n)], rong: this.caiDat.rong, daDung: chan });
            xep.forEach((c, thu) => {
              const kh = doKhop(c, cumKhop);
              if (!kh.dat && n === 'wikimedia') { const noi = this.noiWiki(x.tuKhoa[k]); kh.dat = noi.length > 0 && noi.every((t) => ` ${c.chu} `.includes(` ${t} `)); }
              if (!kh.dat) { lac++; return; }
              const cu = gom.get(c.id);
              if (!cu) gom.set(c.id, { c, diem: kh.diem + uuTien, cum: k, thu: thu + (trang - 1) * 1000 });   // cụm đầu tiên khớp clip này là cụm tính điểm
            });
            // Coverr gói Demo chỉ 50 lượt / giờ → có clip khớp ở cụm này thì thôi hỏi cụm sau.
            if (n === 'coverr' && [...gom.values()].some((v) => v.c.nguon === 'coverr')) break;
          }
          if (dungNguon) break;
        }
      }
      // Cụm đứng trước (cụ thể nhất) trước; cùng cụm thì khớp nhiều từ hơn trước; rồi độ dài / cỡ / thứ tự trang.
      const ds = [...gom.values()].sort((a, b) => a.cum - b.cum || b.diem - a.diem || a.thu - b.thu).map((v) => v.c);
      if (ds.length) return { ds: xepDaDang(ds, this.clipLanCan(d, x)), loi, trungGan: trungGan.size, dem: demNguon(ds) };
    }
    if (trungGan.size) {
      const vd = [...trungGan.values()][0];
      loi.push(`${trungGan.size} clip khớp từ khoá nhưng đã dùng ở ${trungGan.size > 1 ? `${new Set([...trungGan.values()].map((t) => t.ten)).size} dự án gần đây, vd ` : ''}${QuanLyFootage.chuTrung(vd)} — thêm cụm từ khoá khác cho cảnh này`);
    }
    if (lac) loi.push(`${lac} clip tìm được không khớp từ khoá (chỉ trùng chữ phụ) — đã bỏ`);
    return { ds: [], loi, trungGan: trungGan.size };
  }

  /** 1.8.1: clip đã dùng ở các cảnh khác của danh sách, đánh dấu cảnh lân cận (trong 3 cảnh footage liền trước / sau). */
  clipLanCan(d, x) {
    if (!d || !x) return [];
    const i = d.canh.findIndex((y) => y.so === x.so);
    return d.canh.map((y, j) => ({ y, j })).filter(({ y }) => y.so !== x.so && y.clip && y.trangThai === 'xong')
      .map(({ y, j }) => ({ clip: y.clip, gan: i >= 0 && Math.abs(j - i) <= 3 }));
  }

  daDungTru(d, x) { return new Set(d.canh.filter((y) => y !== x && y.clip && y.trangThai !== 'bo').map((y) => y.clip.id)); }

  /** GET JSON của NASA (asset / metadata) lúc tải clip. */
  async jsonNasa(url) {
    const r = await this.o.fetch(url, {});
    if (!r.ok) throw new Error(`NASA lỗi ${r.status}`);
    return r.json();
  }
  /** Địa chỉ file của phim NASA (search không cho biết): /asset + metadata.json; phim quá dài / nhỏ / dọc → ném lỗi. */
  async fileNasa(c, giay) {
    const ma = encodeURIComponent(c.nasaId);
    const asset = await this.jsonNasa(`${this.goc.nasa}/asset/${ma}`);
    let meta = {};
    try {
      const l = await this.jsonNasa(`${this.goc.nasa}/metadata/${ma}`);
      if (l && l.location) meta = await this.jsonNasa(String(l.location).replace(/^http:(\/\/[\w.-]*nasa\.gov)/i, 'https:$1'));
    } catch (_) { /* không có metadata → tải rồi đo bằng ffprobe */ }
    return N.tepNasa(asset, meta, { giay, rong: this.caiDat.rong });
  }

  /** Tải clip đang chọn (x.ungVien[x.viTri]) về thư mục; file cũ của cảnh bị thay. */
  async taiClip(d, x) {
    const c = x.ungVien[x.viTri];
    fs.mkdirSync(d.thuMuc, { recursive: true });
    const tep = path.join(d.thuMuc, tenFootage(this.caiDat.mauTen, x));
    x.trangThai = 'tai'; this.luu(d);
    let byte, w = c.tep.w, h = c.tep.h, giay = c.giay, url = c.tep.url, cat = '';
    if (c.canCat) {   // Wikimedia / NASA: tải phim gốc, cắt một đoạn liền thành MP4 không tiếng
      if (!this.o.taiVeCat) throw new Error('bản này chưa có bộ cắt phim');
      const urls = c.nguon === 'nasa' && !url ? (await this.fileNasa(c, x.giay)).urls : [url];
      const r = await this.o.taiVeCat({ urls, headers: c.nguon === 'wikimedia' ? this.headerWiki() : {}, tep, hep: c.nam ? N.RONG_PHIM_CU : 1200, giay: x.giay, rong: this.caiDat.rong, dung: () => this.dung });
      byte = r.byte; w = r.w; h = r.h; giay = r.giay; url = r.url;
      cat = ` · cắt ${r.giay}s từ giây ${r.tu}`;
    } else byte = await this.o.taiVe(c.tep.url, tep);
    x.clip = { id: c.id, nguon: c.nguon, trang: c.trang, tacGia: c.tacGia, tacGiaUrl: c.tacGiaUrl, anh: c.anh, giay, w, h, byte, url,
      chu: String(c.chu || '').slice(0, 240), ...(c.canCat ? { canCat: true, ...(c.nam ? { nam: c.nam } : {}) } : {}), ...(c.giayPhep ? { giayPhep: c.giayPhep } : {}), ...(c.tieuDe ? { tieuDe: String(c.tieuDe).slice(0, 160) } : {}) };
    x.tepRa = tep; x.trangThai = 'xong'; x.loi = '';
    this.ghiNguon(d);
    this.luu(d);
    this.log('success', `🎞 Cảnh ${x.canh}: ${TEN_NGUON[c.nguon]} · ${c.tacGia || '?'} · ${giay}s · ${w}×${h}${cat} → ${tep}`);
  }

  /**
   * 1.10.0: tải clip đang chọn; hỏng (404, file lỗi, phim không cắt được…) → tự sang clip kế, ƯU TIÊN clip của trang khác; hết
   * thì tìm thêm ở các trang chưa hỏng. Tối đa TAI_TOI_DA clip. Hỏng hết → ném lỗi ghi lý do từng trang.
   */
  async taiCoDuPhong(d, x, daDung, ganDay) {
    const hong = new Map();   // nguồn → lý do gần nhất
    let daTimThem = false;
    for (let lan = 1; ; lan++) {
      const c = x.ungVien[x.viTri];
      try { await this.taiClip(d, x); this.loiTai[c.nguon] = 0; return; } catch (e) {
        if (this.dung) throw new Error('đã dừng');
        hong.set(c.nguon, this.anKhoa(e.message));
        this.loiTai[c.nguon] = (this.loiTai[c.nguon] || 0) + 1;
        let con = x.ungVien.slice(x.viTri + 1);
        let ke = con.find((y) => !hong.has(y.nguon));
        if (!ke && !daTimThem && lan < TAI_TOI_DA) {
          daTimThem = true;
          const chan = new Set([...(daDung || []), ...x.ungVien.map((y) => y.id)]);
          let them = [];
          try { them = giuUngVien((await this.timUngVien(x, chan, ganDay, d, new Set(hong.keys()))).ds); } catch (_) {}
          con = [...them, ...con];
          ke = them[0];
        }
        ke = ke || con[0];
        if (!ke || lan >= TAI_TOI_DA) throw new Error([...hong].map(([n, l]) => (hong.size > 1 ? `${TEN_NGUON[n]}: ${l}` : l)).join(' · '));
        x.ungVien = [...x.ungVien.slice(0, x.viTri), ke, ...con.filter((y) => y !== ke)];   // bỏ clip hỏng, đưa clip kế lên
        this.log('warning', `🎞 Cảnh ${x.canh}: ${TEN_NGUON[c.nguon]} tải không được (${hong.get(c.nguon)}) → ${ke.nguon === c.nguon ? 'thử clip khác' : 'chuyển sang'} ${TEN_NGUON[ke.nguon]}`);
      }
    }
  }
  /** Trang tải hỏng nhiều lần liền nhau trong lượt → clip của nó xếp sau clip trang khác. */
  xepNguonHong(ds) {
    const yeu = (c) => (this.loiTai[c.nguon] || 0) >= NGHI_NGUON_SAU;
    return ds.some(yeu) ? [...ds.filter((c) => !yeu(c)), ...ds.filter(yeu)] : ds;
  }

  /** Tệp ghi nguồn (để ghi công trong mô tả video): nguon-footage.txt trong thư mục footage. */
  ghiNguon(d) {
    const dong = d.canh.filter((x) => x.trangThai === 'xong' && x.clip)
      .map((x) => `${x.canh}\t${TEN_NGUON[x.clip.nguon]}\t${x.clip.tacGia}\t${x.clip.trang}${x.clip.giayPhep ? `\t${x.clip.giayPhep}` : ''}`);
    const cong = N.chuGhiCong(this.clipDangDung(d));
    try {
      fs.writeFileSync(path.join(d.thuMuc, 'nguon-footage.txt'),
        `Footage của "${d.ten}" — cảnh, nguồn, tác giả, trang gốc (Pexels / Pixabay không bắt buộc ghi công, nhưng nên ghi trong mô tả video; Storyblocks dùng theo giấy phép gói của bạn)\n${dong.join('\n')}\n${cong ? `\nDán vào mô tả video (Coverr gói miễn phí bắt buộc có dòng ghi nguồn):\n${cong}\n` : ''}`);
    } catch (_) {}
  }

  /** Lý do chưa chạy được (giao diện báo ngay khi bấm), null = chạy được. */
  loiTruocChay() {
    if (!this.ds) return 'Chưa mở danh sách footage';
    if (this.tay.bat) return 'Đang Tải tay — bấm Đóng tải tay trước khi tải bằng API';
    if (!this.nguonCho({ nguon: 'auto' }).length) return 'Chưa có khoá API Pexels, Pixabay hay Coverr — nhập ở thẻ Khoá API rồi Lưu (hoặc bật Wikimedia Commons)';
    return null;
  }

  async chay() {
    const d = this.ds;
    const loiTruoc = this.loiTruocChay();
    if (loiTruoc) return { ok: false, loi: loiTruoc };
    if (this.dangChay) return { ok: true, dangChay: true };
    this.dangChay = true; this.dung = false; this.loiTai = {};
    this.bao();
    let xong = 0, hong = 0, boQua = 0, mat = 0, chep = 0;
    // 1.6.4: cảnh "Đã có" mà file không còn trong thư mục lưu (bị xoá ngoài app, hoặc đổi thư mục lưu) → lấy lại:
    // còn file ở chỗ cũ thì chép sang, không thì tải lại đúng clip đó (hoặc tìm lại nếu clip cũ không ghi địa chỉ).
    for (const x of d.canh) {
      if (x.trangThai !== 'xong') continue;
      const dung = path.join(d.thuMuc, tenFootage(this.caiDat.mauTen, x));
      if (fs.existsSync(dung)) { if (x.tepRa !== dung) { x.tepRa = dung; } continue; }
      if (x.tepRa && fs.existsSync(x.tepRa) && x.clip) {
        try { fs.mkdirSync(d.thuMuc, { recursive: true }); fs.copyFileSync(x.tepRa, dung); x.tepRa = dung; chep++; continue; } catch (_) {}
      }
      Object.assign(x, { trangThai: 'cho', coSan: false, matFile: true, loi: '' });
      mat++;
    }
    if (mat || chep) this.log('warning', `🎞 ${mat ? `${mat} cảnh "Đã có" nhưng file không còn trong ${d.thuMuc} → tải lại` : ''}${mat && chep ? ' · ' : ''}${chep ? `${chep} cảnh chép từ thư mục lưu cũ` : ''}`);
    const lam = d.canh.filter((x) => x.trangThai === 'cho' || x.trangThai === 'loi' || x.trangThai === 'tim' || x.trangThai === 'tai');
    const ganDay = this.clipDuAnGan(d);
    this.log('info', `🎞 Bắt đầu tải footage "${d.ten}": ${lam.length} cảnh → ${d.thuMuc}${ganDay.size ? ` · tránh ${ganDay.size} clip đã dùng ở ${this.caiDat.cachDuAn} dự án gần nhất` : ''}`);
    try {
      for (const x of lam) {
        if (this.dung) break;
        const tep = path.join(d.thuMuc, tenFootage(this.caiDat.mauTen, x));
        if (this.caiDat.boQuaDaCo && fs.existsSync(tep) && !x.clip) {
          x.trangThai = 'xong'; x.tepRa = tep; x.loi = ''; x.coSan = true; boQua++; this.luu(d); continue;
        }
        if (x.matFile && x.clip && x.clip.url) {   // 1.6.4: file mất → tải lại đúng clip đã chọn, không tìm lại
          try {
            x.ungVien = [{ ...x.clip, tep: { url: x.clip.url, w: x.clip.w, h: x.clip.h } }]; x.viTri = 0;
            await this.taiClip(d, x);
            delete x.matFile; xong++;
            continue;
          } catch (_) { /* clip không còn trên trang → tìm lại như thường */ }
        }
        delete x.matFile;
        x.trangThai = 'tim'; x.loi = ''; this.luu(d);
        try {
          const { ds, loi, trungGan, dem } = await this.timUngVien(x, this.daDungTru(d, x), ganDay, d);
          if (this.dung) { x.trangThai = 'cho'; break; }
          if (!ds.length && trungGan) throw new Error(`không còn clip mới: ${loi.find((l) => /đã dùng ở/.test(l))}`);
          if (!ds.length) throw new Error(`không có clip khớp từ khoá (ngang, ≥ ${Math.round(x.giay * 0.8)} giây${x.tranh.length ? `, không có: ${x.tranh.join(', ')}` : ''}${this.caiDat.boHienDai ? ', không đồ vật hiện đại' : ''})${loi.length ? ` — ${loi[loi.length - 1]}` : ''} — sửa từ khoá hoặc để cảnh dùng ảnh AI`);
          x.ungVien = giuUngVien(this.xepNguonHong(ds)); x.viTri = 0;   // giữ ít ứng viên cho du-lieu.json gọn
          const cd = N.TEN_CHU_DE[N.chuDe(x.tuKhoa)];
          this.log('info', `🎞 Cảnh ${x.canh}${cd ? ` (${cd})` : ''}: khớp ${Object.entries(dem || {}).map(([n, so]) => `${TEN_NGUON[n]} ${so}`).join(' · ')} → chọn ${TEN_NGUON[x.ungVien[0].nguon]}`);
          await this.taiCoDuPhong(d, x, this.daDungTru(d, x), ganDay);
          xong++;
        } catch (e) {
          if (this.dung && /đã dừng/.test(e.message)) { x.trangThai = 'cho'; x.loi = ''; break; }
          x.trangThai = 'loi'; x.loi = this.anKhoa(e.message); hong++;
          this.log('warning', `🎞 Cảnh ${x.canh}: ${x.loi}`);
          this.luu(d);
        }
      }
    } finally {
      for (const x of d.canh) if (x.trangThai === 'tim' || x.trangThai === 'tai') x.trangThai = x.clip ? 'xong' : 'cho';
      this.dangChay = false;
      this.luotXong++;
      this.luu(d);
    }
    this.log(hong ? 'warning' : 'success', `🎞 Footage "${d.ten}": tải ${xong} cảnh${boQua ? ` · ${boQua} cảnh đã có file` : ''}${hong ? ` · ${hong} cảnh lỗi` : ''}${this.dung ? ' · đã dừng' : ''}`);
    return { ok: true, xong, hong, boQua };
  }

  dungLai() { this.dung = true; this.bao(); return { ok: true }; }

  /** Đổi sang clip kế tiếp của cảnh (hết ứng viên thì tìm thêm). */
  async doi(so) {
    const d = this.ds;
    const x = d && d.canh.find((y) => y.so === +so);
    if (!x) return { ok: false, loi: 'Không thấy cảnh' };
    if (this.dangChay) return { ok: false, loi: 'Đang tải cả danh sách — chờ xong hoặc bấm Dừng' };
    this.dangChay = true; this.dung = false;
    try {
      const daDung = this.daDungTru(d, x);
      if (x.clip) daDung.add(x.clip.id);
      const ganDay = this.clipDuAnGan(d);
      let ds = (x.ungVien || []).slice(x.viTri + 1).filter((c) => !daDung.has(c.id) && !ganDay.has(c.id));
      if (!ds.length) {
        for (const c of x.ungVien || []) daDung.add(c.id);
        ds = (await this.timUngVien(x, daDung, this.clipDuAnGan(d), d)).ds;
        // Tìm lại có thể trả clip đã thấy (bộ nhớ 24 giờ) → lấy thêm trang sau không có; báo hết lựa chọn.
      }
      if (!ds.length) { x.loi = `Hết clip khác cho từ khoá này${ganDay.size ? ` (đã tránh clip của ${this.caiDat.cachDuAn} dự án gần nhất)` : ''} — sửa từ khoá trong file rồi mở lại`; this.luu(d); return { ok: false, loi: x.loi }; }
      const truoc = (x.ungVien || []).slice(0, x.viTri + 1);
      x.ungVien = [...truoc, ...giuUngVien(ds)];
      x.viTri = truoc.length;
      if (x.trangThai === 'bo') this.traLai(d, x);
      await this.taiCoDuPhong(d, x, daDung, ganDay);
      return { ok: true, clip: x.clip };
    } catch (e) {
      x.trangThai = x.clip ? 'xong' : 'loi'; x.loi = this.anKhoa(e.message); this.luu(d);
      return { ok: false, loi: x.loi };
    } finally { this.dangChay = false; this.bao(); }
  }

  /**
   * 1.6.2 "Tìm lại tất cả": clip do app tải (không đụng file bạn tự đặt vào thư mục) chuyển vào _bo, cảnh về Chờ,
   * rồi tải lại theo cách chấm khớp mới. Cảnh đã Bỏ giữ nguyên.
   */
  timLai() {
    const d = this.ds;
    if (!d) return { ok: false, loi: 'Chưa mở danh sách footage' };
    if (this.dangChay) return { ok: false, loi: 'Đang tải — bấm Dừng trước' };
    if (this.tay.bat) return { ok: false, loi: 'Đang Tải tay — bấm Đóng tải tay trước' };
    let so = 0;
    for (const x of d.canh) {
      if (x.trangThai === 'bo' || x.coSan) continue;
      if (x.tepRa && x.clip && fs.existsSync(x.tepRa)) {
        const dich = path.join(path.dirname(x.tepRa), '_bo', path.basename(x.tepRa));
        fs.mkdirSync(path.dirname(dich), { recursive: true });
        try { fs.rmSync(dich, { force: true }); } catch (_) {}
        fs.renameSync(x.tepRa, dich);
      }
      Object.assign(x, { trangThai: 'cho', clip: null, ungVien: null, viTri: -1, loi: '', tepRa: '' });
      so++;
    }
    this.ghiNguon(d);
    this.luu(d);
    this.log('info', `🎞 Tìm lại footage "${d.ten}": ${so} cảnh về Chờ (clip cũ chuyển vào _bo)`);
    return { ok: true, so };
  }

  /** Chuyển một file footage vào thư mục con _bo (ghi đè bản cũ trong _bo). true nếu đã chuyển. */
  chuyenBo(tep) {
    if (!tep || !fs.existsSync(tep)) return false;
    const dich = path.join(path.dirname(tep), '_bo', path.basename(tep));
    fs.mkdirSync(path.dirname(dich), { recursive: true });
    try { fs.rmSync(dich, { force: true }); } catch (_) {}
    fs.renameSync(tep, dich);
    return true;
  }

  /** Bỏ footage của cảnh: chuyển file sang thư mục con _bo (CapCut chỉ đọc file nằm ngay trong Videos/). */
  bo(so) {
    const d = this.ds;
    const x = d && d.canh.find((y) => y.so === +so);
    if (!x) return { ok: false, loi: 'Không thấy cảnh' };
    if (x.tepRa && fs.existsSync(x.tepRa)) {
      const dich = path.join(path.dirname(x.tepRa), '_bo', path.basename(x.tepRa));
      fs.mkdirSync(path.dirname(dich), { recursive: true });
      try { fs.rmSync(dich, { force: true }); } catch (_) {}
      fs.renameSync(x.tepRa, dich);
    }
    x.trangThai = 'bo';
    this.ghiNguon(d);
    this.luu(d);
    this.log('info', `🎞 Bỏ footage cảnh ${x.canh} (file chuyển vào _bo) — cảnh này dùng lại ảnh / video AI`);
    return { ok: true };
  }

  /** Lấy lại footage đã bỏ (đưa file từ _bo về). */
  traLai(d, x) {
    const tu = x.tepRa && path.join(path.dirname(x.tepRa), '_bo', path.basename(x.tepRa));
    if (tu && fs.existsSync(tu)) { try { fs.renameSync(tu, x.tepRa); } catch (_) {} }
    x.trangThai = x.clip ? 'xong' : 'cho';
  }
  layLai(so) {
    const d = this.ds;
    const x = d && d.canh.find((y) => y.so === +so);
    if (!x || x.trangThai !== 'bo') return { ok: false, loi: 'Cảnh này không ở trạng thái Bỏ' };
    this.traLai(d, x);
    this.ghiNguon(d);
    this.luu(d);
    return { ok: true };
  }

  // ── 1.6.6 Tải tay có hỗ trợ ────────────────────────────────────────────────
  // App KHÔNG bấm gì trên trang: o.tay.mo(trang, url, tieuDe) chỉ mở cửa sổ hiện ở trang tìm của cảnh, bạn tự chọn clip
  // và bấm Download. main bắt file bạn tải (will-download của phiên trang đó) → tayNhanTai → tayXongTai → cảnh kế.

  /** 1.9.1: cảnh thuộc chế độ tải tay đang chọn (chưa xét Bỏ qua). */
  tayHopCheDo(x) {
    const t = this.tay;
    if (t.cheDo === 'loi') return x.trangThai === 'loi';
    if (t.cheDo === 'tatCa') return x.trangThai !== 'bo' && x.trangThai !== 'tai' && !t.daLam.has(x.so);
    return x.trangThai === 'cho' || x.trangThai === 'loi';
  }

  /** Cảnh kế theo chế độ (mặc định: Chờ / Lỗi), chưa bỏ qua trong phiên tải tay này; ưu tiên cảnh sau tuSo. */
  tayCanhKe(tuSo) {
    const d = this.ds;
    if (!d) return null;
    const con = d.canh.filter((x) => this.tayHopCheDo(x) && !this.tay.boQua.has(x.so));
    return con.find((x) => tuSo == null || x.so > tuSo) || con[0] || null;
  }

  trangThaiTay() {
    const t = this.tay, d = this.ds;
    const x = d && t.so != null ? d.canh.find((y) => y.so === t.so) : null;
    return {
      bat: t.bat, trang: t.trang, tenTrang: (TRANG_TAY[t.trang] || {}).ten || t.trang, xong: t.xong,
      cheDo: t.cheDo, tenCheDo: (CHE_DO_TAY[t.cheDo] || CHE_DO_TAY.thieu).ten,
      so: x ? x.so : null, canh: x ? x.canh : '', tuKhoa: x ? x.tuKhoa[t.k] || '' : '', k: t.k, soTuKhoa: x ? x.tuKhoa.length : 0,
      url: x ? this.tayUrl(x) : '', boQua: [...t.boQua], trung: t.trung || '', xemTrung: t.xemTrung || '',
      con: d ? d.canh.filter((y) => this.tayHopCheDo(y)).length : 0,
      dangTai: t.dangTai && { so: t.dangTai.so, canh: t.dangTai.canh, ten: t.dangTai.tenGoc, nhan: t.dangTai.nhan || 0, tong: t.dangTai.tong || 0 }
    };
  }

  tayUrl(x) { return urlTimTay(this.tay.trang, cauTim(x.tuKhoa[this.tay.k] || x.tuKhoa[0]), this.o.mauTay); }

  /** Mở (hoặc chuyển) cửa sổ tải tay tới trang tìm của cảnh đang chờ; không còn cảnh thì báo xong. */
  tayMoCanh() {
    const d = this.ds, t = this.tay;
    const x = d && t.so != null ? d.canh.find((y) => y.so === t.so) : null;
    if (!x) {
      this.bao();
      return { ok: true, het: true };
    }
    t.trung = ''; t.xemTrung = '';
    const tieuDe = `Tải tay · cảnh ${x.canh} · ${x.tuKhoa[t.k]} — chọn clip rồi bấm Download, app tự lưu thành ${tenFootage(this.caiDat.mauTen, x)}`;
    if (this.o.tay) this.o.tay.mo(t.trang, this.tayUrl(x), tieuDe);
    this.bao();
    return { ok: true, so: x.so, canh: x.canh, url: this.tayUrl(x) };
  }

  /**
   * Bắt đầu tải tay (nút "Mở trang tải tay" của danh sách, hoặc nút của một dòng → so).
   * 1.9.1 cheDo: 'loi' (Tải tay lại cảnh lỗi) / 'tatCa' (Tải tay toàn bộ) — mở Pexels (1.10.0: hoặc Mixkit), bắt đầu vòng mới;
   * 'thieu' = Chờ + Lỗi như cũ. Không truyền cheDo → giữ chế độ đang chạy (mới mở thì 'thieu').
   */
  tayBatDau({ trang, so, cheDo } = {}) {
    const d = this.ds;
    if (!d) return { ok: false, loi: 'Chưa mở danh sách footage' };
    if (this.dangChay) return { ok: false, loi: 'Đang tải bằng API — bấm Dừng trước' };
    const t = this.tay;
    const cd = CHE_DO_TAY[cheDo] ? cheDo : null;
    if (cd && CHE_DO_TAY[cd].chiTrang && !TRANG_CHE_DO.includes(trang)) trang = 'pexels';
    const cu = { cheDo: t.cheDo, boQua: t.boQua, xong: t.xong, daLam: t.daLam, trang: t.trang };   // không có cảnh nào → trả lại như cũ
    if (trang && TRANG_TAY[trang]) {
      t.trang = trang;
      // Nút chế độ chỉ-Pexels không đổi trang bạn chọn ở ô Tải tay.
      if (!(cd && CHE_DO_TAY[cd].chiTrang) && this.caiDat.tayTrang !== trang) this.store.set({ footage: { ...this.caiDat, tayTrang: trang } });
    } else if (!t.bat) t.trang = this.caiDat.tayTrang;
    const moi = !t.bat || !!cd;   // vòng mới: đếm lại bỏ qua / số clip / cảnh đã làm
    if (moi) { t.boQua = new Set(); t.xong = 0; t.daLam = new Set(); }
    if (cd) t.cheDo = cd;
    else if (!t.bat) t.cheDo = 'thieu';
    // Đổi sang trang khác (không phải Pexels / Mixkit) giữa chế độ lỗi / toàn bộ → về chế độ cảnh còn thiếu.
    if (CHE_DO_TAY[t.cheDo].chiTrang && !TRANG_CHE_DO.includes(t.trang)) t.cheDo = 'thieu';
    let x = null;
    if (so != null) {
      x = d.canh.find((y) => y.so === +so);
      if (!x) return { ok: false, loi: 'Không thấy cảnh' };
      if (x.trangThai === 'bo') this.traLai(d, x);
      t.boQua.delete(x.so);
    } else x = this.tayCanhKe(null);
    if (!x) {
      const loi = t.cheDo === 'loi' ? 'Không có cảnh nào bị Lỗi'
        : t.cheDo === 'tatCa' ? 'Không có cảnh nào để tải (mọi cảnh đã Bỏ)'
          : 'Mọi cảnh đã có footage (hoặc đã bỏ) — bấm "Tải tay" ở một dòng để tải lại cảnh đó';
      if (t.bat) Object.assign(t, cu); else t.cheDo = 'thieu';
      return { ok: false, loi };
    }
    t.bat = true; t.so = x.so; t.k = 0;
    if (cd && cd !== 'thieu') {
      t.daBao = true;
      const so = d.canh.filter((y) => this.tayHopCheDo(y)).length;
      this.log('info', `🖐 Tải tay ${CHE_DO_TAY[cd].ten} trên ${TRANG_TAY[t.trang].ten}: ${so} cảnh — app mở lần lượt từng cảnh, bạn chọn clip và tự bấm Download, app lưu thành <số cảnh>.mp4 vào ${d.thuMuc}${cd === 'tatCa' ? ' (clip cũ của cảnh chuyển vào _bo)' : ''}`);
    } else if (!t.daBao) {
      t.daBao = true;
      this.log('info', `🖐 Tải tay ${TRANG_TAY[t.trang].ten}: đăng nhập trong cửa sổ nếu cần, chọn clip rồi tự bấm Download — app lưu thành <số cảnh>.mp4 vào ${d.thuMuc} rồi mở cảnh kế`);
    }
    return this.tayMoCanh();
  }

  /** Mở cụm từ khoá kế của cảnh đang chờ (vòng lại cụm đầu). */
  tayTuKhoaKhac() {
    const d = this.ds, t = this.tay;
    const x = t.bat && d && d.canh.find((y) => y.so === t.so);
    if (!x) return { ok: false, loi: 'Chưa mở Tải tay' };
    t.k = (t.k + 1) % x.tuKhoa.length;
    return this.tayMoCanh();
  }

  /** Bỏ qua cảnh đang chờ (cảnh đó vẫn Chờ, dùng ảnh AI nếu bạn không quay lại tải). */
  tayBoQua() {
    const t = this.tay;
    if (!t.bat || t.so == null) return { ok: false, loi: 'Chưa mở Tải tay' };
    t.boQua.add(t.so);
    const x = this.tayCanhKe(t.so);
    t.so = x ? x.so : null; t.k = 0;
    return this.tayMoCanh();
  }

  /** Cửa sổ tải tay đã đóng (bạn bấm X hoặc nút Đóng). */
  tayDaDong() {
    const t = this.tay;
    if (!t.bat) return { ok: true };
    t.bat = false; t.so = null; t.daBao = false; t.cheDo = 'thieu';
    if (t.xong) this.log('info', `🖐 Đóng Tải tay: phiên này lưu ${t.xong} clip`);
    this.bao();
    return { ok: true };
  }
  tayDong() {
    if (this.o.tay) this.o.tay.dong();
    return this.tayDaDong();
  }

  /**
   * 1.8.1: cửa sổ tải tay vừa chuyển trang (bạn mở trang của một clip). Clip đó đã dùng ở cảnh khác / dự án gần đây
   * → trả { trung } để main ghi cảnh báo lên tiêu đề cửa sổ, giao diện cũng hiện. App không đọc / sửa nội dung trang.
   */
  tayXemTrang(url) {
    const t = this.tay, d = this.ds;
    if (!t.bat || !d) return { trung: '' };
    const x = t.so != null && d.canh.find((y) => y.so === t.so);
    const chu = this.chuTrungClip(d, x, idTuTrang(url));
    if (chu !== (t.xemTrung || '')) { t.xemTrung = chu; this.bao(); }
    return { trung: chu };
  }

  /**
   * Bạn vừa bấm Download trong cửa sổ tải tay. Trả { tepTam, tep, so } để main đặt nơi lưu; { loi } để huỷ file đó;
   * null = không ở chế độ tải tay (để Electron tự hỏi nơi lưu).
   */
  tayNhanTai(tenGoc, urlTai, trangUrl) {
    const d = this.ds, t = this.tay;
    if (!t.bat || !d) return null;
    const x = t.so != null && d.canh.find((y) => y.so === t.so);
    if (!x) return { loi: 'Mọi cảnh đã xong — chọn cảnh bằng nút "Tải tay" ở dòng của cảnh đó trước khi tải' };
    if (t.dangTai) return { loi: `Đang tải clip cho cảnh ${t.dangTai.canh} — chờ tải xong rồi bấm Download cho cảnh kế` };
    const duoi = ((String(tenGoc || '').match(DUOI_VIDEO) || [])[0] || '').toLowerCase();
    if (!duoi) return { loi: `File "${tenGoc}" không phải video (.mp4 / .mov / .webm) — chọn bản tải video của clip` };
    // 1.8.1: clip đã dùng ở cảnh khác hoặc ở dự án gần đây (theo trang clip / địa chỉ tải) → huỷ, chọn clip khác.
    const id = idTuTrang(trangUrl) || idTuTai(urlTai, tenGoc, t.trang);
    const trung = this.chuTrungClip(d, x, id);
    if (trung) {
      t.trung = `Clip vừa tải đã dùng ở ${trung} — app đã huỷ, chọn clip khác cho cảnh ${x.canh}`;
      this.bao();
      return { loi: `Cảnh ${x.canh}: ${t.trung.replace(` cho cảnh ${x.canh}`, '')}` };
    }
    t.trung = '';
    const tep = path.join(d.thuMuc, tenFootage(this.caiDat.mauTen, x).replace(/\.mp4$/i, duoi));
    t.dangTai = { so: x.so, canh: x.canh, id, tenGoc: String(tenGoc || ''), tep, tepTam: `${tep}.part`, nhan: 0, tong: 0, ttCu: x.trangThai };
    x.trangThai = 'tai'; x.loi = '';
    this.luu(d);
    this.log('info', `🖐 Cảnh ${x.canh}: đang tải "${tenGoc}" → ${path.basename(tep)}`);
    return { so: x.so, tep, tepTam: t.dangTai.tepTam };
  }

  tayTienDo(nhan, tong) {
    const g = this.tay.dangTai;
    if (!g) return;
    g.nhan = nhan; g.tong = tong;
    if (Date.now() - this.lanBaoTienDo > 500) { this.lanBaoTienDo = Date.now(); this.bao(); }
  }

  /**
   * File tải tay xong (ok) hoặc hỏng / bị huỷ: đổi .part → <số cảnh>.<đuôi>; file cũ của cảnh (kể cả khác đuôi) chuyển
   * vào _bo; ghi nguồn; chuyển cửa sổ sang cảnh kế. trangUrl = trang đang mở lúc bấm Download (ghi công).
   */
  tayXongTai(ok, trangUrl, trangThaiTai) {
    const d = this.ds, t = this.tay, g = t.dangTai;
    t.dangTai = null;
    if (!g || !d) return { ok: false };
    const x = d.canh.find((y) => y.so === g.so);
    let byte = 0;
    try { byte = ok ? fs.statSync(g.tepTam).size : 0; } catch (_) { ok = false; }
    if (ok && byte < 1024) ok = false;
    if (!ok || !x) {
      try { fs.rmSync(g.tepTam, { force: true }); } catch (_) {}
      // 1.9.1: cảnh đã có file (kể cả file có sẵn, không có clip) giữ Đã có — file cũ chưa bị đụng.
      if (x) { x.trangThai = x.clip || g.ttCu === 'xong' ? 'xong' : 'loi'; x.loi = `Tải tay không xong (${trangThaiTai || 'file rỗng'}) — bấm Download lại`; }
      this.luu(d);
      this.log('warning', `🖐 Cảnh ${g.canh}: tải không xong (${trangThaiTai || 'file rỗng'})`);
      return { ok: false };
    }
    // Clip cũ của cảnh (mọi đuôi video cùng tên) → _bo, để CapCut chỉ thấy đúng một file của cảnh.
    const goc = g.tep.replace(DUOI_VIDEO, '');
    for (const tep of new Set([x.tepRa, ...['.mp4', '.mov', '.m4v', '.webm', '.mkv'].map((e) => goc + e)])) {
      if (tep && path.resolve(tep) !== path.resolve(g.tepTam)) this.chuyenBo(tep);
    }
    fs.renameSync(g.tepTam, g.tep);
    const nguon = TRANG_TAY[t.trang] ? t.trang : 'pexels';
    x.clip = { id: g.id || `tay-${Date.now()}`, nguon, tay: true, trang: /^https?:/.test(trangUrl || '') ? trangUrl : '', tacGia: '', anh: '', giay: 0, w: 0, h: 0, byte, tenGoc: g.tenGoc };
    Object.assign(x, { tepRa: g.tep, trangThai: 'xong', loi: '', coSan: false, ungVien: null, viTri: -1 });
    delete x.matFile;
    t.xong++;
    t.daLam.add(x.so);
    this.ghiNguon(d);
    this.log('success', `🖐 Cảnh ${x.canh}: ${TEN_NGUON[nguon]} · ${(byte / 1048576).toFixed(1)} MB → ${g.tep}`);
    if (!/\.mp4$/i.test(g.tep)) this.log('warning', `🖐 Cảnh ${x.canh} lưu đuôi ${path.extname(g.tep)} — CapCut Draft Studio có thể chỉ đọc .mp4, nên chọn bản MP4 nếu trang có`);
    // Cảnh kế: chỉ chuyển trang nếu cửa sổ vẫn đang chờ đúng cảnh vừa tải (bạn chưa tự chuyển cảnh khác).
    if (t.bat && t.so === x.so) {
      const ke = this.tayCanhKe(x.so);
      t.so = ke ? ke.so : null; t.k = 0;
      this.luu(d);
      if (!ke) {
        this.log('success', t.cheDo === 'loi' ? `🖐 Tải tay lại cảnh lỗi: hết cảnh Lỗi (hoặc đã bỏ qua) — phiên này lưu ${t.xong} clip`
          : t.cheDo === 'tatCa' ? `🖐 Tải tay toàn bộ: đã đi hết mọi cảnh (trừ cảnh bỏ qua / đã Bỏ) — phiên này lưu ${t.xong} clip`
            : `🖐 Tải tay: mọi cảnh trong danh sách đã có footage (hoặc đã bỏ qua)`);
      }
      this.tayMoCanh();
    } else this.luu(d);
    return { ok: true, tep: g.tep };
  }
}

module.exports = { QuanLyFootage, NGUON, TEN_NGUON, giuUngVien, CHE_DO_TAY, TRANG_CHE_DO, idTuTrang, idTuTai, xepDaDang, TRANG_TAY, urlTimTay, slugTim, doKhop, tachTu, cauTim, TU_HIEN_DAI, docHang, docFileFootage, chuanPexels, chuanPixabay, xepUngVien, chonTep, coChuTranh, tenFootage, chuoiSo, tenDanhSach, FOOTAGE_MAC_DINH };
