'use strict';
// ============================================================================
//  dieu-phoi.js — BỘ ĐIỀU PHỐI: giữ dự án, hàng đợi, nhân vật, cài đặt; chia
//  việc cho các luồng của mọi tài khoản đang bật; lưu file kết quả.
//
//  Hai nền tảng chung MỘT hàng đợi: việc có `nen` = 'muse' | 'flow', tài khoản
//  cũng có `nen`. Luồng Muse nhận từng việc (luong.chay); luồng Flow nhận cả MẺ
//  việc cùng dự án / loại / tỷ lệ (luong.chayMe) vì engine Flow chạy theo mẻ.
//  Cơ chế tài khoản chính → dự phòng, tạm nghỉ, thử lại… dùng chung cho cả hai.
//
//  1.3.0 — MỖI DỰ ÁN CHẠY RIÊNG: dự án có nút Chạy / Dừng riêng (duAnChay), cài đặt
//  riêng (d.caiDat), luồng riêng (luồng Muse / tab Flow gắn với một dự án — dự án sau
//  không phải xếp sau cả hàng việc của dự án trước), dự án Flow riêng trên mỗi tài khoản
//  (d.flowUrl[tk]). Từng việc cũng dừng / chạy riêng được (trạng thái 'dung', chayRieng).
//  Luồng Flow Music (nhạc, 1.5.0) dùng chung cho mọi dự án (chia lượt đều), luongNhacMoiTK luồng mỗi tài khoản.
//
//  1.3.6 — HẸN GIỜ CHẠY riêng cho từng chức năng (ảnh / video / nhạc, src/main/hen-gio.js): đến giờ thì
//  chạy mọi việc đang chờ của loại đó (henDangChay), có giờ dừng thì tới giờ dừng — độc lập với nút Chạy dự án.
//  1.4.14: nhiều hẹn mỗi chức năng, mỗi hẹn chọn nhiều dự án (henGio là danh sách, henDangChay theo id hẹn).
//
//  Không require('electron') — main.js đưa vào các hàm cần (tạo luồng, đọc/ghi
//  file) nên tests/e2e-main.js dựng được với trang Muse giả.
// ============================================================================

const path = require('path');
const os = require('os');
const hd = require('./hang-doi');
const { chuanHoaFlow, khoaMe } = require('../flow/cai-dat-flow');
const { laUrlDuAnFlow } = require('../flow/tab-flow');
const HG = require('./hen-gio');
const { danhGiaDanhDau, chuanLanBatThuong } = require('../flow/main/an-toan');
const TD = require('./theo-doi-thu-muc');

const NGHI_MS = 15 * 60 * 1000;   // tài khoản lỗi liên tiếp / mất kết nối → tạm nghỉ chừng này
const LOI_LIEN_TIEP_NGHI = 2;
// 1.4.9: canh treo — lần giao Muse quá (thời gian chờ kết quả + chừng này giây) thì bỏ, đổi tài khoản. Luồng Muse tự có
// hạn từng bước (mở trang 45 s, sẵn sàng 30 s, mất kết nối 60 s, gửi 180 s, lấy file 2 × 240 s) — đây là lưới cuối.
const HAN_THEM_GIAY = Number(process.env.MUSE_HAN_THEM_GIAY) || 600;
const HAN_THEM_NHAC_GIAY = 900;
// 1.4.12: kiểm việc dở — mỗi chat cũ chờ tối đa chừng này giây xem đã có kết quả chưa; Muse còn đang tạo thì hẹn kiểm lại.
const KIEM_GIAY = Number(process.env.MUSE_KIEM_GIAY) || 40;
const KIEM_LAI_MS = Number(process.env.MUSE_KIEM_LAI_MS) || 2 * 60000;
const KIEM_TOI_DA = 6;   // Muse "vẫn đang tạo" quá chừng này lần kiểm (≈ 12 phút) → thôi giữ, chạy như thường
const CHAN_VIDEO_MS = 24 * 60 * 60 * 1000;  // 1.2.9: Muse chặn video theo khu vực → tài khoản thôi nhận video 24 giờ (nhớ qua lần chạy / mở app)
const NGHI_CHAN_LOAI_MS = 60 * 60 * 1000;  // Muse chặn tài khoản tạo loại việc khác video → thôi giao loại đó cho nó chừng này
const TEN_NEN = { muse: 'Muse', flow: 'Flow', fmusic: 'Flow Music' };
// Flow Music báo hết credit / chạm giới hạn → tài khoản nghỉ lâu, việc tạo lại ở tài khoản dự phòng.
const NGHI_HET_LUOT_MS = 6 * 60 * 60 * 1000;
// 1.5.0: việc nhạc của bản cũ (Suno) chuyển sang Flow Music.
/** 1.5.1: tài khoản thôi nhận video vì Muse báo HẾT LƯỢT (không phải chặn khu vực). Dữ liệu bản cũ: đoán theo lý do đã lưu. */
const laHetLuotVideo = (a) => !!(a && (a.chanVideoHetLuot || /hết lượt|limit|quota|giới hạn/i.test(a.lyDoChanVideo || '')));
const chuanNen = (n) => (n === 'flow' || n === 'fmusic' ? n : n === 'suno' ? 'fmusic' : 'muse');
const TEN_LOAI = { anh: 'ảnh', video: 'video', nhac: 'nhạc' };
const KHOA_THU_MUC = { anh: 'thuMucAnh', video: 'thuMucVideo', nhac: 'thuMucNhac' };
/** 1.3.8: lỗi của tài khoản để ghi lên thẻ / nhật ký — giữ nguyên chữ trang báo (một dòng, tối đa 200 ký tự). */
const rutLoi = (s) => { const t = String(s || 'lỗi không rõ').replace(/\s+/g, ' ').trim(); return t.length > 200 ? `${t.slice(0, 199)}…` : t; };
const SONG_TOI_DA = 50;
/** {muse, flow, fmusic}: số tài khoản chạy cùng lúc mỗi nền tảng, 1–50 (1.3.0: chọn đích danh từng tài khoản "Chạy"). */
/** 1.3.7: tài khoản dự án KHÔNG dùng cho từng loại việc: {anh: [id…], video: [id…]} (thiếu = dùng cho mọi loại). */
const chuanBoLoai = (b) => Object.fromEntries(['anh', 'video'].map((l) => [l, [...new Set(((b && b[l]) || []).map(String).filter(Boolean))]]));
const chuanSong = (c) => Object.fromEntries(['muse', 'flow', 'fmusic'].map((n) =>
  [n, Math.max(1, Math.min(SONG_TOI_DA, parseInt(c && (c[n] !== undefined ? c[n] : n === 'fmusic' ? c.suno : undefined), 10) || 1))]));

const CAI_DAT_MAC_DINH = {
  thuMucAnh: '',          // trống = Tài liệu/AI Automation Studio (thư mục chung của Muse và Flow)
  thuMucVideo: '',
  taiAnh: true,           // tắt: file chỉ giữ trong bộ nhớ tạm của app (vẫn xem được, vẫn làm video được)
  taiVideo: true,
  taiNhac: true,          // 1.5.3: như ảnh / video — bật Google Drive thì tự tắt (nhạc chỉ lên Drive <dự án>/BGM, không lưu 2 nơi)
  tenAnh: hd.MAU_TEN_ANH_MAC_DINH,
  tenVideo: hd.MAU_TEN_MAC_DINH,
  videoCanhAnh: true,     // video nối từ ảnh: lưu cạnh ảnh nguồn, cùng tên (325.jpg → 325.mp4)
  thuMucVideoAnh: '',     // 1.0.4: tắt "cạnh ảnh" + chọn thư mục này → video nối từ ảnh lưu ở đây, vẫn cùng tên ảnh
  thuMucNhac: '',         // 1.1.0: mục Tạo nhạc (1.5.0: Flow Music) — trống = Tài liệu/AI Automation Studio
  tenNhac: hd.MAU_TEN_ANH_MAC_DINH,   // {stt}: bài của prompt 12 → 012.mp3
  choNhacGiay: 600,       // chờ tối đa Flow Music tạo xong một lần gửi (bình thường 40–150 giây)
  xoaChatKhiXong: false,  // chạy hết hàng chờ → xoá chat Muse của các việc đã xong
  xoaDuAnFlowKhiXong: false, // chạy hết hàng chờ → xoá dự án Flow đã dùng (lần sau app tự mở dự án mới)
  luongMoiTK: 3,          // số luồng chạy song song mỗi tài khoản
  nghiGiuaLanGui: 3,      // giây nghỉ giữa 2 lần gửi prompt của CÙNG tài khoản
  // Bình thường ảnh ~35 s, video ~80 s. Quá lâu chừng này coi là lỗi → chuyển sang tài khoản dự phòng.
  choAnhGiay: 180,        // chờ tối đa một ảnh
  choVideoGiay: 300,      // chờ tối đa một video
  choChuGiay: 60,         // Muse trả chữ không kèm ảnh bao lâu thì coi là hỏi lại (video ×2)
  // Lỗi → lần lượt các tài khoản dự phòng → quay về tài khoản chính → … (một vòng = thử qua mọi tài khoản
  // của dự án). Việc lỗi ở MỌI tài khoản thêm chừng này vòng nữa thì mới đánh Lỗi.
  tuThuLai: 2,
  tuChayLaiLoi: 2,        // hết hàng chờ mà còn việc lỗi → tự đưa về chạy lại, tối đa mấy lượt
  // 1.4.6: hai số trên là của Muse; Flow và Flow Music có bộ riêng (Muse và Flow chạy khác nhau). Bản cũ chưa có thì chép
  // từ số của Muse (tachTheoNen) để người đã chỉnh không bị đổi.
  tuThuLaiFlow: 2,
  tuChayLaiLoiFlow: 2,
  tuThuLaiNhac: 2,        // 1.5.0: khoá của Flow Music (bản cũ: tuThuLaiSuno… — chuyển trong chuanCaiDat)
  tuChayLaiLoiNhac: 2,
  nghiNhac: 3,            // giây nghỉ giữa 2 lần gửi Flow Music (mỗi tài khoản)
  luongNhacMoiTK: 2,      // 1.5.0: số bài tạo cùng lúc mỗi tài khoản Flow Music (gói Free cho 2, Starter 8)
  tatMayKhiXong: false,   // chạy hết hàng chờ thì tắt máy (Windows, macOS) — như Flow Automation Studio
  png: true,              // đổi ảnh webp của Muse sang png
  // 1.2.1: bên này (Muse / Flow) hỏng thì việc tự chuyển sang bên kia: hết tài khoản dùng được, hỏng ở mọi
  // tài khoản, hay Muse từ chối tạo video từ một ảnh. Mỗi việc chỉ đổi bên một lần (không đá qua đá lại).
  doiNenKhiLoi: true,
  tachPrompt: 'dong',     // 'dong' | 'doan'
  // 1.4.0: ảnh / video xong → đưa lên Google Drive (<Drive>/<Tên dự án>/images | Videos; 1.5.2: nhạc → BGM), hai cách:
  //   'may' = chép vào thư mục Google Drive trên máy (Drive cho máy tính tự tải lên) — thuMucDrive;
  //   'web' = tải thẳng lên drive.google.com bằng trình duyệt trong app, tài khoản Drive driveTk.
  boQuaDaCo: false,       // 1.4.2: thêm prompt → bỏ qua số đã có file trong thư mục lưu (quét thư mục)
  driveBat: false,
  driveCach: 'may',
  thuMucDrive: '',
  driveTk: '',
  // 1.4.0: máy mượt — hạ ưu tiên CPU của các trang Muse / Flow / Flow Music chạy ngầm (chung cả app, main.js áp).
  nheMay: true,
  // 1.4.8: tạo ảnh xong hết rồi mới tạo video (chung cả app) — ảnh và video không chạy song song, bớt trang chạy cùng lúc.
  anhTruocVideo: true,
  // 1.4.13 — RAM (người dùng 11/2026: "khi chạy Muse tool chiếm rất nhiều RAM"). Mỗi luồng Muse là MỘT trang Muse chạy
  // ngầm (một tiến trình Chromium), giữ suốt lượt; mỗi việc chỉ chuyển trang trong cùng tiến trình nên RAM phình dần.
  lamMoiLuongSau: 10,     // luồng Muse chạy xong chừng này việc → đóng hẳn trang, việc sau mở trang mới (trả lại RAM)
  ramLuongToiDa: 900,     // … hoặc trang Muse của luồng dùng quá chừng này MB (0 = không xét)
  ramAppToiDa: 0,         // Cả app: RAM tối đa (GB) — chạm thì chờ luồng Muse xong mới giao việc mới; 0 = tự động 75% RAM máy
  mau: { ...hd.MAU_MAC_DINH },
  flow: chuanHoaFlow({})  // cài đặt Google Flow (src/flow/cai-dat-flow.js)
};
// 1.3.0: cài đặt của CẢ APP (không theo dự án) — còn lại mỗi dự án một bộ riêng (d.caiDat).
const KHOA_CHUNG = ['tatMayKhiXong', 'moc', 'nheMay', 'anhTruocVideo', 'ramAppToiDa', 'luongNhacMoiTK'];
// 1.4.5: khoá luôn riêng từng dự án — "Lưu làm cài đặt mặc định" không chép sang dự án khác.
const KHOA_RIENG_DU_AN = ['thuMucAnh', 'thuMucVideo', 'thuMucNhac', 'thuMucVideoAnh', 'tenAnh', 'tenVideo', 'tenNhac', 'boQuaDaCo'];
const TRANG_XONG = new Set(['xong', 'loi', 'dung']);
const LOAI = ['anh', 'video', 'nhac'];

// 1.4.6: khoá cài đặt chạy tách theo nơi chạy: [khoá Muse, khoá Flow, khoá Flow Music] (null = nơi đó không dùng).
const KHOA_THEO_NEN = [['tuThuLai', 'tuThuLaiFlow', 'tuThuLaiNhac'], ['tuChayLaiLoi', 'tuChayLaiLoiFlow', 'tuChayLaiLoiNhac'], ['nghiGiuaLanGui', null, 'nghiNhac']];
// 1.5.0: khoá Suno của bản cũ → khoá Flow Music (giữ số người dùng đã chỉnh).
const KHOA_SUNO_CU = [['tuThuLaiSuno', 'tuThuLaiNhac'], ['tuChayLaiLoiSuno', 'tuChayLaiLoiNhac'], ['nghiSuno', 'nghiNhac']];
/** Giá trị cài đặt `k` (tên khoá của Muse) cho việc chạy ở `nen`. */
function theoNen(c, nen, k) {
  const h = KHOA_THEO_NEN.find((x) => x[0] === k);
  const khoa = h && (nen === 'flow' ? h[1] : nen === 'fmusic' ? h[2] : h[0]);
  return c[khoa || k];
}
/** 1.4.6: cài đặt lưu từ bản cũ chưa có khoá riêng của Flow / Flow Music → chép từ khoá Muse (đọc trên bản GỐC đã lưu,
 *  trước khi trộn mặc định). */
function tachTheoNen(goc, dich) {
  if (!goc || typeof goc !== 'object') return;
  const cuCua = {};
  for (const [cu, moi] of KHOA_SUNO_CU) if (goc[moi] === undefined && goc[cu] !== undefined) { dich[moi] = goc[cu]; cuCua[moi] = true; }
  for (const [k, ...moi] of KHOA_THEO_NEN) for (const m of moi) if (m && !cuCua[m] && goc[m] === undefined && goc[k] !== undefined) dich[m] = goc[k];
}

const docMB = (mb) => (mb >= 1024 ? `${(mb / 1024).toFixed(1).replace('.', ',')} GB` : `${Math.round(mb)} MB`);
const docGB = (gb) => `${gb.toFixed(1).replace('.', ',')} GB`;

/** Kẹp mọi giá trị cài đặt về khoảng an toàn (dùng chung cho cài đặt chung và cài đặt riêng của dự án). */
function chuanCaiDat(c, flowGoc, flowMoi) {
  const so = (v, min, max, md) => Math.max(min, Math.min(max, parseInt(v, 10) || md));
  const m = { ...CAI_DAT_MAC_DINH, ...c };
  if (c) for (const [cu, moi] of KHOA_SUNO_CU) if (c[moi] === undefined && c[cu] !== undefined) m[moi] = c[cu];
  for (const [cu] of KHOA_SUNO_CU) delete m[cu];
  m.luongMoiTK = so(m.luongMoiTK, 1, 20, 3);
  m.luongNhacMoiTK = so(m.luongNhacMoiTK, 1, 16, 2);
  m.tenAnh = String(m.tenAnh || '').trim() || hd.MAU_TEN_ANH_MAC_DINH;
  m.tenVideo = String(m.tenVideo || '').trim() || hd.MAU_TEN_MAC_DINH;
  m.taiAnh = m.taiAnh !== false; m.taiVideo = m.taiVideo !== false; m.tatMayKhiXong = !!m.tatMayKhiXong;
  // 1.5.3: bản cũ (≤1.5.2) nhạc LUÔN tải về máy kể cả khi đã bật Drive → nhạc vừa ở thư mục lưu nhạc, vừa ở Drive/BGM.
  // Chưa từng có khoá này: đang bật Drive thì coi như tắt "Tải nhạc về" (theo Drive), không bật thì giữ như cũ.
  m.taiNhac = c && c.taiNhac !== undefined ? c.taiNhac !== false : !(c && c.driveBat);
  m.doiNenKhiLoi = m.doiNenKhiLoi !== false;
  m.videoCanhAnh = m.videoCanhAnh !== false; m.xoaChatKhiXong = !!m.xoaChatKhiXong; m.xoaDuAnFlowKhiXong = !!m.xoaDuAnFlowKhiXong;
  m.thuMucAnh = String(m.thuMucAnh || '').trim();
  m.thuMucVideo = String(m.thuMucVideo || '').trim();
  m.thuMucVideoAnh = String(m.thuMucVideoAnh || '').trim();
  m.thuMucNhac = String(m.thuMucNhac || '').trim();
  m.boQuaDaCo = !!m.boQuaDaCo;
  m.driveBat = !!m.driveBat; m.thuMucDrive = String(m.thuMucDrive || '').trim();
  m.driveCach = m.driveCach === 'web' ? 'web' : 'may'; m.driveTk = String(m.driveTk || ''); m.nheMay = m.nheMay !== false;
  m.anhTruocVideo = m.anhTruocVideo !== false;
  m.lamMoiLuongSau = so(m.lamMoiLuongSau, 1, 500, 10);
  { const r = parseInt(m.ramLuongToiDa, 10); m.ramLuongToiDa = r === 0 ? 0 : Math.max(300, Math.min(8000, r || 900)); }
  { const r = parseFloat(m.ramAppToiDa); m.ramAppToiDa = r > 0 ? Math.max(1, Math.min(512, Math.round(r * 10) / 10)) : 0; }
  m.tenNhac = String(m.tenNhac || '').trim() || hd.MAU_TEN_ANH_MAC_DINH;
  m.choNhacGiay = so(m.choNhacGiay, 120, 3600, 600);
  // 1.4.6: ô nghỉ cho phép 0 (không nghỉ) — so() coi 0 là "trống" nên trước đây nhập 0 thành 3.
  const so0 = (v, max, md) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : md; };
  m.nghiGiuaLanGui = so0(m.nghiGiuaLanGui, 120, 3);
  m.choAnhGiay = so(m.choAnhGiay, 60, 1800, 180);
  m.choVideoGiay = so(m.choVideoGiay, 120, 3600, 300);
  m.choChuGiay = so(m.choChuGiay, 15, 600, 60);
  m.tuThuLai = Math.max(0, Math.min(10, parseInt(m.tuThuLai, 10) || 0));
  m.tuChayLaiLoi = Math.max(0, Math.min(10, parseInt(m.tuChayLaiLoi, 10) || 0));
  for (const k of ['tuThuLaiFlow', 'tuThuLaiNhac', 'tuChayLaiLoiFlow', 'tuChayLaiLoiNhac']) m[k] = Math.max(0, Math.min(10, parseInt(m[k], 10) || 0));
  m.nghiNhac = so0(m.nghiNhac, 120, 3);
  m.mau = { ...hd.MAU_MAC_DINH, ...(m.mau || {}) };
  for (const k of ['anh', 'video']) if (!String(m.mau[k] || '').includes('{prompt}')) m.mau[k] = hd.MAU_MAC_DINH[k];
  m.flow = chuanHoaFlow({ ...(flowGoc || {}), ...(flowMoi || {}) });
  return m;
}
/** Bản cài đặt riêng của dự án: bỏ các khoá chung của app. */
function rieng(c) { const m = { ...c }; for (const k of KHOA_CHUNG) delete m[k]; return m; }

class DieuPhoi {
  /**
   * @param o.store, o.taiKhoan (QuanLyTaiKhoan)
   * @param o.taoLuong(taiKhoan, stt) → Luong      o.huyLuong(luong)
   * @param o.docFile(duongDan) → {ten, mime, b64}
   * @param o.ghiFile(duongDanTuyetDoi, Buffer)
   * @param o.thuMucRaMacDinh   o.thuMucTam (file khi tắt tải về)   o.tonTai(p)
   * @param o.log(muc, chu)   o.bao()  (trạng thái đổi)
   */
  constructor(o) {
    this.o = o;
    const s = o.store.get(['duAn', 'viec', 'nhanVat', 'caiDat', 'mauPrompt', 'henGio']);
    this.duAn = Array.isArray(s.duAn) && s.duAn.length ? s.duAn
      : [{ id: 'mac-dinh', ten: 'Mặc định', so: 0, taoLuc: Date.now() }];
    this.viec = Array.isArray(s.viec) ? s.viec : [];
    this.nhanVat = Array.isArray(s.nhanVat) ? s.nhanVat : [];
    this.mauPrompt = Array.isArray(s.mauPrompt) ? s.mauPrompt : [];
    this.caiDat = { ...CAI_DAT_MAC_DINH, ...(s.caiDat || {}) };
    // 1.5.3: dữ liệu bản cũ chưa có "Tải nhạc về" (≤1.5.2 nhạc luôn tải về máy) → đang bật Drive thì theo Drive.
    if (!s.caiDat || s.caiDat.taiNhac === undefined) this.caiDat.taiNhac = !this.caiDat.driveBat;
    tachTheoNen(s.caiDat, this.caiDat);
    this.henGio = HG.chuanBoHen(s.henGio);   // 1.3.6 / 1.4.14: danh sách hẹn giờ (chung cả app)
    this.caiDat.mau = { ...hd.MAU_MAC_DINH, ...(this.caiDat.mau || {}) };
    const sangMuseCu = (this.caiDat.flow || {}).sangMuseKhiHong;   // 1.2.0 — chuanHoaFlow bỏ khoá này, đọc trước (mốc 4)
    this.caiDat.flow = chuanHoaFlow(this.caiDat.flow);
    // 1.0.0 có một thư mục chung "thuMucRa" → dùng làm thư mục cho cả ảnh lẫn video.
    if (this.caiDat.thuMucRa) {
      this.caiDat.thuMucAnh = this.caiDat.thuMucAnh || this.caiDat.thuMucRa;
      this.caiDat.thuMucVideo = this.caiDat.thuMucVideo || this.caiDat.thuMucRa;
      delete this.caiDat.thuMucRa;
    }
    // 1.6.0: thời gian chờ mặc định ngắn lại (lỗi là chuyển tài khoản) — đổi giá trị mặc định cũ đã lưu.
    if (!this.caiDat.moc) {
      if (this.caiDat.choAnhGiay === 240) this.caiDat.choAnhGiay = 180;
      if (this.caiDat.choVideoGiay === 600) this.caiDat.choVideoGiay = 300;
      this.caiDat.moc = 1;
    }
    // 1.0.2: tên ảnh mặc định {stt}; thử lại thành vòng lặp qua mọi tài khoản (mặc định 2 vòng thêm).
    if (this.caiDat.moc < 2) {
      if (this.caiDat.tenAnh === hd.MAU_TEN_MAC_DINH) this.caiDat.tenAnh = hd.MAU_TEN_ANH_MAC_DINH;
      if (this.caiDat.tuThuLai === 1) this.caiDat.tuThuLai = 2;
      this.caiDat.moc = 2;
    }
    // 1.2.0: Flow thử lại cùng tài khoản mặc định 1 lần (lỗi là sang tài khoản khác ngay).
    if (this.caiDat.moc < 3) {
      if (this.caiDat.flow.maxRetries === 2) this.caiDat.flow.maxRetries = 1;
      this.caiDat.moc = 3;
    }
    // 1.2.1: "Flow hỏng hết thì ảnh sang Muse" (flow.sangMuseKhiHong) thành công tắc chung Muse ⇄ Flow.
    if (this.caiDat.moc < 4) {
      if (sangMuseCu === false) this.caiDat.doiNenKhiLoi = false;
      this.caiDat.moc = 4;
    }
    // 1.3.7: ảnh Flow tải mặc định "1K · Kích thước gốc" thay cho 2K. 2K là Flow TĂNG độ phân giải (tốn tín dụng AI —
    // tín dụng mà video cần); hết tín dụng thì Flow báo "Không tăng được độ phân giải!" và không ra file (nhật ký 19/10/2026).
    const moc5 = this.caiDat.moc < 5;
    if (moc5) {
      if (this.caiDat.flow.chatLuongAnh === 'img_2k') this.caiDat.flow.chatLuongAnh = 'img_1k';
      this.caiDat.moc = 5;
    }
    // 1.4.5: "Thư mục lưu video tạo từ ảnh" ở Cài đặt (caiDat.thuMucVideoAnh) trùng với "Lưu video của dự án này vào" ở
    // trang Tạo ảnh (d.thuMucVideoAnh) → chỉ còn ô ở trang Tạo ảnh: chuyển thư mục đã chọn sang dự án (chỉ khi đang tắt
    // "lưu cạnh ảnh", lúc đó thư mục này mới có tác dụng), rồi bỏ ở cài đặt.
    const moc6 = this.caiDat.moc < 6;
    if (moc6) this.caiDat.moc = 6;
    // Việc đang chạy lúc app tắt → về hàng chờ, GIỮ thread để lấy lại kết quả.
    // 1.4.12: việc Muse đã gửi prompt (có chat) mà chưa lấy kết quả → KIỂM CHAT CŨ khi mở app (kiemKhiMo): xong rồi
    // thì tải về, khỏi tạo lại; trong lúc chưa kiểm, việc không được giao cho luồng nào (không gửi lại → không trùng).
    this.choKiem = new Set();
    for (const j of this.viec) {
      // 1.5.0: việc nhạc của bản cũ (Suno) → Flow Music; bài đã tạo trên Suno không dùng được nữa.
      if (j.nen === 'suno') j.nen = 'fmusic';
      delete j.sunoBai;
      if (j.trangThai === 'chay') {
        if ((j.nen || 'muse') === 'muse' && !j.thread && j.guiLuc && j.guiLuc >= (j.batDauLuc || 0)) {
          j.ghiChuMo = 'Đang bấm Gửi ở Muse lúc app tắt — chat có thể đã có prompt này';
        }
        j.trangThai = 'cho'; j.buoc = '';
      }
      delete j.chayRieng; delete j.dungTay; delete j.dangKiem; delete j.kiemLai;
      if (this._laViecDo(j) && j.trangThai === 'cho') this.choKiem.add(j.id);
    }
    for (const d of this.duAn) {
      // 1.3.0: số thứ tự RIÊNG cho ảnh / video / nhạc (trước dùng chung một bộ đếm d.so) — bắt đầu từ số lớn
      // nhất đang có của từng loại để không trùng số việc cũ.
      if (!d.soLoai) {
        d.soLoai = {};
        for (const l of LOAI) d.soLoai[l] = this.viec.filter((j) => j.duAn === d.id && j.loai === l).reduce((m, j) => Math.max(m, j.so || 0), 0);
      }
      if (d.caiDat && moc5 && d.caiDat.flow && d.caiDat.flow.chatLuongAnh === 'img_2k') d.caiDat.flow.chatLuongAnh = 'img_1k';
      tachTheoNen(d.caiDat, d.caiDat);
      if (d.caiDat && d.caiDat.taiNhac === undefined) d.caiDat.taiNhac = !{ ...this.caiDat, ...d.caiDat }.driveBat;   // 1.5.3 (như trên)
      if (d.caiDat) d.caiDat = rieng(chuanCaiDat({ ...this.caiDat, ...d.caiDat }, this.caiDat.flow, d.caiDat.flow));
      if (moc6) {
        const c = this.cd(d.id);
        if (!d.thuMucVideoAnh && c.thuMucVideoAnh && c.videoCanhAnh === false) d.thuMucVideoAnh = c.thuMucVideoAnh;
        if (d.caiDat) d.caiDat.thuMucVideoAnh = '';
      }
      if (!d.flowUrl || typeof d.flowUrl !== 'object') d.flowUrl = {};
      // 1.5.0: số tài khoản "Chạy" của Suno (bản cũ) → của Flow Music.
      if (d.chaySong && d.chaySong.suno !== undefined) { if (d.chaySong.fmusic === undefined) d.chaySong.fmusic = d.chaySong.suno; delete d.chaySong.suno; }   // bản cũ
      if (d.dongHo) d.dongHo.dangChay = false;   // 1.4.0: đồng hồ dự án — app vừa mở thì chưa dự án nào chạy
    }
    if (moc6) this.caiDat.thuMucVideoAnh = '';
    this.luong = [];          // [{luong, taiKhoanId, duAn}] — duAn = null: luồng dùng chung mọi dự án (Flow Music)
    this.duAnChay = new Set();   // 1.3.0: dự án đang bấm Chạy (mỗi dự án chạy / dừng riêng)
    // 1.3.6: chức năng đang chạy theo hẹn giờ: loai → { duAn ('' = mọi dự án), den (giờ dừng, 0 = tới hết),
    // bo (dự án bị bấm Dừng trong lượt này), batDauLuc }
    this.henDangChay = new Map();   // 1.4.14: id hẹn → { id, loai, duAnDs, den, bo, batDauLuc } (lượt hẹn đang chạy)
    this._donCho = Promise.resolve();
    this._baoHet = true;          // đã báo "chạy hết hàng chờ" cho lượt hiện tại (lượt mới bắt đầu thì đặt lại)
    this.lanGui = {};         // taiKhoanId → thời điểm gửi gần nhất
    this.nghiDen = {};        // taiKhoanId → tạm nghỉ tới lúc (lỗi liên tiếp / mất kết nối)
    this.xongTuBatThuong = {}; // 1.4.7: taiKhoanId → số việc xong kể từ lần bị báo bất thường gần nhất (từ lúc mở app)
    this.lyDoNghi = {};       // taiKhoanId → lý do tạm nghỉ
    this.loiLienTiep = {};    // taiKhoanId → số việc lỗi liên tiếp
    this.ketQuaTk = {};       // 1.3.7: taiKhoanId → { ok, luc, loi } của việc gần nhất (màu đỏ / xanh ở mục Tài khoản)
    this.nghiLoai = {};       // 'taiKhoanId:loai' → tài khoản bị chặn tạo loại này (vd Muse chặn video khu vực) tới lúc
    this.tkFlowDaChay = new Map();   // dự án → Set(tài khoản Flow đã chạy trong lượt này) — để tự xoá dự án Flow khi xong
    this.duAnTamDung = new Set();    // 1.4.0: dự án app tự TẠM DỪNG vì không còn tài khoản chạy được (bấm "Chạy lại" tài khoản → chạy tiếp)
    this._driveCho = Promise.resolve();   // 1.4.0: chép lên Google Drive lần lượt, không chặn điều phối
    this._driveLoiCuoi = { chu: '', luc: 0 };
    this.idMoi = this.viec.reduce((m, j) => Math.max(m, j.id || 0), 0) + 1;
    // 1.4.9: theo dõi thư mục ảnh → video (d.theoDoi, lưu trong dự án). Ảnh đã thấy lần quét trước (size + mtime) để biết
    // ảnh đã ghi xong; thư mục đang mất (đã ghi nhật ký); lúc quét gần nhất; fs.watch của từng dự án.
    this._theoDoiTruoc = new Map();
    this._theoDoiMat = new Set();
    this._quetLuc = {};
    this._gac = new Map();
    for (const d of this.duAn) {
      if (!d.theoDoi || !d.theoDoi.thuMuc) { delete d.theoDoi; continue; }
      d.theoDoi.daCo = [...new Set(d.theoDoi.daCo || [])];
      this._ganGac(d);
    }
    this.luu();
    this.hen = setInterval(() => this._vong(), 1000);
    this.henTheoDoi = setInterval(() => this.quetTheoDoi(), TD.NHIP_MS);
    if (this.henTheoDoi.unref) this.henTheoDoi.unref();
  }

  log(m, c) { this.o.log(m, c); }
  bayGio() { return this.o.bayGio ? this.o.bayGio() : Date.now(); }
  /** Đang chạy: có dự án đang bấm Chạy, chức năng đang chạy theo hẹn giờ, hoặc việc được bấm Chạy riêng còn dở. */
  get dangChay() {
    return this.duAnChay.size > 0 || this.henDangChay.size > 0 || this.viec.some((j) => j.chayRieng && (j.trangThai === 'cho' || j.trangThai === 'chay'));
  }
  /** Cài đặt áp cho dự án (dự án chưa có bộ riêng → cài đặt chung). */
  cd(duAnId) {
    const d = duAnId && this.duAn.find((x) => x.id === duAnId);
    return d && d.caiDat ? d.caiDat : this.caiDat;
  }
  thuMucRa(loai, duAnId) {
    const c = this.cd(duAnId);
    return ({ video: c.thuMucVideo, nhac: c.thuMucNhac }[loai] ?? c.thuMucAnh) || this.o.thuMucRaMacDinh;
  }
  /** 1.4.1: chỗ giữ file khi tắt "tải về" — thư mục con RIÊNG từng dự án (trước dùng chung → 001.jpg của dự án này
   *  thành "001 (2).jpg" vì dự án khác đã có 001.jpg, và tên sai đó đi lên Drive). */
  thuMucTamDuAn(duAnId) {
    return path.join(this.o.thuMucTam, String(duAnId || 'chung').replace(/[^\w-]/g, '_'));
  }
  _duocChay(j) { return this.duAnChay.has(j.duAn) || !!j.chayRieng || !!this._theoHen(j); }
  /** 1.3.6: việc này đang được chạy theo hẹn giờ của chức năng nào ('' = không). Video nối từ ảnh theo hẹn của ảnh. */
  _theoHen(j) {
    for (const x of this.henDangChay.values()) if (this._trongHen(x, j)) return x.loai;
    return '';
  }
  /** 1.4.14: việc thuộc lượt hẹn `x` (đúng loại — video nối từ ảnh theo hẹn của ảnh —, trong các dự án của hẹn, dự án
   *  không bị bấm Dừng giữa lượt). */
  _trongHen(x, j) {
    return (j.loai === x.loai || j.henLoai === x.loai) && (!x.duAnDs.length || x.duAnDs.includes(j.duAn)) && !x.bo.has(j.duAn);
  }
  /** Chữ phạm vi của hẹn: mọi dự án / dự án "A" / 3 dự án: "A", "B", "C". */
  _phamHen(h) {
    const ds = h.duAnDs || [];
    if (!ds.length) return 'mọi dự án';
    return ds.length === 1 ? `dự án "${this._tenDuAn(ds[0])}"` : `${ds.length} dự án: ${ds.map((id) => `"${this._tenDuAn(id)}"`).join(', ')}`;
  }
  /** Dự án có việc đang chạy / sẽ chạy (bấm Chạy dự án, hẹn giờ, chạy riêng). */
  duAnDangChay(id) {
    return this.duAnChay.has(id) || this.viec.some((j) => j.duAn === id && (j.trangThai === 'cho' || j.trangThai === 'chay') && this._duocChay(j));
  }
  _tenDuAn(id) { const d = this.duAn.find((x) => x.id === id); return d ? d.ten : id; }

  // ── Dự án Flow riêng của từng dự án (1.3.0): mỗi dự án của app chạy trên dự án Flow MỚI của tài khoản ──
  flowUrlCua(duAnId, tkId) {
    const d = this.duAn.find((x) => x.id === duAnId);
    return (d && d.flowUrl && d.flowUrl[tkId]) || '';
  }
  datFlowUrl(duAnId, tkId, url) {
    const d = this.duAn.find((x) => x.id === duAnId);
    const u = String(url || '').trim();
    if (!d || (u && !laUrlDuAnFlow(u) && !/^file:/.test(u))) return false;
    d.flowUrl = d.flowUrl || {};
    if (u) d.flowUrl[tkId] = u; else delete d.flowUrl[tkId];
    this.luu();
    return true;
  }

  luu() {
    this.o.store.set({ duAn: this.duAn, viec: this.viec, nhanVat: this.nhanVat,
      caiDat: this.caiDat, mauPrompt: this.mauPrompt, henGio: this.henGio });
    this.o.bao();
  }

  /** 1.4.12: ghi ra đĩa NGAY (không gom) — mốc quan trọng như đường dẫn chat Muse vừa gửi: app tắt đột ngột ngay sau
   *  đó vẫn nhớ chat, mở lại thì lấy tiếp kết quả thay vì gửi lại prompt (tạo trùng). */
  luuNgay() {
    this.luu();
    try { if (this.o.store.flushNow) this.o.store.flushNow(); } catch (err) { this.log('error', `❌ Ghi dữ liệu: ${err.message}`); }
  }

  /**
   * 1.4.5: bớt CPU — luồng báo bước ("Đang tạo 37%") rất dày; chỉ đổi chữ bước thì báo giao diện, KHÔNG ghi lại cả
   * du-lieu.json (vài MB mỗi lần). Chữ bước vốn bị xoá khi mở lại app; thay đổi khác (thread, batDauLuc…) vẫn lưu.
   */
  _luuBuoc(thay) {
    if (thay && Object.keys(thay).every((k) => k === 'buoc')) this.o.bao();
    else this.luu();
  }

  trangThai() {
    const thuMuc = (id) => ({ anh: this.thuMucRa('anh', id), video: this.thuMucRa('video', id), nhac: this.thuMucRa('nhac', id) });
    return {
      // 1.4.9: theo dõi thư mục chỉ gửi bản tóm tắt (danh sách ảnh đã nhận có thể hàng nghìn đường dẫn).
      duAn: this.duAn.map((d) => (d.theoDoi ? { ...d, theoDoi: this._tomTatTheoDoi(d) } : d)),
      viec: this.viec, nhanVat: this.nhanVat, caiDat: this.caiDat,
      mauPrompt: this.mauPrompt, dangChay: this.dangChay, duAnChay: [...this.duAnChay],
      thuMuc: thuMuc(null),
      // 1.3.0: cài đặt + thư mục áp cho TỪNG dự án (giao diện hiện đúng bộ của dự án đang mở).
      caiDatDuAn: Object.fromEntries(this.duAn.map((d) => [d.id, this.cd(d.id)])),
      thuMucDuAn: Object.fromEntries(this.duAn.map((d) => [d.id, thuMuc(d.id)])),
      luong: this.luong.map((x) => ({ id: x.luong.id, taiKhoanId: x.taiKhoanId, nen: x.luong.nen || 'muse', duAn: x.duAn,
        viecId: x.luong.viec ? x.luong.viec.id : null })),
      // 1.3.6: hẹn giờ từng chức năng + lần chạy tới + chức năng đang chạy theo hẹn (dừng lúc nào).
      henGio: this.henGio.map((h) => ({ ...h, lanToi: HG.lanChayToi(h, this.bayGio()) })),
      henChay: Object.fromEntries([...this.henDangChay].map(([id, x]) => [id, { loai: x.loai, duAnDs: x.duAnDs, den: x.den }])),
      sucKhoe: this.sucKhoeTk(),
      // 1.4.0: đồng hồ từng dự án (đã chạy lượt này / tổng) + dự đoán còn bao lâu; luc = mốc đo (giao diện tự đếm tiếp).
      dongHo: this.dongHo(), luc: this.bayGio(),
      duKien: { anh: hd.thoiGianDuKien(this.viec, 'anh'), video: hd.thoiGianDuKien(this.viec, 'video'), nhac: hd.thoiGianDuKien(this.viec, 'nhac') }
    };
  }

  // ── Dự án ────────────────────────────────────────────────────────────────
  /**
   * @param tuDuAn  1.3.0: dự án đang mở — dự án mới chép cài đặt của nó (cài đặt riêng từ đầu), riêng thư mục
   *                kết quả là thư mục con mang tên dự án mới (file hai dự án chạy song song không đè / lẫn nhau).
   */
  taoDuAn(ten, taiKhoan, chaySong, tuDuAn, boLoai) {
    const t = String(ten || '').trim() || `Dự án ${this.duAn.length + 1}`;
    let id = hd.slugTen(t).toLowerCase(), n = 2;
    while (this.duAn.some((d) => d.id === id)) id = `${hd.slugTen(t).toLowerCase()}-${n++}`;
    const d = { id, ten: t, so: 0, soLoai: { anh: 0, video: 0, nhac: 0 }, flowUrl: {}, taoLuc: Date.now() };
    if (tuDuAn !== undefined && tuDuAn !== null) {
      const goc = rieng(this.cd(tuDuAn));
      const nguon = this.duAn.find((x) => x.id === tuDuAn);
      const slugNguon = nguon ? hd.slugTen(nguon.ten) : '';
      // Thư mục kết quả: thư mục con mang tên dự án mới, đặt trong thư mục của dự án nguồn (hoặc thư mục mặc định).
      // Dự án nguồn đã nằm trong thư mục con tên của nó → dự án mới là thư mục ANH EM, không lồng sâu dần.
      // Mẫu tên có sẵn {duAn} thì file đã tách theo dự án → giữ thư mục như dự án nguồn.
      const thuMucCon = (thuMuc, mau) => {
        if (/\{duAn\}/i.test(mau || '')) return thuMuc;
        const goc0 = thuMuc || this.o.thuMucRaMacDinh || '';
        const cha = slugNguon && path.basename(goc0) === slugNguon ? path.dirname(goc0) : goc0;
        return path.join(cha, hd.slugTen(t));
      };
      d.caiDat = { ...goc, thuMucAnh: thuMucCon(goc.thuMucAnh, goc.tenAnh), thuMucVideo: thuMucCon(goc.thuMucVideo, goc.tenVideo),
        thuMucNhac: thuMucCon(goc.thuMucNhac, goc.tenNhac), thuMucVideoAnh: '' };
    }
    if (Array.isArray(taiKhoan)) d.taiKhoan = [...new Set(taiKhoan.filter((x) => this.o.taiKhoan.tim(x)))];
    if (chaySong) d.chaySong = chuanSong(chaySong);
    if (boLoai) d.boLoai = chuanBoLoai(boLoai);
    this.duAn.push(d);
    this.luu();
    return d;
  }
  /** Tài khoản chạy dự án, theo thứ tự ưu tiên: [chính, dự phòng…]; chaySong = {muse, flow, fmusic}: mấy tài khoản chạy cùng lúc. */
  datTaiKhoanDuAn(id, ds, chaySong, boLoai) {
    const d = this.duAn.find((x) => x.id === id);
    if (!d) return false;
    d.taiKhoan = [...new Set((ds || []).filter((t) => this.o.taiKhoan.tim(t)))];
    if (chaySong) d.chaySong = chuanSong(chaySong);
    if (boLoai) d.boLoai = chuanBoLoai(boLoai);
    this.luu();
    return true;
  }
  /** Dự án chạy mấy tài khoản của nền tảng này CÙNG LÚC (1 = chỉ tài khoản chính, các tài khoản khác là dự phòng). */
  _soSong(duAnId, nen, goc = false, loai) {
    const d = this.duAn.find((x) => x.id === duAnId);
    let n = (d && d.chaySong && d.chaySong[nen]) || 1;
    // 1.3.7: loại việc này bỏ bớt tài khoản "Chạy" (vd ảnh chỉ dùng Flow 1) → chỉ đếm tài khoản Chạy còn dùng cho loại đó;
    // không còn tài khoản Chạy nào thì dự phòng đầu tiên của loại đó chạy.
    const bo = this._boLoai(duAnId, loai);
    if (bo.size) n = Math.max(1, this._dsTkGoc(duAnId, nen).slice(0, n).filter((id) => !bo.has(id)).length);
    // Bên kia thiếu tài khoản → bên này chạy thêm chừng ấy tài khoản cho việc mượn sang (_canBang).
    return goc ? n : n + ((this._muonTk && this._muonTk.get(`${duAnId}|${nen}`)) || 0);
  }
  /** 1.3.7: tài khoản dự án không dùng cho loại việc này (Set). */
  _boLoai(duAnId, loai) {
    if (!loai) return new Set();
    const d = this.duAn.find((x) => x.id === duAnId);
    return new Set((d && d.boLoai && d.boLoai[loai]) || []);
  }
  /** Tài khoản việc này được chạy ngay bây giờ (nhóm chạy cùng lúc của dự án, trừ tài khoản đã lỗi việc này). */
  _tkCho(j) {
    // 1.4.9: người dùng bấm "Đổi tài khoản" → việc chạy ở đúng tài khoản đã chọn (còn dùng được thì thôi).
    if (j.tkMuon) {
      const ds = this._dsTk(j.duAn, j.nen, j.loai);
      if (ds.includes(j.tkMuon) && !this._nghi(j.tkMuon) && !this._nghiLoai(j.tkMuon, j.loai)) return [j.tkMuon];
      delete j.tkMuon;
    }
    return hd.taiKhoanChoViecDs(j, this._dsTk(j.duAn, j.nen, j.loai), (id) => this._nghi(id) || this._nghiLoai(id, j.loai), this._soSong(j.duAn, j.nen, false, j.loai));
  }
  _nghiLoai(id, loai) {
    if ((this.nghiLoai[`${id}:${loai}`] || 0) > Date.now()) return true;
    // Muse chặn video theo khu vực: mốc lưu trên tài khoản, KHÔNG xoá khi bấm Chạy (chặn không tự hết sau vài phút).
    if (loai !== 'video') return false;
    const a = this.o.taiKhoan.tim(id);
    return !!(a && (a.chanVideoDen || 0) > Date.now());
  }
  /**
   * Tài khoản của dự án trên một nền tảng, theo thứ tự ưu tiên [chính, dự phòng…].
   * Dự án chưa chọn tài khoản nào của nền tảng đó = mọi tài khoản của nền tảng đó.
   * loai (1.3.7): bỏ tài khoản dự án chọn "không dùng cho loại này" (vd Flow 1 chỉ tạo ảnh, không tạo video).
   */
  _dsTkGoc(duAnId, nen = 'muse', loai) {
    const d = this.duAn.find((x) => x.id === duAnId);
    const cuaNen = (id) => { const a = this.o.taiKhoan.tim(id); return a && (a.nen || 'muse') === nen; };
    const chon = d && d.taiKhoan ? d.taiKhoan.filter(cuaNen) : [];
    const ds = chon.length ? chon : this.o.taiKhoan.ds.filter((a) => (a.nen || 'muse') === nen).map((a) => a.id);
    const bo = this._boLoai(duAnId, loai);
    return bo.size ? ds.filter((id) => !bo.has(id)) : ds;
  }
  /** Như trên, bỏ tài khoản đã xoá / chưa đăng nhập. */
  _dsTk(duAnId, nen = 'muse', loai) {
    return this._dsTkGoc(duAnId, nen, loai).filter((id) => { const a = this.o.taiKhoan.tim(id); return a && a.trangThai !== 'can-dang-nhap'; });
  }
  _nghi(id) {
    if ((this.nghiDen[id] || 0) > Date.now()) return true;
    // Hết lượt Flow Music: nhớ trên tài khoản (qua cả lần tắt app, bấm Chạy lại cũng không xoá — gửi lại ở
    // tài khoản hết credit chỉ phí lượt). "Kiểm tra" tài khoản đó thì xoá.
    const a = this.o.taiKhoan.tim(id);
    return !!(a && (a.hetLuotDen || 0) > Date.now());
  }
  _tenTk(id) { const a = this.o.taiKhoan.tim(id); return a ? a.ten : id; }

  /**
   * 1.3.7 — tình trạng từng tài khoản cho giao diện: muc 'loi' (đỏ: chưa đăng nhập / đang nghỉ / hết lượt / bị chặn /
   * việc gần nhất lỗi), 'tot' (xanh: việc gần nhất xong, đang chạy, hoặc đã đăng nhập mà chưa lỗi), 'cho' (xám: chưa kiểm).
   * den = mốc hết nghỉ (giao diện tự ghi giờ); dang = số việc tài khoản này đang chạy.
   */
  sucKhoeTk() {
    const bay = Date.now(), ra = {};
    const nghiFlow = this.o.nghiFlow || (() => null);
    const demChay = {};   // 1.4.0: đếm một lượt cho mọi tài khoản (trước: lọc cả hàng đợi cho từng tài khoản, mỗi lần báo giao diện)
    for (const j of this.viec) if (j.trangThai === 'chay' && j.taiKhoan) demChay[j.taiKhoan] = (demChay[j.taiKhoan] || 0) + 1;
    for (const a of this.o.taiKhoan.ds || []) {
      const id = a.id, kq = this.ketQuaTk[id];
      const dang = demChay[id] || 0;
      const f = nghiFlow(id);
      const chanLoai = Object.keys(this.nghiLoai).filter((k) => k.startsWith(`${id}:`) && this.nghiLoai[k] > bay);
      let x;
      if (a.trangThai === 'can-dang-nhap') x = { muc: 'loi', chu: 'Chưa đăng nhập — bấm Đăng nhập' };
      else if ((a.hetLuotDen || 0) > bay) x = { muc: 'loi', chu: `Hết lượt${a.lyDoHetLuot ? ` (${a.lyDoHetLuot})` : ''}`, den: a.hetLuotDen };
      else if ((this.nghiDen[id] || 0) > bay) x = { muc: 'loi', chu: `Đang nghỉ: ${this.lyDoNghi[id] || 'lỗi'}`, den: this.nghiDen[id] };
      else if (f && f.den > bay) x = { muc: 'loi', chu: `Đang nghỉ: ${f.lyDo || 'Flow báo lỗi'}`, den: f.den };
      else if ((a.chanVideoDen || 0) > bay) {
        // 1.5.1: hết lượt video 24 giờ ≠ bị chặn khu vực (trước ghi chung "Muse chặn tạo video" → người dùng tưởng tài khoản lỗi).
        x = laHetLuotVideo(a)
          ? { muc: 'loi', chu: `Hết lượt tạo video (Muse báo giới hạn) — vẫn tạo ảnh${a.lyDoChanVideo ? `: ${rutLoi(a.lyDoChanVideo)}` : ''}`, den: a.chanVideoDen }
          : { muc: 'loi', chu: 'Muse chặn tạo video ở khu vực này — tài khoản chỉ tạo ảnh', den: a.chanVideoDen };
      }
      else if (chanLoai.length) {
        const den = Math.max(...chanLoai.map((k) => this.nghiLoai[k]));
        x = { muc: 'loi', chu: `Bị chặn tạo ${chanLoai.map((k) => TEN_LOAI[k.split(':')[1]] || k.split(':')[1]).join(', ')}${this.lyDoNghi[id] ? `: ${this.lyDoNghi[id]}` : ''}`, den };
      } else if (kq && !kq.ok && (this.loiLienTiep[id] || 0) > 0) x = { muc: 'loi', chu: `Việc gần nhất lỗi (${this.loiLienTiep[id]} lần liền): ${kq.loi || 'lỗi'}`, luc: kq.luc };
      else if (kq && kq.ok) x = { muc: 'tot', chu: 'Chạy được — việc gần nhất xong', luc: kq.luc };
      else if (dang) x = { muc: 'tot', chu: 'Đang chạy' };
      else if (a.trangThai === 'da-dang-nhap') x = { muc: 'tot', chu: 'Đã đăng nhập — chưa chạy việc nào' };
      else x = { muc: 'cho', chu: 'Chưa kiểm — bấm Kiểm tra' };
      // 1.4.7: tài khoản nghi bị Google đánh dấu → dòng cảnh báo riêng (kể cả khi đang chạy được / đã hết giờ nghỉ).
      const dd = (a.batThuong || []).length ? danhGiaDanhDau(a.batThuong, bay) : null;
      ra[id] = { ...x, dang, ...(dd && dd.nghi ? { danhDau: { lyDo: dd.lyDo, soLan: dd.soLan, gan: dd.gan } } : {}) };
    }
    return ra;
  }

  /**
   * 1.4.7: Flow báo "hoạt động bất thường" cho tài khoản này → nhớ lần bị báo (trên tài khoản, qua các lần mở app) kèm
   * số việc tài khoản làm xong từ lần trước; vừa thành "nghi bị Google đánh dấu" thì ghi cảnh báo vào nhật ký.
   */
  ghiBatThuong(id) {
    const a = this.o.taiKhoan.tim(id);
    if (!a) return null;
    const bay = this.bayGio();
    const truoc = danhGiaDanhDau(a.batThuong || [], bay);
    const anh = Object.prototype.hasOwnProperty.call(this.xongTuBatThuong, id) ? this.xongTuBatThuong[id] : null;
    const lan = chuanLanBatThuong([...(a.batThuong || []), { luc: bay, anh }], bay);
    this.xongTuBatThuong[id] = 0;
    this.o.taiKhoan.sua(id, { batThuong: lan });
    const sau = danhGiaDanhDau(lan, bay);
    if (sau.nghi && !truoc.nghi) {
      this.log('error', `⚠ "${a.ten}": ${sau.lyDo}. Nên để tài khoản này ở vai "Không dùng" vài ngày rồi thử lại vài ảnh; ` +
        'muốn bỏ cảnh báo thì bấm "Bỏ cảnh báo" ở thẻ tài khoản.');
    }
    this.o.bao();
    return sau;
  }

  /** 1.4.7: người dùng bấm "Bỏ cảnh báo" — xoá các lần bị báo bất thường đã nhớ của tài khoản. */
  boDanhDau(id) {
    const a = this.o.taiKhoan.tim(id);
    if (!a) return { ok: false, loi: 'Không tìm thấy tài khoản' };
    this.o.taiKhoan.sua(id, { batThuong: [] });
    this.log('info', `👤 "${a.ten}": đã bỏ cảnh báo "nghi bị Google đánh dấu".`);
    this.o.bao();
    return { ok: true };
  }

  /** 1.2.9: thư mục lưu video nối từ ảnh RIÊNG của dự án ('' = bỏ, dùng cài đặt chung). */
  datThuMucVideoDuAn(id, thuMuc) {
    const d = this.duAn.find((x) => x.id === id);
    if (!d) return { ok: false, loi: 'Không tìm thấy dự án' };
    d.thuMucVideoAnh = String(thuMuc || '').trim();
    if (!d.thuMucVideoAnh) delete d.thuMucVideoAnh;
    this.luu();
    this.o.bao();
    return { ok: true };
  }

  doiTenDuAn(id, ten) {
    const d = this.duAn.find((x) => x.id === id);
    if (d && String(ten || '').trim()) { d.ten = String(ten).trim(); this.luu(); }
  }
  xoaDuAn(id) {
    if (this.duAn.length <= 1) return { ok: false, loi: 'Phải giữ lại ít nhất một dự án' };
    if (this.viec.some((j) => j.duAn === id && j.trangThai === 'chay')) return { ok: false, loi: 'Dự án đang có việc chạy' };
    // 1.4.14: file của việc trong dự án (để dọn bản tạm trong thư mục dữ liệu app) — gom TRƯỚC khi bỏ việc.
    const fileDuAn = this.viec.filter((j) => j.duAn === id).flatMap((j) => [...(j.files || []), ...(j.thamChieu || [])]).filter((f) => typeof f === 'string');
    this.duAn = this.duAn.filter((d) => d.id !== id);
    this.duAnTamDung.delete(id);
    this.tkFlowDaChay.delete(id);
    this._boGac(id);   // 1.4.9: thôi theo dõi thư mục ảnh của dự án vừa xoá
    this.viec = this.viec.filter((j) => j.duAn !== id);
    // 1.3.6 / 1.4.14: bỏ dự án khỏi các hẹn; hẹn không còn dự án nào → tắt (không tự chuyển sang chạy mọi dự án).
    for (const h of this.henGio) {
      if (!h.duAnDs.includes(id)) continue;
      h.duAnDs = h.duAnDs.filter((x) => x !== id);
      if (!h.duAnDs.length) {
        h.bat = false;
        this.log('warning', `⏰ Đã tắt hẹn giờ ${HG.TEN_CHUC_NANG[h.loai]} lúc ${h.batDau} vì dự án của hẹn vừa bị xoá.`);
      }
    }
    for (const [hid, x] of this.henDangChay) {
      if (!x.duAnDs.includes(id)) continue;
      x.duAnDs = x.duAnDs.filter((y) => y !== id);
      if (!x.duAnDs.length) this.henDangChay.delete(hid);
    }
    this.luu();
    return { ok: true, fileDuAn };
  }

  // ── Thêm việc ────────────────────────────────────────────────────────────
  /**
   * @param p { duAn, loai, prompts:[...], tyLe, thamChieu:[...] (dùng cho mọi prompt),
   *            thamChieuTheoDong:[[...],...] (ảnh thứ i cho prompt thứ i — theo số thứ tự GỐC),
   *            tuSo, denSo (chỉ chạy prompt từ số … đến số …, đếm từ 1),
   *            nhanVatIds:[...] (chế độ Người mẫu), tuNhanVat:bool, soBan, hauTo,
   *            chuoiVideo:{prompt, tyLe} (ảnh xong → tự tạo video từ ảnh đó), chay:bool }
   */
  /** Đọc phần chung của lệnh thêm việc: dự án, prompt được chọn, loại, nơi chạy, chuỗi ảnh → video. */
  _docThem(p) {
    const d = this.duAn.find((x) => x.id === p.duAn) || this.duAn[0];
    const tatCa = (p.prompts || []).map((x) => String(x).trim()).filter(Boolean);
    if (!tatCa.length) return { loi: 'Chưa có prompt nào' };
    // 1.3.0: ô "Chạy prompt số" (vd "98, 303, 305-350"); bài kiểm / bản cũ vẫn gửi tuSo / denSo.
    const coSo = String(p.chonSo || '').trim();
    const chon = coSo ? hd.chonTheoSo(tatCa, coSo) : hd.chonKhoang(tatCa, p.tuSo, p.denSo);
    if (!chon.length) return { loi: `Số prompt không hợp lệ (chỉ có ${tatCa.length} prompt)` };
    // Flow Music chỉ tạo nhạc, và nhạc chỉ tạo ở Flow Music.
    const nen = p.loai === 'nhac' ? 'fmusic' : chuanNen(p.nen) === 'flow' ? 'flow' : 'muse';
    const loai = nen === 'fmusic' ? 'nhac' : p.loai === 'video' ? 'video' : 'anh';
    // Ảnh xong → tự tạo video, chạy ở Muse hoặc Flow tuỳ người dùng chọn (mặc định cùng nền tảng với ảnh).
    // 1.4.6: chuoiVideo.prompts = prompt video RIÊNG từng ảnh (file .txt): ảnh của prompt số N lấy dòng N; ảnh không
    // có dòng riêng thì dùng prompt dùng chung (trống nữa thì prompt video mặc định).
    const pc = p.chuoiVideo, ds = pc && Array.isArray(pc.prompts) ? pc.prompts.map((x) => String(x || '').trim()) : [];
    const cv = loai === 'anh' ? this._chuanChuoi(pc, nen) : null;
    return { d, tatCa, chon, nen, loai, cv };
  }

  /** Chuỗi ảnh → video đã chuẩn hoá (null = không nối video). 1.8.0: boSo = số ảnh KHÔNG nối video (cảnh đã có motion /
   *  footage — Dashboard). */
  _chuanChuoi(pc, nen) {
    const ds = pc && Array.isArray(pc.prompts) ? pc.prompts.map((x) => String(x || '').trim()) : [];
    if (!pc || !(String(pc.prompt || '').trim() || ds.some(Boolean))) return null;
    const boSo = Array.isArray(pc.boSo) ? pc.boSo.map(Number).filter((n) => n > 0) : [];
    return { prompt: String(pc.prompt || '').trim(), prompts: ds.some(Boolean) ? ds : null, tyLe: hd.TY_LE.includes(pc.tyLe) ? pc.tyLe : '',
      nen: pc.nen === 'flow' || pc.nen === 'muse' ? pc.nen : nen, ...(boSo.length ? { boSo: new Set(boSo) } : {}) };
  }

  /** 1.4.6: chuỗi ảnh → video của ảnh mang số `stt`: prompt video riêng (dòng `stt` của file .txt) hoặc dùng chung.
   *  Mỗi việc ảnh chỉ giữ prompt của chính nó (không chép cả danh sách vào mọi việc). */
  _chuoiCho(cv, stt) {
    if (!cv || (cv.boSo && cv.boSo.has(stt))) return null;
    const rieng = (cv.prompts && cv.prompts[stt - 1]) || '';
    return { prompt: rieng || cv.prompt || hd.PROMPT_VIDEO_MAC_DINH, tyLe: cv.tyLe, nen: cv.nen, ...(rieng ? { rieng: true } : {}) };
  }

  /**
   * 1.4.2 — Quét thư mục: prompt nào ĐÃ CÓ kết quả thì khỏi làm lại (lần chạy trước bị dừng / mất lịch sử, thư mục còn
   * 001…261 nhưng thiếu 253, 254…). 1.4.3: thư mục quét là thư mục người dùng CHỌN khi bấm "Quét thư mục"
   * (d.thuMucQuet[loai]); chưa chọn thì là thư mục lưu của dự án. Một số được coi là đã có khi thư mục đó có file khớp
   * mẫu tên của số đó, hoặc file cùng loại mang số đó ("253.jpg", "0253.png", "anh_253.jpg", "253 (2).jpg"…); hoặc dự án
   * có việc cùng loại, cùng số đang chờ / đang chạy, hay đã xong mà file còn nằm trong thư mục đó. Trang Tạo ảnh có
   * "Ảnh xong → tự tạo video": ảnh đã có mà video chưa có → chỉ tạo video từ ảnh có sẵn.
   * Không có prompt → chỉ tóm tắt thư mục (số đã có, số bị sót).
   * → {ok, thuMuc, chon, tai, coSan, dangCho, thieu, chiVideo:[{stt, anh}], soCo:[số có file], lo:[số bị sót], viDu}
   */
  quetDaCo(p) {
    let r;
    if ((p.prompts || []).some((x) => String(x).trim())) {
      r = this._docThem(p);
      if (r.loi) return { ok: false, loi: r.loi };
    } else {
      const d = this.duAn.find((x) => x.id === p.duAn) || this.duAn[0];
      r = { d, chon: [], loai: p.loai === 'nhac' ? 'nhac' : p.loai === 'video' ? 'video' : 'anh', cv: null };
    }
    const { d, chon, loai, cv } = r;
    const c = this.cd(d.id);
    // Danh sách file mỗi thư mục (đọc một lần) + chỉ mục theo tên bỏ đuôi / " (2)" / "_2" và theo số trong tên, để thư
    // mục hàng chục nghìn file vẫn quét nhanh (không thử biểu thức với từng file cho từng prompt).
    const ds = new Map();
    const dsFile = (thuMuc) => {
      if (!ds.has(thuMuc)) {
        const tep = (this.o.dsFile && this.o.dsFile(thuMuc)) || [];
        const chiMuc = new Map(), theoSoFile = {};
        for (const f of tep) {
          const b = f.replace(/\.[^./]+$/, '').toLowerCase(), b1 = b.replace(/_\d+$/, '');
          for (const k of new Set([b, b1, b.replace(/ \(\d+\)$/, ''), b1.replace(/ \(\d+\)$/, '')])) {
            if (!chiMuc.has(k)) chiMuc.set(k, []);
            chiMuc.get(k).push(f);
          }
          // Số trong tên: chỉ file nằm ngay trong thư mục (không xét thư mục con), đúng đuôi của loại.
          if (f.includes('/')) continue;
          const duoi = (/\.([^.]+)$/.exec(f) || [])[1];
          const l = duoi && Object.keys(hd.DUOI_LOAI).find((x) => hd.DUOI_LOAI[x].includes(duoi.toLowerCase()));
          const so = l && hd.soTuTen(f.replace(/\.[^.]+$/, ''));
          if (!so) continue;
          const m = theoSoFile[l] || (theoSoFile[l] = new Map());
          if (!m.has(so)) m.set(so, []);
          m.get(so).push(f);
        }
        ds.set(thuMuc, { tep, chiMuc, theoSoFile });
      }
      return ds.get(thuMuc);
    };
    const tai = (l) => (l === 'nhac' ? c.taiNhac : l === 'video' ? c.taiVideo : c.taiAnh);
    const noiLuu = (l) => (tai(l) ? this.thuMucRa(l, d.id) : this.thuMucTamDuAn(d.id));
    const mauCua = (l) => (l === 'nhac' ? c.tenNhac : l === 'video' ? c.tenVideo : c.tenAnh);
    const daChon = d.thuMucQuet && d.thuMucQuet[loai];
    const goc = daChon || noiLuu(loai);
    const trong = (f, thuMuc) => {
      const rel = path.relative(thuMuc, f);
      return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel);
    };
    /** File đã có của (loại, số) trong thư mục `thuMuc` theo `mau`, hoặc theo số trong tên ('' = chưa có). */
    const timFile = (l, viec, thuMuc, mau) => {
      const job = { loai: l, so: viec.stt, ...viec };
      const re = hd.mauKhopFile(d, job, l, mau);
      const { tep, chiMuc, theoSoFile } = dsFile(thuMuc);
      // Mẫu có {ngay} → không biết trước tên, thử từng file; còn lại tra chỉ mục theo đúng tên mong đợi.
      const ung = /\{ngay\}/.test(String(mau || '')) ? tep
        : chiMuc.get(hd.tenFile(d, job, 'image/png', 0, mau).replace(/\.[^./]+$/, '').toLowerCase()) || [];
      const f = ung.find((x) => re.test(x)) || ((theoSoFile[l] && theoSoFile[l].get(viec.stt)) || [])[0];
      return f ? path.join(thuMuc, ...f.split('/')) : '';
    };
    /** Việc cùng loại, cùng số trong dự án: 'cho' (đang chờ / chạy / dừng), file còn (trong `thuMuc`) của việc đã xong. */
    const theoSo = new Map();
    for (const j of this.viec) {
      if (j.duAn !== d.id) continue;
      const k = `${j.loai}#${j.stt}`;
      if (!theoSo.has(k)) theoSo.set(k, []);
      theoSo.get(k).push(j);
    }
    const viecCo = (l, stt, thuMuc) => {
      let f = '';
      for (const j of theoSo.get(`${l}#${stt}`) || []) {
        if (j.trangThai === 'cho' || j.trangThai === 'chay' || j.trangThai === 'dung') return { cho: true };
        const x = j.trangThai === 'xong' && j.files && j.files[0];
        if (x && trong(x, thuMuc) && this.o.tonTai(x)) f = f || x;
      }
      return { file: f };
    };
    /** Video nối từ ảnh `anh` được lưu ở đâu / tên gì — như _ketThucViec. */
    const noiVideoTuAnh = (anh) => {
      if (!tai('video')) return { goc: this.thuMucTamDuAn(d.id), mau: c.tenVideo };
      if (d.thuMucVideoAnh) return { goc: d.thuMucVideoAnh, mau: '{tenAnh}' };
      if (c.videoCanhAnh) return { goc: path.dirname(anh), mau: '{tenAnh}' };
      if (c.thuMucVideoAnh) return { goc: c.thuMucVideoAnh, mau: '{tenAnh}' };
      return { goc: this.thuMucRa('video', d.id), mau: c.tenVideo };
    };
    const soCo = [...((dsFile(goc).theoSoFile[loai] || new Map()).keys())].sort((x, y) => x - y);
    const coSet = new Set(soCo), lo = [];
    for (let n = 1; n < (soCo[soCo.length - 1] || 0) && lo.length < 5000; n++) if (!coSet.has(n)) lo.push(n);
    const sau = (soCo[soCo.length - 1] || 0) + 1;
    const kq = { ok: true, thuMuc: goc, chon: !!daChon, tai: tai(loai), coSan: [], dangCho: [], thieu: [], chiVideo: [], soCo, lo,
      viDu: path.join(noiLuu(loai), ...hd.tenFile(d, { loai, so: sau, stt: sau }, { video: 'video/mp4', nhac: 'audio/mpeg' }[loai] || 'image/png', 0, mauCua(loai)).split('/')) };
    for (const { prompt, stt } of chon) {
      const tham = [...(p.thamChieu || []), ...((p.thamChieuTheoDong && p.thamChieuTheoDong[stt - 1]) || [])];
      const v = viecCo(loai, stt, goc);
      if (v.cho) { kq.dangCho.push(stt); continue; }
      const f = v.file || timFile(loai, { stt, prompt, thamChieu: tham }, goc, mauCua(loai));
      if (!f) { kq.thieu.push(stt); continue; }
      if (cv && !(cv.boSo && cv.boSo.has(stt))) {
        const nv = noiVideoTuAnh(f);
        const vv = viecCo('video', stt, nv.goc);
        if (vv.cho) { kq.dangCho.push(stt); continue; }
        if (!vv.file && !timFile('video', { stt, prompt: this._chuoiCho(cv, stt).prompt, thamChieu: [f] }, nv.goc, nv.mau)) {
          kq.chiVideo.push({ stt, anh: f });
          continue;
        }
      }
      kq.coSan.push(stt);
    }
    return kq;
  }

  /** 1.4.3: thư mục người dùng chọn để quét (nút "Quét thư mục") cho một loại của dự án — file mới cũng lưu vào đó và
   *  công tắc "Bỏ qua số đã có file" tự bật. thuMuc rỗng = bỏ chọn, quét lại thư mục lưu. */
  datThuMucQuet(id, loai, thuMuc) {
    const d = this.duAn.find((x) => x.id === id);
    if (!d) return { ok: false, loi: 'Không tìm thấy dự án' };
    const l = loai === 'video' || loai === 'nhac' ? loai : 'anh';
    const t = String(thuMuc || '').trim();
    d.thuMucQuet = { ...(d.thuMucQuet || {}) };
    if (t) d.thuMucQuet[l] = t;
    else delete d.thuMucQuet[l];
    if (!Object.keys(d.thuMucQuet).length) delete d.thuMucQuet;
    let doiMau = '';
    if (t) {
      const doi = { [KHOA_THU_MUC[l]]: t, boQuaDaCo: true };
      // File có sẵn đặt tên chỉ bằng số ("253.jpg") mà mẫu tên đang tạo thư mục con / tên khác ("{duAn}/{duAn}_{so}")
      // → đổi mẫu thành {stt} để file mới nằm cùng chỗ, cùng kiểu tên với file làm dở.
      const KHOA_MAU = { anh: 'tenAnh', video: 'tenVideo', nhac: 'tenNhac' };
      const so = ((this.o.dsFile && this.o.dsFile(t)) || []).filter((f) => !f.includes('/') && hd.DUOI_LOAI[l].includes((/\.([^.]+)$/.exec(f) || [])[1]?.toLowerCase()));
      const chiSo = so.filter((f) => /^\d+( \(\d+\))?(_\d+)?\.[^.]+$/.test(f)).length;
      const mau = this.cd(d.id)[KHOA_MAU[l]];
      if (chiSo && chiSo * 2 >= so.length && !/^\d+$/.test(hd.tenFile(d, { loai: l, so: 7, stt: 7 }, 'image/png', 0, mau).replace(/\.[^.]+$/, ''))) {
        doi[KHOA_MAU[l]] = '{stt}';
        doiMau = ` Mẫu tên ${TEN_LOAI[l]} đổi từ "${mau}" thành "{stt}" cho giống file có sẵn (vd 254.${(/\.([^.]+)$/.exec(so[0]) || [])[1] || 'png'}).`;
      }
      this.datCaiDat(doi, d.id);
    }
    this.log('info', t ? `🔎 "${d.ten}": quét ${TEN_LOAI[l]} ở thư mục "${t}" — file ${TEN_LOAI[l]} mới cũng lưu vào đây.${doiMau}` : `🔎 "${d.ten}": bỏ thư mục quét ${TEN_LOAI[l]}, quét lại thư mục lưu.`);
    this.luu();
    this.o.bao();
    return { ok: true, thuMuc: t, doiMau: doiMau.trim() };
  }

  // ── 1.4.9: "Tạo video từ thư mục ảnh" THEO DÕI thư mục ─────────────────────
  /**
   * Đăng ký theo dõi thư mục ảnh cho một dự án (trang Tạo video, công tắc "Theo dõi thư mục", gọi ngay sau khi Tạo).
   * Ảnh đã có lúc đăng ký (`anhDaCo` — danh sách giao diện vừa tạo việc; không gửi thì mọi ảnh đang có) không làm lại;
   * ảnh MỚI về sau ghi xong là thành việc video (quetTheoDoi).
   * @param p { duAn, thuMuc, anhDaCo?:[đường dẫn], prompt (dùng chung), prompts (dòng riêng ảnh i ↔ dòng i, có thể null),
   *            thamSo: { nen, tyLe, soBan, hauTo, nhanVatIds, tuNhanVat }, tuChay (đăng ký bằng "Tạo & chạy") }
   */
  theoDoiThuMuc(p) {
    const d = this.duAn.find((x) => x.id === (p && p.duAn));
    if (!d) return { ok: false, loi: 'Không tìm thấy dự án' };
    const thuMuc = String(p.thuMuc || '').trim();
    const doc = thuMuc ? TD.docThuMuc(thuMuc, new Set()) : null;
    if (!doc) return { ok: false, loi: 'Không đọc được thư mục ảnh' };
    const daCo = Array.isArray(p.anhDaCo) ? p.anhDaCo.map(String) : doc.ds;
    const ts = p.thamSo || {};
    const ds = Array.isArray(p.prompts) ? p.prompts.map((x) => String(x || '').trim()) : [];
    this._boGac(d.id);
    d.theoDoi = {
      thuMuc, prompt: String(p.prompt || '').trim(), prompts: ds.some(Boolean) ? ds : null,
      thamSo: { nen: chuanNen(ts.nen) === 'flow' ? 'flow' : 'muse', tyLe: hd.TY_LE.includes(ts.tyLe) ? ts.tyLe : '',
        soBan: Math.max(1, Math.min(10, parseInt(ts.soBan, 10) || 1)), hauTo: String(ts.hauTo || ''),
        nhanVatIds: Array.isArray(ts.nhanVatIds) ? ts.nhanVatIds.map(String) : [], tuNhanVat: !!ts.tuNhanVat },
      tuChay: !!p.tuChay, daCo: [...new Set(daCo)], soDaThem: 0, batDauLuc: this.bayGio()
    };
    this._ganGac(d);
    this.log('info', `📂 "${d.ten}": theo dõi thư mục "${thuMuc}" — ảnh mới thêm vào sẽ tự tạo video ${TEN_NEN[d.theoDoi.thamSo.nen]}` +
      ` (${d.theoDoi.daCo.length} ảnh đã có không làm lại)${d.theoDoi.tuChay ? '' : '; dự án chưa chạy — bấm Chạy để tạo'}.`);
    this.luu();
    this.quetTheoDoi(d.id);   // ghi nhận ảnh lần đầu (ảnh mới phải đứng yên qua 2 lần quét mới nhận)
    return { ok: true, theoDoi: this._tomTatTheoDoi(d) };
  }

  boTheoDoiThuMuc(id) {
    const d = this.duAn.find((x) => x.id === id);
    if (!d || !d.theoDoi) return { ok: false, loi: 'Dự án không theo dõi thư mục nào' };
    this.log('info', `📂 "${d.ten}": thôi theo dõi thư mục "${d.theoDoi.thuMuc}" (đã thêm ${d.theoDoi.soDaThem || 0} video từ ảnh mới).`);
    delete d.theoDoi;
    this._boGac(id);
    this.luu();
    return { ok: true };
  }

  /** Có dự án đang theo dõi thư mục mà ảnh mới sẽ TỰ CHẠY — "Tắt máy khi xong" không tắt máy. */
  coTheoDoiTuChay() { return this.duAn.some((d) => d.theoDoi && d.theoDoi.tuChay); }

  _tomTatTheoDoi(d) {
    const t = d.theoDoi;
    return { thuMuc: t.thuMuc, tuChay: !!t.tuChay, soDaThem: t.soDaThem || 0, soAnhDaCo: (t.daCo || []).length,
      nen: t.thamSo && t.thamSo.nen, rieng: !!t.prompts, quetLuc: this._quetLuc[d.id] || 0, mat: this._theoDoiMat.has(d.id) };
  }

  _ganGac(d) {
    this._boGac(d.id, true);
    const id = d.id;
    this._gac.set(id, TD.gacThuMuc(d.theoDoi.thuMuc, () => this.quetTheoDoi(id)));
  }

  _boGac(id, giuTrangThai) {
    const dong = this._gac.get(id);
    if (dong) dong();
    this._gac.delete(id);
    if (!giuTrangThai) { this._theoDoiTruoc.delete(id); this._theoDoiMat.delete(id); delete this._quetLuc[id]; }
  }

  /** Quét thư mục theo dõi (mọi dự án, hoặc chỉ dự án `chiId`). @returns số việc video đã thêm */
  quetTheoDoi(chiId) {
    let n = 0;
    for (const d of this.duAn) {
      if (!d.theoDoi || (chiId && d.id !== chiId)) continue;
      try { n += this._quetMot(d); } catch (err) { this.log('error', `❌ Theo dõi thư mục "${d.theoDoi && d.theoDoi.thuMuc}": ${err.message}`); }
    }
    if (n === 0 && this.duAn.some((d) => d.theoDoi)) this.o.bao();   // "quét lúc …" trên giao diện
    return n;
  }

  _quetMot(d) {
    const td = d.theoDoi, bay = this.bayGio();
    const doc = TD.docThuMuc(td.thuMuc, new Set(td.daCo));
    this._quetLuc[d.id] = bay;
    if (!doc) {
      if (!this._theoDoiMat.has(d.id)) {
        this._theoDoiMat.add(d.id);
        this._theoDoiTruoc.delete(d.id);
        this.log('warning', `📂 "${d.ten}": không thấy thư mục theo dõi "${td.thuMuc}" — vẫn theo dõi, thư mục có lại thì app chạy tiếp.`);
      }
      return 0;
    }
    if (this._theoDoiMat.delete(d.id)) {
      this.log('info', `📂 "${d.ten}": thư mục "${td.thuMuc}" đã có lại — theo dõi tiếp.`);
      this._ganGac(d);
    }
    const { moi, truoc } = TD.chonAnhMoi(doc.ung, this._theoDoiTruoc.get(d.id), bay);
    this._theoDoiTruoc.set(d.id, truoc);
    return moi.length ? this._themTuTheoDoi(d, doc.ds, moi) : 0;
  }

  /** Ảnh mới → việc video, đi ĐÚNG đường thêm việc của "Tạo video từ thư mục ảnh" (them + thamChieuTheoDong).
   *  1.4.10: ảnh đặt tên theo số ("016.jpg") → việc số 16, prompt số 16 (dòng riêng 16 → dùng chung → mặc định) — ảnh tạo
   *  không theo thứ tự cũng không lệch. Tên ảnh không có số → ảnh thứ i (xếp theo tên) ↔ số i như trước. */
  _themTuTheoDoi(d, ds, moi) {
    const td = d.theoDoi;
    const g = hd.ghepThuMucAnh(ds, (n) => TD.promptCho(n - 1, td.prompt, td.prompts));
    const viTri = moi.map((a) => g.so[ds.indexOf(a)]).filter((x) => x > 0).sort((a, b) => a - b);
    td.daCo = [...td.daCo, ...moi];
    const truoc = this.viec.length;
    const r = this.them({ ...td.thamSo, duAn: d.id, loai: 'video', prompts: g.prompts, soTheoAnh: g.theoTen,
      thamChieu: [], thamChieuTheoDong: g.theoDong, chonSo: viTri.join(', '), boQuaDaCo: false, chuoiVideo: null, chay: false });
    if (!r.ok) {
      this.log('error', `❌ 📂 "${d.ten}": không thêm được video cho ${moi.length} ảnh mới: ${r.loi}`);
      this.luu();
      return 0;
    }
    const moiViec = this.viec.slice(truoc);
    td.soDaThem = (td.soDaThem || 0) + moiViec.length;
    const so = moiViec.map((j) => j.so).sort((a, b) => a - b);
    this.log('info', `📂 Thư mục "${path.basename(td.thuMuc)}": thêm ${moi.length} ảnh mới → ${moiViec.length} video (#${hd.gonSo(so).replace(/, /g, ', #')})`);
    if (td.tuChay && !this.duAnChay.has(d.id) && this.chayDuAn(d.id, true)) {
      this.log('info', `▶ 📂 "${d.ten}": ảnh mới trong thư mục theo dõi — tự chạy lại dự án.`);
    }
    this.luu();
    return moiViec.length;
  }

  them(p) {
    const r = this._docThem(p);
    if (r.loi) return { ok: false, loi: r.loi };
    const { d, tatCa, nen, loai, cv } = r;
    let { chon } = r;
    const soBan = Math.max(1, Math.min(10, parseInt(p.soBan, 10) || 1));
    // 1.4.2: "Bỏ qua số đã có file trong thư mục" (gửi kèm, hoặc theo cài đặt dự án).
    const boQua = p.boQuaDaCo !== undefined ? !!p.boQuaDaCo : !!this.cd(d.id).boQuaDaCo;
    let q = null;
    // 1.8.0 (Dashboard): chiTuAnhCo = chỉ tạo video từ ảnh ĐÃ CÓ trong thư mục, không tạo ảnh mới (mục Tạo ảnh đang tắt).
    if (p.chiTuAnhCo && !(boQua && cv)) return { ok: false, loi: 'Chỉ tạo video từ ảnh có sẵn cần bật "Bỏ qua số đã có" và prompt video' };
    if (boQua) {
      q = this.quetDaCo(p);
      const thieu = new Set(q.thieu);
      chon = p.chiTuAnhCo ? [] : chon.filter((x) => thieu.has(x.stt));
      if (!chon.length && !q.chiVideo.length) {
        const loi = `Mọi prompt được chọn đã có ${TEN_LOAI[loai]} trong thư mục${q.dangCho.length ? ' hoặc đang chờ trong hàng đợi' : ''} — không còn số nào cần làm`;
        this.log('info', `🔎 "${d.ten}": ${loi} (đã có ${q.coSan.length}, đang chờ ${q.dangCho.length}).`);
        return { ok: false, loi, boQua: q.coSan.length + q.dangCho.length };
      }
    }
    const moi = [];
    for (const { stt, anh } of (q ? q.chiVideo : [])) {
      // Ảnh đã có trong thư mục, video của nó chưa có → chỉ tạo video từ ảnh đó (lưu như video nối từ ảnh).
      const v = this._viecMoi(d, { nen: cv.nen, loai: 'video', prompt: this._chuoiCho(cv, stt).prompt, stt, so: stt, tyLe: cv.tyLe || p.tyLe, thamChieu: [anh] });
      v.anhCoSan = true;
      v.henLoai = 'anh';
      moi.push(v);
    }
    for (const { prompt: pr, stt } of chon) {
      const text = p.hauTo ? `${pr} ${String(p.hauTo).trim()}` : pr;
      let nv = (p.nhanVatIds || []).filter((id) => this.nhanVat.some((n) => n.id === id));
      if (!nv.length && p.tuNhanVat) nv = hd.timNhanVat(pr, this.nhanVat).map((n) => n.id);
      const thamChieu = [...(p.thamChieu || []), ...((p.thamChieuTheoDong && p.thamChieuTheoDong[stt - 1]) || [])];
      for (let b = 0; b < soBan; b++) {
        // 1.4.10: video từ thư mục ảnh đặt tên theo số ("016.jpg") → số việc trong hàng đợi = số ảnh (#016), như video nối từ ảnh.
        moi.push(this._viecMoi(d, { nen, loai, prompt: text, stt, ...(p.soTheoAnh && b === 0 ? { so: stt } : {}), tyLe: p.tyLe, thamChieu, nhanVat: nv, chuoi: this._chuoiCho(cv, stt) }));
      }
    }
    this.viec.push(...moi);
    this.luu();
    if (q) {
      // Số bị bỏ sót (nhỏ hơn số lớn nhất đã có) làm trước, rồi làm tiếp các prompt chưa làm — hàng đợi theo thứ tự số.
      const cao = Math.max(0, ...q.coSan, ...q.chiVideo.map((x) => x.stt));
      const lo = chon.filter((x) => x.stt < cao).map((x) => x.stt), sau = chon.filter((x) => x.stt > cao).map((x) => x.stt);
      this.log('info', `🔎 Quét thư mục "${q.thuMuc}": đã có ${q.coSan.length}${q.dangCho.length ? `, đang chờ ${q.dangCho.length}` : ''} → bỏ qua` +
        `${q.coSan.length + q.dangCho.length ? ` (số ${hd.gonSo([...q.coSan, ...q.dangCho].sort((a, b) => a - b))})` : ''}; làm ${chon.length} số còn thiếu` +
        `${lo.length ? ` — bị sót ${lo.length} (số ${hd.gonSo(lo)})` : ''}${sau.length ? `${lo.length ? ', rồi' : ' —'} làm tiếp ${sau.length} prompt chưa làm (số ${hd.gonSo(sau)})` : ''}` +
        `${q.chiVideo.length ? ` + ${q.chiVideo.length} video từ ảnh có sẵn (số ${hd.gonSo(q.chiVideo.map((x) => x.stt))})` : ''}.`);
    }
    const nAnh = moi.length - (q ? q.chiVideo.length : 0);
    const khoang = chon.length < tatCa.length ? ` (prompt ${chon.length ? hd.gonSo(chon.map((x) => x.stt)) : '—'})` : '';
    if (nAnh) {
      this.log('info', `➕ Thêm ${nAnh} việc ${TEN_LOAI[loai]} ${TEN_NEN[nen]}${khoang} vào "${d.ten}"` +
        (cv ? ` — ảnh xong sẽ tự tạo video ở ${TEN_NEN[cv.nen]}${cv.prompts ? ` (prompt video riêng từng ảnh: ${chon.filter((x) => cv.prompts[x.stt - 1]).length}/${chon.length} ảnh có dòng riêng)` : ''}` : ''));
    }
    if (q && q.chiVideo.length) this.log('info', `➕ Thêm ${q.chiVideo.length} việc video ${TEN_NEN[cv.nen]} từ ảnh đã có vào "${d.ten}"`);
    if (p.chay) this.chayDuAn(d.id);
    return { ok: true, so: moi.length, boQua: q ? q.coSan.length + q.dangCho.length : 0 };
  }

  /** Số thứ tự RIÊNG theo loại (1.3.0): 350 ảnh là #1–#350, video cũng đếm từ #1. `so` cho trước (video
   *  nối từ ảnh mang đúng số của ảnh) thì dùng số đó nếu dự án chưa có việc cùng loại mang số này. */
  _soMoi(d, loai, muon) {
    d.soLoai = d.soLoai || {};
    const k = LOAI.includes(loai) ? loai : 'anh';
    if (muon > 0 && !this.viec.some((j) => j.duAn === d.id && j.loai === k && j.so === muon)) {
      d.soLoai[k] = Math.max(d.soLoai[k] || 0, muon);
      return muon;
    }
    d.soLoai[k] = (d.soLoai[k] || 0) + 1;
    return d.soLoai[k];
  }

  _viecMoi(d, v) {
    const so = this._soMoi(d, v.loai, v.so);
    return {
      id: this.idMoi++, nen: chuanNen(v.nen), duAn: d.id, so, stt: v.stt || so, loai: v.loai,
      prompt: v.prompt, tyLe: hd.TY_LE.includes(v.tyLe) ? v.tyLe : '9:16', thamChieu: v.thamChieu || [],
      nhanVat: v.nhanVat || [], chuoi: v.chuoi || null, tuAnh: v.tuAnh || 0,
      trangThai: 'cho', buoc: '', thread: '', taiKhoan: '', files: [], tam: false, loi: '', thu: 0,
      taoLuc: Date.now(), batDauLuc: 0, xongLuc: 0
    };
  }

  /** Ảnh vừa xong có hẹn "tự tạo video" → thêm việc video dùng ảnh đó làm khung đầu (chỉ một lần). */
  _noiVideo(j, d) {
    if (j.loai !== 'anh' || !j.chuoi || j.daNoiVideo || !j.files[0]) return;
    j.daNoiVideo = true;
    const nen = j.chuoi.nen || j.nen || 'muse';
    const v = this._viecMoi(d, { nen, loai: 'video', prompt: j.chuoi.prompt, stt: j.stt, so: j.so, tyLe: j.chuoi.tyLe || j.tyLe,
      thamChieu: [j.files[0]], tuAnh: j.id });
    // Ảnh do Flow tạo, video cũng chạy Flow cùng tài khoản → dùng luôn ảnh trong kho Flow (khỏi tải lên lại).
    if (j.flowTen) v.flowAnh = { ...j.flowTen, file: j.files[0] };
    if (j.chayRieng) v.chayRieng = true;   // ảnh được bấm Chạy riêng → video của nó cũng chạy luôn
    v.henLoai = 'anh';   // 1.3.6: ảnh chạy theo hẹn giờ Tạo ảnh → video nối từ nó chạy tiếp trong cùng lượt hẹn
    this.viec.push(v);
    this.log('info', `🎬 Ảnh #${j.so} (${TEN_NEN[j.nen || 'muse']}) xong → thêm video #${v.so} chạy ở ${TEN_NEN[nen]} từ ảnh đó`);
  }

  /** Việc cần dọn khi DỰ ÁN chạy hết hàng chờ (theo tuỳ chọn của dự án): chat Muse của việc đã xong, dự án Flow đã dùng. */
  _canDonDep(duAnId) {
    const muse = new Map(), c = this.cd(duAnId);
    if (c.xoaChatKhiXong) {
      for (const j of this.viec) {
        if (j.duAn !== duAnId || (j.nen || 'muse') !== 'muse' || j.trangThai !== 'xong' || !j.thread || !j.taiKhoan) continue;
        if (!muse.has(j.taiKhoan)) muse.set(j.taiKhoan, []);
        muse.get(j.taiKhoan).push({ id: j.id, thread: j.thread });
      }
    }
    const flow = c.xoaDuAnFlowKhiXong ? [...(this.tkFlowDaChay.get(duAnId) || [])] : [];
    this.tkFlowDaChay.delete(duAnId);
    return muse.size || flow.length ? { muse, flow, duAn: duAnId } : null;
  }

  /** Dự án Flow (của dự án `duAnId` trên tài khoản) đã bị xoá → ảnh trên Flow không còn để video Flow dùng lại. */
  boFlowTen(tkId, duAnId) {
    for (const j of this.viec) {
      if (duAnId && j.duAn !== duAnId) continue;
      if (j.flowTen && j.flowTen.tk === tkId) j.flowTen = null;
      if (j.flowAnh && j.flowAnh.tk === tkId) delete j.flowAnh;
    }
    if (duAnId) this.datFlowUrl(duAnId, tkId, '');
    this.luu();
  }

  /** Bỏ đường dẫn chat Muse của các việc (chat đã bị xoá trên Muse). */
  boThread(ids) {
    for (const j of this.viec) if (ids.includes(j.id) && j.trangThai !== 'chay') j.thread = '';
    this.luu();
  }

  /**
   * Tạo lại: về hàng chờ, xoá chat cũ (gửi lại prompt mới tinh).
   * @param chay  1.3.0: chạy luôn các việc này (dự án đang nghỉ thì chỉ chạy riêng các việc này).
   */
  taoLai(ids, chay) {
    let n = 0;
    const lai = [];
    for (const j of this.viec) {
      if (!ids.includes(j.id) || j.trangThai === 'chay') continue;
      // Flow Music: bỏ luôn phiên đã tạo (nhacPhien) — Tạo lại là tạo bài mới.
      Object.assign(j, { trangThai: 'cho', buoc: '', thread: '', nhacPhien: null, taiKhoan: '', loi: '', thu: 0, tkLoi: [], vongTk: 0, batDauLuc: 0, xongLuc: 0, vongLai: 0 });
      lai.push(j);
      n++;
    }
    if (chay && lai.length) this._chayRieng(lai);
    this.luu();
    return n;
  }

  /**
   * 1.8.0 (Dashboard): đặt lại "ảnh xong → tự tạo video" cho các ảnh CHƯA xong của dự án (chờ / đang chạy / đã dừng / lỗi):
   * pc = chuỗi như them({chuoiVideo}) hoặc null (thôi nối video). Ảnh đã xong không đụng tới.
   */
  ganChuoiVideo(duAnId, pc) {
    const cv = this._chuanChuoi(pc, 'muse');
    let n = 0;
    for (const j of this.viec) {
      if (j.duAn !== duAnId || j.loai !== 'anh' || j.daNoiVideo || !['cho', 'chay', 'dung', 'loi'].includes(j.trangThai)) continue;
      const moi = cv ? this._chuoiCho({ ...cv, nen: cv.nen || j.nen }, j.stt) : null;
      if (JSON.stringify(moi) !== JSON.stringify(j.chuoi || null)) { j.chuoi = moi; n++; }
    }
    if (n) this.luu();
    return n;
  }

  /** 1.8.0 (Dashboard bật lại một mục): việc "Đã dừng" về hàng chờ, chạy theo dự án (không chen lên đầu như Chạy riêng). */
  tiepViec(ids) {
    let n = 0;
    for (const j of this.viec) if (ids.includes(j.id) && j.trangThai === 'dung') { Object.assign(j, { trangThai: 'cho', buoc: '' }); n++; }
    if (n) { this.luu(); this._vong(); this.o.bao(); }
    return n;
  }

  /**
   * 1.3.0 — DỪNG RIÊNG từng việc (vd dừng ảnh số 3, 9 ảnh còn lại chạy tiếp): việc đang chờ / đang chạy →
   * "Đã dừng", không chạy nữa cho tới khi bấm Chạy ở việc đó. Việc Muse / Flow Music đang chạy: dừng đúng luồng
   * của nó, giữ chat để lúc chạy lại lấy tiếp kết quả. Việc Flow đang chạy trong một mẻ: bỏ kết quả của
   * riêng việc đó (Flow vẫn tạo nốt trên trang Flow), cả mẻ đều dừng thì dừng hẳn tab Flow đó.
   */
  dungViec(ids) {
    let n = 0;
    for (const j of this.viec) {
      if (!ids.includes(j.id)) continue;
      if (j.trangThai === 'cho') {
        Object.assign(j, { trangThai: 'dung', buoc: '', uuTienLuc: 0 });
        delete j.chayRieng;
        n++;
      } else if (j.trangThai === 'chay') {
        const x = this.luong.find((y) => y.luong.nen === 'flow' ? (y.luong.dsViec || []).includes(j) : y.luong.viec === j);
        delete j.chayRieng;
        if (x && x.luong.nen === 'flow') {
          Object.assign(j, { trangThai: 'dung', buoc: '', uuTienLuc: 0 });
          if ((x.luong.dsViec || []).every((v) => v.trangThai !== 'chay')) x.luong.dung();
        } else if (x) {
          j.dungTay = true;      // _ketThuc nhận {dung} từ luồng → 'dung' thay vì về hàng chờ
          x.luong.dung();
        } else Object.assign(j, { trangThai: 'dung', buoc: '' });
        n++;
      }
    }
    if (n) this.log('warning', `⏹ Đã dừng ${n} việc — bấm Chạy ở việc đó để chạy tiếp.`);
    this.luu();
    return n;
  }

  /** Luồng đang chạy việc j (Flow: mẻ có j). */
  /**
   * 1.5.2 — nhớ các chat Muse việc đã chạy (j.chatCu, mới nhất cuối, tối đa 10). Việc chuyển tài khoản / Tạo lại thì
   * j.thread bị xoá nhưng chat cũ vẫn có thể ra video muộn → người dùng mở lại xem, tải video từ chat đó (taiTuChat).
   */
  _nhoChat(j, thread, tk) {
    if (!thread || !tk || /\/thread\/new\b/.test(thread)) return;
    const ds = (j.chatCu || []).filter((c) => c.thread !== thread);
    ds.push({ tk, thread, luc: Date.now() });
    j.chatCu = ds.slice(-10);
  }

  /** Chat của việc (cũ → mới) — gồm chat đang dùng. */
  dsChat(j) {
    const ds = [...(j.chatCu || [])];
    if (j.thread && j.taiKhoan && !ds.some((c) => c.thread === j.thread) && !/\/thread\/new\b/.test(j.thread)) ds.push({ tk: j.taiKhoan, thread: j.thread, luc: j.guiLuc || j.batDauLuc || 0 });
    return ds;
  }

  /**
   * 1.5.2 — người dùng bấm "Tải video về" ở một chat của việc (thường là chat cũ: quá giờ chờ rồi chuyển tài khoản, sau đó
   * Muse vẫn tạo xong). Mở chat đó bằng luồng tạm của đúng tài khoản (chỉ kiểm, KHÔNG gửi), có kết quả thì lưu như việc
   * xong bình thường (tên theo mẫu, Drive, nối video). Việc đang chạy ở chỗ khác thì bỏ lần chạy đó (không tải trùng).
   */
  async taiTuChat(id, thread) {
    const j = this.viec.find((v) => v.id === id);
    if (!j) return { ok: false, loi: 'Không thấy việc' };
    if ((j.nen || 'muse') !== 'muse') return { ok: false, loi: 'Chỉ việc chạy trên Muse mới tải từ chat được' };
    const chat = this.dsChat(j).find((c) => c.thread === thread);
    if (!chat) return { ok: false, loi: 'Việc này không có chat đó' };
    const tk = this.o.taiKhoan.tim(chat.tk);
    if (!tk) return { ok: false, loi: 'Tài khoản của chat này đã bị xoá' };
    if (!this._taiChat) this._taiChat = new Set();
    if (this._taiChat.has(j.id)) return { ok: false, loi: 'Đang tải từ chat của việc này — chờ chút' };
    this._taiChat.add(j.id);
    const l = this.o.taoLuong(tk, 'kiem', null);
    const cd = this.cd(j.duAn);
    this.log('info', `📥 #${j.so}: mở chat ở "${tk.ten}" để tải ${TEN_LOAI[j.loai] || 'ảnh'} (không gửi lại prompt) — ${thread}`);
    let r;
    try {
      r = await l.chay({ ...j, thread, taiKhoan: tk.id, files: [] }, {
        tinNhan: '', files: [], png: cd.png, chiKiem: true, choToiDaGiay: KIEM_GIAY, choChuGiay: 24 * 3600,
        choGui: async () => {}, capNhat: () => {}
      });
    } catch (err) { r = { ok: false, loi: err.message }; } finally {
      this._taiChat.delete(j.id);
      try { this.o.huyLuong(l); } catch (_) { /* cửa sổ đã đóng */ }
    }
    if (!this.viec.includes(j)) return { ok: false, loi: 'Việc đã bị xoá' };
    if (!r.ok) {
      const loi = r.chuaXong ? (r.dangTao ? 'Muse vẫn đang tạo trong chat này — đợi thêm rồi bấm lại' : 'Chat này chưa có video / ảnh nào') : r.loi || 'Không lấy được kết quả';
      this.log('warning', `📥 #${j.so}: chưa tải được từ chat ở "${tk.ten}" — ${loi}`);
      this.o.bao();
      return { ok: false, loi };
    }
    if (j.trangThai === 'chay') this._thaoViec(j);   // đang chạy ở chỗ khác → bỏ lần chạy đó, dùng kết quả chat này
    Object.assign(j, { trangThai: 'chay', thread, taiKhoan: tk.id });
    delete j.kiemLai; delete j.kiemSo;
    this._ketThuc(j, r, tk);
    this.log('success', `📥 #${j.so}: đã tải từ chat ở "${tk.ten}" — không tạo lại.`);
    this.luu();
    this._vong();
    return { ok: true, files: j.files };
  }

  _luongCuaViec(j) {
    return this.luong.find((y) => y.luong.nen === 'flow' ? (y.luong.dsViec || []).includes(j) : y.luong.viec === j);
  }

  /**
   * 1.4.9: tháo việc đang chạy khỏi luồng của nó NGAY, không đợi luồng trả lời (luồng có thể đang treo): kết quả về
   * sau của lần giao này bị bỏ (lanGiao). Muse / Flow Music: luồng (cửa sổ ngầm) bị huỷ, _vong mở luồng mới. Flow: việc
   * rời mẻ; mẻ không còn việc nào chạy thì dừng mẻ.
   */
  _thaoViec(j) {
    const x = this._luongCuaViec(j);
    j.lanGiao = (j.lanGiao || 0) + 1;
    if (!x) return;
    if (x.luong.nen === 'flow') {
      if ((x.luong.dsViec || []).every((v) => v === j || v.trangThai !== 'chay')) x.luong.dung();
      return;
    }
    x.luong.dung();
    this.luong.splice(this.luong.indexOf(x), 1);
    try { this.o.huyLuong(x.luong); } catch (err) { this.log('error', `❌ Đóng luồng treo: ${err.message}`); }
  }

  /** 1.4.9: hạn CỨNG của một lần giao Muse / Flow Music: thời gian chờ kết quả + mở trang, gửi prompt, lấy file. */
  _hanGiaoMs(j) {
    const c = this.cd(j.duAn);
    const cho = j.loai === 'nhac' ? c.choNhacGiay : j.loai === 'video' ? c.choVideoGiay : c.choAnhGiay;
    return (cho + (j.loai === 'nhac' ? HAN_THEM_NHAC_GIAY : HAN_THEM_GIAY)) * 1000;
  }

  /**
   * 1.4.9 — CANH TREO (người dùng 11/2026: "chạy ảnh hoặc video hay bị treo ở 99%, treo mãi mà không tự đổi sang tài
   * khoản khác"). 99% là tiến độ ƯỚC theo giờ: việc vẫn "đang chạy" vì luồng đứng ở một lệnh không bao giờ trả lời
   * (trang ngầm sập / đứng, tải file đứng giữa chừng). Luồng đã có hạn từng bước; đây là lưới cuối: lần giao quá hạn
   * cứng → bỏ, tính một lỗi của tài khoản (như "Quá … giây chưa thấy kết quả") → việc sang tài khoản kế tiếp.
   */
  _canhTreo() {
    const bay = Date.now();
    for (const x of [...this.luong]) {
      if (x.luong.nen === 'flow' || x.luong.ranh || !x.giaoLuc) continue;
      const j = x.luong.viec;
      if (!j || x.viecGiao !== j || !this.viec.includes(j) || j.trangThai !== 'chay') continue;
      const han = this._hanGiaoMs(j);
      if (bay - x.giaoLuc < han) continue;
      const tk = this.o.taiKhoan.tim(x.taiKhoanId);
      const loi = `Treo quá ${Math.round(han / 60000)} phút${j.buoc ? ` ở bước "${j.buoc}"` : ''} — bỏ lần chạy này`;
      this.log('error', `⏱ [${x.luong.id || this._tenTk(x.taiKhoanId)}] #${j.so}: ${loi}, đổi tài khoản.`);
      this._thaoViec(j);
      this._ketThuc(j, { ok: false, loi }, tk);
    }
  }

  /**
   * 1.4.9 — nút "Đổi tài khoản": việc đang chạy (hoặc đang chờ lấy tiếp chat dở) bỏ tài khoản hiện tại và chạy NGAY ở
   * tài khoản KẾ TIẾP của dự án cùng nền tảng (Muse 1 → Muse 2 …, quay vòng; bỏ qua tài khoản đang nghỉ / chưa đăng nhập).
   * Không tính là lỗi của tài khoản cũ, không tính lần thử. Gửi prompt mới ở tài khoản mới (chat cũ bỏ).
   * @returns {ok, doi:[{so, tu, den}], loi?}
   */
  doiTaiKhoan(ids) {
    const doi = [], khong = [];
    for (const j of this.viec) {
      if (!ids.includes(j.id)) continue;
      const cu = j.taiKhoan;
      if (!(j.trangThai === 'chay' || (j.trangThai === 'cho' && cu))) continue;
      const ds = this._dsTk(j.duAn, j.nen, j.loai);
      const i = ds.indexOf(cu);
      const sau = i < 0 ? ds : [...ds.slice(i + 1), ...ds.slice(0, i)];
      const den = sau.find((id) => id !== cu && !this._nghi(id) && !this._nghiLoai(id, j.loai));
      if (!den) { khong.push(j); continue; }
      if (j.trangThai === 'chay') this._thaoViec(j);
      Object.assign(j, { trangThai: 'cho', buoc: '', thread: '', taiKhoan: '', loi: '', tkMuon: den });
      j.nhacPhien = null;
      delete j.flowAnh;
      delete j.dungTay;
      this._chayRieng([j]);
      doi.push({ so: j.so, tu: cu, den });
      this.log('warning', `⇄ #${j.so}: đổi tài khoản tay "${this._tenTk(cu)}" → "${this._tenTk(den)}" — gửi lại prompt ở tài khoản mới.`);
    }
    let loi = '';
    if (khong.length) {
      const nen = TEN_NEN[khong[0].nen] || khong[0].nen;
      loi = `Không có tài khoản ${nen} nào khác dùng được cho #${khong.map((j) => j.so).join(', #')} — thêm / đăng nhập tài khoản ${nen} khác, hoặc chọn thêm trong hộp tài khoản của dự án.`;
      this.log('warning', `⇄ ${loi}`);
    }
    if (doi.length) { this.luu(); this._vong(); }
    this.o.bao();
    return { ok: doi.length > 0, doi: doi.map((d) => ({ ...d, tu: this._tenTk(d.tu), den: this._tenTk(d.den) })), loi };
  }

  /**
   * 1.3.0 — CHẠY RIÊNG từng việc: việc đã dừng / đang chờ lên đầu hàng chờ và chạy ngay, kể cả khi dự án
   * đang nghỉ (khi đó chỉ chạy đúng các việc này). Việc lỗi = Tạo lại rồi chạy. Việc đã dừng giữa chừng ở
   * Muse còn chat cũ thì lấy tiếp kết quả, không gửi lại prompt.
   */
  chayViec(ids) {
    const ds = this.viec.filter((j) => ids.includes(j.id) && ['cho', 'dung', 'loi'].includes(j.trangThai));
    if (!ds.length) return 0;
    if (!this.o.taiKhoan.ds.length) {
      this.log('error', '⛔ Chưa có tài khoản nào — vào mục Tài khoản thêm và đăng nhập.');
      return 0;
    }
    for (const j of ds) {
      // 1.9.2: bài nhạc đã tạo xong, chỉ hỏng khâu tải (nhacPhien.chon) → chạy lại ở đúng tài khoản đó để tải, không tạo bài mới (tốn credit).
      const daCoBai = j.trangThai === 'loi' && j.nhacPhien && j.nhacPhien.chon ? j.nhacPhien : null;
      if (j.trangThai === 'loi') Object.assign(j, { thread: '', nhacPhien: daCoBai, ...(daCoBai ? { tkMuon: daCoBai.tk } : {}), taiKhoan: '', loi: '', thu: 0, tkLoi: [], vongTk: 0, vongLai: 0, batDauLuc: 0, xongLuc: 0 });
      Object.assign(j, { trangThai: 'cho', buoc: '' });
    }
    this._chayRieng(ds);
    this.log('success', `▶ Chạy ${ds.length > 1 ? `${ds.length} việc` : `việc #${ds[0].so}`} ngay${ds.length > 1 ? '' : ` (${TEN_LOAI[ds[0].loai] || ''} "${this._tenDuAn(ds[0].duAn)}")`}`);
    this.luu();
    this._vong();
    return ds.length;
  }

  _chayRieng(ds) {
    if (!this.dangChay) this._choCoHoiMoi();
    const t = Date.now();
    ds.forEach((j, i) => {
      j.uuTienLuc = t + i;
      if (!this.duAnChay.has(j.duAn)) j.chayRieng = true;
    });
    this.o.bao();
  }

  /** Bấm chạy khi đang nghỉ = cho mọi tài khoản cơ hội mới (người dùng đã kiểm Muse / Flow). */
  _choCoHoiMoi() {
    this.nghiDen = {}; this.lyDoNghi = {}; this.loiLienTiep = {}; this.nghiLoai = {};
    this._baoHet = false; this._coTamDung = false;
  }

  xoaViec(ids) {
    for (const x of this.luong) {
      if (x.luong.nen === 'flow') {
        // Xoá mọi việc của một mẻ Flow đang chạy → dừng hẳn tab đó.
        const me = x.luong.dsViec || [];
        if (me.length && me.every((v) => ids.includes(v.id) || v.trangThai !== 'chay')) x.luong.dung();
      } else if (x.luong.viec && ids.includes(x.luong.viec.id)) x.luong.dung();
    }
    this.viec = this.viec.filter((j) => !ids.includes(j.id));
    this.luu();
  }

  suaViec(id, thay) {
    const j = this.viec.find((x) => x.id === id);
    if (!j || j.trangThai === 'chay') return false;
    if (typeof thay.prompt === 'string' && thay.prompt.trim()) j.prompt = thay.prompt.trim();
    if (hd.TY_LE.includes(thay.tyLe)) j.tyLe = thay.tyLe;
    this.luu();
    return true;
  }

  // ── 1.4.0: đổi prompt hàng loạt, đổi nơi chạy bằng tay, Google Drive ─────────
  /**
   * Đổi prompt của nhiều việc một lần (chọn hết → Đổi prompt).
   * @param p.cach  'thay' = thay cả prompt bằng p.moi · 'tim' = thay chữ p.tim bằng p.thay
   * @param p.dich  'viec' = prompt của việc · 'chuoi' = prompt video sẽ tự tạo từ ảnh (ảnh chưa nối video)
   * @param p.taoLai  việc đã xong / lỗi / đã dừng: đưa về hàng chờ và chạy ngay với prompt mới
   */
  doiPrompt(ids, p = {}) {
    const cach = p.cach === 'tim' ? 'tim' : 'thay', dich = p.dich === 'chuoi' ? 'chuoi' : 'viec';
    const moi = String(p.moi || '').trim(), tim = String(p.tim || ''), thay = String(p.thay || '');
    if (cach === 'thay' && !moi) return { ok: false, loi: 'Chưa nhập prompt mới' };
    if (cach === 'tim' && !tim) return { ok: false, loi: 'Chưa nhập chữ cần tìm' };
    let doi = 0, dangChay = 0, khongDoi = 0;
    const lai = [];
    for (const j of this.viec) {
      if (!ids.includes(j.id)) continue;
      if (dich === 'chuoi' ? j.loai !== 'anh' || !j.chuoi || j.daNoiVideo : false) { khongDoi++; continue; }
      if (dich === 'viec' && j.trangThai === 'chay') { dangChay++; continue; }
      const cu = dich === 'chuoi' ? j.chuoi.prompt : j.prompt;
      const sau = (cach === 'thay' ? moi : String(cu).split(tim).join(thay)).trim();
      if (!sau || sau === cu) { khongDoi++; continue; }
      // Mọi ảnh thêm cùng lượt dùng CHUNG một đối tượng chuoi trong bộ nhớ → thay bản sao, không sửa tại chỗ.
      if (dich === 'chuoi') j.chuoi = { ...j.chuoi, prompt: sau };
      else j.prompt = sau;
      doi++;
      if (dich === 'viec' && p.taoLai && TRANG_XONG.has(j.trangThai)) lai.push(j.id);
    }
    if (doi) this.log('info', `✏ Đã đổi ${dich === 'chuoi' ? 'prompt video nối từ ảnh của' : 'prompt'} ${doi} việc` +
      `${cach === 'tim' ? ` (thay "${tim}" → "${thay}")` : ''}${dangChay ? ` · bỏ qua ${dangChay} việc đang chạy` : ''}.`);
    const taoLai = lai.length ? this.taoLai(lai, true) : 0;
    this.luu();
    return { ok: true, doi, dangChay, khongDoi, taoLai };
  }

  /**
   * Đổi NGAY nơi chạy của việc sang Muse / Flow (bấm tay ở dòng việc hoặc chọn nhiều), rồi chạy ngay.
   * Việc đang chạy: dừng ở bên cũ trước (Muse: đợi luồng dừng hẳn; Flow: tách khỏi mẻ, kết quả sau của mẻ cũ bị bỏ).
   * Việc đã xong: tạo lại ở bên mới (file mới ghi đè file cũ của chính việc đó). Bên mới phải có tài khoản dự án dùng được.
   * Đổi tay xong thì việc không tự đổi ngược về bên cũ (Muse ⇄ Flow tự động bỏ qua việc này).
   */
  doiNenViec(ids, nen, chay = true) {
    nen = nen === 'flow' ? 'flow' : 'muse';
    let daO = 0, nhac = 0;
    const khongTk = new Set(), lai = [], soDoi = [];
    for (const j of this.viec) {
      if (!ids.includes(j.id)) continue;
      if (j.loai === 'nhac' || j.nen === 'fmusic') { nhac++; continue; }
      if ((j.nen || 'muse') === nen) { daO++; continue; }
      if (!this._dsTk(j.duAn, nen, j.loai).length) { khongTk.add(this._tenDuAn(j.duAn)); continue; }
      soDoi.push(j.so);
      if (j.trangThai === 'chay') {
        const x = this.luong.find((y) => y.luong.nen === 'flow' ? (y.luong.dsViec || []).includes(j) : y.luong.viec === j);
        if (x && x.luong.nen !== 'flow') {
          // Muse: dừng luồng, _ketThuc nhận kết quả dừng rồi mới chuyển (không để hai bên cùng chạy một việc).
          j.chuyenNen = { nen, chay };
          x.luong.dung();
          continue;
        }
        this._apNen(j, nen);
        if (x && (x.luong.dsViec || []).every((v) => v.trangThai !== 'chay')) x.luong.dung();
      } else this._apNen(j, nen);
      lai.push(j);
    }
    if (soDoi.length) this.log('warning', `🔀 Đổi tay ${soDoi.length} việc sang ${TEN_NEN[nen]}${chay ? ' và chạy ngay' : ''}: #${soDoi.join(', #')}.`);
    if (khongTk.size) this.log('error', `⛔ Không đổi được sang ${TEN_NEN[nen]}: dự án ${[...khongTk].map((t) => `"${t}"`).join(', ')} chưa có tài khoản ${TEN_NEN[nen]} dùng được (bấm nút tài khoản cạnh tên dự án).`);
    if (chay && lai.length) this._chayRieng(lai);
    this.luu();
    if (chay && lai.length) this._vong();
    return { ok: true, doi: soDoi.length, daO, nhac, khongTk: [...khongTk] };
  }

  /** Đặt việc sang nền tảng `nen`, về hàng chờ, gửi mới từ đầu (ảnh nguồn / tham chiếu giữ nguyên). */
  _apNen(j, nen) {
    j.daQuaNen = [...new Set([...(j.daQuaNen || []), j.nen || 'muse', nen])];
    delete j.muon; delete j.flowAnh; delete j.chuyenNen;
    Object.assign(j, { nen, trangThai: 'cho', buoc: '', thread: '', taiKhoan: '', tkLoi: [], vongTk: 0, thu: 0, loi: '',
      batDauLuc: 0, xongLuc: 0, vongLai: 0, nhacPhien: null, uuTienLuc: 0 });
    if (nen === 'muse') j.tuFlow = true; else delete j.tuFlow;
  }

  /** Đưa (lại) kết quả của các việc đã xong lên Google Drive — dùng thư mục Drive của dự án, kể cả khi tắt "tự đưa". */
  lenDriveViec(ids) {
    const ds = this.viec.filter((j) => ids.includes(j.id) && j.trangThai === 'xong' && ['anh', 'video', 'nhac'].includes(j.loai) && (j.files || []).length);
    const chep = ds.filter((j) => !this._driveThieu(this.cd(j.duAn)));
    if (ds.length && !chep.length) return { ok: false, loi: `${this._driveThieu(this.cd(ds[0].duAn))} — vào Cài đặt → Google Drive` };
    for (const j of chep) this._lenDrive(j, true);
    return { ok: true, so: chep.length, boQua: ids.length - chep.length };
  }

  /** Chép file của việc vừa xong lên thư mục Drive (lần lượt, chạy nền — lỗi chỉ ghi nhật ký, việc vẫn Xong). */
  _lenDrive(j, tay = false) {
    if (!this.o.lenDrive && !this.o.lenDriveWeb) return;
    const c = this.cd(j.duAn);
    if (!(tay || c.driveBat) || !['anh', 'video', 'nhac'].includes(j.loai)) return;   // 1.5.2: nhạc → <dự án>/BGM
    const thieu = this._driveThieu(c);
    if (thieu) {
      if (!tay) this._baoLoiDrive(j, thieu);
      return;
    }
    const web = c.driveCach === 'web';
    const files = [...(j.files || [])];
    const ten = files.map((f, i) => (j.tenDrive || [])[i] || path.basename(f));
    this._driveCho = this._driveCho.then(async () => {
      const d = this.duAn.find((x) => x.id === j.duAn);
      if (!d || !this.viec.includes(j)) return;
      const r = web
        ? await this.o.lenDriveWeb({ tkId: c.driveTk, tenDuAn: d.ten, loai: j.loai, files, ten, cu: j.drive || [] })
        : await this.o.lenDrive({ goc: c.thuMucDrive, tenDuAn: d.ten, loai: j.loai, files, ten, cu: j.drive || [] });
      if (r.ok) {
        j.drive = r.files; delete j.driveLoi;
        this.log('success', `☁ #${j.so} đã đưa lên Google Drive: ${r.files[0]}${r.files.length > 1 ? ` (+${r.files.length - 1} file)` : ''}`);
      } else this._baoLoiDrive(j, r.loi);
      this.luu();
    }).catch((err) => this.log('warning', `☁ #${j.so} chưa đưa lên Google Drive: ${err.message}`));
  }

  /** Cài đặt Drive còn thiếu gì ('' = đủ). */
  _driveThieu(c) {
    if (c.driveCach === 'web') {
      if (!this.o.lenDriveWeb) return 'Bản này chưa tải thẳng lên Drive được';
      const a = c.driveTk && this.o.taiKhoan.tim(c.driveTk);
      return a && a.nen === 'drive' ? '' : 'Chưa chọn tài khoản Google Drive để tải lên';
    }
    if (!this.o.lenDrive) return 'Bản này chưa chép vào thư mục Drive được';
    return c.thuMucDrive ? '' : 'Chưa chọn thư mục Google Drive trên máy';
  }

  _baoLoiDrive(j, loi) {
    j.driveLoi = loi;
    // Thư mục Drive mất / Drive chưa đăng nhập…: cùng một lỗi mỗi phút báo một lần, khỏi tràn nhật ký.
    const bay = Date.now();
    if (loi !== this._driveLoiCuoi.chu || bay - this._driveLoiCuoi.luc > 60000) {
      this._driveLoiCuoi = { chu: loi, luc: bay };
      this.log('warning', `☁ #${j.so} chưa đưa lên Google Drive: ${loi}. File vẫn ở máy — chọn việc rồi bấm "Lên Drive" để đưa lại.`);
    }
  }

  /**
   * 1.4.0 — "Chạy lại ngay" tài khoản đang nghỉ / đỏ vì lỗi (lỗi đã sửa xong, khỏi chờ hết giờ nghỉ): bỏ mốc nghỉ, chặn loại,
   * chặn video, hết lượt, đếm lỗi; Flow đang tạm dừng thì chạy tiếp; việc đang chờ được giao lại cho tài khoản này. Dự án
   * app đã tự TẠM DỪNG vì hết tài khoản (có dùng tài khoản này) → chạy tiếp luôn.
   */
  chayLaiTaiKhoan(id) {
    const a = this.o.taiKhoan.tim(id);
    if (!a) return { ok: false, loi: 'Không tìm thấy tài khoản' };
    delete this.nghiDen[id]; delete this.lyDoNghi[id]; delete this.ketQuaTk[id];
    this.loiLienTiep[id] = 0;
    for (const k of Object.keys(this.nghiLoai)) if (k.startsWith(`${id}:`)) delete this.nghiLoai[k];
    if ((a.chanVideoDen || 0) || (a.hetLuotDen || 0)) this.o.taiKhoan.sua(id, { chanVideoDen: 0, hetLuotDen: 0 });
    if (this.o.chayLaiFlow) this.o.chayLaiFlow(id);
    for (const j of this.viec) if (j.trangThai === 'cho' && (j.tkLoi || []).includes(id)) j.tkLoi = j.tkLoi.filter((x) => x !== id);
    const tiep = [];
    for (const dId of [...this.duAnTamDung]) {
      if (!this.duAn.some((d) => d.id === dId)) { this.duAnTamDung.delete(dId); continue; }
      if (!this._dsTkGoc(dId, a.nen || 'muse').includes(id) || !this.viec.some((j) => j.duAn === dId && j.trangThai === 'cho')) continue;
      this.duAnTamDung.delete(dId);
      if (!this.duAnChay.has(dId)) { this.chayDuAn(dId, true); tiep.push(this._tenDuAn(dId)); }
    }
    this.log('success', `▶ "${a.ten}": đã bỏ trạng thái nghỉ / lỗi — tài khoản nhận việc lại ngay` +
      `${tiep.length ? `; chạy tiếp dự án ${tiep.map((t) => `"${t}"`).join(', ')}` : ''}.`);
    this.luu();
    this._vong();
    return { ok: true, tiep: tiep.length };
  }

  // ── 1.4.0: đồng hồ dự án ─────────────────────────────────────────────────
  /** Mỗi nhịp: dự án đang chạy (bấm Chạy / hẹn giờ / chạy riêng / còn việc đang chạy) thì cộng giờ. Lượt mới = đếm lại từ 0. */
  _demGio() {
    const bay = this.bayGio();
    const buoc = Math.max(0, Math.min(5000, bay - (this._gioTruoc || bay)));   // máy ngủ / treo lâu: không cộng cả quãng đó
    this._gioTruoc = bay;
    const chay = new Set(this.duAnChay);
    for (const j of this.viec) if (j.trangThai === 'chay' || (j.trangThai === 'cho' && this._duocChay(j))) chay.add(j.duAn);
    for (const d of this.duAn) {
      const g = d.dongHo || (d.dongHo = { luot: 0, tong: 0, batDau: 0, xongLuc: 0, dangChay: false });
      if (chay.has(d.id)) {
        if (!g.dangChay) Object.assign(g, { dangChay: true, luot: 0, batDau: bay, xongLuc: 0 });
        else { g.luot += buoc; g.tong = (g.tong || 0) + buoc; }
      } else if (g.dangChay) Object.assign(g, { dangChay: false, xongLuc: bay });
    }
  }

  /** {id: {dangChay, daChay (lượt này), tong, batDau, xongLuc, conLai (ms, dự đoán), soCon}} cho giao diện. */
  dongHo() {
    const bay = this.bayGio(), theo = new Map(), ra = {};
    for (const j of this.viec) { if (!theo.has(j.duAn)) theo.set(j.duAn, []); theo.get(j.duAn).push(j); }
    for (const d of this.duAn) {
      const g = d.dongHo || {}, cua = theo.get(d.id) || [];
      const conViec = cua.some((j) => j.trangThai === 'cho' || j.trangThai === 'chay');
      let du = { conLai: 0, soCon: 0 };
      if (conViec) {
        // Chưa có việc nào xong trong lượt này: ước số việc chạy cùng lúc = tài khoản Chạy × luồng (Muse) / tab (Flow).
        const c = this.cd(d.id), nen = new Set(cua.filter((j) => j.trangThai === 'cho' || j.trangThai === 'chay').map((j) => j.nen || 'muse'));
        const songSong = [...nen].reduce((s, n) => s + this._soSong(d.id, n, true) * (n === 'muse' ? c.luongMoiTK : n === 'flow' ? c.flow.tabMoiTK : 1), 0);
        du = hd.duDoanConLai(cua, bay, { batDauLuot: g.dangChay ? g.batDau : 0, daChayMs: g.dangChay ? g.luot : 0, songSong });
      }
      ra[d.id] = { dangChay: !!g.dangChay, daChay: g.luot || 0, tong: g.tong || 0, batDau: g.batDau || 0, xongLuc: g.xongLuc || 0, ...du };
    }
    return ra;
  }

  // ── Nhân vật / mẫu prompt / cài đặt ──────────────────────────────────────
  luuNhanVat(nv) {
    const i = this.nhanVat.findIndex((x) => x.id === nv.id);
    if (i >= 0) this.nhanVat[i] = { ...this.nhanVat[i], ...nv }; else this.nhanVat.push(nv);
    this.luu();
  }
  xoaNhanVat(id) { this.nhanVat = this.nhanVat.filter((x) => x.id !== id); this.luu(); }
  luuMauPrompt(ds) { this.mauPrompt = Array.isArray(ds) ? ds : []; this.luu(); }

  /**
   * @param duAnId  1.3.0: lưu vào cài đặt RIÊNG của dự án này (trống = cài đặt chung, như bản cũ). Các khoá
   *                chung của app (tắt máy khi xong) luôn lưu vào cài đặt chung.
   */
  datCaiDat(c, duAnId) {
    c = c || {};
    const d = duAnId && this.duAn.find((x) => x.id === duAnId);
    // 1.4.1: vừa BẬT "tự đưa lên Google Drive" → tự tắt "Tải ảnh về" / "Tải video về" (file giữ ở thư mục tạm riêng
    // của dự án rồi lên Drive, khỏi lưu lẫn vào thư mục máy). Sau đó người dùng bật lại tay thì vẫn được.
    if (c.driveBat === true && !this.cd(d && d.id).driveBat) {
      const cd = this.cd(d && d.id);
      if (cd.taiAnh || cd.taiVideo || cd.taiNhac) {
        c = { ...c, taiAnh: false, taiVideo: false, taiNhac: false };
        this.log('info', `☁ Bật đưa lên Google Drive${d ? ` (dự án "${d.ten}")` : ''} → đã tự tắt "Tải ảnh về", "Tải video về" và "Tải nhạc về": ảnh / video / nhạc giữ trong app (thư mục tạm riêng của dự án) rồi đưa lên Drive.`);
      }
    }
    // 1.4.3: đổi thư mục lưu ở chỗ khác → thôi quét thư mục đã chọn trước đó (quét lại thư mục lưu mới).
    if (d && d.thuMucQuet) {
      for (const [l, k] of Object.entries(KHOA_THU_MUC)) if (k in c && d.thuMucQuet[l] && c[k] !== d.thuMucQuet[l]) delete d.thuMucQuet[l];
      if (!Object.keys(d.thuMucQuet).length) delete d.thuMucQuet;
    }
    if (!d) {
      this.caiDat = chuanCaiDat({ ...this.caiDat, ...c }, this.caiDat.flow, c.flow);
    } else {
      const chung = {}, cuaDuAn = {};
      for (const [k, v] of Object.entries(c)) (KHOA_CHUNG.includes(k) ? chung : cuaDuAn)[k] = v;
      if (Object.keys(chung).length) this.caiDat = chuanCaiDat({ ...this.caiDat, ...chung }, this.caiDat.flow);
      const goc = this.cd(d.id);
      d.caiDat = rieng(chuanCaiDat({ ...goc, ...cuaDuAn }, goc.flow, cuaDuAn.flow));
    }
    this.luu();
    // 1.4.5: trả bộ cài đặt vừa lưu — giao diện vẽ lại ngay từ đây. Trước đây giao diện vẽ lại từ trạng thái CŨ (bản mới
    // còn trong nhịp báo 250 ms, tới nơi cũng không vẽ lại trang Cài đặt) nên lần bấm Lưu đầu trông như bị đẩy về số cũ.
    return { ok: true, caiDat: this.cd(d && d.id), caiDatChung: this.caiDat };
  }

  /**
   * 1.4.5: "Lưu làm cài đặt mặc định" — lưu c vào dự án đang mở, rồi chép bộ đó thành cài đặt chung (dự án mới tạo
   * dùng nó) và áp cho MỌI dự án đang có. Thư mục lưu, mẫu tên file, thư mục quét giữ riêng từng dự án (KHOA_RIENG_DU_AN).
   */
  datMacDinh(c, duAnId) {
    this.datCaiDat(c, duAnId);
    const moi = { ...this.cd(duAnId) };
    for (const k of [...KHOA_RIENG_DU_AN, ...KHOA_CHUNG]) delete moi[k];
    this.caiDat = chuanCaiDat({ ...this.caiDat, ...moi }, this.caiDat.flow, moi.flow);
    for (const d of this.duAn) if (d.caiDat) d.caiDat = rieng(chuanCaiDat({ ...d.caiDat, ...moi }, d.caiDat.flow, moi.flow));
    const ten = (this.duAn.find((x) => x.id === duAnId) || {}).ten;
    this.log('success', `⚙ Đã lưu cài đặt${ten ? ` của dự án "${ten}"` : ''} làm mặc định — áp cho ${this.duAn.length} dự án và dự án mới (thư mục lưu, mẫu tên file giữ riêng từng dự án).`);
    this.luu();
    return { ok: true, soDuAn: this.duAn.length, caiDat: this.cd(duAnId), caiDatChung: this.caiDat,
      caiDatDuAn: Object.fromEntries(this.duAn.map((d) => [d.id, this.cd(d.id)])) };
  }

  // ── Chạy / dừng ──────────────────────────────────────────────────────────
  /** 1.3.0: chạy hàng chờ của MỘT dự án — các dự án khác đang chạy vẫn chạy song song. */
  chayDuAn(id, imLang) {
    const d = this.duAn.find((x) => x.id === id);
    if (!d) return false;
    if (!this.o.taiKhoan.ds.length) {
      this.log('error', '⛔ Chưa có tài khoản nào — vào mục Tài khoản thêm và đăng nhập.');
      return false;
    }
    // 1.4.9: bấm Chạy dự án đang theo dõi thư mục → ảnh mới về sau cũng tự chạy (kể cả lúc chưa còn việc chờ).
    if (d.theoDoi && !d.theoDoi.tuChay) { d.theoDoi.tuChay = true; this.luu(); }
    if (!this.viec.some((j) => j.duAn === id && (j.trangThai === 'cho' || j.trangThai === 'chay'))) {
      if (!imLang) {
        this.log(d.theoDoi ? 'info' : 'warning', d.theoDoi
          ? `📂 Dự án "${d.ten}" chưa có việc chờ — đang theo dõi thư mục "${d.theoDoi.thuMuc}", ảnh mới vào là tự tạo video.`
          : `Dự án "${d.ten}" không còn việc nào đang chờ${this.viec.some((j) => j.duAn === id && j.trangThai === 'dung') ? ' (việc đã dừng: bấm Chạy ở từng việc)' : ''}.`);
      }
      return false;
    }
    this.duAnTamDung.delete(id);
    if (!this.duAnChay.has(id)) {
      if (!this.dangChay) this._choCoHoiMoi();
      this.tkFlowDaChay.set(id, new Set());   // tự xoá dự án Flow chỉ tính tài khoản chạy trong lượt NÀY
      this.duAnChay.add(id);
      for (const j of this.viec) if (j.duAn === id) delete j.chayRieng;
      for (const x of this.henDangChay.values()) x.bo.delete(id);
      this.log('success', `▶ Bắt đầu chạy hàng chờ của dự án "${d.ten}"`);
    }
    this.o.bao();
    this._vong();
    return true;
  }

  /** Chạy mọi dự án còn việc chờ. */
  chayTatCa() {
    if (!this.o.taiKhoan.ds.length) {
      this.log('error', '⛔ Chưa có tài khoản nào — vào mục Tài khoản thêm và đăng nhập.');
      return false;
    }
    const ds = this.duAn.filter((d) => this.viec.some((j) => j.duAn === d.id && j.trangThai === 'cho'));
    if (!ds.length) {
      this.log('warning', 'Không còn việc nào đang chờ.');
      return false;
    }
    for (const d of ds) this.chayDuAn(d.id, true);
    return true;
  }

  /** 1.3.0: dừng MỘT dự án — việc đang chạy của nó về hàng chờ, dự án khác chạy tiếp. */
  dungDuAn(id) {
    const d = this.duAn.find((x) => x.id === id);
    if (!d) return false;
    this.duAnChay.delete(id);
    this.duAnTamDung.delete(id);
    if (d.theoDoi) d.theoDoi.tuChay = false;   // 1.4.9: ảnh mới vẫn thành việc nhưng không tự chạy
    for (const j of this.viec) if (j.duAn === id) delete j.chayRieng;
    for (const x of this.henDangChay.values()) x.bo.add(id);   // 1.3.6: lượt hẹn giờ đang chạy cũng thôi chạy dự án này
    for (const x of this.luong) if (this._luongCuaDuAn(x, id)) x.luong.dung();
    this.log('warning', `⏸ Đã dừng dự án "${d.ten}" — việc đang chạy về hàng chờ, chạy lại thì việc Muse lấy tiếp kết quả từ chat cũ, mẻ Flow giao lại từ đầu.`);
    this.o.bao();
    return true;
  }

  dungTatCa() {
    this.duAnChay.clear();
    this.duAnTamDung.clear();
    for (const d of this.duAn) if (d.theoDoi) d.theoDoi.tuChay = false;   // 1.4.9
    this.henDangChay.clear();
    for (const j of this.viec) delete j.chayRieng;
    for (const x of this.luong) x.luong.dung();
    this.log('warning', '⏸ Đã dừng — việc đang chạy về hàng chờ, chạy lại thì việc Muse lấy tiếp kết quả từ chat cũ, mẻ Flow giao lại từ đầu.');
    this.o.bao();
  }

  // ── 1.3.6: Hẹn giờ chạy (riêng từng chức năng) ─────────────────────────
  /**
   * Lưu một hẹn giờ (loai = anh | video | nhac). 1.4.14: h.id = hẹn cần sửa; h.moi = thêm hẹn mới; không có cả hai
   * thì sửa hẹn đầu tiên của chức năng đó (chưa có thì thêm) — như bản một-hẹn-mỗi-chức-năng. h.duAnDs = các dự án
   * ([] = mọi dự án); h.duAn (bản cũ) vẫn nhận.
   */
  datHenGio(loai, h) {
    if (!HG.LOAI_HEN.includes(loai)) return { ok: false, loi: 'Chức năng không hợp lệ' };
    h = { ...(h || {}) };
    if (h.batDau && !HG.chuanGio(h.batDau)) return { ok: false, loi: `Giờ bắt đầu "${h.batDau}" không hợp lệ (vd 22:00)` };
    if (h.ketThuc && !HG.chuanGio(h.ketThuc)) return { ok: false, loi: `Giờ dừng "${h.ketThuc}" không hợp lệ (vd 06:00, để trống = chạy tới hết)` };
    const cu = h.id ? this.henGio.find((x) => x.id === h.id) : h.moi ? null : this.henGio.find((x) => x.loai === loai);
    if (h.id && (!cu || cu.loai !== loai)) return { ok: false, loi: 'Không tìm thấy hẹn giờ này (có thể đã bị xoá)' };
    if ('duAn' in h && !('duAnDs' in h)) h.duAnDs = h.duAn ? [h.duAn] : [];
    delete h.duAn; delete h.moi;
    const m = HG.chuanHen({ ...(cu || {}), ...h, loai, id: cu ? cu.id : HG.idHenMoi(this.henGio, loai) });
    m.duAnDs = m.duAnDs.filter((id) => this.duAn.some((d) => d.id === id));
    m.datLuc = this.bayGio();
    // Đổi giờ / bật lại → tính lại từ đầu (lần hẹn mới), giữ "đã chạy" nếu chỉ đổi phần khác.
    if (!cu || m.batDau !== cu.batDau || (m.bat && !cu.bat)) m.daChay = '';
    if (cu) this.henGio[this.henGio.indexOf(cu)] = m; else this.henGio.push(m);
    const ten = HG.TEN_CHUC_NANG[loai];
    // Đang chạy theo hẹn mà đổi giờ dừng / dự án → áp ngay cho lượt đang chạy.
    const dang = this.henDangChay.get(m.id);
    if (dang && cu && m.ketThuc !== cu.ketThuc) dang.den = m.ketThuc ? HG.gioToiSau(m.ketThuc, this.bayGio()) : 0;
    if (dang) dang.duAnDs = [...m.duAnDs];
    if (m.bat) {
      this.log('info', `⏰ Hẹn giờ ${ten}: bắt đầu ${m.batDau}${m.ketThuc ? `, dừng ${m.ketThuc}` : ', chạy tới hết hàng chờ'}, ` +
        `${m.lap === 'mot' ? 'một lần' : 'mỗi ngày'} — ${this._phamHen(m)}.`);
    } else if (cu && cu.bat) this.log('info', `⏰ Đã tắt hẹn giờ ${ten} lúc ${cu.batDau}.`);
    this.luu();
    this._xetHen();
    return { ok: true, henGio: m };
  }

  /** 1.4.14: xoá một hẹn giờ (lượt đang chạy theo hẹn đó dừng lại). */
  xoaHenGio(id) {
    const h = this.henGio.find((x) => x.id === id);
    if (!h) return { ok: false, loi: 'Không tìm thấy hẹn giờ này' };
    if (this.henDangChay.has(id)) this._dungHen(id, `⏸ Đã xoá hẹn giờ ${HG.TEN_CHUC_NANG[h.loai]} lúc ${h.batDau}`);
    this.henGio = this.henGio.filter((x) => x !== h);
    this.log('info', `⏰ Đã xoá hẹn giờ ${HG.TEN_CHUC_NANG[h.loai]} lúc ${h.batDau} (${this._phamHen(h)}).`);
    this.luu();
    return { ok: true };
  }

  /** Bấm Dừng lượt hẹn giờ đang chạy (hẹn ngày mai vẫn giữ). `x` = id hẹn, hoặc loại (dừng mọi lượt của chức năng đó). */
  dungHen(x) {
    const ids = [...this.henDangChay].filter(([id, y]) => id === x || y.loai === x).map(([id]) => id);
    for (const id of ids) this._dungHen(id, `⏸ Đã dừng lượt hẹn giờ ${HG.TEN_CHUC_NANG[this.henDangChay.get(id).loai]}`);
    return ids.length > 0;
  }

  /** Mỗi nhịp điều phối: tới giờ dừng thì dừng, tới giờ bắt đầu thì chạy. */
  _xetHen() {
    const bayGio = this.bayGio();
    for (const [id, x] of [...this.henDangChay]) {
      if (x.den && bayGio >= x.den) this._dungHen(id, `⏰ Hết giờ hẹn ${HG.TEN_CHUC_NANG[x.loai]} (${HG.gioPhut(x.den)})`);
    }
    for (const h of this.henGio) {
      const r = HG.denGioChay(h, bayGio);
      if (!r) continue;
      h.daChay = r.khoa;
      if (h.lap === 'mot') h.bat = false;
      this._batDauHen(h, r);
      this.luu();
    }
  }

  _batDauHen(h, r) {
    const ten = HG.TEN_CHUC_NANG[h.loai], loai = h.loai;
    const pham = this._phamHen(h);
    if (!this.o.taiKhoan.ds.length) {
      this.log('error', `⏰ Hẹn giờ ${ten} (${h.batDau}): chưa có tài khoản nào — vào mục Tài khoản thêm và đăng nhập.`);
      return false;
    }
    const x = { id: h.id, loai, duAnDs: [...h.duAnDs], den: r.den, bo: new Set(), batDauLuc: Date.now() };
    const cho = this.viec.filter((j) => j.loai === loai && j.trangThai === 'cho' && this._trongHen(x, j));
    if (!cho.length) {
      this.log('warning', `⏰ Hẹn giờ ${ten} (${h.batDau}): không có việc ${TEN_LOAI[loai]} nào đang chờ (${pham}) — bỏ qua lần này.`);
      return false;
    }
    if (!this.dangChay) this._choCoHoiMoi();
    for (const id of new Set(cho.map((j) => j.duAn))) if (!this.duAnChay.has(id)) this.tkFlowDaChay.set(id, new Set());
    this.henDangChay.set(h.id, x);
    this.log('success', `⏰ Đến giờ hẹn ${h.batDau}: bắt đầu ${ten} — ${cho.length} việc đang chờ, ${pham}` +
      `${r.den ? `, dừng lúc ${HG.gioPhut(r.den)}` : ', chạy tới hết'}.`);
    this.o.bao();
    return true;
  }

  /** Thôi chạy theo hẹn: luồng đang làm việc CHỈ được chạy nhờ hẹn này thì dừng (việc về hàng chờ). */
  _dungHen(id, chu) {
    const x = this.henDangChay.get(id);
    if (!x) return;
    const nho = (j) => (j.loai === x.loai || j.henLoai === x.loai) && (!x.duAnDs.length || x.duAnDs.includes(j.duAn));
    this.henDangChay.delete(id);
    let dung = 0;
    for (const y of this.luong) {
      const ds = y.luong.dsViec || (y.luong.viec ? [y.luong.viec] : []);
      if (ds.length && ds.some(nho) && !ds.some((j) => this._duocChay(j))) { y.luong.dung(); dung++; }
    }
    this.log('warning', `${chu} — ${dung ? `${dung} luồng đang chạy dừng lại, việc dở về hàng chờ` : 'không còn việc nào đang chạy'}.`);
    this.o.bao();
  }

  /** Luồng đang chạy việc của dự án này (luồng riêng của dự án, hoặc luồng dùng chung đang cầm việc của nó). */
  _luongCuaDuAn(x, id) {
    if (x.duAn) return x.duAn === id;
    const ds = x.luong.dsViec || (x.luong.viec ? [x.luong.viec] : []);
    return ds.some((j) => j.duAn === id);
  }

  coViecDangChay() { return this.luong.some((x) => !x.luong.ranh); }

  /** Giãn nhịp gửi theo từng tài khoản (đặt chỗ đồng bộ nên không hai luồng cùng lọt). */
  /**
   * 1.5.2: Flow Music chạy nhiều bài cùng lúc mỗi tài khoản (mỗi bài một trang) — trang nào mở xong trước thì gửi trước, nên
   * prompt 2 có lúc lên trước prompt 1. Chờ tới khi các việc nhạc giao TRƯỚC ở cùng tài khoản đã gửi (có phiên) hoặc
   * không còn chạy, rồi mới gửi → gửi đúng thứ tự prompt. Tối đa 90 giây (trang kia đứng thì thôi chờ).
   */
  async _choLuotGuiNhac(j, tkId, lan) {
    const so = this._soGiao && this._soGiao.get(j);
    if (!so) return;
    const truoc = () => this.viec.some((v) => v !== j && v.nen === 'fmusic' && v.trangThai === 'chay' && v.taiKhoan === tkId
      && !v.nhacPhien && (this._soGiao.get(v) || Infinity) < so);
    for (const het = Date.now() + 90000; Date.now() < het && truoc() && j.lanGiao === lan;) {
      await new Promise((r) => setTimeout(r, 200));
    }
  }

  async choGui(tkId, nghiGiay = this.caiDat.nghiGiuaLanGui) {
    for (;;) {
      const con = (this.lanGui[tkId] || 0) + nghiGiay * 1000 - Date.now();
      if (con <= 0) { this.lanGui[tkId] = Date.now(); return; }
      await new Promise((r) => setTimeout(r, Math.min(con, 500)));
    }
  }

  /** Khoá nhóm luồng: luồng Muse / Flow RIÊNG từng dự án (1.3.0); Flow Music dùng chung mọi dự án. */
  _khoa(tkId, duAnId) {
    const a = this.o.taiKhoan.tim(tkId);
    return `${tkId}|${a && a.nen === 'fmusic' ? '' : duAnId || ''}`;
  }
  _khoaLuong(x) { return `${x.taiKhoanId}|${x.duAn || ''}`; }

  /** Luồng cho đúng các (tài khoản, dự án) đang CẦN (có việc chờ nhắm tới, hoặc đang chạy việc). Tài khoản
   *  dự phòng chưa cần thì không mở luồng — khỏi tốn máy, khỏi đụng token. */
  /** 1.4.13: khoá luồng (tài khoản|dự án) là của tài khoản Muse? */
  _laKhoaMuse(k) {
    const a = this.o.taiKhoan.tim(k.slice(0, k.lastIndexOf('|')));
    return !!a && (a.nen || 'muse') === 'muse';
  }

  _canLuong(can) {
    // Muse: N luồng mỗi tài khoản mỗi dự án; Flow: N tab mỗi tài khoản mỗi dự án (mỗi tab chạy một mẻ, trên dự án
    // Flow riêng của dự án đó). N lấy theo cài đặt của dự án.
    // Flow Music: luongNhacMoiTK luồng mỗi tài khoản (mỗi luồng một phiên chat riêng nên không nhận nhầm bài); dùng chung mọi dự án.
    const muon = (id, duAnId) => {
      const a = this.o.taiKhoan.tim(id);
      if (!a) return 0;
      const c = this.cd(duAnId);
      return a.nen === 'flow' ? c.flow.tabMoiTK : a.nen === 'fmusic' ? this.caiDat.luongNhacMoiTK || 2 : c.luongMoiTK;
    };
    for (const x of [...this.luong]) {
      const k = this._khoaLuong(x);
      const dem = this.luong.filter((y) => this._khoaLuong(y) === k).indexOf(x);
      if (x.luong.ranh && (!can.has(k) || dem >= muon(x.taiKhoanId, x.duAn))) {
        this.luong.splice(this.luong.indexOf(x), 1);
        this.o.huyLuong(x.luong);
      }
    }
    for (const k of can) {
      const i0 = k.lastIndexOf('|');
      const id = k.slice(0, i0), duAnId = k.slice(i0 + 1) || null;
      const a = this.o.taiKhoan.tim(id);
      if (!a) continue;
      const co = this.luong.filter((x) => this._khoaLuong(x) === k).length;
      for (let i = co; i < muon(id, duAnId); i++) this.luong.push({ taiKhoanId: id, duAn: duAnId, luong: this.o.taoLuong(a, i + 1, duAnId) });
    }
  }

  /**
   * 1.4.8: "Tạo ảnh xong hết rồi mới tạo video" (Cài đặt → Cả app): còn ảnh đang chạy, hoặc ảnh đang chờ mà có tài khoản
   * chạy được ngay (dự án nào cũng tính) → video chưa giao (bỏ khỏi nhamToi: không mở luồng / tab cho video, không tính
   * là dự án tạm dừng). Ảnh còn chờ mà mọi tài khoản ảnh đang nghỉ thì video cứ chạy (khỏi đứng chờ hàng giờ).
   * Video bấm Chạy riêng không bị giữ.
   */
  _giuVideo(nhamToi) {
    const giu = this.caiDat.anhTruocVideo !== false && this.viec.some((j) => j.loai === 'anh' &&
      (j.trangThai === 'chay' || (j.trangThai === 'cho' && (nhamToi.get(j) || []).length)));
    const ds = giu ? [...nhamToi.keys()].filter((j) => j.loai === 'video' && !j.chayRieng) : [];
    for (const j of ds) nhamToi.delete(j);
    if (ds.length && !this._dangGiuVideo) {
      this.log('info', `⏳ Ảnh xong hết rồi mới tạo video (Cài đặt → Cả app): ${ds.length} video chờ ảnh chạy xong.`);
    } else if (!ds.length && this._dangGiuVideo) {
      this.log('info', '▶ Hết ảnh đang chạy — bắt đầu tạo video.');
    }
    this._dangGiuVideo = ds.length > 0;
  }

  /** Luồng dùng chung (Flow Music) chọn việc: phiên / bài dở của chính tài khoản trước, rồi việc được bấm Chạy riêng,
   *  rồi CHIA LƯỢT ĐỀU giữa các dự án (dự án đang có ít việc chạy nhất trước) — dự án sau không phải chờ dự án trước. */
  _viecChung(x, boQua) {
    const ung = this.viec.filter((v) => v.trangThai === 'cho' && !boQua(v));
    if (!ung.length) return null;
    const dang = ung.find((v) => (v.thread || (v.nhacPhien && v.nhacPhien.tk === x.taiKhoanId)) && v.taiKhoan === x.taiKhoanId);
    if (dang) return dang;
    if (ung.some((v) => v.uuTienLuc)) return hd.viecKeTiep(ung);
    const nen = x.luong.nen || 'muse';
    const dem = (id) => this.viec.filter((v) => v.duAn === id && v.trangThai === 'chay' && (v.nen || 'muse') === nen).length;
    // Ít việc đang chạy nhất trước; bằng nhau thì dự án vừa được luồng này phục vụ xếp sau (xoay vòng).
    const cuoi = x.duAnCuoi;
    const duAn = [...new Set(ung.map((v) => v.duAn))].sort((a, b) => dem(a) - dem(b) || (a === cuoi) - (b === cuoi));
    const j = hd.viecKeTiep(ung.filter((v) => v.duAn === duAn[0]));
    if (j) x.duAnCuoi = j.duAn;
    return j;
  }

  _vong() {
    this._demGio();
    this._xetHen();
    if (!this.dangChay) {
      if (this.luong.length && !this.coViecDangChay()) {
        for (const x of this.luong) this.o.huyLuong(x.luong);
        this.luong = [];
        this.o.bao();
      }
      return;
    }
    // Mỗi việc chờ (của dự án đang chạy, hoặc được bấm Chạy riêng) nhắm tới các tài khoản được chạy nó NGAY
    // BÂY GIỜ: nhóm chạy cùng lúc của dự án, tài khoản nào trong nhóm lỗi việc này thì dự phòng kế tiếp.
    // Bên nào thiếu tài khoản chạy được (so với số tài khoản Chạy của dự án) → mượn tài khoản bên kia cho đủ.
    this._canhTreo();
    this._canBang();
    const nhamToi = new Map();
    for (const j of this.viec) {
      if (j.trangThai !== 'cho' || !this._duocChay(j)) continue;
      // 1.4.12: việc Muse dở đang chờ / đang kiểm chat cũ, hoặc Muse còn đang tạo (hẹn kiểm lại) → chưa giao cho ai.
      if (this.choKiem.has(j.id) || (this._dangKiemTk && [...this._dangKiemTk.values()].some((h) => h.includes(j)))) continue;
      if (j.kiemLai) {
        if (j.kiemLai > Date.now()) continue;
        delete j.kiemLai;
        this.kiemViecDo([j.id], { tuDong: true });
        continue;
      }
      let ds = this._tkCho(j);
      // 1.4.12: chat dở ở tài khoản giờ không chạy được (nghỉ / không dùng / hết lượt…) → KIỂM chat cũ trước khi gửi lại
      // ở tài khoản khác (bản cũ gửi lại ngay → video trùng nếu Muse vẫn tạo xong ở chat cũ).
      if (this._laViecDo(j) && !ds.includes(j.taiKhoan) && (j.kiemSo || 0) < KIEM_TOI_DA) {
        this.kiemViecDo([j.id], { tuDong: true });
        continue;
      }
      // Các tài khoản việc này chưa thử đều đang nghỉ / chưa đăng nhập → chỉ còn tài khoản đã lỗi:
      // coi như hết vòng, quay lại từ đầu (tài khoản chính). Hết số vòng → Lỗi luôn.
      if (ds.length && ds.every((t) => (j.tkLoi || []).includes(t)) && !(j.thread && j.taiKhoan === ds[0])) {
        const tkCu = j.tkLoi[j.tkLoi.length - 1];
        j.vongTk = (j.vongTk || 0) + 1;
        j.tkLoi = [];
        if (j.vongTk > theoNen(this.cd(j.duAn), j.nen, 'tuThuLai')) {
          // Hỏng ở mọi tài khoản qua đủ vòng → thử bên kia (Muse ⇄ Flow) trước khi đánh Lỗi.
          if (this._coTheDoiNen(j) && this._doiNen([j], `#${j.so} hỏng ở mọi tài khoản ${TEN_NEN[j.nen]}`)) {
            ds = this._tkCho(j);
          } else {
            // Lần chạy dở ở tài khoản dự phòng đã xoá chữ lỗi và đổi tài khoản → trả lại lỗi gốc + tài khoản đã lỗi.
            Object.assign(j, { trangThai: 'loi', buoc: '', xongLuc: Date.now(), loi: j.loi || j.loiTruoc || '', taiKhoan: tkCu });
            delete j.chayRieng;
            this.log('error', `❌ #${j.so} ${j.loi} (không còn tài khoản dự phòng dùng được)`);
            this.luu();
            continue;
          }
        } else ds = this._tkCho(j);
      }
      nhamToi.set(j, ds);
    }
    this._giuVideo(nhamToi);
    const can = new Set();
    for (const [j, ds] of nhamToi) for (const t of ds) can.add(this._khoa(t, j.duAn));
    for (const x of this.luong) if (!x.luong.ranh) can.add(this._khoaLuong(x));
    // 1.4.13: RAM cả app chạm giới hạn → không mở thêm / đóng luồng Muse đang rảnh (việc chờ luồng đang chạy xong).
    // Không còn luồng Muse nào chạy thì vẫn để một luồng chạy (khỏi đứng hẳn khi phần khác — Flow, giao diện — đã nặng).
    if ([...can].some((k) => this._laKhoaMuse(k)) && this._quaRam()) {
      const dangChayMuse = this.luong.some((x) => !x.luong.ranh && !(x.luong.nen && x.luong.nen !== 'muse'));
      let chua1 = !dangChayMuse;
      for (const k of [...can]) {
        if (!this._laKhoaMuse(k) || this.luong.some((x) => !x.luong.ranh && this._khoaLuong(x) === k)) continue;
        if (chua1) { chua1 = false; continue; }
        can.delete(k);
      }
    }
    this._canLuong(can);
    const nham = (v, tkId) => (nhamToi.get(v) || []).includes(tkId);
    const laMuse = (x) => !(x.luong.nen && x.luong.nen !== 'muse');
    const ramDay = this._ram && this._ram.qua;
    for (const x of [...this.luong]) {
      if (!x.luong.ranh) continue;
      // 1.4.13: RAM chạm giới hạn mà đã có luồng Muse đang chạy → luồng Muse rảnh không nhận việc mới, đóng để trả RAM.
      if (ramDay && laMuse(x) && this.luong.some((y) => y !== x && !y.luong.ranh && laMuse(y))) {
        this.luong.splice(this.luong.indexOf(x), 1);
        try { this.o.huyLuong(x.luong); } catch (_) { /* đã đóng */ }
        continue;
      }
      // Luồng riêng của dự án chỉ nhận việc của dự án đó; luồng dùng chung (Flow Music) chia lượt đều giữa các dự án.
      const boQua = (v) => !nham(v, x.taiKhoanId) || (!!x.duAn && v.duAn !== x.duAn);
      const j = x.duAn ? hd.viecKeTiep(this.viec, (v) => v.thread && v.taiKhoan === x.taiKhoanId, boQua) : this._viecChung(x, boQua);
      if (!j) continue;
      if (x.luong.nen === 'flow') {
        // Gom thêm việc cùng mẻ: cùng tài khoản nhắm tới, cùng dự án / loại / tỷ lệ / có-không ảnh.
        // Dự án chạy nhiều tài khoản cùng lúc → chia đều: mỗi tài khoản trong nhóm chỉ lấy phần của mình.
        // Việc bấm Chạy riêng đi mẻ riêng (không kéo theo cả hàng chờ của dự án đang nghỉ).
        const k = khoaMe(j);
        const cungMe = this.viec.filter((v) => v !== j && v.trangThai === 'cho' && nham(v, x.taiKhoanId) && khoaMe(v) === k &&
            this._duocChay(v))
          .sort((a, b) => (a.uuTienLuc ? 0 : 1) - (b.uuTienLuc ? 0 : 1) || a.taoLuc - b.taoLuc || a.id - b.id);
        const nhom = nhamToi.get(j) || [];
        const tabRanh = this.luong.filter((y) => y.luong.ranh && y.luong.nen === 'flow' && nhom.includes(y.taiKhoanId) && y.duAn === x.duAn).length;
        const phan = Math.ceil((cungMe.length + 1) / Math.max(1, tabRanh));
        const me = [j, ...cungMe].slice(0, Math.min(this.cd(j.duAn).flow.meToiDa, phan));
        for (const v of me) nhamToi.delete(v);
        if (!this.tkFlowDaChay.has(j.duAn)) this.tkFlowDaChay.set(j.duAn, new Set());
        this.tkFlowDaChay.get(j.duAn).add(x.taiKhoanId);
        this._giaoMe(x, me);
        continue;
      }
      nhamToi.delete(j);
      // Chat dở của tài khoản KHÁC (lỗi / tạm nghỉ / chưa đăng nhập) → gửi lại từ đầu bằng tài khoản này.
      if (j.thread && j.taiKhoan !== x.taiKhoanId) j.thread = '';
      this._giao(x, j);
    }
    this._xetXong(nhamToi);
  }

  /** Dự án nào chạy hết hàng chờ / không còn tài khoản chạy được thì thôi chạy; hết mọi thứ thì báo xong lượt. */
  _xetXong(nhamToi) {
    let tamDung = false;
    for (const id of [...this.duAnChay]) {
      const ten = this._tenDuAn(id);
      const conViec = this.viec.some((j) => j.duAn === id && (j.trangThai === 'cho' || j.trangThai === 'chay'));
      const ban = this.luong.some((x) => !x.luong.ranh && this._luongCuaDuAn(x, id));
      if (!conViec && !ban) {
        // Hết một lượt: việc lỗi còn lượt chạy lại → đưa về hàng chờ (gửi prompt mới) và chạy tiếp.
        const c = this.cd(id);
        const lai = this.viec.filter((j) => j.duAn === id && j.trangThai === 'loi' && (j.vongLai || 0) < theoNen(c, j.nen, 'tuChayLaiLoi'));
        if (lai.length) {
          for (const j of lai) {
            Object.assign(j, { trangThai: 'cho', buoc: '', thread: '', taiKhoan: '', thu: 0, tkLoi: [], vongTk: 0, batDauLuc: 0, xongLuc: 0, vongLai: (j.vongLai || 0) + 1 });
          }
          this.log('warning', `↻ Hết lượt — tự chạy lại ${lai.length} việc lỗi (lượt ${Math.max(...lai.map((j) => j.vongLai))}/${Math.max(...lai.map((j) => theoNen(c, j.nen, 'tuChayLaiLoi')))}) — dự án "${ten}"`);
          this.luu();
          continue;
        }
        this.duAnChay.delete(id);
        this.log('success', `✅ Dự án "${ten}": đã chạy hết hàng chờ.`);
        // Dọn dẹp (xoá chat Muse / dự án Flow) của dự án này — xong rồi mới tới tắt máy, cập nhật token.
        const don = this._canDonDep(id);
        if (don && this.o.donDep) {
          this._donCho = this._donCho.then(() => this.o.donDep(don)).catch((err) => this.log('error', `❌ Dọn dẹp: ${err.message}`));
        }
        this.o.bao();
      } else if (!ban) {
        // Còn việc chờ mà không tài khoản nào của dự án chạy được (chưa đăng nhập / đang tạm nghỉ) → dự án tạm dừng.
        const cho = [...nhamToi].filter(([j]) => j.duAn === id);
        if (cho.length && cho.every(([, ds]) => !ds.length) && !this.viec.some((j) => j.duAn === id && j.trangThai === 'chay')) {
          this.duAnChay.delete(id);
          this.duAnTamDung.add(id);
          this._baoTamDung(cho.map(([j]) => j), `dự án "${ten}"`);
          tamDung = true;
        }
      }
    }
    // 1.3.6: chức năng chạy theo hẹn giờ: hết việc → xong lượt hẹn; còn việc mà không tài khoản nào chạy được → tạm dừng.
    for (const [hid, x] of [...this.henDangChay]) {
      const l = x.loai;
      const nho = (j) => this._trongHen(x, j);
      const conViec = this.viec.some((j) => nho(j) && (j.trangThai === 'cho' || j.trangThai === 'chay'));
      const ban = this.luong.some((y) => !y.luong.ranh && (y.luong.dsViec || (y.luong.viec ? [y.luong.viec] : [])).some(nho));
      const ten = HG.TEN_CHUC_NANG[l];
      if (!conViec && !ban) {
        const lai = this.viec.filter((j) => nho(j) && j.trangThai === 'loi' && (j.vongLai || 0) < theoNen(this.cd(j.duAn), j.nen, 'tuChayLaiLoi'));
        if (lai.length) {
          for (const j of lai) {
            Object.assign(j, { trangThai: 'cho', buoc: '', thread: '', taiKhoan: '', thu: 0, tkLoi: [], vongTk: 0, batDauLuc: 0, xongLuc: 0, vongLai: (j.vongLai || 0) + 1 });
          }
          this.log('warning', `↻ Hẹn giờ ${ten}: hết lượt — tự chạy lại ${lai.length} việc lỗi (lượt ${Math.max(...lai.map((j) => j.vongLai))})`);
          this.luu();
          continue;
        }
        this.henDangChay.delete(hid);
        this.log('success', `✅ Hẹn giờ ${ten}: đã chạy hết việc ${TEN_LOAI[l]} đang chờ.`);
        // Dọn dẹp như khi dự án chạy hết hàng chờ — chỉ dự án vừa có việc chạy trong lượt hẹn này, không còn việc
        // chờ / đang chạy, và không đang được bấm Chạy.
        const daChay = new Set(this.viec.filter((j) => nho(j) && (j.xongLuc || 0) >= x.batDauLuc).map((j) => j.duAn));
        for (const id of daChay) {
          if (this.duAnDangChay(id) || this.viec.some((j) => j.duAn === id && (j.trangThai === 'cho' || j.trangThai === 'chay'))) continue;
          const don = this._canDonDep(id);
          if (don && this.o.donDep) this._donCho = this._donCho.then(() => this.o.donDep(don)).catch((err) => this.log('error', `❌ Dọn dẹp: ${err.message}`));
        }
        this.o.bao();
      } else if (!ban) {
        const cho = [...nhamToi].filter(([j]) => nho(j));
        if (cho.length && cho.every(([, ds]) => !ds.length) && !this.viec.some((j) => nho(j) && j.trangThai === 'chay')) {
          this.henDangChay.delete(hid);
          this._baoTamDung(cho.map(([j]) => j), `hẹn giờ ${ten}`);
          tamDung = true;
        }
      }
    }
    // Việc bấm Chạy riêng (dự án đang nghỉ) mà không còn tài khoản nào chạy được → thôi, về Chờ.
    const rieng = [...nhamToi].filter(([j]) => j.chayRieng && !this.duAnChay.has(j.duAn) && !nhamToi.get(j).length);
    if (rieng.length && !this.viec.some((j) => j.chayRieng && j.trangThai === 'chay')) {
      for (const [j] of rieng) delete j.chayRieng;
      this._baoTamDung(rieng.map(([j]) => j), `${rieng.length} việc chạy riêng`);
      tamDung = true;
    }
    if (tamDung) this._coTamDung = true;
    if (!this.dangChay && !this.coViecDangChay() && !this._baoHet) {
      this._baoHet = true;
      if (this._coTamDung) { this._coTamDung = false; return; }
      this.log('success', '✅ [HỆ THỐNG] Đã chạy hết hàng chờ.');
      this.o.bao();
      this._donCho.then(() => { if (!this.dangChay && this.o.hetLuot) this.o.hetLuot(); });
    }
  }

  _baoTamDung(ds, ai) {
    const ly = [...new Set(ds.flatMap((j) => this._dsTkGoc(j.duAn, j.nen, j.loai)))]
      .map((id) => {
        const a = this.o.taiKhoan.tim(id);
        if (!a) return null;
        const hetLuot = (a.hetLuotDen || 0) > Date.now() ? `hết lượt, nghỉ đến ${new Date(a.hetLuotDen).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}` : '';
        const kq = this.ketQuaTk[id];
        return `"${a.ten}": ${hetLuot || this.lyDoNghi[id] || (a.trangThai === 'can-dang-nhap' ? 'chưa đăng nhập' : kq && !kq.ok ? `lỗi: ${kq.loi}` : 'đang lỗi')}`;
      })
      .filter(Boolean);
    const coNhac = ds.some((j) => j.nen === 'fmusic');
    // 1.3.7: loại việc bị bỏ ở MỌI tài khoản của nền tảng đó (ô Ảnh / Video trong hộp chọn tài khoản).
    const boHet = [...new Set(ds.filter((j) => !this._dsTkGoc(j.duAn, j.nen, j.loai).length && this._dsTkGoc(j.duAn, j.nen).length)
      .map((j) => `${TEN_LOAI[j.loai] || j.loai} ${TEN_NEN[j.nen] || j.nen}`))];
    if (boHet.length) ly.push(`không tài khoản nào được bật ô ${boHet.join(', ')} — bấm nút tài khoản cạnh tên dự án để bật lại`);
    this.log('error', `⏸ Không còn tài khoản nào chạy được việc đang chờ (${ly.join(' · ') || 'chưa có tài khoản'}) — đã TẠM DỪNG ${ai} (không phí lượt). ` +
      'Kiểm tra Muse / Flow, đăng nhập lại rồi bấm Chạy — việc Muse đã gửi sẽ lấy tiếp kết quả từ chat cũ.' +
      (coNhac ? ' Flow Music hết lượt: thêm tài khoản Google Flow (kèm Flow Music) dự phòng, hoặc bấm Kiểm tra ở tài khoản đã có credit lại.' : ''));
    this.o.bao();
  }

  async _giao(x, j) {
    const tk = this.o.taiKhoan.tim(x.taiKhoanId);
    const lan = j.lanGiao = (j.lanGiao || 0) + 1;   // 1.4.0: lần giao này — kết quả của lần giao cũ (việc đã đổi bên) bị bỏ
    x.giaoLuc = Date.now(); x.viecGiao = j;          // 1.4.9: canh treo (_canhTreo)
    if (!this._soGiao) { this._soGiao = new WeakMap(); this._demGiao = 0; }
    this._soGiao.set(j, ++this._demGiao);            // 1.5.2: thứ tự giao (Flow Music gửi đúng thứ tự)
    delete j.tkMuon;
    Object.assign(j, { trangThai: 'chay', taiKhoan: x.taiKhoanId, batDauLuc: j.thread ? (j.batDauLuc || Date.now()) : Date.now(), loi: '' });
    this.luu();
    const nv = j.nhanVat.map((id) => this.nhanVat.find((n) => n.id === id)).filter(Boolean);
    let files = [];
    try {
      if (!j.thread) {
        for (const n of nv) for (const a of n.anh || []) files.push(this.o.docFile(a));
        for (const a of j.thamChieu || []) files.push(this.o.docFile(a));
      }
    } catch (err) {
      this._ketThuc(j, { ok: false, loi: `Không đọc được ảnh đính kèm: ${err.message}` }, tk);
      return;
    }
    const cd = this.cd(j.duAn);
    const r = await x.luong.chay(j, {
      tinNhan: j.loai === 'nhac' ? j.prompt : hd.taoTinNhan(j, nv, cd.mau),   // Flow Music: prompt nguyên văn vào ô chat
      files,
      png: cd.png,
      choToiDaGiay: j.loai === 'nhac' ? cd.choNhacGiay : j.loai === 'video' ? cd.choVideoGiay : cd.choAnhGiay,
      choChuGiay: j.loai === 'video' ? cd.choChuGiay * 2 : cd.choChuGiay,
      // 1.8.5: Flow Music — id các bài đã lưu cho việc nhạc KHÁC (không bao giờ lưu một bài cho hai việc).
      baiDaLay: () => this.viec.filter((v) => v !== j && v.nhacPhien && v.nhacPhien.chon && v.nhacPhien.chon.id).map((v) => v.nhacPhien.chon.id),
      choGui: async () => {
        if (j.nen === 'fmusic') await this._choLuotGuiNhac(j, x.taiKhoanId, lan);
        return this.choGui(x.taiKhoanId, theoNen(cd, j.nen, 'nghiGiuaLanGui'));
      },
      capNhat: (thay) => {
        if (j.lanGiao !== lan) return;
        Object.assign(j, thay);
        if (thay.thread) this._nhoChat(j, thay.thread, x.taiKhoanId);   // 1.5.2: nhớ mọi chat của việc (mở lại / tải về tay)
        if (thay.thread || thay.guiLuc) { delete j.kiemSo; delete j.ghiChuMo; this.luuNgay(); } else this._luuBuoc(thay);
      }
    });
    if (j.lanGiao !== lan) { this.o.bao(); return; }
    this._lamMoiLuong(x);
    this._ketThuc(j, r, tk);
  }

  /**
   * 1.4.13 — LÀM MỚI LUỒNG MUSE: luồng là một trang Muse chạy ngầm giữ suốt lượt; mỗi việc chỉ chuyển trang trong cùng
   * tiến trình nên RAM của trang phình dần (ảnh, video, bộ nhớ của trang Muse — thường 0,3 → 1,5 GB / trang). Chạy xong
   * `lamMoiLuongSau` việc, hoặc trang dùng quá `ramLuongToiDa` MB, hoặc RAM cả app chạm giới hạn → đóng hẳn cửa sổ (tiến
   * trình chết = trả hết RAM); _vong mở luồng mới khi cần. Gần như không tốn thêm: việc nào cũng nạp lại trang Muse từ đầu.
   */
  _lamMoiLuong(x) {
    if ((x.luong.nen && x.luong.nen !== 'muse') || !this.luong.includes(x) || !x.luong.ranh) return;
    x.soViec = (x.soViec || 0) + 1;
    const c = this.cd(x.duAn);
    let mb = 0;
    try { mb = (this.o.ramLuong && this.o.ramLuong(x.luong)) || 0; } catch (_) { /* luồng vừa đóng */ }
    const lyDo = this._quaRam() ? 'RAM cả app chạm giới hạn' : x.soViec >= c.lamMoiLuongSau ? `đã chạy ${x.soViec} việc`
      : c.ramLuongToiDa && mb >= c.ramLuongToiDa ? `trang Muse dùng quá ${c.ramLuongToiDa} MB` : '';
    if (!lyDo) return;
    this.luong.splice(this.luong.indexOf(x), 1);
    try { this.o.huyLuong(x.luong); } catch (err) { this.log('error', `❌ Đóng luồng: ${err.message}`); }
    this.log('info', `♻ Làm mới luồng ${x.luong.id || this._tenTk(x.taiKhoanId)} (${lyDo}${mb ? `; trang đang dùng ${docMB(mb)}` : ''}) — đóng trang cũ trả RAM, việc sau mở trang mới.`);
  }

  /** 1.4.13: giới hạn RAM cả app (GB; 0 = tự động 75% RAM máy). */
  _ramToiDaGB() {
    const g = parseFloat(this.caiDat.ramAppToiDa) || 0;
    return g > 0 ? g : Math.max(1, Math.round((os.totalmem() / 1073741824) * 0.75 * 10) / 10);
  }

  /**
   * 1.4.13: RAM cả app (mọi trang Muse / Flow / Flow Music + giao diện) đang ≥ giới hạn? Có trễ: vào khi ≥ 100 %, ra khi < 90 %
   * (khỏi bật / tắt liên tục). Đọc RAM tối đa mỗi 5 giây.
   */
  _quaRam() {
    if (!this.o.ramApp) return false;
    const bay = Date.now();
    if (!this._ram || bay - this._ram.luc >= 5000) {
      let gb = 0;
      try { gb = (this.o.ramApp() || 0) / 1073741824; } catch (_) { gb = 0; }
      const max = this._ramToiDaGB();
      const qua = this._ram && this._ram.qua ? gb >= max * 0.9 : gb >= max;
      if (qua && !(this._ram && this._ram.qua)) {
        this.log('warning', `⏸ RAM app ${docGB(gb)} — chạm giới hạn ${docGB(max)} (Cài đặt → Cả app → RAM tối đa): tạm chưa giao việc Muse mới, đóng luồng Muse đang rảnh; luồng đang chạy xong thì làm mới để trả RAM.`);
      } else if (!qua && this._ram && this._ram.qua) {
        this.log('info', `▶ RAM app còn ${docGB(gb)} (dưới giới hạn ${docGB(max)}) — giao việc Muse tiếp.`);
      }
      this._ram = { luc: bay, gb, qua };
    }
    return this._ram.qua;
  }

  /** 1.4.12: việc Muse đã gửi prompt (có chat thật) mà chưa có kết quả — kiểm được bằng cách mở lại chat. */
  /** 1.5.1: việc Muse đã có chat riêng (đã gửi, Muse đổi địa chỉ khỏi /thread/new) — mở lại / kiểm được. */
  _laMuseCoChat(j) {
    return (j.nen || 'muse') === 'muse' && !!j.thread && !!j.taiKhoan && !/\/thread\/new\b/.test(j.thread);
  }

  /** Số giây chờ tối đa của việc (theo loại, cài đặt của dự án). */
  _choGiay(j) {
    const c = this.cd(j.duAn);
    return j.loai === 'nhac' ? c.choNhacGiay : j.loai === 'video' ? c.choVideoGiay : c.choAnhGiay;
  }

  _laViecDo(j) {
    return (j.nen || 'muse') === 'muse' && !!j.thread && !!j.taiKhoan && !/\/thread\/new\b/.test(j.thread) &&
      ['cho', 'dung', 'loi'].includes(j.trangThai) && !j.dangKiem;
  }

  /** Số việc dở đang chờ kiểm / có thể kiểm (giao diện hiện nút "Kiểm tra việc dở"). */
  demViecDo(duAnId) {
    return this.viec.filter((j) => (!duAnId || j.duAn === duAnId) && (this._laViecDo(j) || j.dangKiem)).length;
  }

  /** 1.4.12: gọi một lần sau khi app sẵn sàng — kiểm các việc Muse dở từ lần chạy trước (mở app sau khi tắt đột ngột). */
  kiemKhiMo() {
    const ids = [...this.choKiem];
    if (!ids.length) return { ok: true, so: 0 };
    this.log('info', `🔎 Có ${ids.length} việc Muse đã gửi từ lần chạy trước mà chưa lấy kết quả — mở lại chat cũ để kiểm (xong rồi thì tải về, không tạo lại).`);
    const lech = this.viec.filter((j) => ids.includes(j.id) && j.ghiChuMo);
    for (const j of lech) this.log('warning', `⚠ #${j.so}: ${j.ghiChuMo} — xem lại chat gần nhất của "${this._tenTk(j.taiKhoan)}" nếu thấy video trùng.`);
    return this.kiemViecDo(ids, { tuDong: true });
  }

  /**
   * 1.4.12 — KIỂM VIỆC DỞ (người dùng 11/2026: "Muse đang tạo video mà bị tắt app đột ngột thì khi app trở lại tạo dễ
   * bị trùng hoặc lỗi … nếu video đã tạo xong thì tải về luôn chứ không cần tạo mới … có nút kiểm tra thủ công").
   * Mỗi tài khoản một cửa sổ Muse ngầm, mở lần lượt chat cũ của từng việc (không gửi gì), chờ ≤ KIEM_GIAY:
   *  • có kết quả → tải về, việc Xong;  • Muse báo hết lượt / chặn / từ chối → xử như lúc chạy (sang tài khoản khác);
   *  • Muse còn đang tạo → giữ chat, hẹn kiểm lại sau KIEM_LAI_MS (không giao lại cho ai trong lúc đó);
   *  • chat không có gì → thôi giữ: việc chạy như thường (tài khoản cũ dùng được thì chờ tiếp chat đó, không thì gửi lại).
   * Trả ngay; kết quả ghi nhật ký + dòng việc.
   * @param ids  null = mọi việc dở (nút "Kiểm tra việc dở"), hoặc danh sách id
   */
  kiemViecDo(ids, { tuDong = false } = {}) {
    const ds = this.viec.filter((j) => (!ids || ids.includes(j.id)) && this._laViecDo(j) && (tuDong || j.trangThai !== 'chay'));
    for (const id of ids || []) if (!ds.some((j) => j.id === id)) this.choKiem.delete(id);
    if (!ds.length) {
      if (!tuDong) this.log('info', '🔎 Không có việc Muse nào đang dở (đã gửi prompt mà chưa lấy kết quả) để kiểm.');
      this.o.bao();
      return { ok: true, so: 0 };
    }
    const theoTk = new Map();
    for (const j of ds) {
      if (!theoTk.has(j.taiKhoan)) theoTk.set(j.taiKhoan, []);
      theoTk.get(j.taiKhoan).push(j);
    }
    if (!this._dangKiemTk) this._dangKiemTk = new Map();
    let so = 0;
    for (const [tkId, jobs] of theoTk) {
      const hang = this._dangKiemTk.get(tkId);
      if (hang) { for (const j of jobs) if (!hang.includes(j)) { hang.push(j); so++; } continue; }
      this._dangKiemTk.set(tkId, jobs.slice());
      so += jobs.length;
      this._kiemTk(tkId).catch((err) => this.log('error', `❌ Kiểm việc dở ở "${this._tenTk(tkId)}": ${err.message}`));
    }
    if (!tuDong) this.log('info', `🔎 Kiểm ${so} việc Muse dở ở ${theoTk.size} tài khoản — mở lại chat cũ, xong rồi thì tải về.`);
    this.o.bao();
    return { ok: true, so };
  }

  async _kiemTk(tkId) {
    const hang = this._dangKiemTk.get(tkId);
    const tk = this.o.taiKhoan.tim(tkId);
    const kq = { xong: 0, dang: 0, khong: 0, khac: 0 };
    let l = null;
    try {
      while (hang.length) {
        const j = hang.shift();
        this.choKiem.delete(j.id);
        if (!this.viec.includes(j) || !this._laViecDo(j)) continue;
        if (!tk || tk.trangThai === 'can-dang-nhap') {
          // Không mở được chat cũ (tài khoản đã xoá / chưa đăng nhập) → không kiểm được: việc chạy như thường.
          j.kiemSo = KIEM_TOI_DA;
          kq.khac++;
          this.log('warning', `⚠ #${j.so}: không kiểm được chat cũ — ${tk ? `"${tk.ten}" chưa đăng nhập Muse` : 'tài khoản đã xoá'}; việc sẽ chạy lại như thường.`);
          continue;
        }
        if (!l) l = this.o.taoLuong(tk, 'kiem', null);
        const truoc = j.trangThai;
        const lan = j.lanGiao = (j.lanGiao || 0) + 1;
        Object.assign(j, { trangThai: 'chay', dangKiem: true, buoc: 'kiem' });
        this.o.bao();
        const cd = this.cd(j.duAn);
        let r;
        try {
          r = await l.chay(j, {
            tinNhan: '', files: [], png: cd.png, chiKiem: true, choToiDaGiay: KIEM_GIAY, choChuGiay: 24 * 3600,
            choGui: async () => {},
            capNhat: (thay) => { if (j.lanGiao === lan && thay.buoc) { j.buoc = thay.buoc === 'mo-lai' ? 'kiem' : thay.buoc; this.o.bao(); } }
          });
        } catch (err) { r = { ok: false, loi: err.message }; }
        delete j.dangKiem;
        // Bị xoá / đổi tài khoản (lanGiao) / bấm Dừng (trạng thái 'dung') giữa lúc kiểm → để nguyên như người dùng đã chọn.
        if (j.lanGiao !== lan || !this.viec.includes(j) || j.trangThai !== 'chay') continue;
        if (r.ok || r.chanLoai || r.tuChoi || r.hetLuot) {
          if (r.ok) kq.xong++; else kq.khac++;
          j.trangThai = 'chay';
          this._ketThuc(j, r, tk);
          if (r.ok) this.log('success', `🔎 #${j.so}: chat cũ ở "${tk.ten}" đã có kết quả — đã tải về, không tạo lại.`);
          continue;
        }
        Object.assign(j, { trangThai: truoc, buoc: '' });
        if (r.chuaXong && r.dangTao && (j.kiemSo || 0) + 1 < KIEM_TOI_DA) {
          j.kiemSo = (j.kiemSo || 0) + 1;
          j.kiemLai = Date.now() + KIEM_LAI_MS;
          kq.dang++;
          this.log('info', `🔎 #${j.so}: Muse vẫn đang tạo trong chat cũ ở "${tk.ten}" — giữ chat, kiểm lại sau ${Math.round(KIEM_LAI_MS / 60000)} phút (không tạo lại).`);
        } else {
          // Chat không có gì / không mở được / quá số lần → thôi giữ việc lại; tài khoản cũ dùng được thì luồng chạy
          // vẫn chờ tiếp chat đó, không thì gửi lại ở tài khoản khác.
          j.kiemSo = KIEM_TOI_DA;
          delete j.kiemLai;
          kq.khong++;
          this.log('warning', `🔎 #${j.so}: chưa thấy kết quả trong chat cũ ở "${tk.ten}"${r.loi && !r.chuaXong ? ` (${rutLoi(r.loi)})` : ''} — việc chạy như thường khi dự án chạy.`);
        }
      }
    } finally {
      this._dangKiemTk.delete(tkId);
      if (l) { try { this.o.huyLuong(l); } catch (_) { /* cửa sổ đã đóng */ } }
      const tong = kq.xong + kq.dang + kq.khong + kq.khac;
      if (tong) {
        this.log('info', `🔎 Kiểm việc dở ở "${this._tenTk(tkId)}": ${[kq.xong && `${kq.xong} đã có kết quả (tải về)`, kq.dang && `${kq.dang} Muse vẫn đang tạo`,
          kq.khong && `${kq.khong} chưa thấy kết quả`, kq.khac && `${kq.khac} chuyển / không kiểm được`].filter(Boolean).join(', ')}.`);
      }
      this.luu();
      this._vong();
    }
  }

  /** Giao một MẺ việc cho luồng Flow; mỗi việc xong / lỗi là báo về _ketThuc ngay, không đợi cả mẻ. */
  async _giaoMe(x, ds) {
    const tk = this.o.taiKhoan.tim(x.taiKhoanId);
    for (const j of ds) { Object.assign(j, { trangThai: 'chay', taiKhoan: x.taiKhoanId, batDauLuc: Date.now(), loi: '', buoc: 'Chờ Flow' }); delete j.tkMuon; }
    // 1.4.0: việc tách khỏi mẻ (đổi sang Muse, dừng rồi chạy lại ở mẻ khác…) → kết quả về sau của mẻ NÀY không ghi vào nó nữa.
    const lan = new Map(ds.map((j) => [j, (j.lanGiao = (j.lanGiao || 0) + 1)]));
    const cuaMe = (j) => lan.get(j) === j.lanGiao;
    this.luu();
    const d = this.duAn.find((v) => v.id === ds[0].duAn) || { ten: 'Du_an' };
    try {
      await x.luong.chayMe(ds, {
        caiDat: this.cd(ds[0].duAn).flow,
        // Tên file / tên trên Flow = mã việc: chỉ [A-Za-z0-9_] để còn dùng làm @tên của Character Sync.
        // 1.3.0: ảnh và video đánh số riêng (đều từ 1) → video thêm "v" để không trùng tên ảnh cùng số trên Flow.
        tenFile: (j) => `${hd.slugTen(d.ten)}_${j.loai === 'video' ? 'v' : ''}${String(j.so).padStart(3, '0')}`,
        anhCua: (j) => [
          ...j.nhanVat.map((id) => this.nhanVat.find((n) => n.id === id)).filter(Boolean).flatMap((n) => n.anh || []),
          ...(j.thamChieu || [])
        ].filter((p) => this.o.tonTai(p)),
        // Kết quả đã có của các việc khác cùng loại — để luồng Flow nhận ra file engine tải nhầm (video cũ cùng prompt).
        fileCu: (j) => this.viec.filter((v) => v !== j && v.loai === j.loai).flatMap((v) => v.files || [])
          .filter((p) => this.o.tonTai(p)),
        capNhat: (j, thay) => { if (cuaMe(j) && this.viec.includes(j) && j.trangThai === 'chay') { Object.assign(j, thay); this._luuBuoc(thay); } },
        xong: (j, r) => { if (cuaMe(j)) this._ketThuc(j, r, tk); else this.o.bao(); }
      });
    } catch (err) {
      this.log('error', `❌ [${x.luong.id}] ${err.message}`);
      for (const j of ds) if (cuaMe(j) && j.trangThai === 'chay' && j.taiKhoan === x.taiKhoanId) this._ketThuc(j, { ok: false, loi: err.message }, tk);
    }
    this.o.bao();
  }

  /** Dự án của việc còn tài khoản KHÁC dùng được trên cùng nền tảng (để chuyển sang dự phòng) — hoặc
   *  việc chuyển được sang bên kia (Muse ⇄ Flow). */
  coDuPhong(tkId) {
    return this.viec.some((j) => j.taiKhoan === tkId && j.trangThai === 'chay' &&
      (this._dsTk(j.duAn, j.nen, j.loai).some((id) => id !== tkId && !this._nghi(id)) || this._coTheDoiNen(j)));
  }

  _nenKhac(nen) { return nen === 'muse' ? 'flow' : nen === 'flow' ? 'muse' : null; }

  /**
   * GIỮ ĐỦ SỐ TÀI KHOẢN CHẠY CÙNG LÚC (nhật ký 18/10/2026 00:42). Dự án chạy 5 tài khoản Flow cùng lúc (+3 dự phòng);
   * 7 tài khoản lần lượt hết credit / bị "hoạt động bất thường", còn đúng 1 tài khoản Flow chạy suốt 7 phút mà Muse
   * ngồi không — bản cũ chỉ chuyển sang Muse khi MỌI tài khoản Flow đều nghỉ, và lúc đó chuyển CẢ hàng chờ (321 video)
   * sang Muse luôn, Flow nghỉ xong cũng không lấy lại được.
   * Giờ mỗi lượt _vong, với mỗi (dự án, bên, loại việc) đang có việc chờ:
   *   cần  = số tài khoản Chạy của bên đó (chaySong, không quá số tài khoản của dự án);
   *   được = số tài khoản bên đó (Chạy + Dự phòng) còn chạy được loại việc này ngay bây giờ;
   *   thiếu = cần − được (dự phòng vào thay trước, hết dự phòng mới thiếu).
   * Thiếu k tài khoản → bên kia chạy thêm k tài khoản (_muonTk → _soSong) và nhận việc vừa đủ cho k tài khoản đó
   * (k × số luồng mỗi tài khoản Muse, hoặc k × số tab × mỗi mẻ của Flow), không hơn. Bên này có lại tài khoản
   * (hết giờ nghỉ) → việc mượn CHƯA chạy quay về. Việc mượn mang `muon = {tu, quaCu}`; hỏng ở mọi tài khoản bên
   * kia thì còn về được bên cũ một lần (_coTheDoiNen), không đẩy qua lại mãi.
   */
  _canBang() {
    this._muonTk = new Map();
    const nhom = new Map();
    for (const j of this.viec) {
      if (j.trangThai !== 'cho' || !this._duocChay(j) || !this._nenKhac(j.nen)) continue;
      const tu = j.muon ? j.muon.tu : j.nen;
      const k = `${j.duAn}|${tu}|${j.loai}`;
      if (!nhom.has(k)) nhom.set(k, { duAn: j.duAn, tu, loai: j.loai });
    }
    for (const { duAn, tu, loai } of nhom.values()) {
      const den = this._nenKhac(tu);
      const c = this.cd(duAn);
      const can = Math.max(1, Math.min(this._soSong(duAn, tu, true, loai), this._dsTkGoc(duAn, tu, loai).length));
      const duoc = this._dsTk(duAn, tu, loai).filter((id) => !this._nghi(id) && !this._nghiLoai(id, loai)).length;
      const thieu = c.doiNenKhiLoi ? Math.max(0, can - duoc) : 0;
      const moiTk = den === 'muse' ? c.luongMoiTK : c.flow.tabMoiTK * c.flow.meToiDa;
      const han = thieu * moiTk;
      const daMuon = this.viec.filter((v) => v.duAn === duAn && v.loai === loai && v.muon && v.muon.tu === tu && v.nen === den &&
        (v.trangThai === 'cho' || v.trangThai === 'chay'));
      if (daMuon.length < han) {
        const ung = this.viec.filter((v) => v.trangThai === 'cho' && this._duocChay(v) && v.duAn === duAn && v.nen === tu && v.loai === loai &&
            !v.muon && !v.thread && this._coTheDoiNen(v))
          .sort((a, b) => (a.uuTienLuc ? 0 : 1) - (b.uuTienLuc ? 0 : 1) || a.taoLuc - b.taoLuc || a.id - b.id)
          .slice(0, han - daMuon.length);
        if (ung.length) {
          for (const v of ung) {
            v.muon = { tu, quaCu: [...(v.daQuaNen || [])] };
            v.daQuaNen = [...new Set([...(v.daQuaNen || []), den])];
            Object.assign(v, { nen: den, buoc: '', taiKhoan: '', tkLoi: [], vongTk: 0, thu: 0 });
            if (den === 'muse') v.tuFlow = true;
          }
          const ten = loai === 'video' ? 'video' : 'ảnh';
          this.log('warning', `🔀 ${TEN_NEN[tu]} → ${TEN_NEN[den]}: dự án "${this._tenDuAn(duAn)}" chạy ${can} tài khoản ${TEN_NEN[tu]} cùng lúc ` +
            `nhưng chỉ còn ${duoc} tài khoản chạy được ${ten} — ${TEN_NEN[den]} chạy thêm ${thieu} tài khoản, nhận ${ung.length} ${ten} ` +
            `#${ung.map((v) => v.so).join(', #')}. ${TEN_NEN[tu]} có lại tài khoản thì ${ten} chưa chạy quay về ${TEN_NEN[tu]}.`);
          this.luu();
        }
      } else if (daMuon.length > han) {
        // Bên cũ có lại tài khoản: trả việc mượn chưa chạy (mới mượn sau trả trước).
        const dangChay = daMuon.filter((v) => v.trangThai === 'chay').length;
        const tra = daMuon.filter((v) => v.trangThai === 'cho' && !v.thread).reverse().slice(0, daMuon.length - Math.max(han, dangChay));
        if (tra.length) {
          for (const v of tra) {
            v.daQuaNen = v.muon.quaCu;
            Object.assign(v, { nen: tu, buoc: '', taiKhoan: '', tkLoi: [], vongTk: 0, thu: 0 });
            delete v.muon;
            if (tu === 'flow') delete v.tuFlow;
          }
          this.log('info', `🔀 ${TEN_NEN[tu]} đã có lại tài khoản chạy được (dự án "${this._tenDuAn(duAn)}") — ` +
            `${tra.length} ${loai === 'video' ? 'video' : 'ảnh'} chưa chạy quay về ${TEN_NEN[tu]}: #${tra.map((v) => v.so).join(', #')}.`);
          this.luu();
        }
      }
      if (thieu) this._muonTk.set(`${duAn}|${den}`, Math.max(this._muonTk.get(`${duAn}|${den}`) || 0, thieu));
    }
  }
  /** Việc chuyển được sang bên kia: bật công tắc, chưa từng ở bên đó, bên đó có tài khoản chạy được ngay. */
  _coTheDoiNen(j) {
    const k = this._nenKhac(j.nen);
    return !!(k && this.cd(j.duAn).doiNenKhiLoi && !(j.daQuaNen || []).includes(k) &&
      this._tkDoiNen(j.duAn, k, j.loai).some((id) => !this._nghi(id) && !this._nghiLoai(id, j.loai)));
  }
  /** Tài khoản bên kia nhận được việc chuyển sang: dự án tự chọn, hoặc đã đăng nhập chắc chắn — tài khoản
   *  mặc định chưa ai đăng nhập (vd "Flow 1" của người chỉ dùng Muse) không được tính. */
  _tkDoiNen(duAnId, nen, loai) {
    const d = this.duAn.find((x) => x.id === duAnId);
    const chon = new Set((d && d.taiKhoan) || []);
    return this._dsTk(duAnId, nen, loai).filter((id) => { const a = this.o.taiKhoan.tim(id); return chon.has(id) || (a && a.trangThai === 'da-dang-nhap'); });
  }

  /**
   * Chuyển việc sang bên kia (Muse ⇄ Flow), gửi mới từ đầu: ảnh nguồn / tham chiếu giữ nguyên, Flow tự tải
   * ảnh lên kho của nó. Mỗi việc chỉ đổi bên một lần (`daQuaNen`).
   * @returns số việc đã chuyển
   */
  _doiNen(ds, lyDo) {
    const chuyen = ds.filter((v) => this._coTheDoiNen(v));
    if (!chuyen.length) return 0;
    const tu = chuyen[0].nen, den = this._nenKhac(tu);
    for (const v of chuyen) {
      v.daQuaNen = [...new Set([...(v.daQuaNen || []), v.nen, den])];
      delete v.muon;
      Object.assign(v, { nen: den, trangThai: 'cho', buoc: '', thread: '', taiKhoan: '', tkLoi: [], vongTk: 0, thu: 0, loi: '' });
      if (den === 'muse') v.tuFlow = true;
      delete v.flowAnh;
    }
    const loai = chuyen[0].loai === 'video' ? 'video' : 'ảnh';
    this.log('warning', `🔀 ${TEN_NEN[tu]} → ${TEN_NEN[den]}: ${lyDo} — chuyển ${chuyen.length > 1 ? `${chuyen.length} ${loai}` : loai} #${chuyen.map((v) => v.so).join(', #')} sang ${TEN_NEN[den]}.`);
    this.luu();
    return chuyen.length;
  }

  _ketThuc(j, r, tk) {
    if (!this.viec.includes(j)) { this.o.bao(); return; }    // đã bị xoá giữa chừng
    // 1.3.0: việc đã bị DỪNG RIÊNG (trong mẻ Flow đang chạy) → bỏ kết quả về sau của nó.
    if (j.trangThai === 'dung') { this.o.bao(); return; }
    // 1.4.0: người dùng bấm đổi sang bên kia lúc việc đang chạy ở Muse → luồng Muse đã dừng (hoặc lỗi): chuyển, chạy ngay.
    if (j.chuyenNen && !r.ok) {
      const { nen, chay } = j.chuyenNen;
      this._apNen(j, nen);
      delete j.chayRieng;
      if (chay) this._chayRieng([j]);
      this.log('warning', `🔀 #${j.so} đã dừng ở Muse — chạy lại ở ${TEN_NEN[nen]}.`);
      this.luu();
      return;
    }
    this._ketThucViec(j, r, tk);
    // Việc chạy riêng đã tới trạng thái cuối → thôi cờ chạy riêng.
    if (TRANG_XONG.has(j.trangThai)) { delete j.chayRieng; delete j.uuTienLuc; delete j.chuyenNen; }
    if (j.trangThai !== 'chay') delete j.dungTay;
    this.luu();
  }

  _ketThucViec(j, r, tk) {
    const d = this.duAn.find((x) => x.id === j.duAn) || { ten: 'Du_an' };
    const c = this.cd(j.duAn);
    if (r.ok) {
      try {
        const video = j.loai === 'video', nhac = j.loai === 'nhac';
        const tai = nhac ? c.taiNhac : video ? c.taiVideo : c.taiAnh;   // 1.5.3: nhạc cũng tắt được (bật Drive → tự tắt)
        let goc = tai ? this.thuMucRa(j.loai, j.duAn) : this.thuMucTamDuAn(j.duAn);
        let mau = nhac ? c.tenNhac : video ? c.tenVideo : c.tenAnh;
        // Video nối từ ảnh (Flow ⇄ Muse): lưu NGAY CẠNH ảnh nguồn, cùng tên — 325.jpg → 325.mp4. Người dùng
        // đặt thư mục ảnh riêng mà video vẫn vào thư mục mặc định thì tưởng video không được tải về
        // (nhật ký 15/10/2026: ảnh "325.jpg", video "Mac_dinh\Mac_dinh_270.mp4" ở chỗ khác).
        // 1.0.4: tắt "cạnh ảnh" mà đã chọn thư mục riêng cho video nối từ ảnh → lưu vào đó, vẫn cùng tên ảnh.
        if (video && (j.tuAnh || j.anhCoSan) && tai) {   // 1.4.2: video từ ảnh đã có trong thư mục lưu như video nối từ ảnh
          const anhNguon = (j.thamChieu || []).slice(-1)[0] || '';
          // 1.2.9: dự án đã chọn thư mục riêng (trang Tạo ảnh → Ảnh xong → tự tạo video) → ưu tiên hơn cài đặt chung.
          if (d.thuMucVideoAnh) {
            goc = d.thuMucVideoAnh;
            mau = '{tenAnh}';
          } else if (c.videoCanhAnh) {
            if (anhNguon && !path.resolve(anhNguon).startsWith(path.resolve(this.o.thuMucTam))) {
              goc = path.dirname(anhNguon);
              mau = '{tenAnh}';
            }
          } else if (c.thuMucVideoAnh) {
            goc = c.thuMucVideoAnh;
            mau = '{tenAnh}';
          }
        }
        const cu = j.files || [];
        // 1.4.1: tên đưa lên Drive = tên ĐÚNG theo mẫu (bỏ " (2)" mà máy phải thêm vì thư mục trên máy đã có file
        // cùng tên của dự án / lần chạy khác). Video đặt tên theo ảnh ({tenAnh}) → theo tên Drive của ảnh nguồn.
        const anhGoc = j.tuAnh && this.viec.find((x) => x.id === j.tuAnh);
        const jTen = anhGoc && (anhGoc.tenDrive || [])[0]
          ? { ...j, thamChieu: [...(j.thamChieu || []).slice(0, -1), anhGoc.tenDrive[0]] } : j;
        const tenDrive = [];
        j.files = r.files.map((f, i) => {
          if (f.duongDan && !f.mime) f.mime = hd.mimeTuDuoi(f.duongDan);
          tenDrive.push(hd.tenFile(d, jTen, f.mime, i, mau).split('/').pop());
          let dich = path.join(goc, hd.tenFile(d, j, f.mime, i, mau));
          // Đã có file trùng tên mà KHÔNG phải file cũ của chính việc này (Tạo lại) → thêm (2), (3)…,
          // không bao giờ ghi đè kết quả khác (kể cả của việc đã dọn khỏi danh sách).
          for (let n = 2; this.o.tonTai(dich) && !cu.includes(dich); n++) {
            dich = path.join(goc, hd.tenFile(d, j, f.mime, i, mau)).replace(/(\.[^.\\/]+)$/, ` (${n})$1`);
          }
          if (f.duongDan) this.o.chuyenFile(f.duongDan, dich);       // Flow: file đã tải về thư mục tạm
          else this.o.ghiFile(dich, Buffer.from(f.b64, 'base64'));   // Muse: dữ liệu lấy từ trang
          return dich;
        });
        Object.assign(j, { trangThai: 'xong', buoc: '', xongLuc: Date.now(), loi: '', tam: !tai, tenDrive });
        if (r.flowTen) j.flowTen = { tk: j.taiKhoan, ten: r.flowTen };
        this.loiLienTiep[j.taiKhoan] = 0;
        if (j.taiKhoan) this.ketQuaTk[j.taiKhoan] = { ok: true, luc: Date.now() };
        // 1.4.7: đếm việc xong kể từ lần bị báo "bất thường" gần nhất — bị báo lại chỉ sau vài việc là dấu hiệu bị đánh dấu.
        if (j.taiKhoan) this.xongTuBatThuong[j.taiKhoan] = (this.xongTuBatThuong[j.taiKhoan] || 0) + 1;
        this.log('success', `✅ [HỆ THỐNG] Việc #${j.so} xong ${TEN_LOAI[j.loai] || 'ảnh'}${r.ghiChu ? ` (${r.ghiChu})` : ''}: ` +
          (tai ? j.files[0] : `${path.basename(j.files[0])} (không tải về — chỉ giữ trong app)`) + hd.chuCoAnh(r.files[0]));
        // 1.5.3: ảnh Muse nhỏ bất thường (chỉ lấy được bản xem trước) → báo để người dùng biết mà tải lại.
        if (hd.laAnhNho(r.files[0])) {
          this.log('warning', `⚠️ [HỆ THỐNG] Việc #${j.so}: ảnh chỉ ${r.files[0].w}×${r.files[0].h} — có thể Muse chỉ cho bản xem trước. ` +
            'Mở "Tab của việc này" để xem / tải lại ảnh.');
        }
        this._lenDrive(j);   // 1.4.0: bật "tự đưa lên Google Drive" thì chép sang thư mục Drive (chạy nền)
        this._noiVideo(j, d);
      } catch (err) {
        Object.assign(j, { trangThai: 'loi', buoc: '', loi: `Không ghi được file: ${err.message}` });
        this.log('error', `❌ #${j.so} ${j.loi}`);
      }
    } else if (r.dung) {
      // Dừng riêng việc này (nút Dừng ở dòng việc) → "Đã dừng"; dừng cả dự án → về hàng chờ.
      Object.assign(j, { trangThai: j.dungTay ? 'dung' : 'cho', buoc: '' });
      if (j.dungTay) j.uuTienLuc = 0;
      if (!r.giuThread) j.thread = '';
    } else if (r.chanLoai) {
      // Muse báo tài khoản bị chặn tạo loại việc này (403 / chặn khu vực): lỗi của TÀI KHOẢN — không tính lần
      // thử, tài khoản thôi nhận loại việc này một lúc (loại khác vẫn chạy), việc sang tài khoản khác ngay.
      const tkId = j.taiKhoan;
      Object.assign(j, { trangThai: 'cho', buoc: '', loi: r.loi, thread: '' });
      if (!this._nghiLoai(tkId, j.loai)) {
        this.lyDoNghi[tkId] = r.loi;
        if (j.loai === 'video' && this.o.taiKhoan.tim(tkId)) {
          // Chặn khu vực không tự hết sau 1 giờ: nhớ trên tài khoản (24 giờ, qua cả lần mở app sau) để không gửi
          // lại video vào tài khoản này mỗi lần bấm Chạy. Tài khoản vẫn tạo ảnh. Bấm Kiểm tra để thử lại sớm.
          this.o.taiKhoan.sua(tkId, { chanVideoDen: Date.now() + CHAN_VIDEO_MS, lyDoChanVideo: r.loi, chanVideoHetLuot: !!r.hetLuotLoai });
          this.log('warning', `⚠ "${this._tenTk(tkId)}": ${r.loi} — ${r.hetLuotLoai ? 'hết lượt tạo video: ' : ''}tài khoản này thôi nhận VIDEO 24 giờ (vẫn tạo ảnh); video chuyển sang tài khoản Muse khác, hết tài khoản Muse thì sang Flow. Bấm Kiểm tra ở tài khoản để thử lại sớm.`);
        } else {
          // 1.4.12: hết lượt tạo ảnh → nghỉ loại ảnh lâu như hết lượt Flow Music (6 giờ); chặn khác → 60 phút như trước.
          const ms = r.hetLuotLoai ? NGHI_HET_LUOT_MS : NGHI_CHAN_LOAI_MS;
          this.nghiLoai[`${tkId}:${j.loai}`] = Date.now() + ms;
          this.log('warning', `⚠ "${this._tenTk(tkId)}": ${r.loi} — tài khoản này thôi nhận việc ${TEN_LOAI[j.loai] || j.loai} ${ms >= 3600000 ? `${Math.round(ms / 3600000)} giờ` : `${Math.round(ms / 60000)} phút`}, việc chuyển sang tài khoản khác.`);
        }
      }
      // 1.4.12: nói rõ việc đi đâu (người dùng: "next luôn sang tài khoản tiếp theo để chạy chứ không chờ tạo lại").
      const sang = this._tkCho(j).find((id) => id !== tkId);
      this.log('warning', `↪ #${j.so} chuyển ngay sang ${sang ? `"${this._tenTk(sang)}"` : 'tài khoản khác (hiện chưa có tài khoản nào còn lượt — chờ)'} — không tính lỗi.`);
    } else if (r.tuChoi && this._coTheDoiNen(j)) {
      // Muse nói không tạo được video / ảnh từ CHÍNH ảnh này (lỗi của ảnh, không phải của tài khoản —
      // tài khoản Muse khác cũng từ chối) → chỉ riêng việc này sang Flow ngay, việc khác vẫn chạy ở Muse.
      j.loiTruoc = r.loi;
      this._doiNen([j], `#${j.so} ${r.loi}`);
    } else if (r.matKetNoi) {
      // Muse của TÀI KHOẢN này hỏng chứ không phải việc hỏng: không tính lần thử, tài khoản tạm nghỉ,
      // việc sang tài khoản dự phòng (không còn tài khoản nào → _vong tạm dừng hàng chờ, khỏi phí lượt).
      Object.assign(j, { trangThai: 'cho', buoc: '', loi: r.loi });
      if (!r.giuThread) j.thread = '';
      if (!r.daNghi) this._choNghi(j.taiKhoan, r.loi);
    } else if (r.hetLuot) {
      // Flow Music báo tài khoản hết credit / chạm giới hạn: không phải lỗi của việc — tài khoản nghỉ lâu, việc về
      // hàng chờ và TẠO LẠI ở tài khoản dự phòng kế tiếp (không tính lần thử). Không còn tài khoản nào
      // → _vong tạm dừng hàng chờ.
      const tkId = j.taiKhoan;
      Object.assign(j, { trangThai: 'cho', buoc: '', loi: r.loi, thread: '' });
      if (tk) this.o.taiKhoan.sua(tkId, { hetLuotDen: Date.now() + (r.nghiMs > 0 ? r.nghiMs : NGHI_HET_LUOT_MS), lyDoHetLuot: r.loi });
      this.lyDoNghi[tkId] = r.loi;
      const sang = hd.taiKhoanChoViec({ tkLoi: [] }, this._dsTk(j.duAn, j.nen, j.loai), (id) => this._nghi(id));
      this.log('warning', `↪ #${j.so} ${r.loi} (ở "${this._tenTk(tkId)}")${sang ? ` — tạo lại ở "${this._tenTk(sang)}"` : ' — không còn tài khoản dự phòng nào còn lượt'}`);
    } else if (r.quaGio && r.dangTao && this._laMuseCoChat(j) && (j.kiemSo || 0) < KIEM_TOI_DA) {
      // 1.5.1: hết giờ chờ mà Muse VẪN ĐANG TẠO trong chat → không phải lỗi của tài khoản: giữ chat, việc về Chờ và
      // KIỂM LẠI chat đó sau KIEM_LAI_MS (cùng cơ chế kiểm việc dở) — không gửi lại ở tài khoản khác, không tính lỗi,
      // tài khoản không bị nghỉ. Muse xong thì tải về; quá KIEM_TOI_DA lần kiểm vẫn chưa xong thì chạy như thường.
      j.kiemSo = (j.kiemSo || 0) + 1;
      Object.assign(j, { trangThai: 'cho', buoc: '', loi: '', kiemLai: Date.now() + KIEM_LAI_MS });
      if (j.taiKhoan) this.ketQuaTk[j.taiKhoan] = { ok: true, luc: Date.now() };
      this.log('info', `⏳ #${j.so} Muse vẫn đang tạo sau ${this._choGiay(j)} giây ở "${this._tenTk(j.taiKhoan)}" — giữ chat, kiểm lại sau ${Math.round(KIEM_LAI_MS / 60000)} phút (không gửi lại, không tính lỗi; lần ${j.kiemSo}/${KIEM_TOI_DA}).`);
    } else if (r.canDangNhap) {
      Object.assign(j, { trangThai: 'cho', buoc: '' });
      if (!r.giuThread) j.thread = '';
      if (tk && tk.trangThai !== 'can-dang-nhap') {
        this.o.taiKhoan.sua(tk.id, { trangThai: 'can-dang-nhap' });
        this.log('error', `🔒 Tài khoản "${tk.ten}" chưa đăng nhập ${TEN_NEN[tk.nen || 'muse']} — tạm bỏ qua. Vào mục Tài khoản để đăng nhập.`);
      }
    } else {
      // Lỗi (kể cả quá lâu) → NGAY LẬP TỨC chuyển việc sang tài khoản kế tiếp: chính → dự phòng 1 →
      // dự phòng 2 → … → quay về chính (vòng mới) → … Việc lỗi ở MỌI tài khoản thêm `tuThuLai` vòng
      // nữa mới đánh Lỗi. Tài khoản lỗi liên tiếp thì tạm nghỉ; mọi tài khoản đều nghỉ → _vong tạm
      // dừng hàng chờ (lỗi liên tục ở tất cả tài khoản thì mới dừng).
      const tkId = j.taiKhoan;
      const ds = this._dsTk(j.duAn, j.nen, j.loai);
      j.tkLoi = [...new Set([...(j.tkLoi || []), tkId])];
      j.loiTruoc = r.loi;
      this.loiLienTiep[tkId] = (this.loiLienTiep[tkId] || 0) + 1;
      if (tkId) this.ketQuaTk[tkId] = { ok: false, luc: Date.now(), loi: rutLoi(r.loi) };
      // Tài khoản lỗi liên tiếp → cả dự án sang tài khoản dự phòng một thời gian (chỉ khi có dự phòng).
      // Ảnh Flow chuyển được sang Muse thì Muse cũng tính là dự phòng.
      const coDuPhong = ds.some((id) => id !== tkId) || this._coTheDoiNen(j);
      if (this.loiLienTiep[tkId] >= LOI_LIEN_TIEP_NGHI && coDuPhong) this._choNghi(tkId, `lỗi ${this.loiLienTiep[tkId]} việc liên tiếp, lần gần nhất: ${rutLoi(r.loi)}`);
      j.thu = (j.thu || 0) + 1;
      // Mọi tài khoản của dự án đều đã lỗi việc này → hết một vòng, vòng sau bắt đầu lại từ tài khoản chính.
      if (!ds.some((id) => !j.tkLoi.includes(id))) { j.vongTk = (j.vongTk || 0) + 1; j.tkLoi = []; }
      const vong = j.vongTk || 0, soVong = theoNen(c, j.nen, 'tuThuLai') + 1;
      if (vong < soVong) {
        const sang = hd.taiKhoanChoViecDs({ tkLoi: j.tkLoi }, ds, (id) => this._nghi(id), this._soSong(j.duAn, j.nen, false, j.loai))
          .find((id) => id !== tkId) || hd.taiKhoanChoViec({ tkLoi: j.tkLoi }, ds, (id) => this._nghi(id));
        const nhan = ds.length > 1 ? `vòng ${vong + 1}/${soVong}` : `${j.thu}/${soVong - 1}`;
        if (sang && sang !== tkId) {
          j.thread = '';
          this.log('warning', `↪ #${j.so} ${r.loi} (ở "${this._tenTk(tkId)}") — chuyển sang "${this._tenTk(sang)}" (${nhan})`);
        } else if (!sang) {
          j.thread = '';
          this.log('warning', `⏸ #${j.so} ${r.loi} — mọi tài khoản của dự án đều đang nghỉ (${nhan})`);
        } else {
          // Chỉ còn đúng tài khoản này: thử lại từ đầu. Lần thử lại đầu: chat còn dùng được (hết giờ
          // chờ…) thì chờ tiếp chat đó; sau đó gửi mới.
          if (!(r.giuThread && j.thu === 1)) j.thread = '';
          this.log('warning', `↻ #${j.so} ${r.loi} — thử lại ở "${this._tenTk(sang)}" (${nhan})`);
        }
        Object.assign(j, { trangThai: 'cho', buoc: '', loi: r.loi });
      } else if (this._coTheDoiNen(j) && this._doiNen([j], `#${j.so} ${r.loi} ở mọi tài khoản ${TEN_NEN[j.nen]}`)) {
        // Đã chuyển sang bên kia.
      } else {
        Object.assign(j, { trangThai: 'loi', buoc: '', loi: r.loi, xongLuc: Date.now() });
        this.log('error', `❌ #${j.so} ${r.loi}${ds.length > 1 ? ` (đã thử ${soVong} vòng qua ${ds.length} tài khoản)` : ''}`);
      }
    }
    if (tk && r.ok && tk.trangThai !== 'da-dang-nhap') this.o.taiKhoan.sua(tk.id, { trangThai: 'da-dang-nhap' });
  }

  /** Tài khoản tạm nghỉ (mặc định NGHI_MS): việc của mọi dự án chuyển sang tài khoản dự phòng. */
  _choNghi(id, lyDo, ms = NGHI_MS) {
    if (!id || this._nghi(id)) return;
    this.nghiDen[id] = Date.now() + ms;
    this.lyDoNghi[id] = lyDo;
    const lau = ms >= 2 * 3600000 ? `${Math.round(ms / 3600000)} giờ` : `${Math.round(ms / 60000)} phút`;
    this.log('warning', `⚠ "${this._tenTk(id)}": ${lyDo} — tạm nghỉ tài khoản này ${lau}, việc chuyển sang tài khoản dự phòng (nếu có).`);
  }

  /**
   * 1.4.5: cả máy nghỉ Flow — mọi tài khoản Flow (trừ `tru`, tài khoản vừa nghỉ riêng) nghỉ ít nhất `ms`, luồng đang
   * chạy dừng, việc về hàng chờ (ảnh sang Muse nếu bật Muse ⇄ Flow). Bấm "Chạy lại ngay" ở tài khoản thì bỏ nghỉ.
   */
  nghiCaFlow(ms, lyDo, tru) {
    const den = Date.now() + ms, ds = [];
    for (const tk of this.o.taiKhoan.ds) {
      if ((tk.nen || 'muse') !== 'flow' || tk.id === tru || (this.nghiDen[tk.id] || 0) >= den) continue;
      this.nghiDen[tk.id] = den;
      // 1.4.7: ghi rõ đây là nghỉ theo CẢ MÁY — người dùng đọc thẻ đỏ tưởng chính tài khoản này bị Google báo (26/10/2026).
      this.lyDoNghi[tk.id] = `Cả máy nghỉ Flow (tài khoản này không bị báo): ${lyDo}`;
      ds.push(tk.id);
      for (const x of this.luong) if (x.taiKhoanId === tk.id && !x.luong.ranh) x.luong.dung(lyDo);
    }
    this.log('error', `🛑 Cả máy nghỉ Flow ${Math.round(ms / 3600000)} giờ: ${lyDo}. Chạy tiếp chỉ làm các tài khoản còn lại dính theo` +
      `${ds.length ? ` — ${ds.length} tài khoản Flow khác cũng nghỉ` : ''}; ảnh chờ sang Muse nếu dự án bật Muse ⇄ Flow và có tài khoản Muse.`);
    this.o.bao();
    return ds;
  }

  dong() {
    clearInterval(this.hen); clearInterval(this.henTheoDoi);
    for (const id of [...this._gac.keys()]) this._boGac(id, true);
    for (const x of this.luong) x.luong.dung();
  }
}

module.exports = { DieuPhoi, CAI_DAT_MAC_DINH, NGHI_HET_LUOT_MS, chuanCaiDat };
