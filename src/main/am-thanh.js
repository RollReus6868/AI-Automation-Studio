'use strict';
// ============================================================================
//  am-thanh.js — 1.9.0: tự tìm và tải hiệu ứng âm thanh (SFX, tiếng nền) theo file <tên>_am_thanh.xlsx.
//
//  Đầu vào: file âm thanh do skill chia cảnh xuất ở chế độ chỉ ảnh (sheet AM THANH; cột scene, until, vi_tri, loai,
//  am_thanh, tu_khoa, muc, nghi, ghi_chu). Chỉ các dòng là tiếng thật (CHUYEN, NHAN, DAN, SFX, NEN) cần file; các dòng
//  NOI_NHAC / LANG_NHAC / NGAT_NHAC là cách nối nhạc — CapCut Draft Studio tự làm, ở đây bỏ qua.
//
//  Các dòng cùng cụm từ khoá đầu gom thành một "tiếng". Mỗi tiếng tải 1 (hoặc vài bản khác nhau, cho đỡ lặp) file vào
//  <thư mục dự án>/SFX, tên file = cụm từ khoá đầu ("soft whoosh transition.mp3", "soft whoosh transition 2.mp3"):
//  CapCut Draft Studio ≥ 0.10.0 khớp file SFX theo chữ trong tên với cột tu_khoa, nên tên phải đúng cụm đó.
//
//  Nguồn:
//   • Freesound (API chính thức, khoá của người dùng): chỉ lấy tiếng giấy phép CC0, tải bản nghe thử MP3 chất lượng cao
//     (bản gốc cần OAuth2). Điều khoản API của Freesound: dùng THƯƠNG MẠI phải thoả thuận với UPF — app nhắc người dùng.
//   • ElevenLabs (text-to-sound-effects, khoá trả phí của người dùng): tạo tiếng từ từ khoá khi Freesound không có / chỉ
//     dùng ElevenLabs.
//  Phần này thuần (không Electron): fetch truyền vào; địa chỉ API đổi được (bài kiểm dùng máy chủ giả).
// ============================================================================

const fs = require('fs');
const path = require('path');
const { docXlsx, docCsv } = require('./doc-xlsx');

const NGUON = ['freesound', 'elevenlabs'];
const TEN_NGUON = { freesound: 'Freesound', elevenlabs: 'ElevenLabs' };
const AM_MAC_DINH = { freesoundKey: '', elevenKey: '', nguon: 'auto', boQuaDaCo: true, soBan: 2, cachDuAn: 7 };
const LOAI = ['CHUYEN', 'NHAN', 'DAN', 'SFX', 'NEN'];
const LOAI_NHAC = ['NOI_NHAC', 'LANG_NHAC', 'NGAT_NHAC'];
const TEN_LOAI = { CHUYEN: 'Chuyển cảnh', NHAN: 'Nhấn', DAN: 'Dẫn', SFX: 'Tiếng vật', NEN: 'Tiếng nền' };
/** Độ dài tiếng tìm trên Freesound (giây) theo loại. CapCut Draft Studio cắt tiếng ngắn (CHUYEN 3 s, DAN 4 s, NHAN / SFX 6 s), lặp tiếng nền. */
const KHOANG_GIAY = { CHUYEN: [0.2, 4], NHAN: [0.4, 8], DAN: [0.4, 8], SFX: [0.2, 10], NEN: [8, 180] };
/** Độ dài xin ElevenLabs tạo (giây, 0.5–30); null = để ElevenLabs tự đoán theo chữ. */
const GIAY_TAO = { CHUYEN: 1.5, NHAN: 3, DAN: 3, SFX: null, NEN: 22 };
const CHO_GIUA_LAN_GOI_MS = 1200;
const GIU_TIM_MS = 24 * 3600 * 1000;
const GIU_UNG_VIEN = 12;
const GIU_LICH_SU = 60;
const TRUY_VAN_TOI_DA = 5;
/** Chữ chung bỏ khi tìm lại cho rộng hơn ("soft whoosh transition" → "whoosh"). */
const TU_CHUNG = new Set(['ambience', 'ambiance', 'ambient', 'atmosphere', 'transition', 'sound', 'sounds', 'effect', 'effects', 'sfx', 'fx',
  'soft', 'light', 'gentle', 'short', 'small', 'distant', 'subtle', 'quiet', 'cinematic', 'a', 'an', 'the', 'of', 'and', 'in', 'on', 'with']);
/** Chữ không tính khi đặt tên file (giống CapCut Draft Studio: _STOP của soundplan.py). */
const TU_BO_TEN = new Set(['a', 'an', 'the', 'of', 'and', 'sound', 'sounds', 'effect', 'effects', 'sfx', 'fx', 'free', 'hd', 'loop']);

/** Bỏ dấu tiếng Việt + viết thường (đ → d) — giống fold() của CapCut Draft Studio. */
const boDau = (s) => String(s || '').normalize('NFD').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const tachCum = (s) => String(s || '').split(/[;|\n\r]+/).map((x) => x.trim()).filter(Boolean);
const tuCua = (s) => boDau(s).split(/[^a-z0-9]+/).filter(Boolean);

// ── Đọc file ─────────────────────────────────────────────────────────────
const BI_DANH = {
  canh: ['scene', 'canh', 'so canh'],
  den: ['until', 'den', 'den canh', 'toi'],
  viTri: ['vi_tri', 'vi tri', 'vitri', 'position'],
  loai: ['loai', 'type', 'kind'],
  moTa: ['am_thanh', 'am thanh', 'mo ta', 'sound'],
  tuKhoa: ['tu_khoa', 'tu khoa', 'keywords', 'keyword'],
  muc: ['muc', 'level', 'volume'],
  file: ['file', 'tep'],
  ghiChu: ['ghi_chu', 'ghi chu', 'note', 'notes']
};

/** Tên file (không đuôi) cho một cụm từ khoá: chữ thường không dấu, chỉ a–z 0–9 và dấu cách (an toàn trên Windows). */
function tenTuCum(cum) {
  const tu = tuCua(cum);
  return tu.join(' ').slice(0, 70).trim();
}
/** Đường dẫn file bản thứ k (0 = bản chính) của một tiếng. */
const tenBan = (ten, k) => `${ten}${k ? ` ${k + 1}` : ''}.mp3`;

/**
 * Hàng (dòng đầu là tiêu đề) → { muc, loi, boQua }. Mỗi phần tử muc là một "tiếng":
 * { khoa, ten, loai, canh: [số], tuKhoa: [cụm], moTa, soDong }.
 */
function docHang(hang) {
  const loi = [];
  const dauIdx = hang.findIndex((h) => h && h.some((o) => String(o || '').trim()));
  if (dauIdx < 0) return { muc: [], loi: ['File trống'], boQua: 0 };
  const dau = hang[dauIdx].map((x) => boDau(x).replace(/\s+/g, ' '));
  const cot = {};
  for (const [k, ten] of Object.entries(BI_DANH)) cot[k] = dau.findIndex((d) => ten.includes(d));
  if (cot.canh < 0) return { muc: [], loi: ['Thiếu cột "scene" (số cảnh) ở dòng tiêu đề'], boQua: 0 };
  if (cot.loai < 0) return { muc: [], loi: ['Thiếu cột "loai" (CHUYEN, NHAN, DAN, SFX, NEN…) ở dòng tiêu đề'], boQua: 0 };
  if (cot.tuKhoa < 0) return { muc: [], loi: ['Thiếu cột "tu_khoa" (từ khoá tìm, tiếng Anh) ở dòng tiêu đề'], boQua: 0 };
  const theoKhoa = new Map();
  let boQua = 0;
  for (let i = dauIdx + 1; i < hang.length; i++) {
    const h = hang[i] || [];
    if (!h.some((x) => String(x || '').trim())) continue;
    const o = (k) => (cot[k] >= 0 ? String(h[cot[k]] == null ? '' : h[cot[k]]).trim() : '');
    const loai = boDau(o('loai')).toUpperCase().replace(/[\s-]+/g, '_');
    if (LOAI_NHAC.includes(loai)) { boQua++; continue; }   // nối / ngắt nhạc: CapCut Draft Studio làm, không cần file
    const goc = o('canh').replace(/\.0+$/, '');
    if (!/^\d+$/.test(goc)) { loi.push(`Dòng ${i + 1}: số cảnh "${goc}" không phải số`); continue; }
    if (!LOAI.includes(loai)) { loi.push(`Dòng ${i + 1}: loại "${o('loai')}" lạ (CHUYEN, NHAN, DAN, SFX, NEN, NOI_NHAC, LANG_NHAC, NGAT_NHAC)`); continue; }
    if (o('file')) { boQua++; continue; }   // dòng chỉ đích danh file → người dùng tự có file
    const tuKhoa = tachCum(o('tuKhoa'));
    if (!tuKhoa.length) { loi.push(`Dòng ${i + 1}: cảnh ${goc} (${loai}) chưa có từ khoá`); continue; }
    const ten = tenTuCum(tuKhoa[0]);
    if (!ten) { loi.push(`Dòng ${i + 1}: từ khoá "${tuKhoa[0]}" không có chữ cái a–z / số`); continue; }
    const so = parseInt(goc, 10);
    let m = theoKhoa.get(ten);
    if (!m) { m = { khoa: ten, ten, loai, canh: [], tuKhoa: [], moTa: o('moTa'), soDong: 0 }; theoKhoa.set(ten, m); }
    if (!m.canh.includes(so)) m.canh.push(so);
    for (const t of tuKhoa) if (!m.tuKhoa.some((x) => boDau(x) === boDau(t))) m.tuKhoa.push(t);
    if (m.loai !== loai && (KHOANG_GIAY[loai][1] > KHOANG_GIAY[m.loai][1])) m.loai = loai;   // trùng từ khoá khác loại → lấy loại dài hơn
    m.soDong++;
  }
  const muc = [...theoKhoa.values()].map((m) => ({ ...m, canh: m.canh.sort((a, b) => a - b) })).sort((a, b) => a.canh[0] - b.canh[0] || a.ten.localeCompare(b.ten));
  return { muc, loi, boQua };
}

/** Đọc file .xlsx (sheet AM THANH, không có thì sheet đầu) hoặc .csv. */
function docFileAmThanh(tep) {
  const buf = fs.readFileSync(tep);
  const hang = /\.csv$/i.test(tep) ? docCsv(buf.toString('utf8')) : docXlsx(buf, { sheet: 'AM THANH' }).hang;
  return docHang(hang);
}

/** "Ten_video_am_thanh.xlsx" → "Ten_video". */
const tenDanhSach = (tep) => path.basename(String(tep || ''), path.extname(String(tep || ''))).replace(/[ _-]*(am|âm)[ _-]*thanh$/i, '') || 'Âm thanh';

// ── Truy vấn tìm ─────────────────────────────────────────────────────────
/** Các câu tìm cho một tiếng, từ cụ thể tới rộng: từng cụm, cụm bỏ chữ chung, hai chữ cuối của cụm đầu. Tối đa 5 câu. */
function cauTim(m) {
  const ra = [];
  const them = (s) => { const t = tuCua(s).join(' '); if (t && !ra.includes(t)) ra.push(t); };
  for (const c of m.tuKhoa) them(c);
  for (const c of m.tuKhoa) them(tuCua(c).filter((w) => !TU_CHUNG.has(w)).join(' '));
  const goc = tuCua(m.tuKhoa[0]).filter((w) => !TU_CHUNG.has(w));
  if (goc.length > 2) { them(goc.slice(0, 2).join(' ')); them(goc.slice(-2).join(' ')); }
  return ra.slice(0, TRUY_VAN_TOI_DA);
}

/** Giấy phép CC0 (Freesound trả URL giấy phép, hoặc tên "Creative Commons 0"). */
const laCC0 = (lic) => /publicdomain\/zero|creative commons 0|\bcc0\b/i.test(String(lic || ''));

function chuanFreesound(json) {
  return ((json && json.results) || []).map((s) => {
    const p = s.previews || {};
    return { id: `freesound-${s.id}`, nguon: 'freesound', ten: String(s.name || ''), tacGia: String(s.username || ''), trang: s.url || `https://freesound.org/s/${s.id}/`,
      giay: Math.round((+s.duration || 0) * 10) / 10, giayPhep: String(s.license || ''), url: p['preview-hq-mp3'] || p['preview-lq-mp3'] || '',
      the: Array.isArray(s.tags) ? s.tags.map((t) => String(t).toLowerCase()) : [] };
  }).filter((s) => s.url && laCC0(s.giayPhep));
}

/** Xếp ứng viên: tên / thẻ khớp nhiều chữ của cụm đầu trước, rồi theo thứ tự liên quan của Freesound. */
function xepUngVien(ds, m) {
  const tu = tuCua(m.tuKhoa[0]).filter((w) => !TU_CHUNG.has(w));
  return ds.map((s, i) => {
    const chu = new Set([...tuCua(s.ten), ...s.the.flatMap((t) => tuCua(t))]);
    const khop = tu.filter((w) => chu.has(w) || (w.length > 4 && chu.has(w.replace(/s$/, '')))).length;
    return { s, d: khop * 100 - i };
  }).sort((a, b) => b.d - a.d).map((x) => x.s);
}

/** Câu tiếng Anh xin ElevenLabs tạo tiếng. */
function cauTao(m) {
  const chu = m.tuKhoa.slice(0, 3).join(', ');
  const kieu = { CHUYEN: 'short whoosh transition sound effect', NHAN: 'short cinematic impact sound effect', DAN: 'short riser build-up sound effect',
    SFX: 'realistic sound effect', NEN: 'seamless looping background ambience, no music, no voices' }[m.loai];
  return `${chu} — ${kieu}`.slice(0, 450);
}

class QuanLyAmThanh {
  /** o: { store, log, bao, fetch(url, opts), goc: { freesound, elevenlabs }, ngu(ms) } */
  constructor(o) {
    this.o = o;
    this.store = o.store;
    this.log = o.log || (() => {});
    this.bao = o.bao || (() => {});
    this.goc = { freesound: 'https://freesound.org', elevenlabs: 'https://api.elevenlabs.io' };
    for (const [k, v] of Object.entries(o.goc || {})) if (typeof v === 'string' && /^https?:\/\//.test(v)) this.goc[k] = v.replace(/\/+$/, '');
    this.ngu = o.ngu || ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.dangChay = false;
    this.dung = false;
    this.luotXong = 0;
    this.lanGoiCuoi = 0;
    this.hetLuot = {};      // nguồn → thời điểm được gọi lại
    this.boNho = new Map(); // câu tìm → { luc, ds }
  }

  get caiDat() { return Object.assign({}, AM_MAC_DINH, this.store.data.amThanh || {}); }
  datCaiDat(m) {
    const c = this.caiDat;
    for (const k of Object.keys(AM_MAC_DINH)) if (k in (m || {})) c[k] = m[k];
    c.freesoundKey = String(c.freesoundKey || '').trim();
    c.elevenKey = String(c.elevenKey || '').trim();
    if (!['auto', ...NGUON].includes(c.nguon)) c.nguon = 'auto';
    c.boQuaDaCo = c.boQuaDaCo !== false;
    c.soBan = Math.max(1, Math.min(3, Math.round(+c.soBan) || 1));
    c.cachDuAn = Math.max(0, Math.min(50, Math.round(+c.cachDuAn) || 0));
    this.store.set({ amThanh: c });
    this.bao();
    return { ok: true, caiDat: this.trangThai().caiDat };
  }
  get ds() { return this.store.data.amThanhDs || null; }
  luu(ds) { const d = ds || this.ds; this.store.set({ amThanhDs: d }); this.ghiLichSu(d); this.bao(); }

  // ── Lịch sử tiếng Freesound đã dùng (để video sau không lặp lại đúng tiếng đó) ──
  lichSu() { return this.store.data.amThanhLichSu || {}; }
  ghiLichSu(d) {
    if (!d || !d.tep) return;
    const ids = [...new Set(d.muc.flatMap((m) => (m.ban || []).map((b) => b.id)).filter((id) => /^freesound-/.test(id)))];
    const ls = { ...this.lichSu() };
    const cu = ls[d.tep];
    if (!ids.length && !cu) return;
    if (cu && cu.ids.join() === ids.join()) return;
    ls[d.tep] = { ten: d.ten, luc: (cu && cu.luc) || d.napLuc || Date.now(), ids };
    const giu = Object.entries(ls).sort((a, b) => (b[1].luc || 0) - (a[1].luc || 0)).slice(0, GIU_LICH_SU);
    this.store.set({ amThanhLichSu: Object.fromEntries(giu) });
  }
  /** Mã tiếng đã dùng ở N danh sách khác gần nhất → tên danh sách. */
  tiengDuAnGan(d) {
    const n = this.caiDat.cachDuAn;
    const ra = new Map();
    if (!n) return ra;
    const khac = Object.entries(this.lichSu()).filter(([tep]) => !d || tep !== d.tep).sort((a, b) => (b[1].luc || 0) - (a[1].luc || 0)).slice(0, n);
    for (const [, v] of khac) for (const id of v.ids || []) if (!ra.has(id)) ra.set(id, v.ten);
    return ra;
  }

  trangThai() {
    const c = this.caiDat;
    const ls = this.lichSu();
    return {
      caiDat: { coFreesound: !!c.freesoundKey, coEleven: !!c.elevenKey, freesoundDuoi: c.freesoundKey.slice(-4), elevenDuoi: c.elevenKey.slice(-4),
        nguon: c.nguon, boQuaDaCo: c.boQuaDaCo, soBan: c.soBan, cachDuAn: c.cachDuAn },
      dangChay: this.dangChay,
      lichSu: { soDs: Object.keys(ls).length, cachDuAn: c.cachDuAn, soTieng: this.tiengDuAnGan(this.ds).size },
      ds: this.ds && { ...this.ds, muc: this.ds.muc.map(({ ungVien, ...m }) => m) }
    };
  }

  /** Thư mục SFX mặc định: SFX (hoặc sfx…) cạnh file âm thanh. */
  static thuMucMacDinh(tep) {
    const goc = path.dirname(tep);
    try {
      const co = fs.readdirSync(goc, { withFileTypes: true }).find((x) => x.isDirectory() && x.name.toLowerCase() === 'sfx');
      if (co) return path.join(goc, co.name);
    } catch (_) {}
    return path.join(goc, 'SFX');
  }

  napTep(tep, thuMuc) {
    const { muc, loi, boQua } = docFileAmThanh(tep);
    if (!muc.length) return { ok: false, loi: loi.join(' · ') || 'Không có dòng hiệu ứng nào (CHUYEN, NHAN, DAN, SFX, NEN) có từ khoá' };
    if (this.dangChay) return { ok: false, loi: 'Đang tải âm thanh — bấm Dừng trước khi mở file khác' };
    const luu = { ...(this.store.data.amThanhLuu || {}) };
    if (this.ds && this.ds.tep) luu[this.ds.tep] = this.ds;
    const cu = luu[tep] || null;
    delete luu[tep];
    const giu = Object.entries(luu).sort((a, b) => (b[1].napLuc || 0) - (a[1].napLuc || 0)).slice(0, 20);
    this.store.set({ amThanhLuu: Object.fromEntries(giu) });
    const moi = { tep, ten: tenDanhSach(tep), thuMuc: thuMuc || (cu && cu.thuMuc) || QuanLyAmThanh.thuMucMacDinh(tep), napLuc: Date.now(), loiDoc: loi, boQuaDong: boQua,
      muc: muc.map((m) => ({ ...m, trangThai: 'cho', ban: [], ungVien: null, daBo: [], loi: '' })) };
    if (cu) {
      for (const m of moi.muc) {
        const y = cu.muc.find((z) => z.khoa === m.khoa && z.tuKhoa.join('|') === m.tuKhoa.join('|'));
        if (y && (y.trangThai === 'xong' || y.trangThai === 'bo')) Object.assign(m, { trangThai: y.trangThai, ban: y.ban || [], ungVien: y.ungVien, daBo: y.daBo || [] });
      }
    }
    this.luu(moi);
    this.log('info', `🔊 Mở danh sách âm thanh "${moi.ten}": ${moi.muc.length} tiếng cần file (${muc.reduce((s, m) => s + m.soDong, 0)} dòng)${boQua ? ` · ${boQua} dòng nối / ngắt nhạc hoặc đã chỉ file` : ''}${loi.length ? ` · ${loi.length} dòng lỗi (${loi.slice(0, 3).join(' · ')}${loi.length > 3 ? '…' : ''})` : ''}`);
    return { ok: true, so: moi.muc.length, loi, boQua };
  }

  datThuMuc(thuMuc) {
    const d = this.ds;
    if (!d) return { ok: false, loi: 'Chưa mở danh sách âm thanh' };
    d.thuMuc = String(thuMuc || '');
    this.luu(d);
    return { ok: true };
  }

  xoaDs() {
    if (this.dangChay) return { ok: false, loi: 'Đang tải — bấm Dừng trước' };
    const d = this.ds;
    if (d && d.tep) this.store.set({ amThanhLuu: { ...(this.store.data.amThanhLuu || {}), [d.tep]: d } });
    this.store.set({ amThanhDs: null });
    this.bao();
    return { ok: true };
  }

  /** Nguồn dùng được, theo thứ tự (tự động = Freesound rồi ElevenLabs); chỉ nguồn đã có khoá. */
  nguonDung() {
    const c = this.caiDat;
    const co = { freesound: !!c.freesoundKey, elevenlabs: !!c.elevenKey };
    const thuTu = c.nguon === 'auto' ? NGUON : [c.nguon];
    return thuTu.filter((n) => co[n]);
  }

  loiTruocChay() {
    if (!this.ds) return 'Chưa mở danh sách âm thanh';
    if (!this.nguonDung().length) {
      const c = this.caiDat;
      if (c.nguon === 'freesound') return 'Chưa có khoá API Freesound — nhập ở thẻ Nguồn âm thanh rồi Lưu';
      if (c.nguon === 'elevenlabs') return 'Chưa có khoá API ElevenLabs — nhập ở thẻ Nguồn âm thanh rồi Lưu';
      return 'Chưa có khoá API Freesound hay ElevenLabs — nhập ở thẻ Nguồn âm thanh rồi Lưu';
    }
    return null;
  }

  /** Che khoá API trong chữ lỗi. */
  anKhoa(chu) {
    let s = String(chu || '');
    for (const k of [this.caiDat.freesoundKey, this.caiDat.elevenKey]) {
      if (k && k.length >= 4) for (const v of new Set([k, encodeURIComponent(k)])) s = s.split(v).join('•••');
    }
    return s;
  }

  async _gianNhip() {
    const cho = this.lanGoiCuoi + CHO_GIUA_LAN_GOI_MS - Date.now();
    if (cho > 0) await this.ngu(cho);
    this.lanGoiCuoi = Date.now();
  }

  /** Tìm trên Freesound (CC0, đúng khoảng độ dài của loại). */
  async timFreesound(cau, loai) {
    const [a, b] = KHOANG_GIAY[loai] || KHOANG_GIAY.SFX;
    const khoa = `${loai}|${cau}`;
    const nho = this.boNho.get(khoa);
    if (nho && Date.now() - nho.luc < GIU_TIM_MS) return nho.ds;
    if ((this.hetLuot.freesound || 0) > Date.now()) throw Object.assign(new Error('Freesound đang hết lượt gọi'), { hetLuot: true });
    await this._gianNhip();
    const loc = `license:"Creative Commons 0" duration:[${a} TO ${b}]`;
    const url = `${this.goc.freesound}/apiv2/search/?query=${encodeURIComponent(cau)}&filter=${encodeURIComponent(loc)}` +
      `&fields=${encodeURIComponent('id,name,duration,license,previews,username,url,tags')}&page_size=40`;
    let r;
    try { r = await this.o.fetch(url, { headers: { Authorization: `Token ${this.caiDat.freesoundKey}` } }); } catch (e) {
      throw new Error(`Freesound: không kết nối được (${this.anKhoa(e.message)})`);
    }
    if (r.status === 429) {
      this.hetLuot.freesound = Date.now() + 15 * 60 * 1000;
      throw Object.assign(new Error('Freesound báo gọi quá nhiều (429) — nghỉ 15 phút'), { hetLuot: true });
    }
    if (r.status === 401 || r.status === 403) throw Object.assign(new Error(`Freesound từ chối khoá API (${r.status}) — kiểm tra lại khoá`), { saiKhoa: true });
    if (!r.ok) throw new Error(`Freesound lỗi ${r.status}`);
    const ds = chuanFreesound(await r.json()).filter((s) => s.giay >= a - 0.05 && s.giay <= b + 0.05);
    this.boNho.set(khoa, { luc: Date.now(), ds });
    return ds;
  }

  /** Ứng viên Freesound cho một tiếng: gọi lần lượt các câu tìm tới khi có tiếng chưa dùng. */
  async ungVienFreesound(m, dangDung, ganDay) {
    const ra = [], ghi = [];
    for (const cau of cauTim(m)) {
      if (this.dung) break;
      const ds = await this.timFreesound(cau, m.loai);
      for (const s of xepUngVien(ds, m)) {
        if (ra.some((x) => x.id === s.id)) continue;
        if (dangDung.has(s.id) || (m.daBo || []).includes(s.id)) continue;
        if (ganDay.has(s.id)) { ghi.push(`đã dùng ở "${ganDay.get(s.id)}"`); continue; }
        ra.push(s);
      }
      if (ra.length >= GIU_UNG_VIEN) break;
    }
    return { ds: ra.slice(0, GIU_UNG_VIEN), ghi };
  }

  /** Tải một response về file (.part rồi đổi tên — hỏng giữa chừng không để lại file dở). */
  async ghiTep(r, tep) {
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 1024) throw new Error('file âm thanh tải về rỗng / hỏng');
    fs.mkdirSync(path.dirname(tep), { recursive: true });
    const tam = `${tep}.part`;
    await fs.promises.writeFile(tam, buf);
    await fs.promises.rm(tep, { force: true });
    await fs.promises.rename(tam, tep);
    return buf.length;
  }

  async taiFreesound(s, tep) {
    let r;
    try { r = await this.o.fetch(s.url); } catch (e) { throw new Error(`Freesound: tải tiếng lỗi (${this.anKhoa(e.message)})`); }
    if (!r.ok) throw new Error(`Freesound: tải tiếng lỗi ${r.status}`);
    return this.ghiTep(r, tep);
  }

  async taoEleven(m, tep) {
    if ((this.hetLuot.elevenlabs || 0) > Date.now()) throw Object.assign(new Error('ElevenLabs đang tạm nghỉ (hết lượt / quá nhanh)'), { hetLuot: true });
    await this._gianNhip();
    const giay = GIAY_TAO[m.loai];
    const than = { text: cauTao(m), prompt_influence: 0.45 };
    if (giay) than.duration_seconds = giay;
    if (m.loai === 'NEN') than.loop = true;
    let r;
    try {
      r = await this.o.fetch(`${this.goc.elevenlabs}/v1/sound-generation?output_format=mp3_44100_128`, {
        method: 'POST', headers: { 'xi-api-key': this.caiDat.elevenKey, 'content-type': 'application/json' }, body: JSON.stringify(than) });
    } catch (e) { throw new Error(`ElevenLabs: không kết nối được (${this.anKhoa(e.message)})`); }
    if (!r.ok) {
      let chi = '';
      try { const j = await r.json(); chi = (j && j.detail && (j.detail.message || j.detail.status || (typeof j.detail === 'string' ? j.detail : ''))) || ''; } catch (_) {}
      chi = this.anKhoa(String(chi).slice(0, 200));
      if (r.status === 429) { this.hetLuot.elevenlabs = Date.now() + 5 * 60 * 1000; throw Object.assign(new Error(`ElevenLabs báo quá nhiều yêu cầu (429)${chi ? `: ${chi}` : ''}`), { hetLuot: true }); }
      if (r.status === 401 || r.status === 403) {
        if (/quota|credit/i.test(chi)) { this.hetLuot.elevenlabs = Date.now() + 3600 * 1000; throw Object.assign(new Error(`ElevenLabs hết credit${chi ? `: ${chi}` : ''}`), { hetLuot: true }); }
        throw Object.assign(new Error(`ElevenLabs từ chối khoá API (${r.status})${chi ? `: ${chi}` : ''} — kiểm tra lại khoá`), { saiKhoa: true });
      }
      throw new Error(`ElevenLabs lỗi ${r.status}${chi ? `: ${chi}` : ''}`);
    }
    const byte = await this.ghiTep(r, tep);
    return { id: `elevenlabs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, nguon: 'elevenlabs', ten: than.text, tacGia: 'ElevenLabs (AI)',
      trang: '', giay: giay || 0, giayPhep: 'ElevenLabs — theo gói của bạn', byte };
  }

  /** Lấy đủ bản cho một tiếng. Trả số bản mới tải. */
  async lamMuc(d, m, dangDung, ganDay) {
    const c = this.caiDat;
    const can = Math.min(c.soBan, Math.max(1, m.soDong || m.canh.length));
    const nguon = this.nguonDung();
    m.ban = (m.ban || []).filter((b) => b && b.tep);
    let moi = 0;
    for (let k = 0; k < can; k++) {
      if (this.dung) break;
      const tep = path.join(d.thuMuc, tenBan(m.ten, k));
      const daCo = m.ban.find((b) => b.k === k);
      if (daCo && fs.existsSync(daCo.tep)) continue;
      if (daCo) m.ban = m.ban.filter((b) => b !== daCo);
      if (c.boQuaDaCo && fs.existsSync(tep)) { m.ban.push({ k, tep, id: '', nguon: 'co-san', ten: path.basename(tep), coSan: true }); continue; }
      let xong = false;
      const loi = [];
      for (const n of nguon) {
        if (this.dung) break;
        try {
          if (n === 'freesound') {
            if (!m.ungVien || !m.ungVien.length) {
              const { ds, ghi } = await this.ungVienFreesound(m, dangDung, ganDay);
              m.ungVien = ds;
              if (!ds.length) { loi.push(`Freesound: không có tiếng CC0 hợp (${KHOANG_GIAY[m.loai].join('–')} giây)${ghi.length ? ` — ${ghi[0]}` : ''}`); continue; }
            }
            let s;
            while ((s = m.ungVien.shift())) {
              if (dangDung.has(s.id)) continue;
              try {
                m.trangThai = 'tai'; this.luu(d);
                const byte = await this.taiFreesound(s, tep);
                m.ban.push({ k, tep, id: s.id, nguon: 'freesound', ten: s.ten, tacGia: s.tacGia, trang: s.trang, giay: s.giay, giayPhep: s.giayPhep, byte });
                dangDung.add(s.id);
                this.log('success', `🔊 ${m.ten}${k ? ` (bản ${k + 1})` : ''}: Freesound · "${s.ten}" · ${s.tacGia} · ${s.giay}s · CC0 → ${tep}`);
                xong = true;
                break;
              } catch (e) { loi.push(e.message); }
            }
            if (xong) break;
          } else {
            m.trangThai = 'tai'; this.luu(d);
            const b = await this.taoEleven(m, tep);
            m.ban.push({ k, tep, ...b });
            this.log('success', `🔊 ${m.ten}${k ? ` (bản ${k + 1})` : ''}: ElevenLabs tạo "${b.ten}" → ${tep}`);
            xong = true;
            break;
          }
        } catch (e) {
          loi.push(this.anKhoa(e.message));   // nguồn này hỏng (sai khoá, hết lượt…) → thử nguồn kế
        }
      }
      if (this.dung) break;
      if (!xong) {
        if (k === 0 || !m.ban.length) throw new Error(loi[loi.length - 1] || 'không tìm được tiếng hợp');
        break;   // bản phụ không có cũng được — đủ một bản là dùng được
      }
      moi++;
    }
    return moi;
  }

  /** Tệp ghi nguồn (ghi công / giấy phép): nguon-am-thanh.txt trong thư mục SFX. */
  ghiNguon(d) {
    const dong = d.muc.flatMap((m) => (m.ban || []).filter((b) => !b.coSan).map((b) =>
      `${path.basename(b.tep)}\t${TEN_NGUON[b.nguon] || b.nguon}\t${b.tacGia || ''}\t${b.giayPhep || ''}\t${b.trang || ''}\tcảnh ${m.canh.join(', ')}`));
    try {
      fs.mkdirSync(d.thuMuc, { recursive: true });
      fs.writeFileSync(path.join(d.thuMuc, 'nguon-am-thanh.txt'),
        `Âm thanh của "${d.ten}" — file, nguồn, tác giả, giấy phép, trang gốc, cảnh dùng.\n` +
        'Freesound: chỉ tiếng CC0 (không bắt buộc ghi công). Dùng API Freesound cho mục đích thương mại cần thoả thuận với Freesound / UPF.\n' +
        `ElevenLabs: dùng theo điều khoản gói ElevenLabs của bạn.\n${dong.join('\n')}\n`);
    } catch (_) {}
  }

  /** Chạy: tải mọi tiếng còn thiếu (chiKhoa = chỉ những tiếng này). */
  async chay(chiKhoa) {
    const d = this.ds;
    const loiTruoc = this.loiTruocChay();
    if (loiTruoc) return { ok: false, loi: loiTruoc };
    if (this.dangChay) return { ok: true, dangChay: true };
    this.dangChay = true; this.dung = false;
    this.bao();
    let xong = 0, hong = 0, boQua = 0;
    const ganDay = this.tiengDuAnGan(d);
    const dangDung = new Set(d.muc.flatMap((m) => (m.ban || []).map((b) => b.id)).filter(Boolean));
    // tiếng "Đã có" mà file không còn → làm lại
    for (const m of d.muc) {
      if (m.trangThai !== 'xong') continue;
      if ((m.ban || []).length && m.ban.every((b) => fs.existsSync(b.tep))) continue;
      m.trangThai = 'cho';
    }
    const lam = d.muc.filter((m) => (!chiKhoa || chiKhoa.includes(m.khoa)) && ['cho', 'loi', 'tim', 'tai'].includes(m.trangThai));
    this.log('info', `🔊 Bắt đầu tải âm thanh "${d.ten}": ${lam.length} tiếng (${this.nguonDung().map((n) => TEN_NGUON[n]).join(' → ')}) → ${d.thuMuc}${ganDay.size ? ` · tránh ${ganDay.size} tiếng đã dùng ở ${this.caiDat.cachDuAn} dự án gần nhất` : ''}`);
    try {
      for (const m of lam) {
        if (this.dung) break;
        m.trangThai = 'tim'; m.loi = ''; this.luu(d);
        try {
          const truoc = (m.ban || []).length;
          const moi = await this.lamMuc(d, m, dangDung, ganDay);
          if (this.dung && !(m.ban || []).length) { m.trangThai = 'cho'; break; }
          m.trangThai = 'xong'; m.loi = '';
          if (moi) xong++; else if (m.ban.every((b) => b.coSan) && m.ban.length > truoc) boQua++;
          if (m.ungVien) m.ungVien = m.ungVien.slice(0, GIU_UNG_VIEN);
        } catch (e) {
          m.trangThai = 'loi'; m.loi = this.anKhoa(e.message); hong++;
          this.log('warning', `🔊 ${m.ten} (cảnh ${m.canh.join(', ')}): ${m.loi}`);
        }
        this.ghiNguon(d);
        this.luu(d);
      }
    } finally {
      for (const m of d.muc) if (m.trangThai === 'tim' || m.trangThai === 'tai') m.trangThai = (m.ban || []).length ? 'xong' : 'cho';
      this.dangChay = false;
      this.luotXong++;
      this.luu(d);
    }
    this.log(hong ? 'warning' : 'success', `🔊 Âm thanh "${d.ten}": tải ${xong} tiếng${boQua ? ` · ${boQua} tiếng đã có file` : ''}${hong ? ` · ${hong} tiếng lỗi` : ''}${this.dung ? ' · đã dừng' : ''}`);
    return { ok: true, xong, hong, boQua };
  }

  dungLai() { this.dung = true; this.bao(); return { ok: true }; }

  /** File của app chuyển vào <thư mục>/_bo (không xoá). */
  chuyenBo(tep) {
    try {
      if (!tep || !fs.existsSync(tep)) return false;
      const bo = path.join(path.dirname(tep), '_bo');
      fs.mkdirSync(bo, { recursive: true });
      let dich = path.join(bo, path.basename(tep));
      for (let i = 2; fs.existsSync(dich); i++) dich = path.join(bo, `${path.basename(tep, '.mp3')} (${i}).mp3`);
      fs.renameSync(tep, dich);
      return dich;
    } catch (_) { return false; }
  }

  _muc(khoa) { const d = this.ds; return d ? d.muc.find((m) => m.khoa === khoa) : null; }

  /** Đổi tiếng: file cũ vào _bo, tìm tiếng khác (Freesound) / tạo lại (ElevenLabs). */
  async doi(khoa) {
    const d = this.ds, m = this._muc(khoa);
    if (!m) return { ok: false, loi: 'Không có tiếng này trong danh sách' };
    if (this.dangChay) return { ok: false, loi: 'Đang tải — chờ xong hoặc bấm Dừng' };
    const loi = this.loiTruocChay();
    if (loi) return { ok: false, loi };
    for (const b of m.ban || []) { if (b.id) m.daBo = [...new Set([...(m.daBo || []), b.id])]; this.chuyenBo(b.tep); }
    m.ban = []; m.trangThai = 'cho'; m.loi = '';
    this.luu(d);
    const r = await this.chay([khoa]);
    return { ...r, ok: r.ok !== false && m.trangThai === 'xong', loi: m.loi || r.loi };
  }

  bo(khoa) {
    const d = this.ds, m = this._muc(khoa);
    if (!m) return { ok: false, loi: 'Không có tiếng này trong danh sách' };
    if (this.dangChay) return { ok: false, loi: 'Đang tải — chờ xong hoặc bấm Dừng' };
    for (const b of m.ban || []) { const dich = this.chuyenBo(b.tep); if (dich) b.boTai = dich; }
    m.trangThai = 'bo';
    this.ghiNguon(d);
    this.luu(d);
    this.log('info', `🔊 Bỏ tiếng "${m.ten}" (file vào _bo) — cảnh ${m.canh.join(', ')} không có tiếng này`);
    return { ok: true };
  }

  layLai(khoa) {
    const d = this.ds, m = this._muc(khoa);
    if (!m || m.trangThai !== 'bo') return { ok: false, loi: 'Tiếng này không ở trạng thái Đã bỏ' };
    for (const b of m.ban || []) {
      if (b.boTai && fs.existsSync(b.boTai) && !fs.existsSync(b.tep)) { try { fs.renameSync(b.boTai, b.tep); } catch (_) {} }
      delete b.boTai;
    }
    m.trangThai = (m.ban || []).length && m.ban.every((b) => fs.existsSync(b.tep)) ? 'xong' : 'cho';
    this.ghiNguon(d);
    this.luu(d);
    return { ok: true };
  }
}

/** Dashboard: số tiếng trong file và số tiếng đã có file trong thư mục SFX (không cần mở danh sách). */
function demTheoThuMuc(muc, thuMuc) {
  return muc.filter((m) => fs.existsSync(path.join(thuMuc, tenBan(m.ten, 0)))).length;
}

module.exports = { QuanLyAmThanh, docHang, docFileAmThanh, tenTuCum, tenBan, cauTim, chuanFreesound, xepUngVien, laCC0, cauTao, tenDanhSach, demTheoThuMuc,
  AM_MAC_DINH, KHOANG_GIAY, TEN_LOAI, LOAI };
