'use strict';
// ============================================================================
//  hang-doi.js — LOGIC THUẦN của hàng đợi: dự án, việc, tên file, câu lệnh.
//  Không đụng Electron, không đụng đĩa → node tests/run.js kiểm được hết.
//  Giao diện cũng nạp file này (window.HD) — một nguồn duy nhất cho cách tách
//  prompt, ước tiến độ, tìm nhân vật.
//
//  Một "việc" (job) = một prompt cần ra MỘT ảnh hoặc MỘT video:
//    { id, duAn, so, loai:'anh'|'video', prompt, tyLe, thamChieu:[đường dẫn],
//      nhanVat:[id], trangThai, buoc, thread, taiKhoan, files:[], loi,
//      thu, taoLuc, batDauLuc, xongLuc }
//  trangThai: 'cho' | 'chay' | 'xong' | 'loi'
//  `thread` còn giữ khi việc quay lại 'cho' (dừng giữa chừng, tắt app): lần
//  sau chỉ cần mở lại chat đó lấy kết quả, KHÔNG gửi lại prompt (đỡ tốn lượt).
// ============================================================================

const TY_LE = ['9:16', '16:9', '1:1', '4:3', '3:4'];

const MAU_MAC_DINH = {
  anh: 'Tạo 1 ảnh tỷ lệ {tyLe}: {prompt}\n{thamChieu}\nChỉ trả về ảnh, không hỏi lại, không giải thích.',
  video: 'Tạo 1 video tỷ lệ {tyLe}: {prompt}\n{thamChieu}\nChỉ trả về video, không hỏi lại, không giải thích.'
};

/** "Mặc định" → "Mac_dinh" — an toàn cho tên thư mục/tệp trên Windows lẫn Mac. */
function slugTen(ten) {
  const s = String(ten || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : 'Du_an';
}

/**
 * Tách khối chữ thành danh sách prompt.
 * cach 'dong'   : mỗi dòng một prompt (bỏ dòng trống)
 * cach 'doan'   : các đoạn cách nhau bằng dòng trống (prompt nhiều dòng)
 */
function tachPrompt(chu, cach) {
  const s = String(chu || '').replace(/\r\n?/g, '\n');
  const ds = cach === 'doan' ? s.split(/\n\s*\n/) : s.split('\n');
  return ds.map((x) => x.trim()).filter(Boolean);
}

/** Tìm nhân vật được nhắc tên trong prompt (không phân biệt hoa thường, đúng nguyên từ). */
function timNhanVat(prompt, dsNhanVat) {
  const p = ' ' + String(prompt || '').toLowerCase() + ' ';
  return (dsNhanVat || []).filter((nv) => {
    const ten = String(nv.ten || '').trim().toLowerCase();
    if (!ten) return false;
    const i = p.indexOf(ten);
    if (i < 0) return false;
    const truoc = p.charAt(i - 1), sau = p.charAt(i + ten.length);
    const laChu = (c) => /[\p{L}\p{N}_]/u.test(c);
    return !laChu(truoc) && !laChu(sau);
  });
}

/**
 * Câu lệnh gửi Muse cho một việc.
 * @param job      việc
 * @param nhanVat  [{ten, moTa, anh:[...]}] đã chọn cho việc này (theo thứ tự đính kèm)
 * @param mau      {anh, video} mẫu câu lệnh người dùng sửa được
 */
function taoTinNhan(job, nhanVat, mau) {
  const m = (mau && mau[job.loai]) || MAU_MAC_DINH[job.loai];
  const dong = [];
  let stt = 1;
  for (const nv of nhanVat || []) {
    const n = (nv.anh || []).length;
    if (!n) continue;
    const vt = n === 1 ? `ảnh ${stt}` : `ảnh ${stt}–${stt + n - 1}`;
    dong.push(`Nhân vật "${nv.ten}" là ${vt} đính kèm${nv.moTa ? ` (${nv.moTa})` : ''}: giữ nguyên khuôn mặt và đặc điểm.`);
    stt += n;
  }
  const soThamChieu = (job.thamChieu || []).length;
  if (soThamChieu) {
    const vt = soThamChieu === 1 ? `ảnh ${stt}` : `ảnh ${stt}–${stt + soThamChieu - 1}`;
    dong.push(job.loai === 'video'
      ? `Dùng ${vt} đính kèm làm khung hình đầu / tham chiếu cho video.`
      : `Dùng ${vt} đính kèm làm ảnh tham chiếu.`);
  }
  return m
    .replace(/\{tyLe\}/g, job.tyLe || '9:16')
    .replace(/\{prompt\}/g, String(job.prompt || '').trim())
    .replace(/\{thamChieu\}/g, dong.join('\n'))
    .replace(/\n{2,}/g, '\n')
    .trim();
}

const MAU_TEN_MAC_DINH = '{duAn}/{duAn}_{so}';
const MAU_TEN_ANH_MAC_DINH = '{stt}';   // 1.0.2: người dùng muốn ảnh tải về mặc định tên là số thứ tự prompt
const PROMPT_VIDEO_MAC_DINH = 'Làm cho ảnh chuyển động tự nhiên, máy quay chuyển động nhẹ, giữ nguyên bố cục, nhân vật và phong cách của ảnh.';

/** Một đoạn đường dẫn an toàn trên Windows lẫn Mac: bỏ ký tự cấm, bỏ '..', bỏ dấu chấm/cách cuối. */
function sachDoan(s) {
  return String(s).replace(/[<>:"\\|?*\x00-\x1f]/g, '_').replace(/^\.+$/, '_').replace(/[. ]+$/, '').trim();
}

/**
 * Tên file theo mẫu người dùng đặt (đường dẫn tương đối, có thể có thư mục con "/").
 *   {duAn}   tên dự án không dấu        {so}  số thứ tự trong hàng đợi (3 chữ số)
 *   {stt}    số thứ tự prompt trong mẻ  {prompt} 6 từ đầu của prompt, không dấu
 *   {ngay}   ngày tạo YYYY-MM-DD        {loai} anh | video
 *   {tenAnh} tên file ảnh nguồn (video tạo từ ảnh) — không có thì bằng {stt}
 * Thêm _2, _3 nếu Muse trả nhiều file cho một việc.
 */
function tenFile(duAn, job, mime, thuTu, mau) {
  const so3 = (n) => String(n || 0).padStart(3, '0');
  const d = new Date(job.taoLuc || Date.now());
  const ngay = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const giaTri = {
    duAn: slugTen(duAn && duAn.ten), so: so3(job.so), stt: so3(job.stt || job.so), ngay, loai: job.loai || 'anh',
    prompt: slugTen(String(job.prompt || '').split(/\s+/).slice(0, 6).join(' ')).slice(0, 40),
    // Tên ảnh nguồn (ảnh đính kèm cuối — ảnh của chính việc này khi tạo video từ ảnh), bỏ đuôi.
    tenAnh: (String((job.thamChieu || []).slice(-1)[0] || '').split(/[\\/]/).pop().replace(/\.[^.]+$/, '')) || so3(job.stt || job.so)
  };
  const m = String(mau || '').trim() || MAU_TEN_MAC_DINH;
  const doan = m.replace(/\{(\w+)\}/g, (x, k) => (k in giaTri ? giaTri[k] : x))
    .split(/[\\/]+/).map(sachDoan).filter(Boolean);
  if (!doan.length) doan.push(`${giaTri.duAn}_${giaTri.so}`);
  const duoi = /audio\/(mpeg|mp3)/.test(mime) ? 'mp3' : /wav/.test(mime) ? 'wav' : /audio\/(mp4|x-m4a|aac)/.test(mime) ? 'm4a'
    : /mp4/.test(mime) ? 'mp4' : /webm/.test(mime) ? 'webm' : /quicktime/.test(mime) ? 'mov' : /png/.test(mime) ? 'png'
    : /jpe?g/.test(mime) ? 'jpg' : /webp/.test(mime) ? 'webp' : (/video/.test(mime) ? 'mp4' : /audio/.test(mime) ? 'mp3' : 'png');
  doan[doan.length - 1] += `${thuTu > 0 ? '_' + (thuTu + 1) : ''}.${duoi}`;
  return doan.join('/');
}

/** Đuôi file kết quả theo loại việc (1.4.2: quét thư mục tìm số đã có). */
const DUOI_LOAI = { anh: ['png', 'jpg', 'jpeg', 'webp', 'gif'], video: ['mp4', 'webm', 'mov'], nhac: ['mp3', 'wav', 'm4a'] };

/**
 * 1.4.2 — Biểu thức khớp tên file (đường dẫn tương đối trong thư mục lưu, ngăn cách "/") mà việc `job` được lưu theo
 * mẫu `mau`. {ngay} khớp mọi ngày; chấp nhận đuôi " (2)" (trùng tên) và "_2" (nhiều file một việc), mọi đuôi file
 * cùng loại (Muse png/webp, Flow jpg…).
 */
function mauKhopFile(duAn, job, loai, mau) {
  const MOC = 'QQNGAYQQ';
  const mime = { video: 'video/mp4', nhac: 'audio/mpeg' }[loai] || 'image/png';
  const rel = tenFile(duAn, job, mime, 0, String(mau || '').trim().replace(/\{ngay\}/g, MOC));
  const goc = rel.replace(/\.[^./]+$/, '');
  const thoat = goc.split(MOC).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\d{4}-\\d{2}-\\d{2}');
  return new RegExp(`^${thoat}( \\(\\d+\\))?(_\\d+)?\\.(${(DUOI_LOAI[loai] || DUOI_LOAI.anh).join('|')})$`, 'i');
}

/**
 * 1.4.3 — Số thứ tự đọc từ tên file (không đuôi) trong thư mục người dùng chọn để quét, không cần khớp mẫu tên:
 * "253" / "0253" / "253 (2)" / "253_2" → 253; "anh_253", "Tap_1_253", "canh 10" → số CUỐI (253, 253, 10). Không có số → 0.
 */
function soTuTen(ten) {
  const b = String(ten || '').trim().replace(/ \(\d+\)$/, '');
  const m = /^0*(\d+)(?:_\d+)?$/.exec(b);
  if (m) return parseInt(m[1], 10) || 0;
  const ds = b.match(/\d+/g);
  return ds ? parseInt(ds[ds.length - 1], 10) || 0 : 0;
}

/**
 * 1.4.10 — Thư mục ảnh đặt tên theo SỐ PROMPT ảnh ("001.jpg", "016.jpg", "061.jpg"… — có số bị thiếu vì ảnh tạo không theo
 * thứ tự): số của từng ảnh lấy từ tên file (soTuTen). Mọi ảnh đều có số và không trùng số → [số…] cùng thứ tự `ds`;
 * không thì null (ghép theo vị trí trong thư mục như trước).
 */
function soTheoTenAnh(ds) {
  const so = (ds || []).map((p) => soTuTen(String(p).split(/[\\/]/).pop().replace(/\.[^.]+$/, '')));
  return so.length && so.every((n) => n > 0) && new Set(so).size === so.length ? so : null;
}

/**
 * 1.4.10 — Ghép "Tạo video từ thư mục ảnh": ảnh ↔ số việc ↔ prompt.
 *  • Tên ảnh có số (soTheoTenAnh): ảnh "016.jpg" → việc số 16, prompt số 16 (dòng 16 của file prompt riêng), khung đầu = ảnh đó.
 *  • Không: ảnh thứ i (xếp theo tên) → số i, prompt i (như trước 1.4.10).
 * @param anh       đường dẫn ảnh (thư mục đã xếp theo tên)
 * @param promptCua (soN) → prompt của số N (không rỗng)
 * @returns { theoTen, so:[số của từng ảnh], prompts:[prompt số 1…max], theoDong:[[ảnh] của số 1…max] } — gửi `them` kèm
 *          chonSo = so (số không có ảnh chỉ là chỗ trống, không thành việc).
 */
function ghepThuMucAnh(anh, promptCua) {
  const ds = anh || [];
  const theoTen = soTheoTenAnh(ds);
  const so = theoTen || ds.map((_, i) => i + 1);
  const max = so.length ? Math.max(...so) : 0;
  const prompts = Array.from({ length: max }, (_, i) => promptCua(i + 1));
  const theoDong = Array.from({ length: max }, () => []);
  so.forEach((n, i) => { theoDong[n - 1] = [ds[i]]; });
  return { theoTen: !!theoTen, so, prompts, theoDong };
}

/** Kiểu tệp theo đuôi (file Flow tải về đĩa). */
function mimeTuDuoi(p) {
  const d = String(p || '').split('.').pop().toLowerCase();
  return { mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
    webp: 'image/webp', gif: 'image/gif', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4' }[d] || 'application/octet-stream';
}

/** 1.5.3: " (1920×1080)" cho dòng nhật ký khi Muse cho biết cỡ ảnh/video đã tải. */
function chuCoAnh(f) {
  return f && f.w > 0 && f.h > 0 ? ` (${f.w}×${f.h})` : '';
}
/** 1.5.3: ảnh Muse nhỏ bất thường (cạnh dài < 1000 px) — dấu hiệu chỉ lấy được bản xem trước thu nhỏ. */
function laAnhNho(f) {
  return !!(f && f.loai === 'anh' && f.w > 0 && f.h > 0 && Math.max(f.w, f.h) < 1000);
}

/**
 * Chọn prompt từ số `tu` đến số `den` (đếm từ 1, gồm cả hai đầu; bỏ trống = tới cùng).
 * Trả [{prompt, stt}] — stt giữ đúng số thứ tự gốc để đặt tên file / ghép ảnh theo dòng.
 */
function chonKhoang(prompts, tu, den) {
  const n = prompts.length;
  let a = parseInt(tu, 10), b = parseInt(den, 10);
  a = Number.isFinite(a) && a > 0 ? a : 1;
  b = Number.isFinite(b) && b > 0 ? Math.min(b, n) : n;
  const ra = [];
  for (let i = a; i <= b; i++) ra.push({ prompt: prompts[i - 1], stt: i });
  return ra;
}

/**
 * 1.3.0 — đọc ô "Chạy prompt số": "98, 303, 305-350" → [98, 303, 305, 306, …, 350] (tăng dần, không trùng).
 * Chịu dấu phẩy / chấm phẩy / khoảng trắng, gạch nối "-" "–" "—", "350-" (tới cuối), "-20" (từ đầu).
 * @param n  số prompt đang có (giới hạn khoảng mở và loại số vượt quá)
 * @returns {{so:number[], loi:string[], ngoai:number[]}}  loi = đoạn không đọc được, ngoai = số > n
 */
function docSoChay(chuoi, n) {
  const kq = new Set(), loi = [], ngoai = new Set();
  const doan = String(chuoi || '').replace(/\s*([-–—])\s*/g, '$1').split(/[,;\s]+/).filter(Boolean);
  for (const d of doan) {
    const m = d.match(/^(\d*)[-–—](\d*)$/);
    let a, b;
    if (/^\d+$/.test(d)) a = b = parseInt(d, 10);
    else if (m && (m[1] || m[2])) { a = m[1] ? parseInt(m[1], 10) : 1; b = m[2] ? parseInt(m[2], 10) : n; }
    else { loi.push(d); continue; }
    if (a > b) [a, b] = [b, a];
    if (a < 1) { loi.push(d); continue; }
    for (let i = a; i <= b; i++) { if (i > n) { ngoai.add(i); if (i > n + 100000) break; continue; } kq.add(i); }
  }
  return { so: [...kq].sort((x, y) => x - y), loi, ngoai: [...ngoai].sort((x, y) => x - y) };
}

/** Chọn prompt theo ô "Chạy prompt số" (trống = mọi prompt). Trả [{prompt, stt}] như chonKhoang. */
function chonTheoSo(prompts, chuoi) {
  if (!String(chuoi || '').trim()) return prompts.map((prompt, i) => ({ prompt, stt: i + 1 }));
  return docSoChay(chuoi, prompts.length).so.map((i) => ({ prompt: prompts[i - 1], stt: i }));
}

/** Rút gọn danh sách số để hiện lại: [98,303,305,306,307] → "98, 303, 305–307". */
function gonSo(ds) {
  const ra = [];
  for (let i = 0; i < ds.length; i++) {
    let k = i;
    while (k + 1 < ds.length && ds[k + 1] === ds[k] + 1) k++;
    ra.push(k > i ? `${ds[i]}–${ds[k]}` : String(ds[i]));
    i = k;
  }
  return ra.join(', ');
}

/**
 * Việc kế tiếp nên chạy: cũ nhất trước.
 * uuTien(job) → true: lấy ngay (việc có chat dở của chính tài khoản này).
 * boQua(job)  → true: luồng này không được nhận (chat dở của tài khoản khác đang chạy).
 */
function viecKeTiep(jobs, uuTien, boQua) {
  const truoc = (a, b) => !b || a.taoLuc < b.taoLuc || (a.taoLuc === b.taoLuc && a.id < b.id);
  let tot = null, video = null, bam = null;
  for (const j of jobs) {
    if (j.trangThai !== 'cho') continue;
    if (boQua && boQua(j)) continue;
    if (uuTien && uuTien(j)) return j;
    // 1.3.0: người dùng bấm Chạy ở đúng việc này → lên đầu hàng (bấm trước chạy trước).
    if (j.uuTienLuc && (!bam || j.uuTienLuc < bam.uuTienLuc)) bam = j;
    // Video nối từ ảnh vừa xong được chạy NGAY (song song với các ảnh còn lại), không xếp sau cả mẻ ảnh.
    if (j.tuAnh && truoc(j, video)) video = j;
    if (truoc(j, tot)) tot = j;
  }
  return bam || video || tot;
}

/** Thời gian dự kiến (giây) = trung bình 10 việc xong gần nhất cùng loại, mặc định ảnh 35s, video 80s. */
function thoiGianDuKien(jobs, loai) {
  const xong = jobs.filter((j) => j.loai === loai && j.trangThai === 'xong' && j.batDauLuc && j.xongLuc)
    .sort((a, b) => b.xongLuc - a.xongLuc).slice(0, 10);
  if (!xong.length) return loai === 'nhac' ? 150 : loai === 'video' ? 80 : 35;   // Flow Music ~40–150 giây một lần gửi + tải về
  const tb = xong.reduce((s, j) => s + (j.xongLuc - j.batDauLuc), 0) / xong.length / 1000;
  return Math.max(10, Math.round(tb));
}

/**
 * 1.4.0 — Dự đoán dự án còn chạy bao lâu (ms), từ các việc CỦA DỰ ÁN (`cua`).
 *   Việc còn lại = việc chờ + việc đang chạy (phần còn thiếu) + video sẽ nối từ ảnh chưa xong; mỗi việc "nặng"
 *   bằng thời gian trung bình của loại đó (thoiGianDuKien, 10 việc xong gần nhất).
 *   Lượt này đã chạy ≥ 1 phút và đã xong việc → theo TỐC ĐỘ THẬT của lượt này (đã chạy / khối việc đã xong);
 *   chưa có thì chia cho số việc chạy cùng lúc (đang chạy, hoặc ước lượng `songSong`).
 * @param o.batDauLuot  mốc bắt đầu lượt chạy hiện tại (0 = chưa chạy)   o.daChayMs  lượt này đã chạy bao lâu
 * @returns {conLai, soCon}
 */
function duDoanConLai(cua, bayGio, o = {}) {
  const tb = {};
  for (const l of ['anh', 'video', 'nhac']) tb[l] = thoiGianDuKien(cua, l) * 1000;
  const nang = (j) => tb[j.loai] || tb.anh;
  let con = 0, soCon = 0, dangChay = 0;
  for (const j of cua) {
    if (j.trangThai === 'cho') con += nang(j);
    else if (j.trangThai === 'chay') { con += Math.max(nang(j) * 0.15, nang(j) - (bayGio - (j.batDauLuc || bayGio))); dangChay++; }
    else continue;
    soCon++;
    if (j.loai === 'anh' && j.chuoi && !j.daNoiVideo) { con += tb.video; soCon++; }
  }
  if (!soCon) return { conLai: 0, soCon: 0 };
  const daLam = o.batDauLuot ? cua.filter((j) => j.trangThai === 'xong' && (j.xongLuc || 0) >= o.batDauLuot).reduce((s, j) => s + nang(j), 0) : 0;
  const conLai = daLam > 0 && (o.daChayMs || 0) >= 60000 ? con * (o.daChayMs / daLam) : con / Math.max(1, dangChay, o.songSong || 1);
  return { conLai: Math.round(conLai), soCon };
}

/** Tiến độ ước lượng 0–99 khi đang chạy (100 chỉ khi xong thật). */
function tienDoUoc(job, bayGio, duKienGiay) {
  if (job.trangThai === 'xong') return 100;
  if (job.trangThai !== 'chay' || !job.batDauLuc) return 0;
  const t = (bayGio - job.batDauLuc) / 1000;
  // Tới 90% theo dự kiến, sau đó bò chậm dần tới 99%, không bao giờ giả "xong".
  const p = t <= duKienGiay ? (t / duKienGiay) * 90 : 90 + 9 * (1 - Math.exp(-(t - duKienGiay) / duKienGiay));
  return Math.max(1, Math.min(99, Math.round(p)));
}

/** Đã đủ chưa để coi là xong: ảnh cần ≥1 ảnh, video cần ≥1 video. */
/**
 * 1.8.3 — Muse báo ĐANG LÀM (chưa xong) bằng chữ: "…and generating the video now", "Queued video scaling…", "đang tạo…".
 * Muse giờ trả lời chữ trước rồi chạy việc nền (khung "Today" bên phải), video tới sau vài phút → chữ kiểu này KHÔNG phải
 * "Muse hỏi lại / trả chữ" (trước bị tính lỗi sau 120 giây rồi gửi lại tài khoản khác = video trùng, tốn lượt).
 * Câu báo hỏng ("no video was generated", "couldn't", "sorry"…) thì không tính là đang làm.
 */
const RE_DANG_LAM = /\b(generat(e|ing)|creat(e|ing)|render(ing)?|animat(e|ing)|process(ing)?|queu(e|ed|ing)|scal(e|ing)|working on|in progress|apply(ing)?|will (send|deliver|share)|one moment|hang tight|be right back|coming (right )?up)\b|đang (tạo|làm|xử lý|dựng|render|chuẩn bị)|sẽ gửi|chờ (một )?chút|chút nữa/i;
const RE_HONG = /no (video|image)s? (was|were|has been|could be) (generated|created)|\b(couldn'?t|can'?t|cannot|unable|failed|failure|error|sorry|unfortunately|not able)\b|re-?send|không (thể|tạo được|làm được)|xin lỗi|lỗi|thất bại/i;
function laDangLam(chu) {
  const s = String(chu || '');
  return !!s && RE_DANG_LAM.test(s) && !RE_HONG.test(s);
}

function daXong(loai, kq) {
  return loai === 'video' ? kq.soVideo > 0 : kq.soAnh > 0;
}

/**
 * Muse trả CHỮ mà không có ảnh/video, không còn gõ, không còn khung nào đang
 * nạp, và đã đợi đủ lâu → coi như Muse hỏi lại / từ chối.
 */
function laTraLoiChu(kq, giayTuKhiCoChu, choToiDa) {
  return !!kq.chu && !kq.dangGo && !kq.soKhungAnh && !kq.soKhungVideo && giayTuKhiCoChu >= choToiDa;
}

/**
 * Tài khoản nên chạy việc này. Mỗi dự án có danh sách tài khoản theo thứ tự ưu tiên: đầu = tài khoản
 * CHÍNH, sau = DỰ PHÒNG (chỉ dùng khi tài khoản trước lỗi).
 *  1. Chat dở (đã gửi) của một tài khoản còn dùng được → lấy tiếp ở đúng tài khoản đó.
 *  2. Tài khoản đầu tiên việc này CHƯA lỗi (j.tkLoi) và không đang tạm nghỉ.
 *  3. Đã lỗi ở mọi tài khoản nhưng còn lượt thử → tài khoản đầu tiên không tạm nghỉ.
 * @param dsTk  [id…] đã lọc tài khoản dùng được, theo thứ tự ưu tiên
 * @param nghi  (id) → true nếu tài khoản đang tạm nghỉ (lỗi liên tiếp / Muse mất kết nối)
 * @returns id hoặc null (không còn tài khoản nào chạy được)
 */
function taiKhoanChoViec(j, dsTk, nghi) {
  return taiKhoanChoViecDs(j, dsTk, nghi, 1)[0] || null;
}

/**
 * 1.2.0 — dự án chạy nhiều tài khoản CÙNG LÚC: các tài khoản việc này được phép chạy ngay bây giờ.
 * Nhóm chạy cùng lúc = `soSong` tài khoản dùng được (không nghỉ) đầu danh sách; tài khoản trong nhóm
 * nghỉ / hỏng thì tài khoản dự phòng kế tiếp tự vào nhóm. Việc đi tới tài khoản nào trong nhóm còn
 * rảnh trước (chưa lỗi việc này).
 *  1. Chat dở của một tài khoản còn dùng được → chỉ tài khoản đó.
 *  2. Các tài khoản trong nhóm chưa lỗi việc này.
 *  3. Cả nhóm đã lỗi việc này → tài khoản dự phòng đầu tiên chưa lỗi.
 *  4. Lỗi ở mọi tài khoản → [tài khoản đầu tiên dùng được] (điều phối tính là hết một vòng).
 * soSong = 1 cho đúng kết quả của taiKhoanChoViec cũ (chính → dự phòng theo thứ tự).
 * @returns [id…] (rỗng = không còn tài khoản nào chạy được)
 */
function taiKhoanChoViecDs(j, dsTk, nghi, soSong = 1) {
  const duoc = dsTk.filter((id) => !(nghi && nghi(id)));
  if (j.thread && j.taiKhoan && duoc.includes(j.taiKhoan)) return [j.taiKhoan];
  const loi = j.tkLoi || [];
  const nhom = duoc.slice(0, Math.max(1, parseInt(soSong, 10) || 1)).filter((id) => !loi.includes(id));
  if (nhom.length) return nhom;
  const chuaLoi = duoc.find((id) => !loi.includes(id));
  if (chuaLoi) return [chuaLoi];
  return duoc.length ? [duoc[0]] : [];
}

/**
 * Muse trả chữ báo TÀI KHOẢN bị chặn tạo loại này (nhật ký 16/10/2026: "Block vẫn còn (lỗi 403, tạo video
 * không khả dụng tại khu vực này)…", "Video vẫn bị chặn khu vực (lỗi 403)…"). Lỗi của tài khoản chứ không
 * phải của prompt: nhận ra NGAY (khỏi chờ choChuGiay) và cho tài khoản nghỉ loại việc đó.
 */
function laChanKhuVuc(chu) {
  const t = String(chu || '').toLowerCase();
  if (!t) return false;
  if (/(lỗi|error|code|mã)\s*:?\s*403\b|\b403\s*(forbidden|error)/.test(t)) return true;
  return /(khu vực|vùng|quốc gia|region|country|your area|location)/.test(t) &&
    /(bị chặn|chặn|không khả dụng|không hỗ trợ|chưa hỗ trợ|blocked|not available|unavailable|not supported|restricted)/.test(t);
}

/**
 * 1.4.12 — Muse báo HẾT LƯỢT tạo (người dùng 11/2026: "video báo chưa tạo được vì đã hết lượt tạo video trong 24 giờ
 * qua"). Không phải lỗi của việc / của ảnh: tài khoản thôi nhận loại việc đó một ngày, việc sang tài khoản kế tiếp NGAY.
 * Chữ thật của Muse chưa đo được → khớp rộng cả tiếng Việt lẫn tiếng Anh: (hết / đạt / vượt … lượt / giới hạn / hạn mức)
 * hoặc (limit / quota reached …), kèm ngữ cảnh tạo / video / ảnh / 24 giờ / hôm nay.
 */
function laHetLuot(chu) {
  const t = String(chu || '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (!t || t.length > 600) return false;
  const het = /(hết|dùng hết|sử dụng hết|đạt|đạt tới|đạt đến|chạm|vượt|vượt quá|quá)\s+(?:\S+\s+){0,2}?(lượt|giới hạn|hạn mức|số lượt|hạn ngạch)/.test(t) ||
    /(lượt|giới hạn|hạn mức)\s+(?:\S+\s+){0,4}?(đã hết|hết rồi|đã đạt|đã dùng hết)/.test(t) ||
    /\b(reached|hit|exceeded|used up|run out of|ran out of|out of)\b\s+(?:\S+\s+){0,4}?(limit|quota|generations?|credits?)\b/.test(t) ||
    /\b(limit|quota)\s+(?:has been\s+|was\s+)?(reached|exceeded|hit)\b/.test(t) || /\b(daily|24[- ]?hour)\s+(?:\S+\s+){0,2}?limit\b/.test(t);
  return het && /(video|ảnh|hình|image|photo|tạo|generat|create|24|ngày|hôm nay|daily|today|hour|giờ)/.test(t);
}

/**
 * 1.2.1 — Muse TỪ CHỐI tạo từ ảnh / prompt này ("Mình không thể tạo video từ ảnh này."): lỗi của chính
 * việc đó (tài khoản Muse khác cũng từ chối) → chuyển riêng việc này sang Flow. Câu ngắn, có chữ "không
 * thể / can't…" + động từ tạo + video/ảnh. Chặn khu vực / 403 là lỗi tài khoản → laChanKhuVuc, không phải đây.
 */
function laTuChoi(chu) {
  const t = String(chu || '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (!t || t.length > 400 || laChanKhuVuc(t) || laHetLuot(t)) return false;   // 1.4.12: hết lượt ≠ từ chối ảnh
  return (/(không thể|chưa thể|can['’]?t|cannot|can not|unable to|not able to)\s+(?:\S+\s+){0,4}?(tạo|làm|dựng|create|generate|make|produce|animate|turn)/.test(t) ||
      /không (tạo|làm|dựng) (được|nổi)/.test(t)) &&
    /(video|ảnh|hình|image|photo|picture|clip)/.test(t);
}

/** Thứ tự tự nhiên: anh2 < anh10. */
function soSanhTuNhien(a, b) {
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

/**
 * Tải về hàng loạt các việc đã chọn: việc nào lấy từ file trên máy, việc nào phải lấy lại từ chat Muse.
 * Chỉ việc đã Xong. File trên máy còn → chép; mất mà việc Muse còn đường dẫn chat + tài khoản → lấy lại
 * từ chat cũ (mở chat, KHÔNG gửi lại prompt); còn lại → không lấy được.
 * @returns {{coFile:[{j,i,nguon}], tuChat:[j], khongDuoc:[j], chuaXong:number}}  (theo thứ tự số việc)
 */
function keHoachTai(viec, tonTai) {
  const kq = { coFile: [], tuChat: [], khongDuoc: [], chuaXong: 0 };
  for (const j of [...viec].sort((a, b) => a.so - b.so || a.id - b.id)) {
    if (j.trangThai !== 'xong') { kq.chuaXong++; continue; }
    const files = j.files || [];
    const con = files.map((f, i) => ({ j, i, nguon: f })).filter((x) => x.nguon && tonTai(x.nguon));
    if (files.length && con.length === files.length) kq.coFile.push(...con);
    else if ((j.nen || 'muse') === 'muse' && j.thread && j.taiKhoan && !/\/thread\/new\b/.test(j.thread)) kq.tuChat.push(j);
    else if (con.length) kq.coFile.push(...con);
    else kq.khongDuoc.push(j);
  }
  return kq;
}

/**
 * 1.4.14 — chọn việc trong hàng đợi theo SỐ ("1,3,4,8,6,10-50"; người dùng muốn tick theo số thay vì từng dòng).
 * @param ds     việc đang hiện (theo bộ lọc / tab / ô tìm)
 * @returns {{ids:number[], so:number[], thieu:number[], loi:string[]}}  thieu = số gõ mà không có việc nào đang hiện
 */
function chonViecTheoSo(ds, chuoi) {
  const max = ds.reduce((m, j) => Math.max(m, j.so || 0), 0);
  const doc = docSoChay(chuoi, max);
  const can = new Set(doc.so), co = new Set();
  const ids = [];
  for (const j of ds) if (can.has(j.so)) { ids.push(j.id); co.add(j.so); }
  const thieu = doc.so.filter((n) => !co.has(n)).concat(doc.ngoai.length > 50 ? [] : doc.ngoai);
  return { ids, so: [...co].sort((a, b) => a - b), thieu, loi: doc.loi };
}

/**
 * 1.4.14 — gửi hàng đợi cho giao diện THEO PHẦN ĐỔI. Trước: mỗi lần báo gửi CẢ hàng đợi (8.000 việc ≈ 7 MB) → giao
 * diện chép lại + dựng lại hết, đo 16% một nhân chỉ để đứng xem. Giờ: tiến trình chính nhớ bản JSON từng việc đã gửi,
 * lần sau chỉ gửi việc khác đi; `thuTu` (danh sách id) chỉ gửi khi thêm / xoá / đổi chỗ. Mỗi gói có số `ban`; giao diện
 * thấy gói không nối tiếp bản đang có (`tu` ≠ ban của nó) thì xin lại bản đủ.
 */
function taoGoiViec() {
  let ban = 0, daGui = new Map(), khoaThuTu = '';
  return {
    lay(viec, du) {
      const moi = new Map(), doi = [];
      for (const j of viec) {
        const s = JSON.stringify(j);
        moi.set(j.id, s);
        if (du || daGui.get(j.id) !== s) doi.push(j);
      }
      const ids = viec.map((j) => j.id), k = ids.join(',');
      const g = { ban: ++ban, tu: du ? 0 : ban - 1, du: !!du, doi, thuTu: du || k !== khoaThuTu ? ids : null };
      daGui = moi; khoaThuTu = k;
      return g;
    }
  };
}
/** Giao diện ghép gói vào bản đang có {ban, map, ds}. Gói không nối tiếp → null (xin lại bản đủ). */
function ghepGoiViec(kho, g) {
  if (!g) return null;
  if (!g.du && (!kho || kho.ban !== g.tu)) return null;
  const map = g.du ? new Map() : kho.map;
  for (const j of g.doi) map.set(j.id, j);
  let ds;
  if (g.thuTu) {
    ds = g.thuTu.map((id) => map.get(id)).filter(Boolean);
    if (!g.du && map.size !== ds.length) { const giu = new Set(g.thuTu); for (const id of [...map.keys()]) if (!giu.has(id)) map.delete(id); }
  } else ds = g.doi.length ? kho.ds.map((j) => map.get(j.id)) : kho.ds;
  return { ban: g.ban, map, ds };
}

const HD = {
  TY_LE, MAU_MAC_DINH, MAU_TEN_MAC_DINH, MAU_TEN_ANH_MAC_DINH, PROMPT_VIDEO_MAC_DINH, slugTen, tachPrompt, timNhanVat, taoTinNhan, tenFile, mimeTuDuoi, chuCoAnh, laAnhNho, chonKhoang, DUOI_LOAI, mauKhopFile, soTuTen, soTheoTenAnh, ghepThuMucAnh,
  docSoChay, chonTheoSo, gonSo, chonViecTheoSo, taoGoiViec, ghepGoiViec,
  viecKeTiep, taiKhoanChoViec, taiKhoanChoViecDs, thoiGianDuKien, duDoanConLai, tienDoUoc, daXong, laDangLam, laTraLoiChu, laChanKhuVuc, laTuChoi, laHetLuot, soSanhTuNhien, keHoachTai
};
// Dùng chung cho tiến trình chính (require) và giao diện (<script> → window.HD).
if (typeof module !== 'undefined' && module.exports) module.exports = HD;
else window.HD = HD;
