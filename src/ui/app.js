// ============================================================================
//  app.js — giao diện AI Automation Studio (JS thuần, không cần build)
//  Muse và Google Flow dùng chung MỘT hàng đợi; cột Tạo có nút "Chạy trên".
//  S = trạng thái tiến trình chính đẩy sang; U = trạng thái riêng của giao diện.
//  HD = src/main/hang-doi.js (dùng chung logic với tiến trình chính).
// ============================================================================
(function () {
  'use strict';
  const api = window.app;
  const $ = (s, g) => (g || document).querySelector(s);
  const $$ = (s, g) => Array.from((g || document).querySelectorAll(s));
  const KHOA = 'ai-studio-ui';

  let S = null;
  const U = Object.assign({
    trang: 'anh', duAn: '', loc: 'tat', tim: '', moiNhat: true, cheDo: 'tudo', tyLe: { anh: '9:16', video: '9:16' },
    nhap: { anh: '', video: '', nhac: '' }, tvLoc: 'tat', tvDuAn: '', chuoi: { bat: false, prompt: '', tyLe: '', nen: '' }, promptThuMuc: '', theoDoiTm: false,
    nen: { anh: 'muse', video: 'muse' }, locNen: '', locTk: '', nenTk: 'muse'
  }, docLuu());
  if (!U.nen || typeof U.nen !== 'object') U.nen = { anh: 'muse', video: 'muse' };
  if (!U.nhap || typeof U.nhap !== 'object') U.nhap = { anh: '', video: '', nhac: '' };
  // 1.4.6: prompt video RIÊNG từng ảnh nhập từ file .txt — chuoi: "Ảnh xong → tự tạo video", thuMuc: "Tạo video từ thư mục ảnh".
  // Mỗi cái null hoặc { ten: tên file, ds: [prompt…] } (dòng i ↔ ảnh i).
  const chuanRieng = (x) => (x && typeof x === 'object' && Array.isArray(x.ds) && x.ds.length
    ? { ten: String(x.ten || ''), ds: x.ds.map((p) => String(p || '')) } : null);
  U.rieng = { chuoi: chuanRieng(U.rieng && U.rieng.chuoi), thuMuc: chuanRieng(U.rieng && U.rieng.thuMuc) };
  U.chon = new Set(); U.chiTiet = null; U.dongNho = new WeakMap(); U.nvChon = new Set(); U.log = []; U.dangNhapMo = false; U.dbMo = new Set();
  // Ảnh tham chiếu / thư mục ảnh RIÊNG cho từng trang: ảnh gắn ở trang video không được dính sang trang ảnh.
  U.tc = { anh: { ds: [], thuMuc: null }, video: { ds: [], thuMuc: null }, nhac: { ds: [], thuMuc: null } };
  const TC = () => U.tc[loaiTrang()];

  function docLuu() { try { return JSON.parse(localStorage.getItem(KHOA)) || {}; } catch (_) { return {}; } }
  function luuUi() {
    try {
      localStorage.setItem(KHOA, JSON.stringify({ trang: U.trang, duAn: U.duAn, loc: U.loc, moiNhat: U.moiNhat, cheDo: U.cheDo,
        tyLe: U.tyLe, nhap: U.nhap, tvLoc: U.tvLoc, tvDuAn: U.tvDuAn, chuoi: U.chuoi, promptThuMuc: U.promptThuMuc, theoDoiTm: U.theoDoiTm, rieng: U.rieng, nen: U.nen, locNen: U.locNen, locTk: U.locTk, nenTk: U.nenTk, mauTai: U.mauTai }));
    } catch (_) {}
  }

  // ── Tiện ích ────────────────────────────────────────────────────────────
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const svg = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${(window.ICON || {})[n] || ''}</svg>`;
  const ic = (n, cls) => `<i data-icon="${n}"${cls ? ` class="${cls}"` : ''}>${svg(n)}</i>`;
  function veIcon(goc) { for (const el of $$('i[data-icon]', goc)) if (!el.firstChild) el.innerHTML = svg(el.dataset.icon); }
  function fileUrl(p) {
    if (!p) return '';
    const x = String(p).replace(/\\/g, '/');
    return 'file://' + (x.startsWith('/') ? '' : '/') + encodeURI(x).replace(/#/g, '%23').replace(/\?/g, '%3F');
  }
  /** Chỉ thay HTML khi thật sự khác — tránh video đang phát bị nạp lại mỗi lần trạng thái đổi. */
  function datHtml(el, html) {
    if (el.__html === html) return false;
    el.__html = html;
    el.innerHTML = html;
    return true;
  }

  /**
   * 1.3.4 — Danh sách vẽ theo TỪNG DÒNG: chỉ dòng có HTML đổi mới bị thay, dòng khác giữ nguyên phần tử.
   * Trước đây mỗi lần trạng thái đổi (việc xong, đổi bước… vài lần mỗi giây khi đang chạy) cả danh sách bị
   * vẽ lại → hàng trăm ảnh / video bị tạo lại, giao diện phình hàng GB RAM và giật.
   * ds = [{ khoa, html }] theo đúng thứ tự; duoi = HTML phần cuối (vd "Còn N việc nữa") hoặc ''.
   */
  function veTheoDong(hop, ds, duoi) {
    if (!hop.__dong || hop.__html !== undefined) { hop.innerHTML = ''; hop.__dong = new Map(); hop.__html = undefined; }
    const cu = hop.__dong, moi = new Map();
    const tam = document.createElement('template');
    let truoc = null, doi = false;
    for (const { khoa, html } of ds) {
      let x = cu.get(khoa);
      if (!x || x.html !== html) {
        tam.innerHTML = html.trim();
        const el = tam.content.firstElementChild;
        if (x) { x.el.replaceWith(el); } 
        x = { html, el };
        doi = true;
      }
      cu.delete(khoa);
      moi.set(khoa, x);
      const dung = truoc ? truoc.nextSibling : hop.firstChild;
      if (dung !== x.el) { hop.insertBefore(x.el, dung); doi = true; }
      truoc = x.el;
    }
    for (const x of cu.values()) { x.el.remove(); doi = true; }
    hop.__dong = moi;
    // Phần cuối (không thuộc dòng nào): luôn nằm sau dòng cuối.
    let c = hop.__duoi;
    if (duoi) {
      if (!c || c.__html !== duoi) { if (c) c.remove(); tam.innerHTML = duoi.trim(); c = tam.content.firstElementChild; c.__html = duoi; hop.__duoi = c; doi = true; }
      if ((truoc ? truoc.nextSibling : hop.firstChild) !== c) hop.insertBefore(c, truoc ? truoc.nextSibling : hop.firstChild);
    } else if (c) { c.remove(); hop.__duoi = null; doi = true; }
    if (doi) ganAnhVideo(hop);
    return doi;
  }
  /** Thay cả hộp bằng một khối HTML (vd "Hàng đợi trống") — bỏ bộ nhớ dòng của veTheoDong. */
  function datHtmlHop(hop, html) {
    if (hop.__dong) { hop.__dong = null; hop.__duoi = null; hop.__html = undefined; }
    return datHtml(hop, html);
  }

  // ── Ảnh nhỏ cho video (1.3.4) ─────────────────────────────────────────────
  // Danh sách / Thư viện từng đặt <video preload="metadata"> cho MỖI video đã xong: 200 video = 200 trình
  // phát video sống cùng lúc (mỗi cái giữ bộ giải mã + khung hình) → hàng GB RAM. Giờ mỗi video chỉ được mở
  // MỘT lần, chụp một khung hình nhỏ (JPEG ~160 px) rồi đóng ngay; danh sách hiện ảnh nhỏ đó. Chỉ chụp video
  // đang hiện trên màn hình, lần lượt từng cái.
  const ANH_VIDEO = new Map();          // khoá → dataURL ('' = không đọc được, hiện biểu tượng)
  const ANH_VIDEO_TOI_DA = 3000;
  const choChup = [];
  let dangChup = false;
  const nhinThay = 'IntersectionObserver' in window ? new IntersectionObserver((ds) => {
    for (const e of ds) if (e.isIntersecting) { nhinThay.unobserve(e.target); xepChup(e.target.dataset.vthumb, e.target.dataset.vk); }
  }, { rootMargin: '300px' }) : null;
  /** HTML ảnh nhỏ của video f (khoá đổi khi video được tải lại). Ảnh được gắn sau bằng ganAnhVideo. */
  const anhVideoHtml = (f, khoa) => `<img data-vthumb="${esc(f)}" data-vk="${esc(khoa)}" alt="">`;
  function datAnhVideo(img) {
    const u = ANH_VIDEO.get(img.dataset.vk);
    if (u === undefined) return false;
    if (u) { if (img.getAttribute('src') !== u) img.src = u; img.classList.remove('vthumb-loi'); }
    else img.classList.add('vthumb-loi');
    return true;
  }
  function ganAnhVideo(goc) {
    for (const img of goc.querySelectorAll('img[data-vthumb]')) {
      if (datAnhVideo(img)) continue;
      if (nhinThay) nhinThay.observe(img); else xepChup(img.dataset.vthumb, img.dataset.vk);
    }
  }
  function xepChup(f, khoa) {
    if (ANH_VIDEO.has(khoa) || choChup.some((x) => x.khoa === khoa)) return;
    choChup.push({ f, khoa });
    chupTiep();
  }
  async function chupTiep() {
    if (dangChup) return;
    dangChup = true;
    try {
      while (choChup.length) {
        const { f, khoa } = choChup.shift();
        if (ANH_VIDEO.has(khoa)) continue;
        const u = await chupVideo(f);
        if (ANH_VIDEO.size >= ANH_VIDEO_TOI_DA) ANH_VIDEO.delete(ANH_VIDEO.keys().next().value);
        ANH_VIDEO.set(khoa, u);
        for (const img of document.querySelectorAll('img[data-vthumb]')) if (img.dataset.vk === khoa) datAnhVideo(img);
      }
    } finally { dangChup = false; }
  }
  window.__anhVideo = { soDaChup: () => ANH_VIDEO.size, cho: () => choChup.length };   // cho bài kiểm thử
  /** Mở video, lấy khung hình ở giây 0,5 (video ngắn hơn: giữa video), thu nhỏ thành JPEG rồi đóng video. */
  function chupVideo(f) {
    return new Promise((xong) => {
      const v = document.createElement('video');
      v.muted = true; v.preload = 'auto';
      let het = false;
      const ket = (u) => {
        if (het) return;
        het = true; clearTimeout(hen);
        v.removeAttribute('src');
        try { v.load(); } catch (_) {}
        xong(u);
      };
      const hen = setTimeout(() => ket(''), 15000);
      v.onerror = () => ket('');
      v.onloadedmetadata = () => { try { v.currentTime = Math.min(0.5, (v.duration || 1) / 2); } catch (_) { ket(''); } };
      v.onseeked = () => {
        try {
          const r = 200, w = v.videoWidth || 16, h = v.videoHeight || 9, k = Math.min(1, r / Math.max(w, h));
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
          c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
          ket(c.toDataURL('image/jpeg', 0.75));
        } catch (_) { ket(''); }
      };
      v.src = fileUrl(f);
    });
  }
  const loaiTrang = () => (U.trang === 'video' || U.trang === 'nhac' ? U.trang : 'anh');
  /** Nơi chạy đang chọn ở cột Tạo của trang hiện tại: 'muse' | 'flow' — trang nhạc luôn là 'fmusic' (Flow Music). */
  const nenTrang = () => (loaiTrang() === 'nhac' ? 'fmusic' : U.nen[loaiTrang()] === 'flow' ? 'flow' : 'muse');
  const TEN_NEN = { muse: 'Muse', flow: 'Google Flow', fmusic: 'Flow Music', drive: 'Google Drive' };
  const DS_NEN = ['muse', 'flow', 'fmusic'];
  const DS_NEN_TK = [...DS_NEN, 'drive'];   // 1.4.0: thẻ Drive ở mục Tài khoản (không nhận việc tạo)
  const TEN_LOAI = { anh: 'ảnh', video: 'video', nhac: 'nhạc' };
  const ICON_LOAI = { anh: 'image', video: 'film', nhac: 'music' };
  const TY_LE_FLOW = ['16:9', '9:16'];
  const nenTk = (a) => (a && (a.nen === 'flow' || a.nen === 'fmusic' || a.nen === 'drive') ? a.nen : 'muse');
  const so3 = (n) => String(n).padStart(3, '0');
  function gio(t) {
    if (!t) return '';
    const d = new Date(t), nay = new Date();
    const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    return d.toDateString() === nay.toDateString() ? `Hôm nay, ${hm}` : `${d.getDate()}/${d.getMonth() + 1}, ${hm}`;
  }
  // 1.4.0: đồng hồ dự án — đã chạy (giờ:phút:giây) và còn bao lâu (≈ x giờ y phút).
  const hai = (n) => String(n).padStart(2, '0');
  const dongHoChu = (ms) => { const t = Math.max(0, Math.floor(ms / 1000)); return `${hai(Math.floor(t / 3600))}:${hai(Math.floor((t % 3600) / 60))}:${hai(t % 60)}`; };
  function khoangChu(ms) {
    const p = Math.round(ms / 60000);
    if (p < 1) return 'dưới 1 phút';
    if (p < 60) return `${p} phút`;
    return p % 60 ? `${Math.floor(p / 60)} giờ ${p % 60} phút` : `${Math.floor(p / 60)} giờ`;
  }
  /** Số đo đồng hồ của dự án, đếm tiếp từ lúc tiến trình chính đo (S.luc) — chip tự chạy từng giây, không cần chờ trạng thái mới. */
  function soDongHo(id) {
    const g = S && S.dongHo && S.dongHo[id];
    if (!g) return null;
    const troi = g.dangChay ? Math.max(0, Date.now() - (S.nhanLuc || Date.now())) : 0;
    return { ...g, daChay: g.daChay + troi, conLai: Math.max(0, (g.conLai || 0) - troi) };
  }
  function veDongHo() {
    const chip = $('#chipDongHo');
    const d = S && duAnHienTai(), g = d && soDongHo(d.id);
    if (!g || (!g.dangChay && !g.soCon && !g.daChay)) { chip.hidden = true; return; }
    chip.hidden = false;
    chip.classList.toggle('chay', g.dangChay);
    const xongLuc = g.soCon ? new Date(Date.now() + g.conLai) : null;
    chip.lastElementChild.textContent = g.dangChay ? `${dongHoChu(g.daChay)}${g.soCon ? ` · còn ≈ ${khoangChu(g.conLai)}` : ''}`
      : g.soCon ? `Dự kiến ≈ ${khoangChu(g.conLai)}` : `Lần trước ${dongHoChu(g.daChay)}`;
    chip.title = (g.dangChay ? `Dự án đã chạy lượt này ${dongHoChu(g.daChay)}` : g.daChay ? `Lượt chạy gần nhất: ${dongHoChu(g.daChay)}` : 'Dự án chưa chạy') +
      ` · tổng thời gian chạy ${dongHoChu(g.tong)}` +
      (g.soCon ? ` · còn ${g.soCon} việc (tính cả video sẽ tạo từ ảnh) · dự đoán ${g.dangChay ? 'xong' : 'chạy hết trong'} ≈ ${khoangChu(g.conLai)}${g.dangChay ? `, khoảng ${hai(xongLuc.getHours())}:${hai(xongLuc.getMinutes())}` : ''}` : '') +
      '. Dự đoán theo tốc độ thật của lượt đang chạy (lượt mới chạy thì theo thời gian trung bình mỗi việc).';
  }
  let henToast = null;
  function toast(chu, loi) {
    const t = $('#toast');
    t.textContent = chu; t.className = 'toast' + (loi ? ' loi' : ''); t.hidden = false;
    clearTimeout(henToast); henToast = setTimeout(() => { t.hidden = true; }, 3200);
  }
  const duAnHienTai = () => (S && (S.duAn.find((d) => d.id === U.duAn) || S.duAn[0])) || null;
  /**
   * 1.3.0 — mỗi dự án có cài đặt riêng: S.caiDat / S.thuMuc là bộ của DỰ ÁN ĐANG MỞ (S.caiDatChung = cài đặt
   * chung của app, vd tắt máy khi xong). Đổi dự án → gọi lại.
   */
  function apDuAn() {
    if (!S) return;
    if (!S.caiDatChung) S.caiDatChung = S.caiDat;
    const d = duAnHienTai(), id = d && d.id;
    S.caiDat = (S.caiDatDuAn && S.caiDatDuAn[id]) || S.caiDatChung;
    S.thuMuc = (S.thuMucDuAn && S.thuMucDuAn[id]) || S.thuMuc;
  }
  /**
   * Lưu cài đặt vào dự án đang mở. 1.4.5: tiến trình chính trả về bộ cài đặt vừa lưu → cập nhật S ngay, ai vẽ lại
   * liền sau đó (veCaiDat…) cũng thấy số mới. Trước đây S còn bộ cũ (trạng thái mới chưa kịp đẩy sang) nên lần bấm
   * Lưu đầu tiên trông như bị đẩy về số cũ. Bản cũ không trả gì thì như trước (chờ trạng thái mới).
   */
  const datCD = (c) => api.call('datCaiDat', { ...c, duAn: (duAnHienTai() || {}).id }).then(apCaiDatMoi.bind(null, (duAnHienTai() || {}).id));
  /**
   * Ghi bộ cài đặt tiến trình chính vừa trả (datCaiDat / datCaiDatMacDinh) cho dự án duAn vào S rồi tính lại S.caiDat.
   * Trả lại r nguyên vẹn (datCD vẫn trả đúng kết quả của lệnh).
   */
  function apCaiDatMoi(duAn, r) {
    if (!S || !r || !r.ok) return r;
    if (r.caiDatChung) S.caiDatChung = r.caiDatChung;
    if (r.caiDatDuAn) S.caiDatDuAn = { ...(S.caiDatDuAn || {}), ...r.caiDatDuAn };
    if (duAn && r.caiDat) { S.caiDatDuAn = S.caiDatDuAn || {}; S.caiDatDuAn[duAn] = r.caiDat; }
    apDuAn();
    return r;
  }
  const duAnDangChay = (id) => !!(S && (S.duAnChay || []).includes(id));
  /** 1.3.6: việc đang chờ thuộc lượt hẹn giờ đang chạy (theo loại việc; video nối từ ảnh theo hẹn của ảnh). */
  const theoHen = (j) => !!(S && Object.values(S.henChay || {}).some((x) => (x.loai === j.loai || x.loai === j.henLoai) && (!(x.duAnDs || []).length || x.duAnDs.includes(j.duAn))));
  /**
   * Tài khoản chạy dự án trên MỘT nơi chạy, theo thứ tự [chính, dự phòng…]; chưa chọn tài khoản nào
   * của nơi đó = mọi tài khoản của nơi đó (giống điều phối).
   */
  const tkCuaDuAn = (d, nen) => {
    const cuaNen = (id) => S.taiKhoan.some((a) => a.id === id && nenTk(a) === nen);
    const ds = d && d.taiKhoan ? d.taiKhoan.filter(cuaNen) : [];
    return ds.length ? ds : S.taiKhoan.filter((a) => nenTk(a) === nen).map((a) => a.id);
  };
  const tenTk = (id) => (S.taiKhoan.find((a) => a.id === id) || { ten: id }).ten;
  /**
   * Ô chọn tài khoản trong hộp thoại (1.3.0): mỗi tài khoản của từng nơi chạy chọn ĐÍCH DANH một vai —
   * "Chạy" (chạy cùng lúc, chọn bao nhiêu cũng được), "Dự phòng" (vào thay khi tài khoản đang chạy lỗi / nghỉ,
   * theo thứ tự từ trên xuống) hoặc "Không dùng". Trước đây chỉ chọn được SỐ tài khoản chạy cùng lúc.
   * Gọn (16/10/2026, ảnh người dùng: hộp dài quá màn hình): các tài khoản xếp nhiều cột, hộp thoại tự cuộn.
   */
  const VAI_TK = [['chay', 'Chạy'], ['du', 'Dự phòng'], ['khong', 'Không dùng']];
  // 1.3.7: mỗi tài khoản Muse / Flow chọn được dùng cho Ảnh, Video hay cả hai (vd Flow 1 chỉ tạo ảnh).
  const LOAI_TK = [['anh', 'Ảnh'], ['video', 'Video']];
  const boLoaiCua = (d, l, id) => !!(d && d.boLoai && (d.boLoai[l] || []).includes(id));
  function htmlChonTk(d) {
    return `<p class="chon-tk-giai"><b>Chạy</b>: các tài khoản chạy cùng lúc (chọn bao nhiêu cũng được). <b>Dự phòng</b>: chỉ vào thay khi một tài khoản đang chạy lỗi / nghỉ, theo thứ tự từ trên xuống. <b>Không dùng</b>: dự án không đụng tới. Ô <b>Ảnh</b> / <b>Video</b>: tài khoản đó tạo loại nào (bỏ chọn Video = tài khoản chỉ tạo ảnh).</p>` +
      DS_NEN.map((nen) => {
        const tk = S.taiKhoan.filter((a) => nenTk(a) === nen);
        if (!tk.length) return `<div class="chon-tk nhom-nen"><b>${TEN_NEN[nen]}</b><span>Chưa có tài khoản ${TEN_NEN[nen]} — thêm ở mục Tài khoản.</span></div>`;
        const ds = tkCuaDuAn(d, nen), song = Math.min(soSong(d, nen), ds.length);
        const thuTu = [...ds, ...tk.map((a) => a.id).filter((id) => !ds.includes(id))];
        return `<div class="chon-tk nhom-nen"><b>${TEN_NEN[nen]}</b><input type="hidden" name="thuTu_${nen}" value="${esc(thuTu.join(','))}">
        <div class="chon-tk-vai">${thuTu.map((id, i) => {
          const a = tk.find((x) => x.id === id);
          const vai = i < song ? 'chay' : ds.includes(id) ? 'du' : 'khong';
          const loai = nen === 'fmusic' ? '' : `<span class="loai-tk">${LOAI_TK.map(([l, t]) =>
            `<label title="Dùng tài khoản này để tạo ${t.toLowerCase()}"><input type="checkbox" name="loai_${l}_${esc(id)}" ${boLoaiCua(d, l, id) ? '' : 'checked'}>${t}</label>`).join('')}</span>`;
          const sk = skTk(id);
          return `<div class="hang-vai" data-vai="${vai}"><span title="${esc(`${a.ten} — ${sk.chu}`)}"><i class="cham-sk sk-${sk.muc}"></i>${esc(a.ten)}${a.trangThai === 'can-dang-nhap' ? ' <small>(chưa đăng nhập)</small>' : ''}</span>` +
            loai + `<select name="vai_${esc(id)}" data-vai-tk>${VAI_TK.map(([k, t]) => `<option value="${k}" ${k === vai ? 'selected' : ''}>${t}</option>`).join('')}</select>` +
            // 1.3.8: tài khoản đang lỗi → ghi rõ lỗi ngay dưới tên (không phải rê chuột mới thấy).
            // 1.4.7: nghi bị Google đánh dấu → dòng cảnh báo cam dưới tên (cả khi tài khoản đang xanh).
            (sk.danhDau ? `<small class="ly-dd">⚠ ${esc(sk.danhDau.lyDo)}</small>` : '') +
            (sk.muc === 'loi' ? `<small class="ly-loi">${esc(sk.chu)}${a.trangThai !== 'can-dang-nhap' ? ` <button type="button" class="lien-ket" data-chay-lai-tk="${esc(id)}" title="Lỗi đã sửa xong — cho tài khoản nhận việc lại ngay">Chạy lại ngay</button>` : ''}</small>` : '') + '</div>';
        }).join('')}</div><small class="mo">Để "Không dùng" hết = dự án dùng mọi tài khoản ${TEN_NEN[nen]}.</small></div>`;
      }).join('');
  }
  /** Dự án chạy mấy tài khoản của nơi này cùng lúc (giống _soSong của điều phối). */
  const soSong = (d, nen) => (d && d.chaySong && d.chaySong[nen]) || 1;
  /** Vai đã chọn trong hộp thoại: {chay:[id…], du:[id…]} theo thứ tự hiện; không có tài khoản "Chạy" mà có dự phòng → dự phòng đầu thành Chạy. */
  const vaiTk = (v, nen) => {
    const ids = String(v['thuTu_' + nen] || '').split(',').filter(Boolean);
    const chay = ids.filter((id) => v['vai_' + id] === 'chay'), du = ids.filter((id) => v['vai_' + id] === 'du');
    if (!chay.length && du.length) chay.push(du.shift());
    return { chay, du };
  };
  const laySong = (v) => Object.fromEntries(DS_NEN.map((nen) => [nen, Math.max(1, vaiTk(v, nen).chay.length)]));
  const layTk = (v) => DS_NEN.flatMap((nen) => { const x = vaiTk(v, nen); return [...x.chay, ...x.du]; });
  /** 1.3.7: {anh: [id…], video: [id…]} — tài khoản bỏ chọn ô Ảnh / Video (không dùng cho loại đó). */
  const layBoLoai = (v) => Object.fromEntries(LOAI_TK.map(([l]) => [l,
    Object.keys(v).filter((k) => k.startsWith(`loai_${l}_`) && v[k] === false).map((k) => k.slice(`loai_${l}_`.length))]));
  // 1.4.14: tra theo bảng id (capNhatTienDo gọi cho 600 dòng mỗi giây — dò cả hàng đợi 8.000 việc mỗi dòng là thừa).
  const viecTheoId = (id) => (U.khoViec && U.khoViec.map.get(id)) || (S && S.viec.find((j) => j.id === id));
  /** Khoá cài đặt Tải về / Tên file của từng trang Tạo (1.5.3: nhạc cũng có công tắc "Tải nhạc về"). */
  const khoaTai = (loai = loaiTrang()) => ({ video: { tai: 'taiVideo', ten: 'tenVideo' }, nhac: { tai: 'taiNhac', ten: 'tenNhac' } }[loai] || { tai: 'taiAnh', ten: 'tenAnh' });

  // ── Hộp thoại (Electron không có window.prompt) ───────────────────────────
  async function hoi({ tieuDe, html, ok = 'OK', huy = 'Huỷ', nguyHiem = false }) {
    if (U.dangNhapMo) await dongDangNhap();     // trình duyệt đăng nhập là lớp native, che mất hộp thoại
    $('#hopTieuDe').textContent = tieuDe;
    $('#hopNoiDung').innerHTML = html || '';
    veIcon($('#hopNoiDung'));
    const nOk = $('#hopOk'), nHuy = $('#hopHuy');
    nOk.textContent = ok; nOk.className = 'nut-gradient' + (nguyHiem ? ' dung' : '');
    nHuy.textContent = huy; nHuy.hidden = !huy;
    $('#phu').hidden = false;
    const dau = $('#hopNoiDung input, #hopNoiDung textarea');
    if (dau) setTimeout(() => dau.focus(), 30);
    return new Promise((r) => {
      const xong = (v) => { $('#phu').hidden = true; nOk.onclick = nHuy.onclick = null; document.removeEventListener('keydown', phim); r(v); };
      const lay = () => {
        const o = {};
        for (const el of $$('#hopNoiDung [name]')) o[el.name] = el.type === 'checkbox' ? el.checked : el.value;
        return o;
      };
      const phim = (e) => {
        if (e.key === 'Escape') xong(null);
        if (e.key === 'Enter' && e.target.tagName === 'INPUT') xong(lay());
      };
      document.addEventListener('keydown', phim);
      nOk.onclick = () => xong(lay());
      nHuy.onclick = () => xong(null);
    });
  }
  const xacNhan = (tieuDe, chu, ok = 'Đồng ý', nguyHiem = false) =>
    hoi({ tieuDe, html: `<p>${chu}</p>`, ok, nguyHiem }).then((v) => !!v);

  // ── 1.4.12: Dọn dữ liệu thừa (Cài đặt → Cả app) ─────────────────────────
  const docByte = (b) => {
    const n = Number(b) || 0;
    const [don, chia] = n >= 1024 ** 3 ? ['GB', 1024 ** 3] : n >= 1024 ** 2 ? ['MB', 1024 ** 2] : n >= 1024 ? ['KB', 1024] : ['byte', 1];
    const x = n / chia;
    return `${chia === 1 ? x : x.toFixed(x >= 100 ? 0 : 1).replace('.', ',')} ${don}`;
  };
  const tongThua = (kq) => kq.muc.reduce((t, m) => t + m.byte, 0);
  function ghiDungLuong(kq) {
    const thua = tongThua(kq);
    $('#cdDungLuong').textContent = `${docByte(kq.tong)} ở ${kq.userData}` + (thua ? ` · dọn được khoảng ${docByte(thua)}` : ' · không có gì thừa');
  }
  let dangDo = null;
  /** Đo dữ liệu app (chạy nền, không chặn giao diện). */
  function doDuLieu() {
    if (dangDo) return dangDo;
    $('#cdDungLuong').textContent = 'Đang đo…';
    dangDo = api.call('quetDuLieu').then((kq) => { if (kq) ghiDungLuong(kq); return kq; })
      .catch(() => { $('#cdDungLuong').textContent = 'Không đo được.'; return null; })
      .finally(() => { dangDo = null; });
    return dangDo;
  }
  async function hopDonDuLieu() {
    const kq = await doDuLieu();
    if (!kq) return;
    const html = `<p>Chọn phần muốn dọn. <b>Không đăng xuất tài khoản</b>, không xoá ảnh / video / nhạc đã tạo, không xoá nhân vật và dự án.</p>` +
      `<div class="ds-don">${kq.muc.map((m) => `<label class="muc-don${m.byte ? '' : ' rong'}"><input type="checkbox" name="don_${esc(m.ma)}"${m.byte && m.macDinh ? ' checked' : ''}${m.byte ? '' : ' disabled'}>` +
        `<div><b>${esc(m.ten)}</b><small>${esc(m.moTa)}</small></div><span class="co">${m.byte ? docByte(m.byte) : 'trống'}</span></label>`).join('')}</div>` +
      `<p class="ghi-don">Thư mục dữ liệu: ${esc(kq.userData)} — tổng ${docByte(kq.tong)}.<br>` +
      `Dữ liệu dự án + hàng đợi (du-lieu.json): ${docByte(kq.duLieuJson)} — muốn nhỏ hơn thì xoá bớt dự án cũ trong app.` +
      (kq.nhanVat ? `<br>Ảnh nhân vật: ${docByte(kq.nhanVat)} (giữ nguyên).` : '') + `</p>`;
    const v = await hoi({ tieuDe: `Dọn dữ liệu thừa — dọn được khoảng ${docByte(tongThua(kq))}`, html, ok: 'Dọn' });
    if (!v) return;
    const muc = Object.keys(v).filter((k) => k.startsWith('don_') && v[k]).map((k) => k.slice(4));
    if (!muc.length) { toast('Chưa chọn phần nào để dọn'); return; }
    toast('Đang dọn…');
    const r = await api.call('donDuLieu', { muc });
    if (!r || !r.ok) { toast(`Dọn lỗi: ${(r && r.loi) || '?'}`, 'loi'); return; }
    ghiDungLuong(r);
    toast(`Đã dọn ${docByte(r.daDon)}` + (r.khongXoa ? ` — ${r.khongXoa} mục đang dùng chưa xoá được (đóng app mở lại rồi dọn tiếp)` : ''));
  }

  // ── Điều hướng ──────────────────────────────────────────────────────────
  const TEN_TRANG = { dashboard: 'Dashboard', anh: 'Tạo ảnh', video: 'Tạo video', nhac: 'Tạo nhạc', footage: 'Footage', amthanh: 'Âm thanh', motion: 'Motion', hengio: 'Hẹn giờ', nhanvat: 'Nhân vật', thuvien: 'Thư viện', taikhoan: 'Tài khoản', huongdan: 'Hướng dẫn', caidat: 'Cài đặt' };
  function diToi(trang) {
    // 1.8.0: Hẹn giờ chuyển vào Dashboard — lối cũ (chip hẹn giờ, bài kiểm) vẫn tới đúng chỗ
    if (trang === 'hengio') { diToi('dashboard'); const k = $('#khuHenGio'); if (k && k.scrollIntoView) k.scrollIntoView(); return; }
    if (!TEN_TRANG[trang]) trang = 'anh';
    if (U.trang === 'taikhoan' && trang !== 'taikhoan' && U.dangNhapMo) dongDangNhap();
    const cu = U.trang;
    U.trang = trang;
    for (const b of $$('#nav button')) b.classList.toggle('on', b.dataset.trang === trang);
    $('#tieuDeTrang').textContent = TEN_TRANG[trang];
    const tao = trang === 'anh' || trang === 'video' || trang === 'nhac';
    document.body.classList.toggle('trang-nhac', trang === 'nhac');
    $('#trang-tao').hidden = !tao;
    for (const t of ['dashboard', 'footage', 'amthanh', 'motion', 'nhanvat', 'thuvien', 'taikhoan', 'huongdan', 'caidat']) $(`#trang-${t}`).hidden = t !== trang;
    $('#khuDuAn').style.visibility = tao ? 'visible' : 'hidden';
    if (tao) {
      if (cu !== trang) { U.chon.clear(); U.chiTiet = null; }
      $('#tieuDeTao').textContent = TEN_TRANG[trang];
      $('#tieuDeHang').textContent = `Hàng đợi ${TEN_LOAI[trang]}`;
      $('#oPrompt').placeholder = {
        video: 'Mô tả video bạn muốn tạo (cảnh, chuyển động, âm thanh)…\nMỗi dòng là một prompt. Muse tạo clip khoảng 10 giây.',
        nhac: 'Mô tả phong cách bài nhạc (thể loại, nhạc cụ, tâm trạng, nhịp)…\nMỗi dòng là một prompt, vd: lofi chill piano, tiếng mưa nhẹ, 80 bpm',
        anh: 'Mô tả chi tiết ảnh bạn muốn tạo…\nMỗi dòng là một prompt. Gõ tên nhân vật (vd: Lan) để tự gửi kèm ảnh nhân vật.'
      }[trang];
      $('#oPrompt').value = U.nhap[loaiTrang()] || '';
      for (const b of $$('#tyLe button')) b.classList.toggle('on', b.dataset.v === U.tyLe[loaiTrang()]);
      $('#promptVideoChung').value = U.chuoi.prompt;
      $('#promptThuMuc').value = U.promptThuMuc;
      $('#tyLeVideoChuoi').value = U.chuoi.tyLe;
      $('#nenVideoChuoi').value = U.chuoi.nen || '';
    }
    if (trang === 'caidat') { veCaiDat(); if (cu !== 'caidat') doDuLieu(); }   // 1.4.12: đo dữ liệu app mỗi lần vào Cài đặt
    if (trang === 'dashboard') { napHenGio(); napDash(); }
    if (trang === 'footage') napFootage();
    if (trang === 'amthanh') napAmThanh();
    if (trang === 'motion') napMotion();
    luuUi();
    ve();
  }
  window.__diToi = diToi;   // cho bài chụp giao diện

  // ── Vẽ ──────────────────────────────────────────────────────────────────
  function ve() {
    if (!S) return;
    apDuAn();
    veTopbar();
    if (U.trang === 'anh' || U.trang === 'video' || U.trang === 'nhac') { veTao(); veHang(); veChiTiet(); }
    if (U.trang === 'nhanvat') veNhanVat();
    if (U.trang === 'thuvien') veThuVien();
    if (U.trang === 'taikhoan') veTaiKhoan();
    if (U.trang === 'dashboard') { veHenGio(); veDash(); }
    if (U.trang === 'footage') veFootage();
    if (U.trang === 'amthanh') veAmThanh();
    if (U.trang === 'motion') veMotion();
  }

  function veTopbar() {
    const d = duAnHienTai();
    if (d && U.duAn !== d.id) U.duAn = d.id;
    const soViec = S.viec.filter((j) => j.duAn === (d && d.id) && j.loai === loaiTrang()).length;
    $('#tenDuAn').textContent = d ? `${d.ten} - ${soViec}` : '—';
    // Chip tài khoản theo nơi chạy đang chọn ở cột Tạo.
    const nen = nenTrang();
    const tkd = d ? tkCuaDuAn(d, nen) : [];
    const song = Math.min(soSong(d, nen), tkd.length || 1);
    $('#chuTkDuAn').textContent = tkd.length ? `${tkd.slice(0, song).map(tenTk).join(' + ')}${tkd.length > song ? ` +${tkd.length - song} dự phòng` : ''}` : `Chưa có tài khoản ${TEN_NEN[nen]}`;
    $('#nutTkDuAn').title = tkd.length ? `${TEN_NEN[nen]} — ${song > 1 ? `chạy cùng lúc: ${tkd.slice(0, song).map(tenTk).join(', ')}` : `chính: ${tenTk(tkd[0])}`}${tkd.length > song ? ` · dự phòng: ${tkd.slice(song).map(tenTk).join(', ')}` : ''} — bấm để đổi` : '';
    const dangChay = S.viec.filter((j) => j.trangThai === 'chay').length;
    const soDa = (S.duAnChay || []).length;
    const chip = $('#chipChay');
    chip.classList.toggle('chay', S.dangChay);
    chip.lastElementChild.textContent = S.dangChay ? `Đang chạy ${dangChay}${soDa > 1 ? ` · ${soDa} dự án` : ''}` : 'Đang nghỉ';
    chip.title = soDa ? `Dự án đang chạy: ${S.duAn.filter((x) => duAnDangChay(x.id)).map((x) => x.ten).join(', ')}` : '';
    const homNay = new Date().toDateString();
    const xongHN = S.viec.filter((j) => j.trangThai === 'xong' && new Date(j.xongLuc).toDateString() === homNay);
    $('#chipHomNay').lastElementChild.textContent =
      `Hôm nay ${['anh', 'video', 'nhac'].map((l) => `${xongHN.filter((j) => j.loai === l).length} ${TEN_LOAI[l]}`).join(' · ')}`;
    // 1.3.0: nút Chạy / Dừng của DỰ ÁN ĐANG MỞ — dự án khác chạy riêng, không bị dừng theo.
    veDongHo();
    const n = $('#nutChayTatCa'), chayDa = !!d && duAnDangChay(d.id);
    n.classList.toggle('dung', chayDa);
    n.innerHTML = chayDa ? `${ic('pause')}<span>Dừng dự án</span>` : `${ic('play')}<span>Chạy dự án</span>`;
    // 1.3.6: chip hẹn giờ — chức năng đang chạy theo hẹn, hoặc lần hẹn gần nhất sắp tới.
    // 1.4.14: henGio là danh sách (nhiều hẹn mỗi chức năng), henChay theo id hẹn.
    const hg = S.henGio || [], hc = Object.values(S.henChay || {});
    const bat = hg.filter((h) => h.bat && h.lanToi);
    const chH = $('#chipHen');
    chH.hidden = !bat.length && !hc.length;
    chH.classList.toggle('chay', !!hc.length);
    if (!chH.hidden) {
      chH.lastElementChild.textContent = hc.length
        ? `Đang chạy hẹn: ${[...new Set(hc.map((x) => x.loai))].map((l) => TEN_LOAI[l]).join(', ')}`
        : [...bat].sort((a, b) => a.lanToi - b.lanToi).slice(0, 2).map((h) => `${TEN_LOAI[h.loai]} ${gioHen(h.lanToi)}`).join(' · ');
    }
    const cn = S.capNhat, c = $('#chipCapNhat');
    const coMoi = cn && ['co-ban-moi', 'dang-tai', 'da-tai'].includes(cn.trangThai) && cn.phienBanMoi;
    c.hidden = !coMoi;
    if (coMoi) c.lastElementChild.textContent = cn.trangThai === 'dang-tai'
      ? `Đang tải bản ${cn.phienBanMoi} · ${cn.tienDo}%` : `Có bản mới ${cn.phienBanMoi}`;
  }

  function veTao() {
    const ds = HD.tachPrompt($('#oPrompt').value, S.caiDat.tachPrompt);
    $('#demPrompt').textContent = `${ds.length} prompt · ${$('#oPrompt').value.length.toLocaleString('vi-VN')} ký tự`;
    // 1.3.0: ô "Chỉ chạy prompt số" (vd 98, 303, 305-350) — báo trước sẽ chạy những số nào.
    const chonSo = $('#chonSo').value, r = HD.docSoChay(chonSo, ds.length), k = HD.chonTheoSo(ds, chonSo);
    $('#ghiKhoang').textContent = ds.length && chonSo.trim()
      ? (k.length ? `Sẽ chạy ${k.length}/${ds.length} prompt: số ${HD.gonSo(r.so)}` : 'Không có số prompt nào hợp lệ') +
        (r.loi.length ? ` · bỏ qua "${r.loi.join(', ')}"` : '') + (r.ngoai.length ? ` · không có prompt số ${HD.gonSo(r.ngoai)}` : '') : '';
    const nen = nenTrang();
    for (const b of $$('#nenTao button')) b.classList.toggle('on', b.dataset.v === nen);
    $('#ghiNen').textContent = nen === 'fmusic'
      ? `Flow Music (flowmusic.app): mỗi prompt một phiên chat mới, prompt gửi nguyên văn (muốn nhạc không lời thì ghi "instrumental" trong prompt). Mỗi lần ra 2 bài — app tải MP3 của bài dài hơn, đặt tên theo số prompt. ${S.caiDatChung ? (S.caiDatChung.luongNhacMoiTK || 2) : 2} bài cùng lúc mỗi tài khoản; hết credit thì tạo lại ở tài khoản dự phòng. ${S.taiKhoan.some((a) => nenTk(a) === 'fmusic') ? 'Dùng chung đăng nhập với tài khoản Google Flow.' : 'Chưa có tài khoản — thêm tài khoản Google Flow ở mục Tài khoản (Flow Music dùng chung đăng nhập đó).'}`
      : nen === 'flow'
      ? `Google Flow nhận việc theo mẻ (tối đa ${S.caiDat.flow.meToiDa} prompt), chỉ có tỷ lệ 16:9 và 9:16. ${S.taiKhoan.some((a) => nenTk(a) === 'flow') ? '' : 'Chưa có tài khoản Flow — thêm ở mục Tài khoản.'}`
      : `Muse: mỗi prompt một chat mới, ${S.caiDat.luongMoiTK} luồng mỗi tài khoản. ${S.taiKhoan.some((a) => nenTk(a) === 'muse') ? '' : 'Chưa có tài khoản Muse — thêm ở mục Tài khoản.'}`;
    // Flow chỉ có 16:9 / 9:16 → ẩn các tỷ lệ khác (đang chọn tỷ lệ khác thì về 9:16).
    for (const b of $$('#tyLe button')) b.hidden = nen === 'flow' && !TY_LE_FLOW.includes(b.dataset.v);
    if (nen === 'flow' && !TY_LE_FLOW.includes(U.tyLe[loaiTrang()])) {
      U.tyLe[loaiTrang()] = '9:16';
      for (const b of $$('#tyLe button')) b.classList.toggle('on', b.dataset.v === '9:16');
    }
    $('#khuChuoi').hidden = loaiTrang() !== 'anh';
    $('#khuVideoThuMuc').hidden = loaiTrang() !== 'video';
    const tm = TC().thuMuc;
    const soTen = tm && loaiTrang() === 'video' ? HD.soTheoTenAnh(tm.anh) : null;   // 1.4.10
    $('#ghiVideoThuMuc').textContent = tm ? `${tm.anh.length} ảnh trong "${tm.thuMuc.split(/[\\/]/).pop()}" → ${tm.anh.length} video` +
      (soTen ? ` · số video + prompt theo tên ảnh (#${HD.gonSo([...soTen].sort((a, b) => a - b))})` : '') : 'Chưa chọn';
    veTheoDoi();
    $('#batChuoi').checked = U.chuoi.bat;
    $('#khuPromptVideo').hidden = !U.chuoi.bat;
    veRieng('chuoi', ds.length);
    veRieng('thuMuc', tm ? tm.anh.length : 0);
    // 1.2.9: thư mục lưu video nối từ ảnh RIÊNG của dự án đang mở. 1.4.5: chỗ chọn thư mục DUY NHẤT (ô cùng tên ở
    // Cài đặt đã bỏ, thư mục cũ ở đó được chuyển sang dự án) — chưa chọn thì cạnh ảnh hoặc theo trang Tạo video.
    const dTm = duAnHienTai(), tmDa = (dTm && dTm.thuMucVideoAnh) || '';
    $('#ghiThuMucVideoDuAn').textContent = tmDa || (S.caiDat.videoCanhAnh !== false ? 'Chưa chọn — lưu cạnh ảnh nguồn, cùng tên (Cài đặt → Chung → Video tạo từ ảnh lưu cạnh ảnh)'
      : 'Chưa chọn — theo thư mục của trang Tạo video');
    $('#ghiThuMucVideoDuAn').title = tmDa;
    $('#boThuMucVideoDuAn').hidden = !tmDa;
    veTaiVe();
    $('#boQuaDaCo').checked = !!S.caiDat.boQuaDaCo;
    $('#quetGhiAnh').hidden = loaiTrang() !== 'anh' || !U.chuoi.bat;
    // 1.4.3: thư mục đã chọn để quét (của loại đang xem, dự án đang mở).
    const tmQuet = (dTm && dTm.thuMucQuet && dTm.thuMucQuet[loaiTrang()]) || '';
    $('#quetDang').textContent = tmQuet ? `Đang quét: ${tmQuet}` : 'Chưa chọn — quét thư mục lưu của dự án';
    $('#quetDang').title = tmQuet;
    $('#boQuet').hidden = !tmQuet;
    $('#tachPrompt').value = S.caiDat.tachPrompt;
    for (const b of $$('#cheDo button')) b.classList.toggle('on', b.dataset.v === U.cheDo);
    $('#khuNguoiMau').hidden = U.cheDo !== 'nguoimau';
    // 1.4.0: chỉ thay khi khác (trước: mỗi lần trạng thái đổi là dựng lại cả ảnh nhân vật / ảnh tham chiếu).
    datHtml($('#chonNhanVat'), S.nhanVat.length ? S.nhanVat.map((n) =>
      `<button class="chip-nv${U.nvChon.has(n.id) ? ' on' : ''}" data-nv="${esc(n.id)}">${n.anh[0] ? `<img src="${esc(fileUrl(n.anh[0]))}">` : ic('user-round')}${esc(n.ten)}</button>`).join('')
      : '<small>Chưa có nhân vật — thêm ở mục Nhân vật.</small>');
    let html = TC().ds.map((p, i) =>
      `<div class="anh-nho" title="${esc(p)}"><img src="${esc(fileUrl(p))}"><button data-bo="${i}">${ic('x')}</button></div>`).join('');
    if (TC().thuMuc) html += `<div class="ghi-thu-muc">${ic('folder-open')}<span>Thư mục: <b>${TC().thuMuc.anh.length} ảnh</b> → gán lần lượt cho từng prompt</span><button class="lien-ket" data-bo-thu-muc>Bỏ</button></div>`;
    if (datHtml($('#dsThamChieu'), html)) veIcon($('#dsThamChieu'));
  }

  /** 1.4.9: công tắc "Theo dõi thư mục" + dòng trạng thái theo dõi của dự án đang mở (trang Tạo video). */
  function veTheoDoi() {
    $('#theoDoiThuMuc').checked = !!U.theoDoiTm;
    const d = duAnHienTai(), t = d && d.theoDoi, dong = $('#dongTheoDoi');
    dong.hidden = !t;
    if (!t) return;
    const gio = t.quetLuc ? new Date(t.quetLuc).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';
    dong.classList.toggle('mat', !!t.mat);
    $('#ghiTheoDoi').textContent = `${t.mat ? 'Không thấy thư mục' : 'Đang theo dõi'} "${t.thuMuc.split(/[\\/]/).pop()}" · đã thêm ${t.soDaThem} video · quét lúc ${gio}` +
      (t.tuChay ? '' : ' · video mới chỉ vào hàng chờ (bấm Chạy để tự chạy)');
    $('#ghiTheoDoi').title = t.thuMuc;
  }

  /** 1.4.6: dòng trạng thái + nút Bỏ + nhãn ô prompt dùng chung của file prompt video riêng từng ảnh.
   *  k = 'chuoi' (Ảnh xong → tự tạo video) | 'thuMuc' (Tạo video từ thư mục ảnh); soAnh = số prompt ảnh / số ảnh thư mục. */
  function veRieng(k, soAnh) {
    const r = U.rieng[k], Ten = k === 'chuoi' ? 'Chuoi' : 'ThuMuc';
    const o = $(k === 'chuoi' ? '#promptVideoChung' : '#promptThuMuc'), nhan = $(k === 'chuoi' ? '#nhanPromptVideoChung' : '#nhanPromptThuMuc');
    const ghi = $(`#ghiPromptRieng${Ten}`);
    if (o.dataset.goc == null) o.dataset.goc = o.placeholder;
    if (nhan.dataset.goc == null) nhan.dataset.goc = nhan.textContent;
    $(`#boPromptRieng${Ten}`).hidden = !r;
    ghi.classList.toggle('co-file', !!r);
    if (!r) {
      ghi.textContent = k === 'chuoi' ? 'Chưa nhập — mọi video dùng chung một prompt' : 'Chưa nhập — mọi ảnh dùng chung một prompt';
      ghi.title = '';
      o.placeholder = o.dataset.goc; nhan.textContent = nhan.dataset.goc;
      return;
    }
    const n = r.ds.length, ten = k === 'chuoi' ? 'prompt ảnh' : 'ảnh';
    let lech = '';
    const chungTrong = !(k === 'chuoi' ? U.chuoi.prompt : U.promptThuMuc).trim();
    if (soAnh && soAnh !== n) lech = soAnh > n
      ? ` · có ${soAnh} ${ten}: ${ten} ${n + 1 === soAnh ? n + 1 : `${n + 1}–${soAnh}`} không có dòng riêng → ${chungTrong ? 'prompt mặc định (ô dùng chung đang trống)' : 'prompt dùng chung'}`
      : ` · có ${soAnh} ${ten}: thừa ${n - soAnh} dòng, bỏ qua`;
    // 1.4.10: thư mục ảnh đặt tên theo số → ảnh 016 ↔ dòng 16 (không theo vị trí ảnh trong thư mục).
    const soTen = k === 'thuMuc' && TC().thuMuc ? HD.soTheoTenAnh(TC().thuMuc.anh) : null;
    if (soTen) {
      const thieu = soTen.filter((x) => !String(r.ds[x - 1] || '').trim()).sort((a, b) => a - b);
      lech = thieu.length ? ` · ảnh số ${HD.gonSo(thieu)} không có dòng riêng → ${chungTrong ? 'prompt mặc định (ô dùng chung đang trống)' : 'prompt dùng chung'}` : '';
    }
    ghi.textContent = `Đã nhập ${n} prompt từ ${r.ten || 'file'} · ${k === 'chuoi' ? 'ảnh của prompt 1 ↔ dòng 1' : soTen ? 'ảnh số N (theo tên file) ↔ dòng N' : 'ảnh 1 ↔ prompt 1'}…${lech}`;
    ghi.title = r.ds.slice(0, 20).map((p, i) => `${i + 1}. ${p}`).join('\n') + (n > 20 ? `\n… còn ${n - 20} dòng` : '');
    nhan.textContent = 'Prompt dùng chung — cho ảnh không có dòng riêng';
    o.placeholder = 'Dùng cho ảnh không có dòng riêng trong file (để trống = prompt mặc định)';
  }

  const NHAN_BUOC = { 'mo-trang': 'Đang mở Muse', 'mo-lai': 'Mở lại chat cũ', gui: 'Đang gửi prompt', tai: 'Đang tải về', kiem: 'Đang kiểm chat cũ' };
  function nhanTrangThai(j) {
    if (j.trangThai === 'xong') return ['xong', 'Hoàn tất', gio(j.xongLuc)];
    if (j.trangThai === 'dung') return ['dung', 'Đã dừng', j.thread ? 'Bấm Chạy để lấy tiếp kết quả' : 'Bấm Chạy để chạy tiếp'];
    if (j.trangThai === 'loi') return ['loi', 'Lỗi', j.loi];
    if (j.trangThai === 'chay') {
      // Muse ghi mã bước (tao, gui…); Flow ghi thẳng chữ bước của engine (Đang dán prompt, Flow đang tạo 40%…).
      const b = j.buoc === 'tao' ? `Muse đang tạo ${j.loai === 'video' ? 'video' : 'ảnh'}` : (NHAN_BUOC[j.buoc] || j.buoc || 'Đang chuẩn bị');
      return ['chay', 'Đang chạy', b];
    }
    return ['cho', 'Đang chờ', j.thread ? 'Sẽ lấy tiếp kết quả' : j.nhacPhien && j.loi ? `Tải lại bài đã tạo: ${j.loi}` : (j.loi ? `Thử lại: ${j.loi}` :
      j.uuTienLuc || j.chayRieng ? 'Chạy ngay (lên đầu hàng)' : duAnDangChay(j.duAn) ? 'Trong hàng chờ' : theoHen(j) ? 'Trong hàng chờ — chạy theo hẹn giờ' : 'Trong hàng chờ — dự án chưa chạy')];
  }

  function locViec() {
    const d = duAnHienTai();
    const loai = loaiTrang();
    return S.viec.filter((j) => j.duAn === (d && d.id) && j.loai === loai && (loai === 'nhac' || !U.locNen || (j.nen || 'muse') === U.locNen));
  }

  /**
   * 1.4.11 — lọc theo TÀI KHOẢN đã tạo (người dùng: "tìm các video được tạo từ tài khoản Muse 3"). Hộp chọn chỉ liệt kê
   * tài khoản có việc trong danh sách đang xem (dự án + ảnh/video + Muse/Flow), kèm số việc; "_" = việc chưa chạy ở
   * tài khoản nào. Lọc trước tab trạng thái → số Hoàn tất / Lỗi… đếm theo tài khoản đã chọn; "Chọn hết" chọn đúng các
   * việc của tài khoản đó (tải về, tạo lại… theo tài khoản).
   */
  function locTheoTk(goc) {
    const dem = new Map();
    for (const j of goc) { const k = j.taiKhoan || '_'; dem.set(k, (dem.get(k) || 0) + 1); }
    if (U.locTk && !dem.has(U.locTk)) dem.set(U.locTk, 0);   // tài khoản đang chọn mà hết việc → vẫn hiện (0), như tab trạng thái
    const thuTu = (k) => { const i = S.taiKhoan.findIndex((a) => a.id === k); return k === '_' ? 1e9 : i < 0 ? 1e8 : i; };
    const ten = (k) => (k === '_' ? 'Chưa chạy' : S.taiKhoan.some((a) => a.id === k) ? tenTk(k) : 'Tài khoản đã xoá');
    const sel = $('#locTk');
    // Đang mở hộp chọn (đang chạy thì số đếm đổi liên tục) → không vẽ lại kẻo danh sách đóng ngang; rời ô thì vẽ lại.
    if (document.activeElement !== sel) datHtml(sel, `<option value="">Mọi tài khoản · ${goc.length}</option>` + [...dem.keys()].sort((a, b) => thuTu(a) - thuTu(b))
      .map((k) => `<option value="${esc(k)}">${esc(ten(k))} · ${dem.get(k)}</option>`).join(''));
    sel.value = U.locTk || '';
    sel.classList.toggle('dang-loc', !!U.locTk);
    return U.locTk ? goc.filter((j) => (j.taiKhoan || '_') === U.locTk) : goc;
  }

  function veHang() {
    const goc = locViec(), tatCa = locTheoTk(goc);
    // 1.4.12: dải báo việc Muse dở (đã gửi prompt, chưa lấy kết quả) + nút kiểm tra.
    const viecDo = goc.filter((j) => laViecDo(j) || j.dangKiem);
    const dangKiem = viecDo.filter((j) => j.dangKiem).length;
    $('#daiViecDo').hidden = !viecDo.length;
    if (viecDo.length) {
      datHtml($('#daiViecDoChu'), dangKiem ? `Đang kiểm <b>${dangKiem}</b> việc Muse dở (mở lại chat cũ)…`
        : `<b>${viecDo.length}</b> việc Muse đã gửi prompt nhưng chưa lấy kết quả (vd app tắt giữa chừng)`);
      $('#nutKiemViecDo').disabled = dangKiem === viecDo.length;
    }
    const dem = { tat: tatCa.length, chay: 0, cho: 0, dung: 0, xong: 0, loi: 0 };
    for (const j of tatCa) dem[j.trangThai]++;
    const tabs = [['tat', 'Tất cả'], ['chay', 'Đang chạy'], ['cho', 'Đang chờ'], ['dung', 'Đã dừng'], ['xong', 'Hoàn tất'], ['loi', 'Lỗi']]
      .filter(([k]) => k === 'tat' || dem[k] > 0 || U.loc === k);
    datHtml($('#tabsLoc'), tabs.map(([k, t]) => `<button data-loc="${k}" class="${U.loc === k ? 'on' : ''}">${t} <b>${dem[k]}</b></button>`).join(''));
    $('#nutSapXep').lastElementChild.textContent = U.moiNhat ? 'Mới nhất' : 'Cũ nhất';
    $('#locNen').value = U.locNen || '';

    const tim = U.tim.trim().toLowerCase().replace(/^#/, '');
    let ds = tatCa.filter((j) => (U.loc === 'tat' || j.trangThai === U.loc) &&
      (!tim || String(j.so) === tim.replace(/^0+/, '') || j.prompt.toLowerCase().includes(tim)));
    ds.sort((a, b) => (U.moiNhat ? b.so - a.so : a.so - b.so));
    { const co = new Set(tatCa.map((j) => j.id)); for (const id of [...U.chon]) if (!co.has(id)) U.chon.delete(id); }
    $('#thanhChon').hidden = !U.chon.size;
    $('#soChon').textContent = `${U.chon.size} đã chọn`;
    // "Chọn tất cả" = mọi việc đang hiện theo bộ lọc / ô tìm.
    U.dsLoc = ds.map((j) => j.id);
    const soChonTrongLoc = U.dsLoc.filter((id) => U.chon.has(id)).length;
    $('#chonHet').checked = !!ds.length && soChonTrongLoc === ds.length;
    $('#chonHet').indeterminate = soChonTrongLoc > 0 && soChonTrongLoc < ds.length;

    const hop = $('#dsHang');
    if (!ds.length) {
      datHtmlHop(hop, `<div class="trong">${ic(ICON_LOAI[loaiTrang()])}<div>${tatCa.length
        ? 'Không có việc nào khớp bộ lọc.' : U.locTk ? 'Tài khoản đang lọc chưa có việc nào ở đây — chọn <b>Mọi tài khoản</b> để xem hết.' : 'Hàng đợi trống — dán prompt bên trái rồi bấm <b>Tạo &amp; chạy</b>.'}</div></div>`);
      return;
    }
    const cuon = hop.scrollTop;
    const MAX = 600;   // vẽ tối đa 600 dòng; nhiều hơn thì dùng ô tìm
    // 1.4.14: HTML từng dòng nhớ theo ĐỐI TƯỢNG việc (gói theo phần đổi giữ nguyên đối tượng của việc không đổi) +
    // những gì ngoài việc mà dòng phụ thuộc (dự án đang chạy, hẹn giờ đang chạy, ngày, dòng đang xem / đã chọn).
    // Trước: dựng lại HTML 600 dòng mỗi lần báo (~80 ms/lần với hàng đợi 8.000 việc).
    const sig = `${(S.duAnChay || []).join(',')}|${JSON.stringify(S.henChay || {})}|${new Date().toDateString()}`;
    const dongHtml = (j) => {
      const k = `${sig}|${U.chiTiet === j.id ? 1 : 0}${U.chon.has(j.id) ? 1 : 0}`, c = U.dongNho.get(j);
      if (c && c.k === k) return c.html;
      const html = dongViec(j);
      U.dongNho.set(j, { k, html });
      return html;
    };
    if (veTheoDong(hop, ds.slice(0, MAX).map((j) => ({ khoa: j.id, html: dongHtml(j) })),
      ds.length > MAX ? `<div class="trong" style="min-height:60px">Còn ${ds.length - MAX} việc nữa — dùng ô tìm để lọc.</div>` : '')) hop.scrollTop = cuon;
    capNhatTienDo();
  }

  function thumbHtml(j) {
    const f = j.files && j.files[0];
    if (f && j.loai === 'video') return `<div class="thumb">${ic('film')}${anhVideoHtml(f, `${f}|${j.xongLuc || ''}`)}</div>`;
    if (j.loai === 'nhac') return `<div class="thumb">${ic('music')}</div>`;
    if (f) return `<div class="thumb"><img loading="lazy" src="${esc(fileUrl(f))}"></div>`;
    if (j.thamChieu && j.thamChieu[0]) return `<div class="thumb"><img loading="lazy" style="opacity:.45" src="${esc(fileUrl(j.thamChieu[0]))}"></div>`;
    return `<div class="thumb">${ic(j.loai === 'video' ? 'film' : 'image')}</div>`;
  }

  function dongViec(j) {
    const [cls, nhan, phu] = nhanTrangThai(j);
    const chay = j.trangThai === 'chay';
    return `<div class="dong-viec${U.chiTiet === j.id ? ' chon' : ''}" data-id="${j.id}">
      <input type="checkbox" data-chon ${U.chon.has(j.id) ? 'checked' : ''}>
      <span class="so">#${so3(j.so)}</span>
      ${thumbHtml(j)}
      <div class="noi-dung">
        <div class="p" title="${esc(j.prompt)}">${j.so}. ${esc(j.prompt)}</div>
        <div class="the-nho"><span class="tag nen-${nenTk(j)}">${nenTk(j).toUpperCase()}</span><span class="tag">${{ video: 'VIDEO', nhac: 'NHẠC' }[j.loai] || 'ẢNH'}</span>${j.loai === 'nhac' ? '' : `<span class="tag">${esc(j.tyLe)}</span>`}${
          j.nhanVat && j.nhanVat.length ? `<span class="tag nv">${j.nhanVat.length} NV</span>` : ''}${
          j.tuAnh ? `<span class="tag nv" title="Video tạo từ ảnh">TỪ ẢNH</span>` : ''}${
          j.chuoi && !j.daNoiVideo ? `<span class="tag nv" title="Ảnh xong sẽ tự tạo video">→ VIDEO ${(j.chuoi.nen || j.nen) === 'flow' ? 'FLOW' : 'MUSE'}</span>` : ''}${
          chay ? `<div class="thanh-tien"><div style="width:0%"></div></div><span class="phan-tram">0%</span>` : ''}</div>
      </div>
      <div class="trang-thai"><span class="pill ${cls}">${nhan}</span><small title="${esc(phu)}">${esc(phu)}</small></div>
      <div class="nut-dong-viec">${nutDieuKhien(j)}<button class="ba-cham" data-menu title="Thêm">${ic('ellipsis-vertical')}</button></div>
    </div>`;
  }
  /** 1.3.0: nút Dừng (việc đang chạy / đang chờ) hoặc Chạy (việc đã dừng / lỗi / còn chờ khi dự án chưa chạy) của riêng một việc. */
  function nutDieuKhien(j) {
    // 1.4.9: việc đang chạy (vd treo ở 99%) / chờ lấy tiếp chat dở ở một tài khoản → nút Đổi tài khoản cạnh nút Dừng.
    const doiTk = coTheDoiTk(j)
      ? `<button class="nut-dk doi-tk" data-dk="doiTaiKhoan" title="Đổi sang tài khoản kế tiếp — bỏ tài khoản đang chạy (vd treo ở 99%), gửi lại prompt ở tài khoản tiếp theo">${ic('users')}</button>` : '';
    if (j.trangThai === 'chay' || (j.trangThai === 'cho' && (duAnDangChay(j.duAn) || j.chayRieng || theoHen(j)))) {
      return doiTk + `<button class="nut-dk dung" data-dk="dungViec" title="Dừng riêng việc này — việc khác vẫn chạy">${ic('square')}</button>`;
    }
    if (j.trangThai === 'cho' || j.trangThai === 'dung' || j.trangThai === 'loi') {
      return doiTk + `<button class="nut-dk chay" data-dk="chayViec" title="${j.trangThai === 'loi' ? 'Tạo lại và chạy ngay việc này' : 'Chạy ngay việc này'}">${ic('play')}</button>`;
    }
    return '';
  }
  /** 1.4.9: đổi tài khoản được — việc đang chạy, hoặc đang chờ lấy tiếp chat dở ở một tài khoản. */
  function coTheDoiTk(j) { return j.trangThai === 'chay' || (j.trangThai === 'cho' && !!j.taiKhoan); }

  function capNhatTienDo() {
    if (!S) return;
    const now = Date.now();
    // 1.4.14: chỉ dòng có thanh tiến độ (việc đang chạy), không duyệt cả 600 dòng mỗi giây.
    for (const bar0 of $$('#dsHang .dong-viec .thanh-tien')) {
      const el = bar0.closest('.dong-viec');
      const j = viecTheoId(+el.dataset.id);
      if (!j || j.trangThai !== 'chay') continue;
      const p = HD.tienDoUoc(j, now, S.duKien[j.loai] || 40);
      const bar = $('.thanh-tien div', el), pt = $('.phan-tram', el);
      if (bar) bar.style.width = p + '%';
      if (pt) pt.textContent = p + '%';
    }
  }

  const nutDrive = (j) => `<button class="nut-vien" data-ct="lenDrive" title="${esc(j.drive && j.drive[0] ? `Đã có trên Drive: ${j.drive[0]}` : j.driveLoi || 'Chép file lên thư mục Google Drive (Cài đặt → Google Drive)')}">${ic('cloud-upload')}${j.drive && j.drive.length ? 'Đưa lại lên Drive' : 'Lên Drive'}</button>`;

  /**
   * 1.5.2: mục "Tab của việc này" ở cột chi tiết — hiện tab (cửa sổ) đang chạy việc, và các chat Muse việc đã chạy (chat cũ:
   * quá giờ chờ rồi chuyển tài khoản…) để mở ra xem và tải video từ đúng chat đó, không gửi lại prompt.
   */
  function veTabViec(j) {
    const chay = j.trangThai === 'chay' && !j.dangKiem;
    const muse = nenTk(j) === 'muse';
    const ds = muse ? [...(j.chatCu || [])] : [];
    if (muse && j.thread && j.taiKhoan && !/\/thread\/new\b/.test(j.thread) && !ds.some((c) => c.thread === j.thread)) ds.push({ tk: j.taiKhoan, thread: j.thread, luc: j.guiLuc || j.batDauLuc || 0 });
    if (!chay && !ds.length) return '';
    const dong = ds.slice().reverse().map((c) => {
      const dang = chay && c.thread === j.thread;
      return `<div class="ct-chat">
        <div class="ct-chat-ten">${ic('monitor')}<span>${esc(tenTk(c.tk))}${c.luc ? ` · ${esc(gio(c.luc))}` : ''}${dang ? ' · <b>đang chạy</b>' : c.thread === j.thread ? ' · chat hiện tại' : ' · chat cũ'}</span></div>
        <div class="ct-chat-nut">
          <button class="nut-vien nho" data-chat="mo" data-thread="${esc(c.thread)}" title="Mở chat này trong cửa sổ riêng để xem Muse đã tạo được chưa">${ic('external-link')}Mở tab</button>
          <button class="nut-vien nho" data-chat="tai" data-thread="${esc(c.thread)}" title="Lấy video / ảnh đã có trong chat này về (không gửi lại prompt); việc thành Xong">${ic('download')}Tải về</button>
        </div></div>`;
    }).join('');
    return `<div class="ct-dau"><span>Tab của việc này</span></div>
      ${chay ? `<div class="ct-nut" style="grid-template-columns:1fr"><button class="nut-vien" data-ct="xemTab" title="Hiện cửa sổ đang chạy việc này (đóng cửa sổ chỉ ẩn đi, việc vẫn chạy)">${ic('monitor')}Hiện tab đang chạy</button></div>` : ''}
      ${dong}`;
  }

  function veChiTiet() {
    const j = viecTheoId(U.chiTiet);
    const hop = $('#chiTiet');
    if (!j) {
      datHtml(hop, `<div class="xem-truoc trong"><div class="trong">${ic('sparkles')}<div>Chọn một dòng trong hàng đợi để xem kết quả.</div></div></div>`);
      return;
    }
    const f = j.files && j.files[0];
    const xem = f
      ? (j.loai === 'video' ? `<video src="${esc(fileUrl(f))}" controls loop></video>`
        : j.loai === 'nhac' ? `<div class="nhac">${ic('music')}<audio src="${esc(fileUrl(f))}" controls preload="metadata"></audio></div>` : `<img src="${esc(fileUrl(f))}">`)
      : `<div class="trong">${ic(ICON_LOAI[j.loai] || 'image')}<div>${j.trangThai === 'chay' ? `${TEN_NEN[nenTk(j)]} đang tạo…` : j.trangThai === 'loi' ? 'Chưa có kết quả' : j.trangThai === 'dung' ? 'Đã dừng — bấm Chạy ngay để chạy tiếp' : 'Đang chờ đến lượt'}</div></div>`;
    const [cls, nhan] = nhanTrangThai(j);
    datHtml(hop, `
      <div class="xem-truoc">${xem}</div>
      <div class="ct-prompt">${j.so}. ${esc(j.prompt)}</div>
      <div class="ct-meta">#${so3(j.so)} · ${TEN_NEN[nenTk(j)]}${j.taiKhoan ? ` (${esc(tenTk(j.taiKhoan))})` : ''} · ${esc(gio(j.xongLuc || j.taoLuc))}${f && j.files.length > 1 ? ` · ${j.files.length} file` : ''}${j.tam ? ' · không tải về (chỉ trong app)' : ''}</div>
      <span class="pill ${cls}">${nhan}</span>
      ${j.loi && j.trangThai !== 'xong' ? `<div class="ct-loi">${esc(j.loi)}</div>` : ''}
      <div class="ct-nut">
        <button class="nut-vien" data-ct="xem" ${f ? '' : 'disabled'}>${ic('maximize-2')}${j.loai === 'anh' ? 'Xem' : 'Phát'}</button>
        <button class="nut-vien" data-ct="thuMuc" ${f ? '' : 'disabled'}>${ic('folder')}Thư mục</button>
        <button class="nut-vien do" data-ct="xoa">${ic('x')}Xoá</button>
      </div>
      ${j.trangThai === 'chay' || j.trangThai === 'cho' || j.trangThai === 'dung' || j.trangThai === 'loi' ? `<div class="ct-nut" style="grid-template-columns:1fr 1fr">
        <button class="nut-vien" data-ct="chayViec" ${['cho', 'dung', 'loi'].includes(j.trangThai) ? '' : 'disabled'}>${ic('play')}Chạy ngay</button>
        <button class="nut-vien" data-ct="dungViec" ${j.trangThai === 'chay' || j.trangThai === 'cho' ? '' : 'disabled'}>${ic('square')}Dừng</button>
      </div>` : ''}
      ${coTheDoiTk(j) ? `<div class="ct-nut" style="grid-template-columns:1fr"><button class="nut-vien" data-ct="doiTaiKhoan" title="Bỏ tài khoản đang chạy (vd treo ở 99%), gửi lại prompt ở tài khoản tiếp theo">${ic('users')}Đổi sang tài khoản kế tiếp</button></div>` : ''}
      <div class="ct-dau"><span>Prompt</span><button class="nut-icon" data-ct="chep" title="Sao chép prompt">${ic('copy')}</button></div>
      <div class="ct-text">${esc(j.prompt)}</div>
      ${j.thamChieu && j.thamChieu.length ? `<div class="ct-dau"><span>Ảnh đính kèm</span></div><div class="ds-tham-chieu">${j.thamChieu.map((p) => `<div class="anh-nho"><img src="${esc(fileUrl(p))}"></div>`).join('')}</div>` : ''}
      <div class="ct-nut">
        <button class="nut-vien" data-ct="tai" ${f ? '' : 'disabled'}>${ic('download')}Tải xuống</button>
        <button class="nut-vien" data-ct="taoLai" ${j.trangThai === 'chay' ? 'disabled' : ''}>${ic('rotate-ccw')}Tạo lại</button>
        <button class="nut-gradient" data-ct="sua" ${j.trangThai === 'chay' ? 'disabled' : ''}>${ic('wand-sparkles')}${j.loai === 'anh' ? 'Chỉnh sửa' : 'Sửa'}</button>
      </div>
      ${f && j.loai === 'anh' ? `<div class="ct-nut" style="grid-template-columns:1fr"><button class="nut-vien" data-ct="video">${ic('film')}Tạo video từ ảnh này</button></div>` : ''}
      ${j.loai !== 'nhac' ? `<div class="ct-nut" style="grid-template-columns:${f && j.trangThai === 'xong' ? '1fr 1fr' : '1fr'}"><button class="nut-vien" data-ct="doiNen">${ic('arrow-left-right')}Đổi sang ${nenTk(j) === 'flow' ? 'Muse' : 'Flow'} &amp; chạy ngay</button>${
        f && j.trangThai === 'xong' ? nutDrive(j) : ''}</div>` : ''}
      ${j.loai === 'nhac' && f && j.trangThai === 'xong' ? `<div class="ct-nut" style="grid-template-columns:1fr">${nutDrive(j)}</div>` : ''}
      ${veTabViec(j)}`);
  }

  // ── Hành động trên việc ──────────────────────────────────────────────────
  async function hanhDong(lenh, j) {
    const f = j.files && j.files[0];
    if (lenh === 'xem' && f) moXemLon(f, j.loai);
    else if (lenh === 'thuMuc' && f) api.call('hienTrongThuMuc', { file: f });
    else if (lenh === 'tai' && f) { const r = await api.call('luuBanSao', { file: f }); if (r && r.ok) toast('Đã lưu bản sao'); }
    else if (lenh === 'chep') { await navigator.clipboard.writeText(j.prompt); toast('Đã sao chép prompt'); }
    else if (lenh === 'taoLai') {
      if (j.trangThai === 'xong' && !(await xacNhan('Tạo lại?', `Việc #${so3(j.so)} sẽ chạy lại từ đầu (gửi prompt mới), kết quả mới ghi đè file cũ.`, 'Tạo lại'))) return;
      await api.call('taoLai', { ids: [j.id], chay: true });
      toast(`Đã tạo lại #${so3(j.so)} và chạy ngay`);
    } else if (lenh === 'dungViec' || lenh === 'chayViec' || lenh === 'doiTaiKhoan') {
      dieuKhienViec(lenh, [j.id]);
    } else if (lenh === 'kiemViecDo') {
      kiemViecDo([j.id]);
    } else if (lenh === 'doiNen') {
      doiNen([j.id], nenTk(j) === 'flow' ? 'muse' : 'flow');
    } else if (lenh === 'xemTab') {
      const r = await api.call('xemTabViec', { id: j.id });
      if (r && !r.ok) toast(r.loi, true);
    } else if (lenh === 'lenDrive') {
      lenDrive([j.id]);
    } else if (lenh === 'xoa') {
      if (!(await xacNhan('Xoá việc?', `Xoá #${so3(j.so)} khỏi hàng đợi. File đã tải về vẫn giữ trong thư mục.`, 'Xoá', true))) return;
      await api.call('xoaViec', { ids: [j.id] });
      if (U.chiTiet === j.id) U.chiTiet = null;
    } else if (lenh === 'sua') {
      if (j.trangThai === 'xong' && j.loai === 'anh' && f) {
        const v = await hoi({ tieuDe: `Chỉnh sửa ảnh #${so3(j.so)}`, ok: 'Tạo & chạy',
          html: `<p>Muse sẽ nhận ảnh này làm tham chiếu và sửa theo yêu cầu (tạo thành việc mới).</p>
                 <label>Yêu cầu chỉnh sửa<textarea name="yc" rows="4" placeholder="vd: đổi nền thành bãi biển, giữ nguyên nhân vật"></textarea></label>` });
        if (!v || !v.yc.trim()) return;
        const r = await api.call('them', { duAn: j.duAn, nen: j.nen, loai: 'anh', prompts: [v.yc.trim()], tyLe: j.tyLe, thamChieu: [f], chay: true });
        if (r && r.ok) toast('Đã thêm việc chỉnh sửa'); else toast((r && r.loi) || 'Không thêm được', true);
      } else {
        const v = await hoi({ tieuDe: `Sửa prompt #${so3(j.so)}`, ok: 'Lưu',
          html: `<label>Prompt<textarea name="p" rows="6">${esc(j.prompt)}</textarea></label>` + (j.loai === 'nhac' ? ''
            : `<label>Tỷ lệ<select name="t">${HD.TY_LE.map((t) => `<option ${t === j.tyLe ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`) });
        if (!v) return;
        await api.call('suaViec', { id: j.id, thay: { prompt: v.p, tyLe: v.t || j.tyLe } });
        if (j.trangThai !== 'cho' && await xacNhan('Chạy lại?', 'Đưa việc này về hàng chờ để tạo lại với prompt mới?', 'Tạo lại')) {
          await api.call('taoLai', { ids: [j.id] });
        }
      }
    } else if (lenh === 'video' && f) {
      U.tc.video = { ds: [f], thuMuc: null };
      U.tyLe.video = j.tyLe;
      diToi('video');
      $('#oPrompt').focus();
      toast(`Đã gắn ảnh #${so3(j.so)} làm khung đầu — nhập mô tả chuyển động rồi bấm Tạo & chạy`);
    }
  }

  /** Dừng / chạy riêng các việc (nút ở dòng việc, thanh chọn, chi tiết, menu ⋯). */
  async function dieuKhienViec(lenh, ids) {
    if (!ids.length) return;
    if (lenh === 'doiTaiKhoan') { doiTaiKhoan(ids); return; }
    const n = await api.call(lenh, { ids });
    if (lenh === 'dungViec') toast(n ? `Đã dừng ${n} việc — việc khác vẫn chạy` : 'Không có việc nào đang chạy / chờ để dừng', !n);
    else toast(n ? `Đang chạy ngay ${n} việc` : 'Không có việc nào chạy được (việc đã xong thì dùng Tạo lại)', !n);
  }

  /** 1.4.12: việc Muse đã gửi prompt (có chat) mà chưa lấy kết quả — kiểm được bằng cách mở lại chat cũ (như điều phối _laViecDo). */
  function laViecDo(j) {
    return (j.nen || 'muse') === 'muse' && !!j.thread && !!j.taiKhoan && !/\/thread\/new\b/.test(j.thread) &&
      ['cho', 'dung', 'loi'].includes(j.trangThai) && !j.dangKiem;
  }

  /** 1.4.12: nút "Kiểm tra việc dở" — mở lại chat cũ ở Muse, xong rồi thì tải về (không tạo lại). ids rỗng = mọi việc dở. */
  async function kiemViecDo(ids) {
    if (!ids || !ids.length) { toast('Không có việc Muse nào đang dở để kiểm', true); return; }
    const r = await api.call('kiemViecDo', { ids });
    toast(r && r.so ? `Đang kiểm ${r.so} việc dở — mở lại chat cũ ở Muse, xong rồi thì tải về (xem nhật ký)` : 'Không có việc Muse nào đang dở để kiểm', !(r && r.so));
  }

  /** 1.4.9: nút "Đổi tài khoản" — việc đang chạy / treo bỏ tài khoản hiện tại, chạy ngay ở tài khoản kế tiếp cùng nền tảng. */
  async function doiTaiKhoan(ids) {
    const ds = ids.map(viecTheoId).filter((j) => j && coTheDoiTk(j));
    if (!ds.length) { toast('Chỉ đổi được tài khoản của việc đang chạy (hoặc đang chờ lấy tiếp chat dở)', true); return; }
    const r = await api.call('doiTaiKhoan', { ids: ds.map((j) => j.id) });
    const doi = (r && r.doi) || [];
    if (doi.length === 1) toast(`#${so3(doi[0].so)}: ${doi[0].tu} → ${doi[0].den}`);
    else if (doi.length) toast(`Đã đổi tài khoản ${doi.length} việc`);
    if (r && r.loi) setTimeout(() => toast(r.loi, true), doi.length ? 2500 : 0);
    else if (!doi.length) toast('Không đổi được tài khoản nào', true);
  }

  /** 1.4.0: đổi ngay các việc sang Muse / Flow rồi chạy luôn (việc đang chạy dừng ở bên cũ, việc đã xong tạo lại). */
  async function doiNen(ids, nen) {
    const ds = ids.map(viecTheoId).filter((j) => j && j.loai !== 'nhac');
    const doi = ds.filter((j) => nenTk(j) !== nen);
    if (!doi.length) { toast(ds.length ? `Các việc đã chọn đều đang chạy ở ${TEN_NEN[nen]}` : 'Việc nhạc chỉ chạy ở Flow Music', true); return; }
    const xong = doi.filter((j) => j.trangThai === 'xong').length, chay = doi.filter((j) => j.trangThai === 'chay').length;
    const tyLeKhac = nen === 'flow' && doi.some((j) => !TY_LE_FLOW.includes(j.tyLe));
    if ((xong || chay || tyLeKhac || doi.length > 1) && !(await xacNhan(`Đổi ${doi.length} việc sang ${TEN_NEN[nen]}?`,
      `Các việc này chạy ngay ở <b>${TEN_NEN[nen]}</b> (gửi prompt mới từ đầu, ảnh tham chiếu giữ nguyên).` +
      (chay ? `<br>• ${chay} việc đang chạy sẽ dừng ở bên cũ.` : '') +
      (xong ? `<br>• ${xong} việc đã xong sẽ được tạo lại ở ${TEN_NEN[nen]} — file mới ghi đè file cũ của chính việc đó.` : '') +
      (tyLeKhac ? '<br>• Flow chỉ có 16:9 và 9:16 — tỷ lệ khác dùng tỷ lệ gần nhất.' : '') +
      (ds.length > doi.length ? `<br>• ${ds.length - doi.length} việc đã ở ${TEN_NEN[nen]} giữ nguyên.` : ''), `Đổi sang ${TEN_NEN[nen]}`))) return;
    const r = await api.call('doiNenViec', { ids: doi.map((j) => j.id), nen });
    if (r && r.khongTk && r.khongTk.length && !r.doi) { toast(`Dự án chưa có tài khoản ${TEN_NEN[nen]} dùng được — bấm nút tài khoản cạnh tên dự án`, true); return; }
    toast(r && r.doi ? `Đã đổi ${r.doi} việc sang ${TEN_NEN[nen]} và chạy ngay${r.khongTk && r.khongTk.length ? ` · dự án ${r.khongTk.join(', ')} chưa có tài khoản ${TEN_NEN[nen]}` : ''}` : 'Không đổi được việc nào', !(r && r.doi));
  }
  async function lenhChat(b, j) {
    const thread = b.dataset.thread;
    if (b.dataset.chat === 'mo') {
      const r = await api.call('xemTabViec', { id: j.id, thread });
      if (r && !r.ok) toast(r.loi, true);
      return;
    }
    b.disabled = true;
    toast(`#${j.so}: đang mở chat để lấy video về…`);
    try {
      const r = await api.call('taiTuChat', { id: j.id, thread });
      toast(r && r.ok ? `#${j.so}: đã tải về từ chat — việc xong` : (r && r.loi) || 'Không tải được', !(r && r.ok));
    } finally { b.disabled = false; }
  }

  async function lenDrive(ids) {
    const r = await api.call('lenDriveViec', { ids });
    if (!r || !r.ok) { toast((r && r.loi) || 'Không đưa lên Drive được', true); return; }
    toast(r.so ? `Đang đưa ${r.so} việc lên Google Drive… (xem Nhật ký)${r.boQua ? ` · bỏ qua ${r.boQua} việc chưa xong / không có file` : ''}` : 'Không có việc ảnh / video nào đã xong để đưa lên Drive', !r.so);
  }
  /** 1.4.0: đổi prompt của mọi việc đã chọn (Chọn hết → Đổi prompt). */
  async function doiPromptNhieu(ids) {
    const ds = ids.map(viecTheoId).filter(Boolean);
    if (!ds.length) return;
    const coChuoi = ds.some((j) => j.loai === 'anh' && j.chuoi && !j.daNoiVideo);
    const giong = ds.every((j) => j.prompt === ds[0].prompt) ? ds[0].prompt : '';
    const dangChay = ds.filter((j) => j.trangThai === 'chay').length;
    const v = await hoi({ tieuDe: `Đổi prompt ${ds.length} việc đã chọn`, ok: 'Đổi prompt', html:
      (coChuoi ? `<label>Đổi prompt nào<select name="dich"><option value="viec">Prompt của việc (ảnh)</option><option value="chuoi">Prompt video sẽ tự tạo từ ảnh (ảnh chưa tạo video)</option></select></label>` : '') +
      `<label>Cách đổi<select name="cach" data-doi-cach><option value="thay">Thay cả prompt bằng prompt mới</option><option value="tim">Tìm và thay một đoạn chữ</option></select></label>
      <div data-cach="thay"><label>Prompt mới (mọi việc đã chọn dùng chung)<textarea name="moi" rows="5" spellcheck="false">${esc(giong)}</textarea></label></div>
      <div data-cach="tim" hidden><label>Tìm đoạn chữ<input name="tim" spellcheck="false"></label><label>Thay bằng<input name="thay" spellcheck="false" placeholder="trống = xoá đoạn chữ đó"></label><small>Phân biệt chữ hoa / thường.</small></div>
      <label class="hang-tk"><input type="checkbox" name="taoLai">Việc đã xong / lỗi / đã dừng: tạo lại và chạy ngay với prompt mới</label>
      <small>${dangChay ? `${dangChay} việc đang chạy giữ prompt cũ (bấm Dừng trước nếu muốn đổi). ` : ''}Việc đang chờ dùng prompt mới khi tới lượt.</small>` });
    if (!v) return;
    const r = await api.call('doiPrompt', { ids: ds.map((j) => j.id), cach: v.cach, dich: v.dich || 'viec', moi: v.moi, tim: v.tim, thay: v.thay, taoLai: v.taoLai });
    if (!r || !r.ok) { toast((r && r.loi) || 'Không đổi được prompt', true); return; }
    toast(r.doi ? `Đã đổi prompt ${r.doi} việc${r.taoLai ? `, tạo lại ${r.taoLai} việc` : ''}${r.dangChay ? ` · ${r.dangChay} việc đang chạy giữ nguyên` : ''}` : 'Không việc nào đổi (prompt giống cũ, hoặc không tìm thấy đoạn chữ)', !r.doi);
  }

  function moMenuDong(nut, j) {
    dongMenu();
    const f = j.files && j.files[0];
    const m = document.createElement('div');
    m.className = 'menu menu-dong';
    m.innerHTML = [
      f ? `<button data-l="xem">${ic('eye')}Xem</button><button data-l="thuMuc">${ic('folder-open')}Mở thư mục</button>` : '',
      j.trangThai === 'chay' || j.trangThai === 'cho' ? `<button data-l="dungViec">${ic('square')}Dừng việc này</button>` : '',
      coTheDoiTk(j) ? `<button data-l="doiTaiKhoan">${ic('users')}Đổi sang tài khoản kế tiếp</button>` : '',
      laViecDo(j) ? `<button data-l="kiemViecDo">${ic('refresh-cw')}Kiểm tra chat cũ (tải về nếu đã xong)</button>` : '',
      ['cho', 'dung', 'loi'].includes(j.trangThai) ? `<button data-l="chayViec">${ic('play')}Chạy ngay việc này</button>` : '',
      j.trangThai !== 'chay' ? `<button data-l="taoLai">${ic('rotate-ccw')}Tạo lại</button><button data-l="sua">${ic('pencil')}${f && j.loai === 'anh' ? 'Chỉnh sửa ảnh' : 'Sửa prompt'}</button>` : '',
      f && j.loai === 'anh' ? `<button data-l="video">${ic('film')}Tạo video từ ảnh này</button>` : '',
      // 1.4.0: đổi ngay sang bên kia rồi chạy luôn; đưa kết quả lên Google Drive.
      j.loai !== 'nhac' ? `<button data-l="doiNen">${ic('arrow-left-right')}Đổi sang ${nenTk(j) === 'flow' ? 'Muse' : 'Flow'} &amp; chạy ngay</button>` : '',
      f && j.trangThai === 'xong' ? `<button data-l="lenDrive">${ic('cloud-upload')}Đưa lên Google Drive</button>` : '',
      `<button data-l="chep">${ic('copy')}Sao chép prompt</button><div class="tach"></div><button data-l="xoa" class="do">${ic('trash-2')}Xoá</button>`
    ].join('');
    document.body.appendChild(m);
    const r = nut.getBoundingClientRect();
    const h = m.offsetHeight, w = m.offsetWidth;
    m.style.left = Math.max(8, r.right - w) + 'px';
    m.style.top = (r.bottom + h + 8 > innerHeight ? r.top - h - 4 : r.bottom + 4) + 'px';
    m.addEventListener('click', (e) => {
      const b = e.target.closest('[data-l]');
      if (!b) return;
      dongMenu();
      hanhDong(b.dataset.l, j);
    });
  }
  function dongMenu() {
    for (const m of $$('.menu-dong')) m.remove();
    for (const m of ['#menuDuAn', '#menuDuAnThem', '#menuTao', '#menuMau']) $(m).hidden = true;
  }

  function moXemLon(f, loai) {
    $('#xemLonNoiDung').innerHTML = loai === 'video' ? `<video src="${esc(fileUrl(f))}" controls autoplay loop></video>`
      : loai === 'nhac' ? `<audio src="${esc(fileUrl(f))}" controls autoplay></audio>` : `<img src="${esc(fileUrl(f))}">`;
    $('#xemLon').hidden = false;
  }

  // ── Tạo việc ─────────────────────────────────────────────────────────────
  /**
   * Mọi tuỳ chọn của cột Tạo (trừ danh sách prompt và dự án) — dùng chung cho "Tạo & chạy"
   * và "Nhập nhiều file .txt". hoiLech: hỏi khi số ảnh trong thư mục lệch số prompt.
   * Trả null nếu người dùng huỷ hoặc thiếu thông tin.
   */
  async function thamSoTao(prompts, hoiLech) {
    const loai = loaiTrang();
    let chuoi = null;
    if (loai === 'anh' && U.chuoi.bat) {
      // 1.4.6: đã nhập file prompt riêng thì được để trống ô dùng chung (ảnh thiếu dòng riêng → prompt mặc định).
      const rieng = U.rieng.chuoi ? U.rieng.chuoi.ds : null;
      if (!U.chuoi.prompt.trim() && !rieng) { toast('Đang bật "Ảnh xong → tự tạo video" nhưng chưa nhập prompt video (gõ prompt dùng chung hoặc nhập file .txt prompt riêng)', true); $('#promptVideoChung').focus(); return null; }
      if (rieng && hoiLech && rieng.length !== prompts.length) {
        const n = rieng.length, m = prompts.length, chung = U.chuoi.prompt.trim() ? 'prompt video dùng chung' : 'prompt video mặc định (ô dùng chung đang trống)';
        if (!(await xacNhan('Số prompt video riêng lệch số prompt ảnh',
          `File <b>${esc(U.rieng.chuoi.ten)}</b> có <b>${n}</b> prompt video nhưng có <b>${m}</b> prompt ảnh. Ảnh của prompt số N dùng dòng N của file; ` +
          (m > n ? `ảnh của prompt ${n + 1 === m ? n + 1 : `${n + 1}–${m}`} không có dòng riêng nên dùng ${chung}.` : `${n - m} dòng thừa cuối file bị bỏ qua.`), 'Vẫn tạo'))) return null;
      }
      chuoi = { prompt: U.chuoi.prompt, ...(rieng ? { prompts: rieng } : {}), tyLe: U.chuoi.tyLe, nen: U.chuoi.nen || nenTrang() };
    }
    let theoDong = null, chonSo = $('#chonSo').value, soTheoAnh = false;
    // 1.4.10: tên ảnh có số ("016.jpg") → ảnh số N ↔ việc số N ↔ prompt số N (dòng N của file riêng); số không có ảnh bỏ trống.
    const g = ghepThuMucTrang();
    if (g && g.theoTen) {
      const rieng = U.rieng.thuMuc ? U.rieng.thuMuc.ds : null, o = HD.tachPrompt($('#oPrompt').value, $('#tachPrompt').value);
      const khongDong = rieng ? g.so.filter((n) => !String(rieng[n - 1] || '').trim())
        : !U.promptThuMuc.trim() && o.length > 1 ? g.so.filter((n) => n > o.length) : [];
      if (hoiLech && khongDong.length) {
        const chung = U.promptThuMuc.trim() ? 'prompt dùng chung' : 'prompt video mặc định (ô dùng chung đang trống)';
        if (!(await xacNhan('Có ảnh không có prompt riêng',
          `Ảnh số N (theo tên file) dùng prompt số N ${rieng ? `(dòng N của <b>${esc(U.rieng.thuMuc.ten)}</b>)` : 'của ô Prompt'}. ` +
          `Ảnh số <b>${esc(HD.gonSo([...khongDong].sort((a, b) => a - b)))}</b> không có prompt số đó nên dùng ${chung}.`, 'Vẫn tạo'))) return null;
      }
      theoDong = g.theoDong;
      soTheoAnh = true;
      // Ô "Chạy prompt số" (nếu có) chỉ lọc trong các số có ảnh.
      const coAnh = new Set(g.so);
      const loc = String(chonSo || '').trim() ? HD.chonTheoSo(g.prompts, chonSo).map((x) => x.stt).filter((n) => coAnh.has(n)) : [...g.so];
      chonSo = loc.sort((a, b) => a - b).join(', ') || '0';
    }
    // 1.4.6: video từ thư mục ảnh + file prompt riêng — số ảnh lệch số dòng thì hỏi một lần (promptCotTao đã ghép ảnh i ↔ dòng i).
    const rTm = !soTheoAnh && loai === 'video' && TC().thuMuc && U.rieng.thuMuc;
    if (rTm && hoiLech && rTm.ds.length !== TC().thuMuc.anh.length) {
      const n = TC().thuMuc.anh.length, m = rTm.ds.length, chung = U.promptThuMuc.trim() ? 'prompt dùng chung' : 'prompt video mặc định (ô dùng chung đang trống)';
      if (!(await xacNhan('Số ảnh và số prompt riêng lệch nhau',
        `Thư mục có <b>${n}</b> ảnh nhưng file <b>${esc(rTm.ten)}</b> có <b>${m}</b> prompt. Ảnh thứ i (xếp theo tên) dùng dòng i của file; ` +
        (n > m ? `ảnh ${m + 1 === n ? m + 1 : `${m + 1}–${n}`} không có dòng riêng nên dùng ${chung}.` : `${m - n} dòng thừa cuối file bị bỏ qua.`), 'Vẫn tạo'))) return null;
    }
    if (TC().thuMuc && !soTheoAnh) {
      const n = TC().thuMuc.anh.length;
      if (hoiLech && n !== prompts.length && !(await xacNhan('Số ảnh và số prompt lệch nhau',
        `Thư mục có <b>${n}</b> ảnh nhưng có <b>${prompts.length}</b> prompt. Ảnh được gán lần lượt theo thứ tự; ${n < prompts.length ? 'prompt thừa sẽ không có ảnh' : 'ảnh thừa bị bỏ qua'}.`, 'Vẫn tạo'))) return null;
      theoDong = prompts.map((_, i) => (TC().thuMuc.anh[i] ? [TC().thuMuc.anh[i]] : []));
    }
    const nen = nenTrang();
    if (!S.taiKhoan.some((a) => nenTk(a) === nen)) { toast(`Chưa có tài khoản ${TEN_NEN[nen]} — vào mục Tài khoản để thêm và đăng nhập`, true); return null; }
    // Nhạc Flow Music: chỉ prompt — không ảnh, nhân vật, tỷ lệ hay chuỗi video.
    if (loai === 'nhac') return { nen, loai, soBan: $('#soBan').value, hauTo: $('#hauTo').value, chonSo: $('#chonSo').value, boQuaDaCo: $('#boQuaDaCo').checked };
    return {
      nen, loai, tyLe: U.tyLe[loai], thamChieu: TC().ds, thamChieuTheoDong: theoDong,
      nhanVatIds: U.cheDo === 'nguoimau' ? [...U.nvChon] : [], tuNhanVat: $('#tuNhanVat').checked,
      soBan: $('#soBan').value, hauTo: $('#hauTo').value, chonSo, soTheoAnh,
      chuoiVideo: chuoi, boQuaDaCo: $('#boQuaDaCo').checked
    };
  }

  /**
   * 1.4.10: trang Tạo video + thư mục ảnh → ghép ảnh ↔ số ↔ prompt (HD.ghepThuMucAnh). Tên ảnh đều có số (lưu theo số prompt
   * ảnh: 001.jpg, 016.jpg…) → theo SỐ trong tên; không → g.theoTen = false, giữ cách ghép theo vị trí như trước.
   * Prompt số N: dòng N của file riêng → dùng chung → mặc định; không file riêng mà ô Prompt có nhiều prompt → prompt N.
   */
  function ghepThuMucTrang() {
    if (loaiTrang() !== 'video' || !TC().thuMuc) return null;
    const chung = U.promptThuMuc.trim(), o = HD.tachPrompt($('#oPrompt').value, $('#tachPrompt').value);
    const rieng = U.rieng.thuMuc ? U.rieng.thuMuc.ds : null;
    const p0 = chung || (o.length === 1 ? o[0] : '') || HD.PROMPT_VIDEO_MAC_DINH;
    const promptCua = rieng ? (n) => String(rieng[n - 1] || '').trim() || chung || HD.PROMPT_VIDEO_MAC_DINH
      : !chung && o.length > 1 ? (n) => o[n - 1] || HD.PROMPT_VIDEO_MAC_DINH : () => p0;
    return HD.ghepThuMucAnh(TC().thuMuc.anh, promptCua);
  }

  /** Danh sách prompt của cột Tạo (video từ thư mục ảnh: mỗi ảnh một prompt chung). */
  function promptCotTao() {
    const loai = loaiTrang();
    const g = ghepThuMucTrang();
    if (g && g.theoTen) return g.prompts;   // 1.4.10: prompt số 1…(số ảnh lớn nhất); chỉ số có ảnh thành việc (thamSoTao → chonSo)
    let prompts = HD.tachPrompt($('#oPrompt').value, $('#tachPrompt').value);
    // Video từ thư mục ảnh: ô prompt dùng chung (hoặc ô Prompt có 0–1 prompt) → mỗi ảnh một video cùng prompt.
    const chung = U.promptThuMuc.trim();
    // 1.4.6: đã nhập file prompt riêng → ảnh thứ i (thư mục xếp theo tên) lấy dòng i; thiếu dòng → prompt dùng chung → mặc định.
    if (loai === 'video' && TC().thuMuc && U.rieng.thuMuc) {
      const ds = U.rieng.thuMuc.ds;
      return TC().thuMuc.anh.map((_, i) => (ds[i] || '').trim() || chung || HD.PROMPT_VIDEO_MAC_DINH);
    }
    if (loai === 'video' && TC().thuMuc && (chung || prompts.length <= 1)) {
      const p0 = chung || prompts[0] || HD.PROMPT_VIDEO_MAC_DINH;
      prompts = TC().thuMuc.anh.map(() => p0);
    }
    return prompts;
  }

  /** 1.4.2: xem trước số nào đã có file trong thư mục lưu, số nào còn thiếu. */
  /** 1.4.3: bấm "Quét thư mục…" → chọn thư mục đang có file đánh số làm dở → quét đúng thư mục đó (file mới cũng lưu vào
   *  đó, công tắc "Bỏ qua số đã có file" tự bật). Có prompt thì nói luôn số nào sẽ làm; chưa có thì tóm tắt thư mục. */
  async function quetThuMuc() {
    const loai = loaiTrang(), ten = TEN_LOAI[loai];
    const ch = await api.call('chonThuMucQuet', { duAn: U.duAn, loai });
    if (!ch) return;
    const prompts = promptCotTao();
    const ts = prompts.length ? await thamSoTao(prompts, false) : { loai };
    if (!ts) return;
    $('#ghiQuet').textContent = 'Đang quét…';
    const q = await api.call('quetDaCo', { ...ts, loai: ts.loai || loai, duAn: U.duAn, prompts });
    if (!q || !q.ok) { $('#ghiQuet').textContent = (q && q.loi) || 'Không quét được'; return; }
    const xem = (a) => { const g = HD.gonSo(a).split(', '); return g.slice(0, 15).join(', ') + (g.length > 15 ? '…' : ''); };
    const cao = q.soCo.length ? q.soCo[q.soCo.length - 1] : 0;
    const dong = [q.soCo.length
      ? `Thư mục có ${q.soCo.length} ${ten} đánh số (số ${q.soCo[0]}–${cao})` + (q.lo.length ? `, bị sót ${q.lo.length} số: ${xem(q.lo)}.` : ', không sót số nào.')
      : `Thư mục chưa có ${ten} nào đánh số.`];
    if (prompts.length) {
      const sot = q.thieu.filter((n) => n < cao), moi = q.thieu.filter((n) => n > cao), v = q.chiVideo.map((x) => x.stt);
      const lam = q.thieu.length + v.length;
      dong.push(lam
        ? `Bấm Tạo sẽ làm ${lam} số` + (sot.length ? ` — bị sót ${sot.length} (${xem(sot)})` : '') + (moi.length ? `${sot.length ? ', rồi' : ' —'} làm tiếp ${moi.length} prompt chưa làm (${xem(moi)})` : '') +
          (v.length ? ` + ${v.length} video từ ảnh có sẵn (${xem(v)})` : '') + `; bỏ qua ${q.coSan.length + q.dangCho.length} số đã có${q.dangCho.length ? ' / đang chờ' : ''}.`
        : `Mọi prompt đã có ${ten} trong thư mục${q.dangCho.length ? ' hoặc đang chờ' : ''} — không còn số nào cần làm.`);
    } else dong.push(`Dán đủ prompt (cả số đã làm) rồi bấm Tạo: app chỉ làm số còn thiếu, rồi làm tiếp prompt chưa làm.`);
    dong.push(q.tai ? `File mới lưu: ${q.viDu}` : `"Tải ${ten} về" đang tắt: file mới không lưu vào thư mục này (bật lại ở Cài đặt nâng cao nếu cần).`);
    if (ch.doiMau) dong.push(ch.doiMau);
    $('#ghiQuet').textContent = dong.join(' ');
    $('#ghiQuet').title = `Thư mục: ${q.thuMuc}\nSố có file: ${HD.gonSo(q.soCo) || '—'}\nBị sót: ${HD.gonSo(q.lo) || '—'}` +
      (prompts.length ? `\nSẽ làm: ${HD.gonSo(q.thieu) || '—'}\nĐang chờ: ${HD.gonSo(q.dangCho) || '—'}` : '');
  }

  async function taoViec(chay) {
    const loai = loaiTrang();
    const prompts = promptCotTao();
    if (!prompts.length) { toast('Chưa có prompt nào', true); $('#oPrompt').focus(); return; }
    const ts = await thamSoTao(prompts, true);
    if (!ts) return;
    // 1.4.9: chụp lại trước khi ô Prompt bị xoá — để đăng ký theo dõi thư mục sau khi thêm việc.
    const td = loai === 'video' && TC().thuMuc && U.theoDoiTm ? thamSoTheoDoi(ts, chay) : null;
    const r = await api.call('them', { ...ts, duAn: U.duAn, prompts, chay });
    if ((!r || !r.ok) && !td) { toast((r && r.loi) || 'Không thêm được', true); return; }
    if (td) {
      const k = await api.call('theoDoiThuMuc', td);
      if (!k || !k.ok) { toast((k && k.loi) || 'Không theo dõi được thư mục', true); return; }
      if (!r || !r.ok) { toast(`${(r && r.loi) || 'Không thêm được việc'} — vẫn theo dõi thư mục, ảnh mới vào sẽ tự tạo video`); return; }
    }
    $('#oPrompt').value = ''; U.nhap[loai] = ''; luuUi();
    U.loc = 'tat';
    toast(`Đã thêm ${r.so} việc ${TEN_NEN[ts.nen]}${r.boQua ? ` (bỏ qua ${r.boQua} số đã có)` : ''}${chay ? ' và bắt đầu chạy' : ' vào hàng đợi'}${ts.chuoiVideo ? ` — ảnh xong sẽ tự tạo video ở ${TEN_NEN[ts.chuoiVideo.nen]}` : ''}` +
      (td ? ' — đang theo dõi thư mục, ảnh mới thêm vào sẽ tự tạo video' : ''));
  }

  /** 1.4.9: tham số đăng ký theo dõi thư mục — prompt như cách promptCotTao ghép cho ảnh có sẵn: file riêng (ảnh i ↔ dòng i),
   *  hoặc ô Prompt có nhiều prompt (ảnh i ↔ prompt i), còn lại prompt dùng chung → mặc định. */
  function thamSoTheoDoi(ts, chay) {
    const tm = TC().thuMuc, chung = U.promptThuMuc.trim();
    const o = HD.tachPrompt($('#oPrompt').value, $('#tachPrompt').value);
    const prompts = U.rieng.thuMuc ? U.rieng.thuMuc.ds : (!chung && o.length > 1 ? o : null);
    return { duAn: U.duAn, thuMuc: tm.thuMuc, anhDaCo: tm.anh, prompt: chung || (o.length === 1 ? o[0] : ''), prompts, tuChay: !!chay,
      thamSo: { nen: ts.nen, tyLe: ts.tyLe, soBan: ts.soBan, hauTo: ts.hauTo, nhanVatIds: ts.nhanVatIds, tuNhanVat: ts.tuNhanVat } };
  }

  /** Đặt lại hàng đợi đang xem (dự án + ảnh/video) về Chờ như lúc mới thêm — dùng chung "Tạo lại". */
  async function datLaiHangDoi() {
    const loai = loaiTrang();
    const ds = S.viec.filter((j) => j.duAn === U.duAn && j.loai === loai);
    const ids = ds.filter((j) => j.trangThai !== 'chay').map((j) => j.id);
    const chay = ds.length - ids.length;
    if (!ids.length) { toast(chay ? 'Các việc đang chạy — bấm Dừng trước rồi đặt lại' : 'Hàng đợi trống', true); return; }
    const d = S.duAn.find((x) => x.id === U.duAn);
    if (!(await xacNhan('Đặt lại hàng đợi?',
      `Đưa <b>${ids.length}</b> việc ${TEN_LOAI[loai]} của dự án <b>${esc(d ? d.ten : '')}</b> về <b>Chờ</b> như lúc mới thêm. ` +
      'Bấm chạy là tạo lại từ đầu (gửi prompt mới); kết quả mới ghi đè file cũ cùng tên.' +
      (chay ? `<br><br>Bỏ qua ${chay} việc đang chạy.` : ''), 'Đặt lại'))) return;
    const n = await api.call('taoLai', { ids });
    U.loc = 'tat';
    toast(`Đã đặt lại ${n} việc về Chờ`);
  }

  /** Nhiều file .txt → mỗi file một dự án (tên theo tên file), cùng tuỳ chọn cột Tạo, rồi chạy. */
  async function nhapNhieuFile() {
    const ds = ((await api.call('nhapNhieuFile')) || [])
      .map((f) => ({ ...f, prompts: HD.tachPrompt(f.noiDung, $('#tachPrompt').value) }));
    if (!ds.length) return;
    const rong = ds.filter((f) => !f.prompts.length);
    const dung = ds.filter((f) => f.prompts.length);
    if (!dung.length) { toast('Các file chọn đều không có prompt nào', true); return; }
    const k = (f) => HD.chonTheoSo(f.prompts, $('#chonSo').value).length;
    const tong = dung.reduce((n, f) => n + k(f), 0);
    const ok = await xacNhan(`Tạo ${dung.length} dự án mới?`,
      `Mỗi file thành một dự án (tên theo tên file) với tuỳ chọn đang chọn ở cột ${TEN_TRANG[loaiTrang()]}, tổng <b>${tong}</b> ${TEN_LOAI[loaiTrang()]}:<br>` +
      dung.map((f) => `• <b>${esc(f.ten)}</b> — ${k(f)} prompt`).join('<br>') +
      (rong.length ? `<br><br>Bỏ qua (không có prompt): ${rong.map((f) => esc(f.ten)).join(', ')}` : ''), 'Tạo & chạy');
    if (!ok) return;
    const chung = await thamSoTao([], false);
    if (!chung) return;
    let dau = null, soViec = 0;
    const moi = [];
    const dh = duAnHienTai();   // dự án mới chạy trên đúng tài khoản đã chọn cho dự án đang mở (chưa chọn thì thôi)
    const tkMoi = dh && dh.taiKhoan && dh.taiKhoan.length ? dh.taiKhoan : undefined;
    for (const f of dung) {
      const d = await api.call('taoDuAn', { ten: f.ten, taiKhoan: tkMoi, chaySong: dh && dh.chaySong, tuDuAn: (dh && dh.id) || '', boLoai: dh && dh.boLoai });
      if (!d || !d.id) continue;
      dau = dau || d.id;
      moi.push(d.id);
      const theoDong = TC().thuMuc ? f.prompts.map((_, i) => (TC().thuMuc.anh[i] ? [TC().thuMuc.anh[i]] : [])) : null;
      const r = await api.call('them', { ...chung, thamChieuTheoDong: theoDong, duAn: d.id, prompts: f.prompts, chay: false });
      if (r && r.ok) soViec += r.so;
      else toast(`"${f.ten}": ${(r && r.loi) || 'không thêm được'}`, true);
    }
    if (!soViec) return;
    if (dau) { U.duAn = dau; U.chiTiet = null; U.chon.clear(); U.loc = 'tat'; luuUi(); }
    for (const id of moi) await api.call('chay', { duAn: id });   // chỉ chạy các dự án vừa tạo, dự án khác giữ nguyên
    toast(`Đã tạo ${dung.length} dự án, ${soViec} việc và bắt đầu chạy`);
  }

  function themThamChieu(ds) {
    const anh = ds.filter((p) => /\.(png|jpe?g|webp)$/i.test(p));
    if (!anh.length) { toast('Chỉ nhận ảnh png, jpg, webp', true); return; }
    for (const p of anh) if (!TC().ds.includes(p)) TC().ds.push(p);
    veTao();
  }

  // ── Nhân vật ─────────────────────────────────────────────────────────────
  function veNhanVat() {
    const hop = $('#dsNhanVat');
    if (!S.nhanVat.length) {
      hop.innerHTML = `<div class="trong" style="grid-column:1/-1">${ic('user-plus')}<div>Chưa có nhân vật. Bấm <b>Thêm nhân vật</b>, đặt tên (vd: Lan) và chọn 1–4 ảnh rõ mặt.</div></div>`;
      return;
    }
    datHtml(hop, S.nhanVat.map((n) => `<div class="the-nv">
      <div class="anhs">${n.anh.slice(0, 4).map((p) => `<img src="${esc(fileUrl(p))}">`).join('') || ''}</div>
      <h4>${esc(n.ten)}</h4><p>${esc(n.moTa || '')}</p>
      <div class="hang-nut"><button class="nut-vien nho" data-sua-nv="${esc(n.id)}">${ic('pencil')}Sửa</button><button class="nut-vien nho do" data-xoa-nv="${esc(n.id)}">${ic('trash-2')}Xoá</button></div>
    </div>`).join(''));
  }

  async function suaNhanVat(id) {
    const cu = S.nhanVat.find((n) => n.id === id) || { ten: '', moTa: '', anh: [] };
    let anh = [...cu.anh];
    const veAnh = () => {
      const h = $('#nvAnh');
      if (h) { h.innerHTML = anh.map((p, i) => `<div class="anh-nho"><img src="${esc(fileUrl(p))}"><button type="button" data-bo-anh="${i}">${ic('x')}</button></div>`).join(''); }
    };
    const p = hoi({ tieuDe: id ? 'Sửa nhân vật' : 'Thêm nhân vật', ok: 'Lưu', html: `
      <label>Tên (gõ đúng tên này trong prompt)<input name="ten" value="${esc(cu.ten)}" placeholder="vd: Lan"></label>
      <label>Mô tả ngắn (tuỳ chọn)<input name="moTa" value="${esc(cu.moTa)}" placeholder="vd: cô gái 20 tuổi, tóc ngắn"></label>
      <label>Ảnh (1–4 ảnh rõ mặt)</label><div class="ds-tham-chieu" id="nvAnh" style="margin-bottom:8px"></div>
      <button type="button" class="nut-vien nho" id="nvChonAnh">${ic('image-plus')}Chọn ảnh</button>` });
    veAnh();
    $('#nvChonAnh').onclick = async () => { const ds = await api.call('chonAnh'); anh = [...anh, ...ds].slice(0, 4); veAnh(); };
    $('#nvAnh').onclick = (e) => { const b = e.target.closest('[data-bo-anh]'); if (b) { anh.splice(+b.dataset.boAnh, 1); veAnh(); } };
    const v = await p;
    if (!v) return;
    if (!v.ten.trim()) { toast('Cần đặt tên nhân vật', true); return; }
    if (!anh.length) { toast('Cần ít nhất 1 ảnh', true); return; }
    await api.call('luuNhanVat', { id: id || '', ten: v.ten, moTa: v.moTa, anh });
    toast('Đã lưu nhân vật');
  }

  // ── Thư viện ─────────────────────────────────────────────────────────────
  function veThuVien() {
    const sel = $('#duAnThuVien');
    const opts = `<option value="">Tất cả dự án</option>` + S.duAn.map((d) => `<option value="${esc(d.id)}">${esc(d.ten)}</option>`).join('');
    if (sel.innerHTML !== opts) sel.innerHTML = opts;
    sel.value = U.tvDuAn;
    for (const b of $$('#locThuVien button')) b.classList.toggle('on', b.dataset.v === U.tvLoc);
    const ds = S.viec.filter((j) => j.trangThai === 'xong' && j.files && j.files.length &&
      (U.tvLoc === 'tat' || j.loai === U.tvLoc) && (!U.tvDuAn || j.duAn === U.tvDuAn))
      .sort((a, b) => b.xongLuc - a.xongLuc).slice(0, 500);
    const hop = $('#dsThuVien');
    if (!ds.length) { datHtmlHop(hop, `<div class="trong" style="grid-column:1/-1">${ic('layout-grid')}<div>Chưa có kết quả nào.</div></div>`); return; }
    veTheoDong(hop, ds.map((j) => ({ khoa: j.id, html: `<div class="o-tv" data-tv="${j.id}" title="${esc(j.prompt)}">${
      j.loai === 'video' ? `<div class="vtv">${ic('film')}${anhVideoHtml(j.files[0], `${j.files[0]}|${j.xongLuc || ''}`)}</div>`
        : j.loai === 'nhac' ? `<div class="nhac-tv">${ic('music')}</div>` : `<img loading="lazy" src="${esc(fileUrl(j.files[0]))}">`
    }<span>#${so3(j.so)} · ${{ video: 'VIDEO', nhac: 'NHẠC' }[j.loai] || 'ẢNH'}</span></div>` })), '');
  }

  // ── Tài khoản ────────────────────────────────────────────────────────────
  const NHAN_TK = { 'da-dang-nhap': ['xong', 'Đã đăng nhập'], 'can-dang-nhap': ['loi', 'Chưa đăng nhập'], 'chua-kiem': ['cho', 'Chưa kiểm'] };
  function veTaiKhoan() {
    $('#soLuongTK').textContent = S.caiDat.luongMoiTK;
    $('#soTabFlow').textContent = S.caiDat.flow.tabMoiTK;
    // Mỗi nơi chạy một thẻ riêng (Muse / Google Flow / Flow Music / Drive) cho khỏi lẫn tài khoản với nhau.
    if (!DS_NEN_TK.includes(U.nenTk)) U.nenTk = 'muse';
    for (const b of $$('#nenTk button')) b.classList.toggle('on', b.dataset.v === U.nenTk);
    for (const n of DS_NEN_TK) {
      const cua = S.taiKhoan.filter((a) => nenTk(a) === n), soLoi = cua.filter((a) => skTk(a.id).muc === 'loi').length;
      $(`#nenTk [data-dem="${n}"]`).textContent = cua.length + (soLoi ? ` · ${soLoi} lỗi` : '');
      $(`#nenTk [data-dem="${n}"]`).classList.toggle('co-loi', !!soLoi);
      for (const el of $$(`.chi-${n}`)) el.hidden = n !== U.nenTk;
    }
    const ds = S.taiKhoan.filter((a) => nenTk(a) === U.nenTk);
    datHtml($('#dsTaiKhoan'), ds.length ? ds.map((a) => {
      const [cls, nhan] = NHAN_TK[a.trangThai] || NHAN_TK['chua-kiem'];
      const dang = S.dangNhap && S.dangNhap.id === a.id;
      const nen = nenTk(a), flow = nen === 'flow', drive = nen === 'drive', nhac = nen === 'fmusic';
      const sk = skTk(a.id);
      return `<div class="the-tk tk-${nen} sk-${sk.muc}${sk.danhDau && !drive ? ' co-dd' : ''}" title="${esc(sk.chu)}">
        <div class="av">${esc((a.ten || '?').trim().charAt(0).toUpperCase())}</div>
        <div class="tt"><b>${esc(a.ten)}</b><span class="tag nen-${nen}">${TEN_NEN[nen].toUpperCase()}</span><span class="pill ${cls}">${nhan}</span>${drive ? '' : veSucKhoe(sk) + veDanhDau(sk, a.id)}${drive
          ? '<div class="han-muc mo">Chỉ dùng để tải ảnh / video lên Google Drive — chọn tài khoản này ở Cài đặt → Google Drive → "Tải thẳng lên drive.google.com".</div>'
          : nhac ? veHetLuot(a)
          : flow ? `<div class="han-muc mo du-an-flow" title="${esc(a.flowUrl || '')}">Dự án Flow: ${a.flowUrl ? esc(a.flowUrl.replace(/^https:\/\/labs\.google\/fx\/(\w+\/)?tools\/flow\//, '…/')) : 'chưa chọn — app tự mở dự án mới (hoặc Đăng nhập → mở một dự án → Xong)'}</div>`
          : veHanMuc(a.hanMuc) + veChanVideo(a)}
          <div class="hang-nut">
            <button class="nut-vien nho" data-tk="dangNhap" data-id="${esc(a.id)}" ${dang ? 'disabled' : ''}>${ic('log-in')}Đăng nhập</button>
            <button class="nut-vien nho" data-tk="kiem" data-id="${esc(a.id)}">${ic('refresh-cw')}Kiểm tra</button>
            ${!drive && sk.muc === 'loi' && a.trangThai !== 'can-dang-nhap' ? `<button class="nut-vien nho nut-chay-lai" data-tk="chayLai" data-id="${esc(a.id)}" title="Lỗi đã sửa xong (đăng nhập lại, đổi mạng…) — cho tài khoản nhận việc lại ngay, khỏi chờ hết giờ nghỉ">${ic('zap')}Chạy lại ngay</button>` : ''}
            ${nhac || drive ? '' : flow ? `<button class="nut-vien nho" data-tk="duAnFlow" data-id="${esc(a.id)}" title="Đổi trang dự án Flow mà tài khoản này chạy">${ic('folder')}Dự án</button>`
              : `<button class="nut-vien nho" data-tk="xoaChat" data-id="${esc(a.id)}" title="Xoá toàn bộ đoạn chat của tài khoản này trên Muse">${ic('message-square-x')}Xoá chat</button>`}
            <button class="nut-vien nho" data-tk="doiTen" data-id="${esc(a.id)}">${ic('pencil')}</button>
            <button class="nut-vien nho" data-tk="dangXuat" data-id="${esc(a.id)}" title="Đăng xuất">${ic('log-out')}</button>
            ${nhac ? '' : `<button class="nut-vien nho do" data-tk="xoa" data-id="${esc(a.id)}" title="Xoá">${ic('trash-2')}</button>`}
          </div></div>
      </div>`;
    }).join('') : U.nenTk === 'fmusic' ? '<div class="trong">Chưa có tài khoản Google Flow — mỗi tài khoản Google Flow có sẵn một tài khoản Flow Music dùng chung đăng nhập. Bấm <b>Thêm Flow</b> ở thẻ Google Flow.</div>'
      : `<div class="trong">Chưa có tài khoản ${TEN_NEN[U.nenTk]} — bấm <b>Thêm ${{ flow: 'Flow', drive: 'Drive' }[U.nenTk] || TEN_NEN[U.nenTk]}</b> ở trên.</div>`);
    const tk = S.dangNhap && S.taiKhoan.find((a) => a.id === S.dangNhap.id);
    $('#tieuDeDangNhap').textContent = tk ? `Đăng nhập ${TEN_NEN[nenTk(tk)]}: ${tk.ten}${nenTk(tk) === 'flow' ? ' — mở một dự án rồi bấm Xong' : ''}` : 'Đăng nhập';
    $('#nutXongDangNhap').hidden = !tk;
    U.dangNhapMo = !!tk;
  }
  /** 1.3.7: tình trạng chạy của tài khoản (điều phối tính): đỏ = đang lỗi / nghỉ, xanh = chạy được, xám = chưa kiểm. */
  const skTk = (id) => (S && S.sucKhoe && S.sucKhoe[id]) || { muc: 'cho', chu: 'Chưa kiểm', dang: 0 };
  function veSucKhoe(sk) {
    const g = (t) => { const d = new Date(t), hai = (n) => String(n).padStart(2, '0'); return `${hai(d.getHours())}:${hai(d.getMinutes())}`; };
    const them = [sk.den ? `tới ${g(sk.den)}` : '', sk.luc ? `lúc ${g(sk.luc)}` : '', sk.dang ? `đang chạy ${sk.dang} việc` : ''].filter(Boolean).join(' · ');
    return `<div class="suc-khoe sk-${sk.muc}"><i></i><span>${esc(sk.chu)}${them ? ` <small>(${esc(them)})</small>` : ''}</span></div>`;
  }
  /**
   * 1.4.7: thẻ tài khoản — nghi bị Google đánh dấu "hoạt động bất thường" → dòng cảnh báo cam riêng (hiện cả khi
   * tài khoản đang xanh) kèm nút "Bỏ cảnh báo".
   */
  function veDanhDau(sk, id) {
    if (!sk || !sk.danhDau) return '';
    return `<div class="canh-bao-dd"><span class="cb-dd-chu">⚠ ${esc(sk.danhDau.lyDo || 'Tài khoản nghi bị Google đánh dấu hoạt động bất thường — không nên dùng')}</span>` +
      `<button type="button" class="nut-vien nho nut-bo-dd" data-tk="boDanhDau" data-id="${esc(id)}" title="Xoá các lần bị báo đã nhớ — tài khoản hết bị cảnh báo">Bỏ cảnh báo</button></div>`;
  }
  /** Tài khoản Flow Music: dùng chung đăng nhập với tài khoản Flow nào, còn đang nghỉ vì hết credit không (nhớ qua cả lần tắt app). */
  function veHetLuot(a) {
    const f = S.taiKhoan.find((x) => x.id === a.flowTk);
    const chung = `<div class="han-muc mo">Dùng chung đăng nhập Google với tài khoản Google Flow "${esc(f ? f.ten : a.ten)}" — đăng nhập / đăng xuất một bên là cả hai.</div>`;
    if (!a.hetLuotDen || a.hetLuotDen <= Date.now()) return chung + '<div class="han-muc mo">Hết credit thì bài tự tạo lại ở tài khoản dự phòng.</div>';
    const t = new Date(a.hetLuotDen), hai = (n) => String(n).padStart(2, '0');
    return chung + `<div class="han-muc het-luot" title="${esc(a.lyDoHetLuot || '')}">Hết lượt — nghỉ đến ${hai(t.getHours())}:${hai(t.getMinutes())} ngày ${hai(t.getDate())}/${hai(t.getMonth() + 1)}${a.lyDoHetLuot ? ` (${esc(a.lyDoHetLuot)})` : ''}. Bấm Kiểm tra để cho chạy lại sớm.</div>`;
  }
  /** 1.2.9: Muse chặn tạo video theo khu vực ở tài khoản này — app tạm không giao video cho nó (vẫn tạo ảnh). */
  function veChanVideo(a) {
    if (!a.chanVideoDen || a.chanVideoDen <= Date.now()) return '';
    const t = new Date(a.chanVideoDen), hai = (n) => String(n).padStart(2, '0');
    // 1.5.1: Muse báo HẾT LƯỢT video (giới hạn 24 giờ) — khác chặn khu vực; trước ghi chung "chặn khu vực" nên tưởng tài khoản lỗi.
    if (a.chanVideoHetLuot || /hết lượt|limit|quota|giới hạn/i.test(a.lyDoChanVideo || '')) {
      return `<div class="han-muc het-luot" title="${esc(a.lyDoChanVideo || '')}">Hết lượt tạo video (Muse báo đạt giới hạn) — tài khoản không hỏng, app chỉ dùng nó tạo ảnh tới ${hai(t.getHours())}:${hai(t.getMinutes())} ngày ${hai(t.getDate())}/${hai(t.getMonth() + 1)}; video chạy ở tài khoản khác hoặc Flow. Có lượt lại sớm thì bấm Kiểm tra.</div>`;
    }
    return `<div class="han-muc het-luot" title="${esc(a.lyDoChanVideo || '')}">Muse chặn tạo video ở khu vực của tài khoản này — app chỉ dùng nó tạo ảnh tới ${hai(t.getHours())}:${hai(t.getMinutes())} ngày ${hai(t.getDate())}/${hai(t.getMonth() + 1)}; video chạy ở tài khoản khác hoặc Flow. Bấm Kiểm tra để thử lại sớm.</div>`;
  }
  /** Mức dùng token Muse (Cài đặt → Chung → Usage), chữ giữ nguyên như Muse hiện. */
  function veHanMuc(hm) {
    if (!hm || !hm.muc || !hm.muc.length) return '<div class="han-muc mo">Mức token: chưa đọc (bấm Kiểm tra khi đã đăng nhập)</div>';
    const t = new Date(hm.luc), hai = (n) => String(n).padStart(2, '0');
    return `<div class="han-muc">${hm.muc.map((m) => `<div class="hm">
        <div class="hm-dau"><span>${esc(m.ten)}</span><b>${esc(m.chu)}</b></div>
        <div class="hm-thanh ${m.phanTram >= 90 ? 'do' : m.phanTram >= 70 ? 'vang' : ''}"><i style="width:${Math.max(0, Math.min(100, +m.phanTram || 0))}%"></i></div>
        ${m.ghiChu ? `<small>${esc(m.ghiChu)}</small>` : ''}</div>`).join('')}
      <small class="mo">Cập nhật lúc ${hai(t.getHours())}:${hai(t.getMinutes())} ngày ${hai(t.getDate())}/${hai(t.getMonth() + 1)}</small></div>`;
  }
  const khungTrinhDuyet = () => { const r = $('#oTrinhDuyet').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; };
  async function dongDangNhap() { U.dangNhapMo = false; await api.call('dongDangNhap'); }

  async function lenhTaiKhoan(lenh, id) {
    const a = S.taiKhoan.find((x) => x.id === id);
    if (!a) return;
    if (lenh === 'dangNhap') { U.dangNhapMo = true; await api.call('moDangNhap', { id, khung: khungTrinhDuyet() }); }
    else if (lenh === 'boDanhDau') {
      const r = await api.call('boDanhDau', { id });
      toast(r && r.ok ? `Đã bỏ cảnh báo của "${a.ten}"` : (r && r.loi) || 'Không được', !(r && r.ok));
    } else if (lenh === 'chayLai') {
      const r = await api.call('chayLaiTaiKhoan', { id });
      toast(r && r.ok ? `"${a.ten}" nhận việc lại ngay${r.tiep ? ` · chạy tiếp ${r.tiep} dự án đã tạm dừng` : ''}` : (r && r.loi) || 'Không được', !(r && r.ok));
    } else if (lenh === 'kiem') { toast(`Đang kiểm "${a.ten}"…`); const r = await api.call('kiemTaiKhoan', { id }); toast(r === 'da-dang-nhap' ? `"${a.ten}" đã đăng nhập` : `"${a.ten}" chưa đăng nhập`, r !== 'da-dang-nhap'); }
    else if (lenh === 'duAnFlow') {
      const v = await hoi({ tieuDe: `Dự án Flow của "${a.ten}"`, ok: 'Lưu', html: `<p>Dán địa chỉ trang dự án Flow (dạng <code>https://flow.google.com/project/…</code>). Để trống: app tự bấm "Dự án mới" khi chạy.</p>
        <label>Địa chỉ dự án<input name="url" value="${esc(a.flowUrl || '')}" placeholder="https://flow.google.com/project/…"></label>` });
      if (!v) return;
      const url = v.url.trim();
      if (url && !/^https:\/\/(flow\.google\.com|labs\.google\/fx)\/.*project\/[^/?#\s]+/.test(url)) { toast('Địa chỉ phải là trang dự án Flow (flow.google.com/project/…)', true); return; }
      await api.call('suaTaiKhoan', { id, thay: { flowUrl: url } });
      toast(url ? 'Đã lưu dự án Flow' : 'Đã bỏ dự án — app sẽ tự mở dự án mới');
    } else if (lenh === 'xoaChat') {
      if (!await xacNhan('Xoá toàn bộ đoạn chat trên Muse?', `Xoá MỌI đoạn chat phụ của "${esc(a.ten)}" trên muse.ai (không khôi phục được; "Main chat" Muse không cho xoá). File ảnh/video đã tải về máy vẫn giữ. Muốn xoá một số chat: chọn việc ở hàng đợi → <b>Xoá chat Muse</b>.`, 'Xoá hết', true)) return;
      toast(`Đang xoá chat của "${a.ten}"… (xem Nhật ký)`);
      const r = await api.call('xoaChatTaiKhoan', { id });
      toast(r && r.ok ? `Đã xoá ${r.da} đoạn chat${r.hong ? ` · ${r.hong} không xoá được` : ''}` : (r && r.loi) || 'Không xoá được', !(r && r.ok) || !!r.hong);
    } else if (lenh === 'doiTen') {
      const v = await hoi({ tieuDe: 'Đổi tên tài khoản', html: `<label>Tên<input name="ten" value="${esc(a.ten)}"></label>`, ok: 'Lưu' });
      if (v && v.ten.trim()) api.call('suaTaiKhoan', { id, thay: { ten: v.ten } });
    } else if (lenh === 'dangXuat') {
      if (await xacNhan('Đăng xuất?', `Xoá phiên đăng nhập ${{ flow: 'Google', drive: 'Google', fmusic: 'Google', muse: 'Muse' }[nenTk(a)]} của "${esc(a.ten)}" trong app.${['flow', 'fmusic'].includes(nenTk(a)) ? ' Tài khoản Google Flow và Flow Music cùng tên dùng chung đăng nhập — cả hai cùng bị đăng xuất.' : ''}`, 'Đăng xuất', true)) api.call('dangXuat', { id });
    } else if (lenh === 'xoa') {
      if (await xacNhan('Xoá tài khoản?', `Xoá "${esc(a.ten)}" và phiên đăng nhập của nó khỏi app.`, 'Xoá', true)) {
        const r = await api.call('xoaTaiKhoan', { id });
        if (r && !r.ok) toast(r.loi, true);
      }
    }
  }

  // ── Cài đặt ──────────────────────────────────────────────────────────────
  // ── 1.3.6: Hẹn giờ chạy (riêng từng chức năng) ────────────────────────────
  const gioHen = (t) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  function ngayHen(t) {
    const d = new Date(t), hom = new Date(); hom.setHours(0, 0, 0, 0);
    const lech = Math.round((new Date(d).setHours(0, 0, 0, 0) - hom.getTime()) / 86400000);
    return `${gioHen(t)} ${lech === 0 ? 'hôm nay' : lech === 1 ? 'ngày mai' : d.toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit' })}`;
  }
  /** 1.4.14: một hẹn giờ (đã lưu, hoặc hẹn mới chưa lưu: id ''). Dự án tick nhiều; không tick dự án nào = mọi dự án. */
  function htmlHen(h) {
    const ds = h.duAnDs || [], id = h.id || '';
    const lap = (v, t) => `<option value="${v}"${(h.lap || 'ngay') === v ? ' selected' : ''}>${t}</option>`;
    return `<div class="hen${h.bat ? '' : ' tat'}" data-id="${esc(id)}">
      <div class="dong-cong-tac"><div><b>${id ? 'Bật hẹn giờ' : 'Hẹn mới (chưa lưu)'}</b><span class="trang-hen" data-hen="trang"></span><small data-hen="ghi"></small></div>
        <label class="cong-tac"><input type="checkbox" data-hen="bat"${h.bat ? ' checked' : ''}><span></span></label></div>
      <div class="luoi-3">
        <label>Giờ bắt đầu<input type="time" data-hen="batDau" value="${esc(h.batDau || '22:00')}"></label>
        <label>Giờ dừng <small>(trống = chạy tới hết hàng chờ)</small><span class="o-gio"><input type="time" data-hen="ketThuc" value="${esc(h.ketThuc || '')}"><button class="lien-ket" data-hen="boKetThuc" title="Bỏ giờ dừng">Bỏ</button></span></label>
        <label>Lặp lại<select data-hen="lap">${lap('ngay', 'Mỗi ngày')}${lap('mot', 'Chỉ một lần')}</select></label>
      </div>
      <div class="chon-du-an-hen"><span>Chạy việc của</span>
        <label><input type="checkbox" data-hen="moi"${ds.length ? '' : ' checked'}>Mọi dự án</label>
        ${S.duAn.map((d) => `<label><input type="checkbox" data-da="${esc(d.id)}"${ds.includes(d.id) ? ' checked' : ''}>${esc(d.ten)}</label>`).join('')}
      </div>
      <div class="dong-o"><button class="nut-gradient nho" data-hen="luu"><i data-icon="check"></i>Lưu hẹn giờ</button><button class="nut-vien nho" data-hen="dung" hidden><i data-icon="pause"></i>Dừng lượt đang chạy</button><button class="nut-vien nho" data-hen="xoa"><i data-icon="trash-2"></i>Xoá hẹn</button></div>
    </div>`;
  }
  /** Dự án đang tick của một hẹn trên giao diện ([] = mọi dự án). */
  const duAnDsHen = (el) => ($('[data-hen="moi"]', el).checked ? [] : $$('[data-da]', el).filter((x) => x.checked).map((x) => x.dataset.da));
  /** Dựng lại danh sách hẹn của các thẻ (khi vào trang / sau khi lưu, thêm, xoá) — không dựng lại lúc đang gõ. */
  function napHenGio(chiLoai) {
    if (!S) return;
    for (const the of $$('#khuHenGio .the-hen')) {
      const l = the.dataset.loai;
      if (chiLoai && chiLoai !== l) continue;
      const ds = (S.henGio || []).filter((h) => h.loai === l);
      $('.ds-hen', the).innerHTML = ds.map(htmlHen).join('');
      veIcon(the);
    }
    veHenGio();
  }
  function veHenGio() {
    const hg = S.henGio || [], hc = S.henChay || {};
    for (const the of $$('#khuHenGio .the-hen')) {
      const l = the.dataset.loai;
      const cua = hg.filter((h) => h.loai === l), dangChay = cua.filter((h) => hc[h.id]).length, bat = cua.filter((h) => h.bat).length;
      const tong = $('[data-hen="tong"]', the);
      tong.className = `trang-hen${dangChay ? ' chay' : bat ? ' bat' : ''}`;
      tong.textContent = cua.length ? `${cua.length} hẹn${bat ? ` · ${bat} đang bật` : ''}${dangChay ? ` · ${dangChay} đang chạy` : ''}` : '';
      for (const el of $$('.hen', the)) {
        const id = el.dataset.id, h = hg.find((x) => x.id === id) || {}, chay = id && hc[id];
        const o = (k) => $(`[data-hen="${k}"]`, el);
        const tr = o('trang');
        tr.className = `trang-hen${chay ? ' chay' : h.bat ? ' bat' : ''}`;
        tr.textContent = !id ? '' : chay ? `Đang chạy theo hẹn${chay.den ? ` · dừng ${gioHen(chay.den)}` : ' · tới hết hàng chờ'}` : h.bat && h.lanToi ? `Lần tới: ${ngayHen(h.lanToi)}` : 'Đang tắt';
        el.classList.toggle('tat', !o('bat').checked);
        o('dung').hidden = !chay;
        const da = duAnDsHen(el);
        const cho = S.viec.filter((j) => j.loai === l && j.trangThai === 'cho' && (!da.length || da.includes(j.duAn))).length;
        o('ghi').textContent = `Hiện có ${cho} việc ${TEN_LOAI[l]} đang chờ ${da.length ? (da.length === 1 ? 'trong dự án đã chọn' : `trong ${da.length} dự án đã chọn`) : 'ở mọi dự án'}. ` +
          (l === 'nhac' ? 'Chạy trên Flow Music (tài khoản Google Flow).' : 'Chạy trên Muse / Google Flow theo nơi đã chọn của từng việc.');
      }
    }
  }

  /** 1.4.0: Cài đặt → Google Drive — hiện ô của cách đang chọn (thư mục trên máy / tài khoản Drive). */
  function veDriveCach() {
    const c = $('#cdDriveCach').value;
    for (const el of $$('[data-drive-cach]')) el.hidden = el.dataset.driveCach !== c;
  }
  function veCaiDat() {
    if (!S) return;
    const c = S.caiDat;
    $('#cdLuong').value = c.luongMoiTK; $('#cdNghi').value = c.nghiGiuaLanGui; $('#cdThuLai').value = c.tuThuLai; $('#cdChayLaiLoi').value = c.tuChayLaiLoi;
    $('#cdChoAnh').value = c.choAnhGiay; $('#cdChoVideo').value = c.choVideoGiay; $('#cdChoChu').value = c.choChuGiay; $('#cdChoNhac').value = c.choNhacGiay;
    // 1.4.13: RAM
    $('#cdLamMoi').value = c.lamMoiLuongSau; $('#cdRamLuong').value = c.ramLuongToiDa;
    { const g = (S.caiDatChung || c).ramAppToiDa || 0, may = S.ramMayGB || 0;
      $('#cdRamApp').value = g;
      $('#cdRamAppGhi').textContent = may ? `Máy có ${String(may).replace('.', ',')} GB RAM — để 0 là tự động ${String(Math.max(1, Math.round(may * 0.75 * 10) / 10)).replace('.', ',')} GB (75%).` : 'Để 0 là tự động 75% RAM máy.'; }
    // 1.4.6: thử lại / chạy lại lỗi / nghỉ gửi riêng của Flow và Flow Music (các ô cdThuLai, cdChayLaiLoi, cdNghi giờ chỉ của Muse)
    $('#cdThuLaiFlow').value = c.tuThuLaiFlow; $('#cdChayLaiLoiFlow').value = c.tuChayLaiLoiFlow;
    $('#cdThuLaiNhac').value = c.tuThuLaiNhac; $('#cdChayLaiLoiNhac').value = c.tuChayLaiLoiNhac; $('#cdNghiNhac').value = c.nghiNhac;
    $('#cdLuongNhac').value = (S.caiDatChung || c).luongNhacMoiTK || 2;
    $('#cdPng').checked = !!c.png;
    $('#cdDoiNen').checked = c.doiNenKhiLoi !== false;
    $('#cdTatMay').checked = !!(S.caiDatChung || c).tatMayKhiXong;   // chung cho mọi dự án
    const dCd = duAnHienTai();
    $('#cdTieuDe').textContent = dCd ? `Cài đặt — dự án "${dCd.ten}"` : 'Cài đặt';
    $('#cdVideoCanhAnh').checked = c.videoCanhAnh !== false;
    $('#cdXoaChat').checked = !!c.xoaChatKhiXong;
    $('#cdXoaDuAnFlow').checked = !!c.xoaDuAnFlowKhiXong;
    $('#cdDrive').checked = !!c.driveBat;
    $('#cdThuMucDrive').value = c.thuMucDrive || '';
    $('#cdDriveCach').value = c.driveCach === 'web' ? 'web' : 'may';
    { // 1.4.0: tài khoản Drive (nền 'drive') để tải thẳng lên drive.google.com
      const ds = S.taiKhoan.filter((a) => nenTk(a) === 'drive');
      datHtml($('#cdDriveTk'), ds.length ? `<option value="">— chọn tài khoản —</option>` + ds.map((a) => `<option value="${esc(a.id)}">${esc(a.ten)}${a.trangThai === 'can-dang-nhap' ? ' (chưa đăng nhập)' : ''}</option>`).join('')
        : '<option value="">Chưa có tài khoản Drive — bấm "Tài khoản Drive…"</option>');
      $('#cdDriveTk').value = ds.some((a) => a.id === c.driveTk) ? c.driveTk : (ds.length === 1 ? ds[0].id : '');
      veDriveCach();
    }
    $('#cdNheMay').checked = (S.caiDatChung || c).nheMay !== false;   // chung cả app
    $('#cdAnhTruocVideo').checked = (S.caiDatChung || c).anhTruocVideo !== false;   // 1.4.8: chung cả app
    $('#cdMauAnh').value = c.mau.anh; $('#cdMauVideo').value = c.mau.video;
    const f = c.flow;
    datChonModel('fModelAnh', f.modelAnh);
    for (const id of ['fModelChinh', 'fModelPhu']) datChonModel(id, f.chonModel[O_FLOW_MODEL.find((x) => x[0] === id)[1]]);
    for (const [id, k] of O_FLOW) { const el = $('#' + id); if (el.type === 'checkbox') el.checked = !!f[k]; else el.value = f[k] == null ? '' : f[k]; }
    for (const [id, k] of O_FLOW_MODEL) $('#' + id).value = f.chonModel[k] == null ? '' : f.chonModel[k];
    for (const [id, k] of O_FLOW_AN_TOAN) { const el = $('#' + id); if (el.type === 'checkbox') el.checked = !!f.anToan[k]; else el.value = f.anToan[k]; }
    veCaMay();
    veCapNhat();
  }
  // Model Flow là <select> thật, KHÔNG phải <input list>: Chromium lọc gợi ý datalist theo chữ đang có trong ô,
  // ô đã có tên model thì không chọn được model khác (lỗi Flow 28/09/2026). Khớp MODEL_GOI_Y của src/flow/main/model.js.
  const DS_MODEL_VIDEO = ['Veo 3.1 - Lite', 'Veo 3.1 - Fast', 'Veo 3.1 - Quality', 'Omni 1.1 Flash'];
  const DS_MODEL = {
    fModelAnh: { ds: ['Nano Banana 2 Lite'], trong: '(giữ nguyên model đang chọn trên Flow)' },
    fModelChinh: { ds: DS_MODEL_VIDEO, trong: '(giữ nguyên model đang chọn trên Flow)' },
    fModelPhu: { ds: DS_MODEL_VIDEO, trong: '(không xen kẽ)' }
  };
  /** Dựng lại hộp chọn model; tên đã lưu mà danh sách không có thì vẫn hiện (kèm ⚠), KHÔNG lặng lẽ đổi. */
  function datChonModel(id, giaTri) {
    const { ds, trong } = DS_MODEL[id];
    const v = String(giaTri || '');
    const la = v && !ds.includes(v);
    $('#' + id).innerHTML = `<option value="">${esc(trong)}</option>` + ds.map((m) => `<option value="${esc(m)}">${esc(m)}</option>`).join('') +
      (la ? `<option value="${esc(v)}">⚠ ${esc(v)} — không có trong danh sách gợi ý</option>` : '');
    $('#' + id).classList.toggle('canh-bao', la);
  }
  // Ô Cài đặt → Google Flow ↔ khoá trong caiDat.flow (src/flow/cai-dat-flow.js).
  // 1.4.5: bỏ ô "Ngẫu nhiên thời gian chờ" (trùng hai ô từ / đến: bằng nhau là chờ đúng số đó), "Cuộn trang ngẫu nhiên"
  // (chỉ tốn CPU, tiến trình chính luôn tắt) và hai ô Lower Priority (Google đã bỏ model đó) — khoá cũ đã lưu vẫn được giữ.
  const O_FLOW = [['fTab', 'tabMoiTK'], ['fMe', 'meToiDa'], ['fSoLuong', 'outputCount'], ['fChoMin', 'delayMin'], ['fChoMax', 'delayMax'],
    ['fThuLai', 'maxRetries'], ['fGian', 'multiTabStagger'], ['fChatAnh', 'chatLuongAnh'], ['fChatVideo', 'chatLuongVideo'], ['fMang', 'networkGuard'],
    ['fSoThuTu', 'addIndex'], ['fGoAnh', 'goAnhThamChieu'], ['fDoiTen', 'doiTenTrenFlow'], ['fDongY', 'dongYQuyenAnh'],
    ['fModelAnh', 'modelAnh'], ['fNghiTT', 'nghiThaoTacBat'], ['fNghiTTMin', 'nghiThaoTacMin'], ['fNghiTTMax', 'nghiThaoTacMax'],
    ['fTreo', 'treoPhut']];   // 1.4.9: việc Flow đứng yên (vd "Flow đang tạo 99%") quá chừng này phút → đổi tài khoản
  const O_FLOW_MODEL = [['fModelChinh', 'chinh'], ['fModelPhu', 'phu'], ['fXenKe', 'xenKeMoi']];
  // Nhận diện tài khoản lỗi (1.2.0, luôn bật) — khớp chuanHoaCaiDat của src/flow/main/an-toan.js.
  // 1.4.7: công tắc + số phút "Cả máy nghỉ Flow" (caMayBat / caMayPhut).
  const O_FLOW_AN_TOAN = [['fNguong', 'nguong'], ['fNghi', 'nghiPhut'], ['fCaMayBat', 'caMayBat'], ['fCaMayPhut', 'caMayPhut']];
  /** 1.4.7: công tắc "Cả máy nghỉ Flow" tắt → ô số phút mờ đi, không sửa được. */
  function veCaMay() {
    const bat = $('#fCaMayBat').checked;
    $('#fCaMayPhut').disabled = !bat;
    $('#khuCaMay').classList.toggle('tat', !bat);
  }
  function docCaiDatFlow() {
    const doc = (id) => { const el = $('#' + id); return el.type === 'checkbox' ? el.checked : el.value; };
    const f = { chonModel: {}, anToan: {} };
    for (const [id, k] of O_FLOW) f[k] = doc(id);
    for (const [id, k] of O_FLOW_MODEL) f.chonModel[k] = doc(id);
    for (const [id, k] of O_FLOW_AN_TOAN) f.anToan[k] = doc(id);
    return f;
  }
  /** Ví dụ tên file ngay dưới ô mẫu tên — thấy liền kết quả khi gõ. */
  function viDuTen() {
    const loai = loaiTrang();
    const d = duAnHienTai() || { ten: 'Mặc định' };
    const mau = { so: 83, stt: 5, prompt: 'Tranh truyện người que tối giản bố cục dọc', taoLuc: Date.now(), loai };
    $('#ncViDu').textContent = 'Ví dụ: ' + HD.tenFile(d, mau, { video: 'video/mp4', nhac: 'audio/mpeg' }[loai] || 'image/png', 0, $('#ncTen').value);
  }
  /** Khối "Tải về & tên file" trong Cài đặt nâng cao: hiện đúng phần của trang đang mở (ảnh / video). */
  function veTaiVe() {
    const loai = loaiTrang(), v = loai === 'video', c = S.caiDat, ten = TEN_LOAI[loai];
    $('#ncNhanTai').textContent = `Tải ${ten} về`;
    $('#ncNhanThuMuc').textContent = `Thư mục lưu ${ten}`;
    $('#ncNhanTen').firstChild.textContent = `Tên file ${ten}`;
    const tai = c[khoaTai(loai).tai] !== false;
    $('#ncTai').checked = tai;
    // 1.5.3: tắt tải về → thư mục lưu không dùng (file giữ trong app); đang bật Google Drive thì nói rõ file đi đâu,
    // khỏi tưởng vừa lưu ở thư mục này vừa lên Drive (người dùng 19/11/2026: nhạc ra 2 nơi).
    const conDrive = { anh: 'images', video: 'Videos', nhac: 'BGM' }[loai] || 'images';
    $('#ncGhiTai').textContent = loai === 'nhac' ? 'Tắt: không lưu vào thư mục máy — nhạc giữ trong app (vẫn nghe, vẫn đưa lên Drive được).'
      : 'Tắt: chỉ giữ trong app (vẫn xem, vẫn làm video được).';
    $('#ncKhoiThuMuc').classList.toggle('tat', !tai);
    for (const id of ['#ncChonThuMuc', '#ncMoThuMuc']) $(id).disabled = !tai;
    const theoDrive = $('#ncTheoDrive');
    theoDrive.hidden = tai;
    if (!tai) {
      datHtml(theoDrive, c.driveBat
        ? `☁ Đang theo Google Drive: ${ten} xong đưa lên <code>${esc((duAnHienTai() || {}).ten || 'Tên dự án')}/${conDrive}</code>, không lưu thêm vào thư mục này. Bật <b>Tải ${ten} về</b> nếu vẫn muốn có thêm một bản ở máy.`
        : `Đang tắt tải về: ${ten} chỉ giữ trong app. Chọn việc → <b>Tải về</b> để lấy file ra.`);
    }
    // 1.4.2: nói rõ khối này áp dụng cho loại việc nào. 1.4.5: đây là chỗ DUY NHẤT chỉnh tải về / thư mục / tên file.
    datHtml($('#ncApDung'), v ? 'Áp dụng cho <span class="ap ap-video">Chỉ video</span> mọi việc <b>Tạo video</b> của dự án này. Ảnh chỉnh ở trang Tạo ảnh.'
      : 'Áp dụng cho <span class="ap ap-anh">Chỉ ảnh</span> mọi việc <b>Tạo ảnh</b> của dự án này. Video chỉnh ở trang Tạo video; video tự tạo từ ảnh lưu theo mục <i>Ảnh xong → tự tạo video</i> ở trên (và Cài đặt → <i>Chung (Muse + Flow)</i> → <i>Video tạo từ ảnh lưu cạnh ảnh</i>).');
    $('#ncThuMuc').value = S.thuMuc[loai];
    if (document.activeElement !== $('#ncTen')) $('#ncTen').value = c[khoaTai(loai).ten];
    $('#ncTen').placeholder = loai === 'nhac' ? '{stt}' : v ? HD.MAU_TEN_MAC_DINH : HD.MAU_TEN_ANH_MAC_DINH;
    viDuTen();
  }
  function veCapNhat() {
    const cn = S && S.capNhat;
    if (!cn) return;
    const t = {
      'chua-kiem': 'Chưa kiểm.', 'dang-kiem': 'Đang hỏi GitHub…', 'moi-nhat': `Đang dùng bản mới nhất (${cn.phienBanHienTai}).`,
      'co-ban-moi': `Có bản mới ${cn.phienBanMoi}.`, 'dang-tai': `Đang tải bản ${cn.phienBanMoi}: ${cn.tienDo}%`,
      'da-tai': `Bản ${cn.phienBanMoi} đã tải xong — bấm chip "Có bản mới" trên cùng để cài, hoặc app tự cài khi bạn thoát.`, loi: cn.loi || 'Lỗi'
    }[cn.trangThai] || '';
    $('#cdCapNhat').textContent = `Phiên bản ${S.phienBan}. ${t}${cn.lyDo && cn.kieu !== 'tu-dong' ? ' ' + cn.lyDo : ''}`;
  }

  // ── Nhật ký ──────────────────────────────────────────────────────────────
  const dongLogText = (d) => `${new Date(d.t).toLocaleTimeString('vi-VN')} ${d.chu}`;
  function themLog(d) {
    U.log.push(d);
    if (U.log.length > 600) U.log.splice(0, U.log.length - 600);
    $('#dongCuoi').textContent = d.chu;
    $('#dongCuoi').title = d.chu;
    // 1.4.0: nhật ký đang mở thì vẽ lại tối đa ~3 lần mỗi giây (trước: mỗi dòng mới dựng lại 400 dòng).
    if (!$('#nganLog').hidden) { if (!U.henVeLog) U.henVeLog = setTimeout(() => { U.henVeLog = null; veLog(); }, 300); }
    else if (d.muc === 'error') { U.loiChuaXem = (U.loiChuaXem || 0) + 1; veDemLoi(); }
  }
  /** Số lỗi mới từ lần mở nhật ký trước, hiện ngay trên nút Nhật ký. */
  function veDemLoi() {
    const b = $('#demLoiLog');
    b.hidden = !U.loiChuaXem;
    b.textContent = U.loiChuaXem > 99 ? '99+' : String(U.loiChuaXem || '');
  }
  function veLog() {
    const h = $('#dsLog');
    h.innerHTML = U.log.slice(-400).map((d) => `<div class="dong-log ${esc(d.muc)}"><span class="gio">${esc(new Date(d.t).toLocaleTimeString('vi-VN'))}</span> ${esc(d.chu)}</div>`).join('');
    h.scrollTop = h.scrollHeight;
  }

  // ── Dự án ────────────────────────────────────────────────────────────────
  function veMenuDuAn() {
    const m = $('#menuDuAn');
    m.innerHTML = S.duAn.map((d) => {
      const n = S.viec.filter((j) => j.duAn === d.id).length;
      const g = soDongHo(d.id);
      return `<button data-du-an="${esc(d.id)}" class="${d.id === U.duAn ? 'on' : ''}">${ic(duAnDangChay(d.id) ? 'play' : 'folder')}${esc(d.ten)} - ${n}${d.theoDoi ? `<span class="dau-theo-doi" title="Đang theo dõi thư mục ảnh: ${esc(d.theoDoi.thuMuc)}">${ic('eye')}</span>` : ''}${duAnDangChay(d.id) ? ` <small class="dang-chay">đang chạy${g && g.dangChay ? ` ${dongHoChu(g.daChay)}${g.soCon ? ` · còn ≈ ${khoangChu(g.conLai)}` : ''}` : ''}</small>` : ''}</button>`;
    }).join('') + `<div class="tach"></div><button data-du-an-moi>${ic('plus')}Dự án mới…</button>`;
  }
  async function duAnMoi() {
    const v = await hoi({ tieuDe: 'Dự án mới', html: '<label>Tên dự án (cũng là tên thư mục kết quả)<input name="ten" placeholder="vd: Truyện người que"></label>' +
      htmlChonTk(duAnHienTai()), ok: 'Tạo' });
    if (!v || !v.ten.trim()) return;
    const d = await api.call('taoDuAn', { ten: v.ten, taiKhoan: layTk(v), chaySong: laySong(v), tuDuAn: (duAnHienTai() || {}).id || '', boLoai: layBoLoai(v) });
    if (d && d.id) { U.duAn = d.id; U.chiTiet = null; U.chon.clear(); luuUi(); }
  }

  async function chonTkDuAn() {
    const d = duAnHienTai();
    if (!d) return;
    const v = await hoi({ tieuDe: `Tài khoản chạy "${d.ten}"`, html: htmlChonTk(d), ok: 'Lưu' });
    if (!v) return;
    const bo = layBoLoai(v);
    await api.call('datTaiKhoanDuAn', { id: d.id, taiKhoan: layTk(v), chaySong: laySong(v), boLoai: bo });
    // Loại việc nào của Muse / Flow không còn tài khoản Chạy / Dự phòng nào → nhắc (việc loại đó sẽ đứng chờ hoặc sang bên kia).
    const thieu = [];
    for (const nen of ['muse', 'flow']) {
      const ids = vaiTk(v, nen); const dung = [...ids.chay, ...ids.du];
      if (!dung.length) continue;
      for (const [l, t] of LOAI_TK) if (dung.every((id) => bo[l].includes(id))) thieu.push(`${t} ${TEN_NEN[nen]}`);
    }
    toast(thieu.length ? `Đã lưu — chưa có tài khoản nào cho: ${thieu.join(', ')}` : 'Đã lưu tài khoản của dự án', !!thieu.length);
  }

  // ── Gắn sự kiện ──────────────────────────────────────────────────────────
  function ganSuKien() {
    $('#nav').addEventListener('click', (e) => { const b = e.target.closest('[data-trang]'); if (b) diToi(b.dataset.trang); });

    // Thanh trên
    $('#nutChayTatCa').onclick = () => {
      const d = duAnHienTai();
      if (!d) return;
      api.call(duAnDangChay(d.id) ? 'dung' : 'chay', { duAn: d.id }).then((r) => {
        if (r === false) toast(S.viec.some((j) => j.duAn === d.id && j.trangThai === 'cho') ? 'Chưa bật tài khoản nào — xem mục Tài khoản'
          : S.viec.some((j) => j.duAn === d.id && j.trangThai === 'dung') ? 'Dự án không còn việc chờ — việc đã dừng thì bấm Chạy ở từng việc' : 'Dự án không còn việc nào đang chờ', true);
      });
    };
    $('#chipCapNhat').onclick = async () => {
      const cn = S.capNhat;
      if (cn.trangThai !== 'da-tai') { diToi('caidat'); return; }
      if (!(await xacNhan(`Cài bản ${cn.phienBanMoi}?`, 'App sẽ tắt, cài bản mới rồi tự mở lại. Việc đang chạy về hàng chờ và chạy tiếp được.', 'Cài & mở lại'))) return;
      let r = await api.call('caiCapNhat', { epBuoc: false });
      if (r && r.canXacNhan && await xacNhan('Đang có luồng chạy', r.lyDo, 'Vẫn cài', true)) r = await api.call('caiCapNhat', { epBuoc: true });
      if (r && !r.ok && r.lyDo && !r.canXacNhan) toast(r.lyDo, true);
    };
    $('#nutDuAn').onclick = (e) => { e.stopPropagation(); const m = $('#menuDuAn'); const an = m.hidden; dongMenu(); if (an) { veMenuDuAn(); m.hidden = false; } };
    $('#menuDuAn').onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      dongMenu();
      if (b.hasAttribute('data-du-an-moi')) duAnMoi();
      else { U.duAn = b.dataset.duAn; U.chiTiet = null; U.chon.clear(); luuUi(); ve(); if (U.trang === 'caidat') veCaiDat(); }
    };
    $('#nutThemDuAn').onclick = duAnMoi;
    $('#nutTkDuAn').onclick = chonTkDuAn;
    // Hộp chọn tài khoản: tô màu theo vai vừa chọn (Chạy / Dự phòng / Không dùng).
    $('#hopNoiDung').addEventListener('change', (e) => {
      if (e.target.matches && e.target.matches('[data-vai-tk]')) e.target.closest('.hang-vai').dataset.vai = e.target.value;
      // Hộp Đổi prompt: hiện ô của cách đổi đang chọn.
      if (e.target.matches && e.target.matches('[data-doi-cach]')) for (const k of $$('#hopNoiDung [data-cach]')) k.hidden = k.dataset.cach !== e.target.value;
    });
    // 1.4.0: "Chạy lại ngay" ngay trong hộp chọn tài khoản của dự án (hàng đỏ).
    $('#hopNoiDung').addEventListener('click', async (e) => {
      const b = e.target.closest && e.target.closest('[data-chay-lai-tk]');
      if (!b) return;
      b.disabled = true;
      const r = await api.call('chayLaiTaiKhoan', { id: b.dataset.chayLaiTk });
      const o = b.closest('.ly-loi');
      if (o) o.textContent = r && r.ok ? 'Đã cho chạy lại — tài khoản nhận việc ngay' : (r && r.loi) || 'Không được';
      const cham = b.closest('.hang-vai') && $('.cham-sk', b.closest('.hang-vai'));
      if (cham && r && r.ok) cham.className = 'cham-sk sk-tot';
    });
    $('#nutMoThuMucDuAn').onclick = () => api.call('moThuMuc', { dir: S.thuMuc[loaiTrang()] });
    $('#nutNhapPrompt').onclick = async () => {
      const t = await api.call('nhapPrompt');
      if (t == null) return;
      const o = $('#oPrompt');
      o.value = (o.value.trim() ? o.value.replace(/\s*$/, '\n') : '') + t.trim();
      U.nhap[loaiTrang()] = o.value; luuUi(); veTao();
      toast(`Đã nhập ${HD.tachPrompt(t, $('#tachPrompt').value).length} prompt`);
    };
    $('#nutNhapNhieu').onclick = nhapNhieuFile;
    $('#nutMenuDuAn').onclick = (e) => { e.stopPropagation(); const m = $('#menuDuAnThem'); const an = m.hidden; dongMenu(); m.hidden = !an; };
    $('#menuDuAnThem').onclick = async (e) => {
      const b = e.target.closest('[data-lenh]');
      if (!b) return;
      dongMenu();
      const d = duAnHienTai();
      if (b.dataset.lenh === 'taiKhoan') chonTkDuAn();
      else if (b.dataset.lenh === 'chayHet') api.call('chay').then((r) => { if (r === false) toast('Không còn việc nào đang chờ', true); });
      else if (b.dataset.lenh === 'dungHet') api.call('dung');
      else if (b.dataset.lenh === 'doiTen') {
        const v = await hoi({ tieuDe: 'Đổi tên dự án', html: `<label>Tên<input name="ten" value="${esc(d.ten)}"></label><small>Kết quả mới sẽ lưu vào thư mục theo tên mới; file cũ giữ nguyên chỗ cũ.</small>`, ok: 'Lưu' });
        if (v && v.ten.trim()) api.call('doiTenDuAn', { id: d.id, ten: v.ten });
      } else if (b.dataset.lenh === 'xoaXong') {
        const ids = S.viec.filter((j) => j.duAn === d.id && j.loai === loaiTrang() && j.trangThai === 'xong').map((j) => j.id);
        if (ids.length && await xacNhan('Dọn danh sách?', `Bỏ ${ids.length} việc đã xong khỏi danh sách (file vẫn giữ trong thư mục).`, 'Dọn')) api.call('xoaViec', { ids });
      } else if (b.dataset.lenh === 'xoaDuAn') {
        // 1.4.14: xoá dự án là dọn luôn dữ liệu tạm của nó trong thư mục dữ liệu app — báo trước dung lượng sẽ dọn.
        const th = await api.call('thuDuLieuDuAn', { id: d.id }).catch(() => null);
        const don = th && th.byte ? `<p>App dọn luôn <b>${docByte(th.byte)}</b> dữ liệu tạm của dự án này (file Flow tải dở, kết quả giữ tạm${th.soKetQua ? ` — <b>${th.soKetQua} file kết quả</b> chỉ nằm trong bộ nhớ tạm của app vì đã tắt "Tải về"; bản trên Google Drive không bị ảnh hưởng` : ''}).</p>` : '';
        if (await hoi({ tieuDe: 'Xoá dự án?', html: `<p>Xoá dự án "${esc(d.ten)}" và toàn bộ hàng đợi của nó. File đã tải về thư mục kết quả vẫn giữ.</p>${don}`, ok: 'Xoá', nguyHiem: true })) {
          const r = await api.call('xoaDuAn', { id: d.id });
          if (r && !r.ok) toast(r.loi, true);
          else { U.duAn = ''; luuUi(); toast(r && r.daDon ? `Đã xoá dự án, dọn ${docByte(r.daDon)} dữ liệu tạm` : 'Đã xoá dự án'); }
        }
      }
    };
    document.addEventListener('click', (e) => { if (!e.target.closest('.menu, #nutDuAn, #nutMenuDuAn, #nutTaoMenu, #nutMauPrompt, [data-menu]')) dongMenu(); });

    // Cột tạo
    $('#nenTao').onclick = (e) => { const b = e.target.closest('[data-v]'); if (b) { U.nen[loaiTrang()] = b.dataset.v; luuUi(); ve(); } };
    $('#nenVideoChuoi').onchange = (e) => { U.chuoi.nen = e.target.value; luuUi(); };
    $('#locNen').onchange = (e) => { U.locNen = e.target.value; luuUi(); veHang(); };
    $('#locTk').onchange = (e) => { U.locTk = e.target.value; luuUi(); e.target.blur(); veHang(); };   // 1.4.11
    $('#locTk').onblur = () => veHang();
    $('#cheDo').onclick = (e) => { const b = e.target.closest('[data-v]'); if (b) { U.cheDo = b.dataset.v; luuUi(); veTao(); } };
    $('#chonNhanVat').onclick = (e) => { const b = e.target.closest('[data-nv]'); if (!b) return; const id = b.dataset.nv; U.nvChon.has(id) ? U.nvChon.delete(id) : U.nvChon.add(id); veTao(); };
    $('#oPrompt').addEventListener('input', () => { U.nhap[loaiTrang()] = $('#oPrompt').value; luuUi(); veTao(); });
    $('#chonSo').addEventListener('input', veTao);
    $('#batChuoi').onchange = (e) => { U.chuoi.bat = e.target.checked; luuUi(); veTao(); if (U.chuoi.bat) $('#promptVideoChung').focus(); };
    $('#promptVideoChung').addEventListener('input', (e) => { U.chuoi.prompt = e.target.value; luuUi(); veTao(); });
    $('#nutThuMucVideoDuAn').onclick = async () => {
      const d = duAnHienTai();
      if (!d) return;
      const p = await api.call('chonThuMucVideoDuAn', { id: d.id });
      if (p) toast(`Video tạo từ ảnh của dự án "${d.ten}" sẽ lưu vào ${p}`);
    };
    $('#boThuMucVideoDuAn').onclick = async () => {
      const d = duAnHienTai();
      if (!d) return;
      await api.call('boThuMucVideoDuAn', { id: d.id });
      toast(`Dự án "${d.ten}" bỏ thư mục video riêng — ${S.caiDat.videoCanhAnh !== false ? 'video lưu cạnh ảnh nguồn' : 'theo thư mục của trang Tạo video'}`);
    };
    $('#promptThuMuc').addEventListener('input', (e) => { U.promptThuMuc = e.target.value; luuUi(); veTao(); });
    $('#theoDoiThuMuc').onchange = (e) => {
      U.theoDoiTm = e.target.checked; luuUi(); veTao();
      if (U.theoDoiTm) toast(TC().thuMuc ? 'Bấm Tạo / Tạo & chạy để bắt đầu theo dõi thư mục' : 'Chọn thư mục ảnh rồi bấm Tạo / Tạo & chạy để bắt đầu theo dõi');
    };
    $('#nutBoTheoDoi').onclick = async () => {
      const r = await api.call('boTheoDoiThuMuc', { duAn: U.duAn });
      toast(r && r.ok ? 'Đã dừng theo dõi thư mục — ảnh mới thêm vào không tự tạo video nữa' : (r && r.loi) || 'Không dừng được', !(r && r.ok));
    };
    // 1.4.6: file .txt prompt video riêng từng ảnh — tách cùng quy tắc với ô Prompt (mỗi dòng / dòng trống).
    const nhapRieng = async (k) => {
      const f = await api.call('nhapPromptRieng');
      if (!f) return;
      const ds = HD.tachPrompt(f.noiDung, $('#tachPrompt').value);
      if (!ds.length) { toast(`File "${f.ten}" không có prompt nào`, true); return; }
      U.rieng[k] = { ten: f.ten, ds }; luuUi(); veTao();
      const chung = (k === 'chuoi' ? U.chuoi.prompt : U.promptThuMuc).trim();
      toast(`Đã nhập ${ds.length} prompt video riêng từ ${f.ten} — ${k === 'chuoi' ? 'ảnh của prompt 1 dùng dòng 1, prompt 2 dùng dòng 2…' : 'ảnh 1 (xếp theo tên) dùng dòng 1, ảnh 2 dùng dòng 2…'}; ` +
        `ảnh không có dòng riêng dùng ${chung ? 'prompt dùng chung' : 'prompt mặc định'}`);
    };
    const boRieng = (k) => { U.rieng[k] = null; luuUi(); veTao(); toast(`Đã bỏ file prompt riêng — mọi ${k === 'chuoi' ? 'video' : 'ảnh'} dùng chung prompt`); };
    $('#nutPromptRiengChuoi').onclick = () => nhapRieng('chuoi');
    $('#nutPromptRiengThuMuc').onclick = () => nhapRieng('thuMuc');
    $('#boPromptRiengChuoi').onclick = () => boRieng('chuoi');
    $('#boPromptRiengThuMuc').onclick = () => boRieng('thuMuc');
    $('#tyLeVideoChuoi').onchange = (e) => { U.chuoi.tyLe = e.target.value; luuUi(); };
    $('#tachPrompt').onchange = () => { datCD({ tachPrompt: $('#tachPrompt').value }); };
    $('#tyLe').onclick = (e) => {
      const b = e.target.closest('[data-v]');
      if (!b) return;
      U.tyLe[loaiTrang()] = b.dataset.v; luuUi();
      for (const x of $$('#tyLe button')) x.classList.toggle('on', x === b);
    };
    $('#nutChonAnh').onclick = async () => themThamChieu(await api.call('chonAnh'));
    $('#thaAnh').onclick = async (e) => { if (!e.target.closest('a')) themThamChieu(await api.call('chonAnh')); };
    const chonThuMucAnh = async (e) => {
      e.stopPropagation();
      const r = await api.call('chonThuMucAnh');
      if (!r) return;
      if (!r.anh.length) { toast('Thư mục không có ảnh nào', true); return; }
      TC().thuMuc = r;
      // Trang video: ảnh trong thư mục CHÍNH là khung đầu của từng video → bỏ ảnh tham chiếu lẻ
      // (vd ảnh còn lại từ "Tạo video từ ảnh này"), nếu không mỗi video bị gửi kèm 2 ảnh.
      const boLe = loaiTrang() === 'video' && TC().ds.length;
      if (boLe) TC().ds = [];
      veTao();
      const soTen = loaiTrang() === 'video' && HD.soTheoTenAnh(r.anh);   // 1.4.10: ảnh 016.jpg → video #016, prompt số 16
      toast(soTen
        ? `Thư mục có ${r.anh.length} ảnh — mỗi ảnh một video, số video và prompt theo số trong tên ảnh (ảnh 016 → video #016, ${U.rieng.thuMuc ? `dòng 16 của ${U.rieng.thuMuc.ten}` : 'prompt số 16'})${boLe ? '. Đã bỏ ảnh tham chiếu lẻ.' : ''}`
        : loaiTrang() === 'video'
        ? `Thư mục có ${r.anh.length} ảnh — mỗi ảnh một video, ${U.rieng.thuMuc
          ? `ảnh 1 ↔ dòng 1 của ${U.rieng.thuMuc.ten} (${U.rieng.thuMuc.ds.length} prompt riêng)${U.rieng.thuMuc.ds.length < r.anh.length ? ', ảnh thiếu dòng dùng prompt dùng chung' : ''}`
          : 'dùng prompt ở ô "Prompt dùng chung"'}${boLe ? '. Đã bỏ ảnh tham chiếu lẻ.' : ''}`
        : `Thư mục có ${r.anh.length} ảnh — gán lần lượt cho từng prompt`);
    };
    $('#nutChonThuMuc').onclick = chonThuMucAnh;
    $('#nutVideoThuMuc').onclick = chonThuMucAnh;
    $('#chonHet').onchange = (e) => {
      for (const id of U.dsLoc || []) e.target.checked ? U.chon.add(id) : U.chon.delete(id);
      veHang();
    };
    // 1.4.14: chọn theo số ("1,3,4,8,6,10-50") trong danh sách đang hiện (theo bộ lọc / tab / ô tìm).
    $('#nutChonSo').onclick = async () => {
      const v = await hoi({ tieuDe: 'Chọn việc theo số', ok: 'Chọn',
        html: `<label>Số thứ tự<input name="so" value="${esc(U.chonSoCu || '')}" placeholder="vd 1, 3, 4, 8, 6, 10-50"></label>
          <label class="hang-tk"><input type="checkbox" name="them" ${U.chon.size ? 'checked' : ''}> Giữ các việc đang chọn (chọn thêm)</label>
          <small>Chỉ chọn trong danh sách đang hiện (dự án, tab trạng thái, bộ lọc, ô tìm). Dùng dấu phẩy và gạch nối cho khoảng.</small>` });
      if (!v || !v.so.trim()) return;
      U.chonSoCu = v.so.trim();
      const hien = new Set(U.dsLoc || []);
      const r = HD.chonViecTheoSo(S.viec.filter((j) => hien.has(j.id)), v.so);
      if (r.loi.length && !r.ids.length) { toast(`Không đọc được: ${r.loi.join(', ')}`, true); return; }
      if (!v.them) U.chon.clear();
      for (const id of r.ids) U.chon.add(id);
      veHang();
      const thieu = r.thieu.length ? ` — không có trong danh sách: ${HD.gonSo(r.thieu.slice(0, 200))}` : '';
      toast(r.ids.length ? `Đã chọn ${r.ids.length} việc (số ${HD.gonSo(r.so)})${thieu}` : `Không có việc nào mang các số đó${thieu}`, !r.ids.length);
    };
    const tha = $('#thaAnh');
    tha.addEventListener('dragover', (e) => { e.preventDefault(); tha.classList.add('keo'); });
    tha.addEventListener('dragleave', () => tha.classList.remove('keo'));
    tha.addEventListener('drop', (e) => {
      e.preventDefault(); tha.classList.remove('keo');
      themThamChieu(Array.from(e.dataTransfer.files).map((f) => api.duongDan(f)).filter(Boolean));
    });
    $('#dsThamChieu').onclick = (e) => {
      const b = e.target.closest('[data-bo]');
      if (b) { TC().ds.splice(+b.dataset.bo, 1); veTao(); }
      if (e.target.closest('[data-bo-thu-muc]')) { TC().thuMuc = null; veTao(); }
    };
    $('#nutTaoChay').onclick = () => taoViec(true);
    $('#nutTaoMenu').onclick = (e) => { e.stopPropagation(); const m = $('#menuTao'); const an = m.hidden; dongMenu(); m.hidden = !an; };
    $('#nutChiThem').onclick = () => { dongMenu(); taoViec(false); };
    $('#oPrompt').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) taoViec(true); });

    // Mẫu prompt
    $('#nutMauPrompt').onclick = (e) => {
      e.stopPropagation();
      const m = $('#menuMau'); const an = m.hidden; dongMenu();
      if (!an) return;
      m.innerHTML = (S.mauPrompt.length ? S.mauPrompt.map((x, i) =>
        `<button data-mau="${i}" title="${esc(x.noiDung)}">${ic('file-text')}<span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(x.ten)}</span><span class="lien-ket" data-xoa-mau="${i}">${ic('x')}</span></button>`).join('')
        : '<div class="rong">Chưa có mẫu nào.</div>') + `<div class="tach"></div><button data-luu-mau>${ic('plus')}Lưu nội dung ô Prompt thành mẫu…</button>`;
      veIcon(m);
      m.hidden = false;
    };
    $('#menuMau').onclick = async (e) => {
      const x = e.target.closest('[data-xoa-mau]');
      if (x) { e.stopPropagation(); const ds = [...S.mauPrompt]; ds.splice(+x.dataset.xoaMau, 1); api.call('luuMauPrompt', { ds }); dongMenu(); return; }
      const b = e.target.closest('[data-mau]');
      if (b) {
        dongMenu();
        const o = $('#oPrompt');
        o.value = (o.value.trim() ? o.value.replace(/\s*$/, '\n') : '') + S.mauPrompt[+b.dataset.mau].noiDung;
        U.nhap[loaiTrang()] = o.value; luuUi(); veTao(); o.focus();
        return;
      }
      if (e.target.closest('[data-luu-mau]')) {
        dongMenu();
        const nd = $('#oPrompt').value.trim();
        if (!nd) { toast('Ô Prompt đang trống', true); return; }
        const v = await hoi({ tieuDe: 'Lưu mẫu prompt', html: '<label>Tên mẫu<input name="ten" placeholder="vd: Tranh truyện người que 9:16"></label>', ok: 'Lưu' });
        if (v && v.ten.trim()) { api.call('luuMauPrompt', { ds: [...S.mauPrompt, { ten: v.ten.trim(), noiDung: nd }] }); toast('Đã lưu mẫu'); }
      }
    };

    // Hàng đợi
    $('#oTim').addEventListener('input', (e) => { U.tim = e.target.value; veHang(); });
    $('#tabsLoc').onclick = (e) => { const b = e.target.closest('[data-loc]'); if (b) { U.loc = b.dataset.loc; luuUi(); veHang(); } };
    $('#nutSapXep').onclick = () => { U.moiNhat = !U.moiNhat; luuUi(); veHang(); };
    $('#nutDatLai').onclick = datLaiHangDoi;
    $('#dsHang').addEventListener('click', (e) => {
      const dong = e.target.closest('.dong-viec');
      if (!dong) return;
      const id = +dong.dataset.id;
      if (e.target.matches('[data-chon]')) { e.target.checked ? U.chon.add(id) : U.chon.delete(id); veHang(); return; }
      const m = e.target.closest('[data-menu]');
      if (m) { e.stopPropagation(); moMenuDong(m, viecTheoId(id)); return; }
      const dk = e.target.closest('[data-dk]');
      if (dk) { e.stopPropagation(); dieuKhienViec(dk.dataset.dk, [id]); return; }
      U.chiTiet = id;
      for (const d of $$('#dsHang .dong-viec')) d.classList.toggle('chon', +d.dataset.id === id);
      veChiTiet();
    });
    $('#dsHang').addEventListener('dblclick', (e) => {
      const dong = e.target.closest('.dong-viec');
      const j = dong && viecTheoId(+dong.dataset.id);
      if (j && j.files && j.files[0]) moXemLon(j.files[0], j.loai);
    });
    $('#chonBo').onclick = () => { U.chon.clear(); veHang(); };
    $('#chonXoa').onclick = async () => {
      const ids = [...U.chon];
      if (await xacNhan('Xoá các việc đã chọn?', `Xoá ${ids.length} việc khỏi hàng đợi (file đã tải vẫn giữ).`, 'Xoá', true)) {
        await api.call('xoaViec', { ids }); U.chon.clear();
      }
    };
    $('#chonXoaChat').onclick = async () => {
      const ids = [...U.chon];
      if (!await xacNhan('Xoá chat Muse của các việc đã chọn?', `Xoá đoạn chat trên muse.ai của ${ids.length} việc đã chọn (không khôi phục được). Việc và file đã tải vẫn giữ.`, 'Xoá chat', true)) return;
      toast('Đang xoá chat trên Muse… (xem Nhật ký)');
      const r = await api.call('xoaChatViec', { ids });
      U.chon.clear(); veHang();
      toast(r && r.ok ? `Đã xoá ${r.da} đoạn chat${r.hong ? ` · ${r.hong} không xoá được` : ''}${r.boQua ? ` · ${r.boQua} việc không có chat` : ''}` : (r && r.loi) || 'Không xoá được', !(r && r.ok) || !!r.hong);
    };
    $('#chonTai').onclick = async () => {
      const ids = [...U.chon];
      const v = await hoi({ tieuDe: `Tải về ${ids.length} việc đã chọn`, ok: 'Chọn thư mục…', html: `
        <label>Đặt tên file<input name="mau" value="${esc(U.mauTai || HD.MAU_TEN_ANH_MAC_DINH)}" placeholder="${HD.MAU_TEN_ANH_MAC_DINH}"></label>
        <small><code>{stt}</code> số thứ tự prompt (154 → <code>154.mp4</code>) · <code>{tenAnh}</code> tên ảnh nguồn · <code>{duAn}</code> · <code>{so}</code> · <code>{prompt}</code> · <code>{ngay}</code> · dấu <code>/</code> tạo thư mục con. Trùng tên thì thêm (2), không ghi đè.</small>
        <label class="hang-tk"><input type="checkbox" name="tuChat" checked>File trên máy không còn thì lấy lại từ chat Muse cũ (không gửi lại prompt, không tốn lượt)</label>` });
      if (!v) return;
      U.mauTai = v.mau.trim(); luuUi();
      toast('Đang tải về… (xem Nhật ký)');
      const r = await api.call('taiNhieu', { ids, mau: U.mauTai, tuChat: v.tuChat });
      if (r && r.ok) toast(`Đã tải ${r.da} file về ${r.thuMuc}${r.layLai ? ` · ${r.layLai} lấy lại từ chat Muse` : ''}${r.hong ? ` · ${r.hong} việc không tải được (xem Nhật ký)` : ''}`, !!r.hong);
      else if (r && r.loi) toast(r.loi, true);
    };
    $('#chonChayLai').onclick = async () => {
      const n = await api.call('taoLai', { ids: [...U.chon], chay: true });
      U.chon.clear();
      toast(`Đã tạo lại ${n} việc và chạy ngay`);
    };
    $('#chonChay').onclick = () => { dieuKhienViec('chayViec', [...U.chon]); U.chon.clear(); };
    // 1.4.0
    $('#chonDoiPrompt').onclick = () => doiPromptNhieu([...U.chon]);
    $('#chonSangMuse').onclick = () => doiNen([...U.chon], 'muse');
    $('#chonSangFlow').onclick = () => doiNen([...U.chon], 'flow');
    $('#chonDrive').onclick = () => lenDrive([...U.chon]);
    $('#chonDung').onclick = () => { dieuKhienViec('dungViec', [...U.chon]); U.chon.clear(); };
    $('#chonDoiTk').onclick = () => { doiTaiKhoan([...U.chon]); U.chon.clear(); };
    $('#nutKiemViecDo').onclick = () => kiemViecDo(locViec().filter(laViecDo).map((j) => j.id));   // 1.4.12

    // Chi tiết
    $('#chiTiet').addEventListener('click', (e) => {
      const b = e.target.closest('[data-ct]');
      const j = viecTheoId(U.chiTiet);
      if (b && j && !b.disabled) hanhDong(b.dataset.ct, j);
      // 1.5.2: chat của việc — mở tab xem / tải video từ chat đó.
      const c = e.target.closest('[data-chat]');
      if (c && j && !c.disabled) lenhChat(c, j);
    });
    $('#nutPhongTo').onclick = () => { const j = viecTheoId(U.chiTiet); if (j && j.files && j.files[0]) moXemLon(j.files[0], j.loai); };
    $('#dongXemLon').onclick = () => { $('#xemLon').hidden = true; $('#xemLonNoiDung').innerHTML = ''; };
    $('#xemLon').addEventListener('click', (e) => { if (e.target.id === 'xemLon') $('#dongXemLon').click(); });

    // Nhân vật
    $('#nutThemNV').onclick = () => suaNhanVat('');
    $('#dsNhanVat').onclick = async (e) => {
      const s = e.target.closest('[data-sua-nv]'), x = e.target.closest('[data-xoa-nv]');
      if (s) suaNhanVat(s.dataset.suaNv);
      if (x) {
        const n = S.nhanVat.find((v) => v.id === x.dataset.xoaNv);
        if (n && await xacNhan('Xoá nhân vật?', `Xoá "${esc(n.ten)}".`, 'Xoá', true)) api.call('xoaNhanVat', { id: n.id });
      }
    };

    // Thư viện
    $('#locThuVien').onclick = (e) => { const b = e.target.closest('[data-v]'); if (b) { U.tvLoc = b.dataset.v; luuUi(); veThuVien(); } };
    $('#duAnThuVien').onchange = (e) => { U.tvDuAn = e.target.value; luuUi(); veThuVien(); };
    $('#dsThuVien').onclick = (e) => { const o = e.target.closest('[data-tv]'); const j = o && viecTheoId(+o.dataset.tv); if (j) moXemLon(j.files[0], j.loai); };

    // Tài khoản
    $('#nutChayLaiTk').onclick = async () => {
      const r = await api.call('chayLaiMoiTaiKhoan');
      toast(r && r.so ? `${r.so} tài khoản đang nghỉ / lỗi được cho nhận việc lại ngay` : 'Không có tài khoản nào đang nghỉ vì lỗi', !(r && r.so));
    };
    $('#nutCapNhatToken').onclick = async () => {
      const b = $('#nutCapNhatToken'); b.disabled = true;
      toast('Đang đọc mức token của các tài khoản đang bật…');
      try { await api.call('capNhatToken'); toast('Đã cập nhật mức token'); } finally { b.disabled = false; }
    };
    const themTk = async (nen) => {
      const v = await hoi({ tieuDe: `Thêm tài khoản ${TEN_NEN[nen]}`, html: `<label>Tên gợi nhớ<input name="ten" placeholder="vd: ${TEN_NEN[nen].split(' ').pop()} 2"></label>`, ok: 'Thêm' });
      if (!v) return;
      const a = await api.call('themTaiKhoan', { ten: v.ten, nen });
      if (a && a.id) { U.nenTk = nen; luuUi(); veTaiKhoan(); }
      if (a && a.id && await xacNhan('Đăng nhập luôn?', nen === 'flow'
        ? `Mở Google Flow để đăng nhập "${esc(a.ten)}"? Đăng nhập xong, mở (hoặc tạo) một dự án Flow rồi bấm <b>Xong</b>.`
        : `Mở ${{ drive: 'Google Drive' }[nen] || 'muse.ai'} để đăng nhập "${esc(a.ten)}"?`, 'Đăng nhập')) lenhTaiKhoan('dangNhap', a.id);
    };
    $('#nenTk').onclick = (e) => { const b = e.target.closest('[data-v]'); if (b) { U.nenTk = b.dataset.v; luuUi(); veTaiKhoan(); } };
    $('#nutThemTK').onclick = () => themTk('muse');
    $('#nutThemTKFlow').onclick = () => themTk('flow');
    $('#nutThemTKDrive').onclick = () => themTk('drive');
    $('#dsTaiKhoan').addEventListener('click', (e) => { const b = e.target.closest('[data-tk]'); if (b) lenhTaiKhoan(b.dataset.tk, b.dataset.id); });
    $('#nutXongDangNhap').onclick = () => dongDangNhap();
    const baoKhung = () => { if (U.dangNhapMo && U.trang === 'taikhoan') api.call('khungDangNhap', { khung: khungTrinhDuyet() }); };
    new ResizeObserver(baoKhung).observe($('#oTrinhDuyet'));
    window.addEventListener('resize', baoKhung);

    // Cài đặt
    // Tải về & tên file (Cài đặt nâng cao của cột Tạo) — lưu ngay, theo trang ảnh / video.
    $('#ncTai').onchange = (e) => { if (khoaTai().tai) datCD({ [khoaTai().tai]: e.target.checked }); };
    $('#boQuaDaCo').onchange = (e) => datCD({ boQuaDaCo: e.target.checked });   // 1.4.2
    $('#nutQuet').onclick = () => quetThuMuc();
    $('#boQuet').onclick = async () => { await api.call('boThuMucQuet', { duAn: U.duAn, loai: loaiTrang() }); $('#ghiQuet').textContent = 'Đã bỏ chọn — quét thư mục lưu của dự án.'; };
    $('#ncTen').addEventListener('input', viDuTen);
    $('#ncTen').onchange = (e) => { datCD({ [khoaTai().ten]: e.target.value }); toast('Đã lưu mẫu tên file'); };
    $('#ncChonThuMuc').onclick = async () => { const d = await api.call('chonThuMucRa', { loai: loaiTrang(), duAn: (duAnHienTai() || {}).id }); if (d) $('#ncThuMuc').value = d; };
    $('#ncMoThuMuc').onclick = () => api.call('moThuMuc', { dir: S.thuMuc[loaiTrang()] });
    $('#cdMoDuLieu').onclick = () => api.call('moThuMucDuLieu');
    $('#cdMoDuLieu2').onclick = () => api.call('moThuMucDuLieu');
    $('#cdDonDuLieu').onclick = () => hopDonDuLieu();
    // 1.4.0: Google Drive — thư mục Drive trên máy của dự án đang mở (lưu ngay).
    const idDa = () => (duAnHienTai() || {}).id;
    $('#cdDriveCach').onchange = () => veDriveCach();
    $('#cdDriveTkMoi').onclick = () => { U.nenTk = 'drive'; luuUi(); diToi('taikhoan'); };
    $('#cdChonDrive').onclick = async () => { const d = await api.call('chonThuMucDrive', { duAn: idDa() }); if (d) { $('#cdThuMucDrive').value = d; toast(`Thư mục Google Drive: ${d}`); } };
    $('#cdMoDrive').onclick = () => { const d = $('#cdThuMucDrive').value; if (d) api.call('moThuMuc', { dir: d }); else toast('Chưa chọn thư mục Google Drive', true); };
    $('#cdTimDrive').onclick = async () => {
      const ds = (await api.call('timDrive')) || [];
      if (!ds.length) { toast('Không thấy thư mục Google Drive trên máy — cài Google Drive cho máy tính, đăng nhập rồi bấm lại (hoặc bấm Chọn…)', true); return; }
      let chon = ds[0];
      if (ds.length > 1) {
        const v = await hoi({ tieuDe: 'Chọn thư mục Google Drive', ok: 'Dùng thư mục này', html: `<label>Thấy ${ds.length} thư mục Drive trên máy<select name="d">${ds.map((x) => `<option>${esc(x)}</option>`).join('')}</select></label>` });
        if (!v) return;
        chon = v.d;
      }
      await api.call('datThuMucDrive', { duAn: idDa(), thuMuc: chon });
      $('#cdThuMucDrive').value = chon;
      toast(`Thư mục Google Drive: ${chon}`);
    };
    // Hẹn giờ
    $('#chipHen').onclick = () => diToi('hengio');   // 1.8.0: tới phần Hẹn giờ trong Dashboard
    // 1.4.14: nhiều hẹn mỗi thẻ — bắt sự kiện chung cho cả trang.
    const trangHen = $('#khuHenGio');
    trangHen.addEventListener('change', (e) => {
      const el = e.target.closest('.hen');
      if (!el || !el.closest('.the-hen')) return;
      if (e.target.matches('[data-hen="moi"]') && e.target.checked) for (const x of $$('[data-da]', el)) x.checked = false;
      if (e.target.matches('[data-da]')) $('[data-hen="moi"]', el).checked = !$$('[data-da]', el).some((x) => x.checked);
      if (e.target.matches('[data-hen="moi"]') && !e.target.checked && !$$('[data-da]', el).some((x) => x.checked)) e.target.checked = true;
      veHenGio();
    });
    trangHen.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-hen]');
      if (!b || !b.closest('.the-hen') || !['them', 'luu', 'dung', 'xoa', 'boKetThuc'].includes(b.dataset.hen)) return;
      const the = b.closest('.the-hen'), l = the.dataset.loai, el = b.closest('.hen'), id = el ? el.dataset.id : '';
      const o = (k) => $(`[data-hen="${k}"]`, el);
      if (b.dataset.hen === 'them') {
        $('.ds-hen', the).insertAdjacentHTML('beforeend', htmlHen({ bat: true, batDau: '22:00', lap: 'ngay', duAnDs: [] }));
        veIcon(the); veHenGio();
        return;
      }
      if (b.dataset.hen === 'boKetThuc') { o('ketThuc').value = ''; return; }
      if (b.dataset.hen === 'dung') { api.call('dungHen', { id }); return; }
      if (b.dataset.hen === 'xoa') {
        if (!id) { el.remove(); veHenGio(); return; }
        if (!await xacNhan('Xoá hẹn giờ?', `Xoá hẹn ${TEN_TRANG[l]} lúc ${esc(o('batDau').value)}${S.henChay && S.henChay[id] ? ' — lượt đang chạy theo hẹn này sẽ dừng' : ''}.`, 'Xoá', true)) return;
        const r = await api.call('xoaHenGio', { id });
        if (!r || !r.ok) { toast((r && r.loi) || 'Không xoá được hẹn giờ', true); return; }
        S.henGio = (S.henGio || []).filter((h) => h.id !== id);
        napHenGio(l);
        toast(`Đã xoá hẹn giờ ${TEN_TRANG[l]}`);
        return;
      }
      const hen = { bat: o('bat').checked, batDau: o('batDau').value, ketThuc: o('ketThuc').value, lap: o('lap').value, duAnDs: duAnDsHen(el) };
      if (!hen.batDau) { toast('Chọn giờ bắt đầu', true); return; }
      if (id) hen.id = id; else hen.moi = true;
      const r = await api.call('datHenGio', { loai: l, hen });
      if (!r || !r.ok) { toast((r && r.loi) || 'Không lưu được hẹn giờ', true); return; }
      const cu = (S.henGio || []).find((h) => h.id === r.henGio.id), moi = { ...r.henGio, lanToi: cu && cu.lanToi };
      S.henGio = cu ? S.henGio.map((h) => (h === cu ? moi : h)) : [...(S.henGio || []), moi];
      napHenGio(l);
      toast(hen.bat ? `Đã hẹn ${TEN_TRANG[l]} lúc ${r.henGio.batDau}${r.henGio.ketThuc ? `, dừng ${r.henGio.ketThuc}` : ''}` : `Đã tắt hẹn giờ ${TEN_TRANG[l]} lúc ${r.henGio.batDau}`);
    });
    $('#cdKiemCapNhat').onclick = () => api.call('kiemCapNhat');
    $('#cdXemLuong').onchange = (e) => api.call('xemLuong', { bat: e.target.checked });
    $('#cdMauGoc').onclick = () => { $('#cdMauAnh').value = HD.MAU_MAC_DINH.anh; $('#cdMauVideo').value = HD.MAU_MAC_DINH.video; };
    $('#fCaMayBat').onchange = veCaMay;
    $('#cdLuu').onclick = () => luuCaiDat(false);
    // 1.4.5: lưu bộ đang hiện vào dự án đang mở rồi chép thành cài đặt mặc định: dự án mới tạo dùng nó, mọi dự án
    // đang có cũng đổi theo (thư mục lưu, mẫu tên file vẫn riêng từng dự án — tiến trình chính lo).
    $('#cdLuuMacDinh').onclick = () => luuCaiDat(true);
    /** Mọi ô của trang Cài đặt → bộ gửi datCaiDat / datCaiDatMacDinh (hai nút Lưu dùng chung). */
    function docFormCaiDat() {
      return {
        luongMoiTK: $('#cdLuong').value, nghiGiuaLanGui: $('#cdNghi').value, tuThuLai: $('#cdThuLai').value, tuChayLaiLoi: $('#cdChayLaiLoi').value,
        choAnhGiay: $('#cdChoAnh').value, choVideoGiay: $('#cdChoVideo').value, choChuGiay: $('#cdChoChu').value, choNhacGiay: $('#cdChoNhac').value,
        // 1.4.6: thẻ "Google Flow — khi chạy" / "Flow Music — khi chạy"
        tuThuLaiFlow: $('#cdThuLaiFlow').value, tuChayLaiLoiFlow: $('#cdChayLaiLoiFlow').value,
        tuThuLaiNhac: $('#cdThuLaiNhac').value, tuChayLaiLoiNhac: $('#cdChayLaiLoiNhac').value, nghiNhac: $('#cdNghiNhac').value,
        luongNhacMoiTK: $('#cdLuongNhac').value,   // 1.5.0: chung cả app
        png: $('#cdPng').checked, doiNenKhiLoi: $('#cdDoiNen').checked, tatMayKhiXong: $('#cdTatMay').checked,
        videoCanhAnh: $('#cdVideoCanhAnh').checked, xoaChatKhiXong: $('#cdXoaChat').checked, xoaDuAnFlowKhiXong: $('#cdXoaDuAnFlow').checked,
        driveBat: $('#cdDrive').checked, driveCach: $('#cdDriveCach').value, driveTk: $('#cdDriveTk').value, nheMay: $('#cdNheMay').checked,
        anhTruocVideo: $('#cdAnhTruocVideo').checked,   // 1.4.8: ảnh xong hết rồi mới tạo video (chung cả app)
        // 1.4.13: RAM — làm mới luồng Muse (riêng dự án), RAM tối đa (chung cả app)
        lamMoiLuongSau: $('#cdLamMoi').value, ramLuongToiDa: $('#cdRamLuong').value, ramAppToiDa: $('#cdRamApp').value,
        mau: { anh: $('#cdMauAnh').value, video: $('#cdMauVideo').value },
        flow: docCaiDatFlow()
      };
    }
    async function luuCaiDat(macDinh) {
      const c = docFormCaiDat();
      if (macDinh && !await xacNhan('Lưu cài đặt đang hiện làm cài đặt mặc định?',
        '• Dự án mới tạo sẽ dùng cài đặt này.<br>• Mọi dự án đang có cũng đổi theo (mỗi dự án vẫn giữ thư mục lưu và mẫu tên file riêng).', 'Lưu làm mặc định')) return;
      const batDrive = c.driveBat && !S.caiDat.driveBat && (S.caiDat.taiAnh || S.caiDat.taiVideo || S.caiDat.taiNhac);   // 1.4.1: vừa bật Drive → app tự tắt tải về máy
      let r;
      if (macDinh) {
        const duAn = (duAnHienTai() || {}).id;
        r = await api.call('datCaiDatMacDinh', { ...c, duAn });
        if (!r || !r.ok) { toast((r && r.loi) || 'Không lưu được cài đặt mặc định', true); return; }
        apCaiDatMoi(duAn, r);
      } else {
        r = await datCD(c);
        if (r && r.ok === false) { toast(r.loi || 'Không lưu được cài đặt', true); return; }
      }
      veCaiDat();   // S đã có bộ vừa lưu (datCD / apCaiDatMoi) → form giữ đúng số vừa nhập
      const daLuu = macDinh ? 'Đã lưu làm mặc định' : 'Đã lưu';
      if (c.driveBat && c.driveCach === 'may' && !$('#cdThuMucDrive').value) { toast(`${daLuu} — nhưng chưa chọn thư mục Google Drive (bấm Tự tìm hoặc Chọn…)`, true); return; }
      if (c.driveBat && c.driveCach === 'web' && !$('#cdDriveTk').value) { toast(`${daLuu} — nhưng chưa chọn tài khoản Google Drive (Tài khoản → Drive)`, true); return; }
      if (batDrive) { toast(`${daLuu} — bật đưa lên Google Drive nên đã tự tắt "Tải ảnh về", "Tải video về" và "Tải nhạc về"`); return; }
      toast(macDinh ? `Đã lưu làm mặc định — áp cho ${r.soDuAn} dự án và dự án mới`
        : `Đã lưu cài đặt của dự án "${(duAnHienTai() || {}).ten || ''}"`);
    }

    // Nhật ký
    $('#nutNhatKy').onclick = () => {
      const n = $('#nganLog'); n.hidden = !n.hidden;
      $('#nutNhatKy').classList.toggle('on', !n.hidden);
      if (!n.hidden) { veLog(); U.loiChuaXem = 0; veDemLoi(); }
    };
    $('#nutXuatLog').onclick = async () => {
      if (!U.log.length) { toast('Nhật ký đang trống', true); return; }
      const r = await api.call('xuatNhatKy', { chu: U.log.map(dongLogText).join('\n') });
      if (r && r.ok) toast(`Đã lưu nhật ký: ${r.file}`);
    };
    $('#nutSaoChepLog').onclick = async () => { await navigator.clipboard.writeText(U.log.map(dongLogText).join('\n')); toast('Đã sao chép nhật ký'); };
    $('#nutXoaLog').onclick = () => { U.log = []; api.call('xoaNhatKy'); $('#dongCuoi').textContent = ''; veLog(); };
  }

  // ── Footage (1.6.0): stock video cho cảnh qua API chính thức của từng trang (src/main/footage.js) ─────────────
  const TT_FOOTAGE = { cho: 'Chờ', tim: 'Đang tìm…', tai: 'Đang tải…', xong: 'Đã có', loi: 'Lỗi', bo: 'Đã bỏ' };
  const giayDep = (s) => `${Math.round((+s || 0) * 10) / 10}s`;
  /** Ô khoá / cỡ / công tắc: nạp từ trạng thái khi vào trang (không ghi đè lúc đang gõ). */
  function napFootage() {
    const f = S && S.footage;
    if (!f) return;
    const c = f.caiDat;
    $('#ftPexels').value = ''; $('#ftPixabay').value = ''; $('#ftCoverr').value = '';
    $('#ftPexels').placeholder = c.coPexels ? `Đã có khoá …${c.pexelsDuoi} — dán khoá mới để đổi` : 'Dán khoá API Pexels';
    $('#ftPixabay').placeholder = c.coPixabay ? `Đã có khoá …${c.pixabayDuoi} — dán khoá mới để đổi` : 'Dán khoá API Pixabay';
    $('#ftCoverr').placeholder = c.coCoverr ? `Đã có khoá …${c.coverrDuoi} — dán khoá mới để đổi` : 'Dán khoá API Coverr';
    $('#ftWikimedia').checked = c.dungWikimedia !== false;
    $('#ftNasa').checked = c.dungNasa !== false;
    $('#ftRong').value = String(c.rong);
    $('#ftBoQua').checked = !!c.boQuaDaCo;
    $('#ftHienDai').checked = c.boHienDai !== false;
    if (document.activeElement !== $('#ftCachDuAn')) $('#ftCachDuAn').value = String(c.cachDuAn != null ? c.cachDuAn : 7);
    if (document.activeElement !== $('#ftTayTrang')) $('#ftTayTrang').value = (f.tay && f.tay.bat ? f.tay.trang : c.tayTrang) || 'pexels';
    veFootage();
  }
  function veFootage() {
    const f = S && S.footage;
    if (!f) return;
    const c = f.caiDat, d = f.ds;
    $('#ftPexelsGhi').textContent = c.coPexels ? `✓ Đã lưu khoá (…${c.pexelsDuoi}).` : 'Chưa có khoá.';
    $('#ftPixabayGhi').textContent = c.coPixabay ? `✓ Đã lưu khoá (…${c.pixabayDuoi}).` : 'Chưa có khoá.';
    $('#ftCoverrGhi').textContent = c.coCoverr ? `✓ Đã lưu khoá (…${c.coverrDuoi}).` : 'Chưa có khoá.';
    const ls = f.lichSu || {};
    $('#ftLichSuGhi').textContent = !ls.cachDuAn ? 'Đang tắt.' : ls.soClip ? `Đang tránh ${ls.soClip} clip của ${ls.soDuAn} dự án gần nhất.` : 'Chưa có clip nào của dự án khác.';
    $('#ftTenDs').textContent = d ? ` — ${d.ten} (${d.canh.length} cảnh)${d.duAnTen ? ` · dự án ${d.duAnTen}` : ''}` : '';
    if (document.activeElement !== $('#ftThuMuc')) $('#ftThuMuc').value = d ? d.thuMuc : '';
    for (const id of ['#ftChonThuMuc', '#ftMoThuMuc', '#ftXoaDs', '#ftThuMucDuAn']) $(id).disabled = !d;
    const tay = f.tay || {};
    $('#ftTimLai').disabled = !d || !!f.dangChay || !!tay.bat;
    const nut = $('#ftChay');
    nut.disabled = !d || (!!tay.bat && !f.dangChay);
    nut.classList.toggle('dung', !!f.dangChay);
    datHtml(nut, f.dangChay ? `${ic('pause')}<span>Dừng</span>` : `${ic('download')}<span>Tải footage</span>`);
    veTay(f);
    if (!d) {
      datHtml($('#ftTomTat'), '');
      datHtml($('#ftBang'), `<div class="ft-trong">Chưa mở danh sách. Bấm <b>Mở file footage…</b> và chọn file <code>&lt;tên&gt;_footage.xlsx</code> (cột <code>scene</code>, <code>tu_khoa</code>, <code>giay_can</code>, <code>tranh</code>…).</div>`);
      return;
    }
    const dem = (t) => d.canh.filter((x) => x.trangThai === t).length;
    const coFile = d.canh.filter((x) => x.trangThai === 'xong').map((x) => x.so);
    datHtml($('#ftTomTat'),
      `<span>Đã có <b>${dem('xong')}</b>/${d.canh.length}</span>` +
      (dem('loi') ? `<span class="do">Lỗi ${dem('loi')}</span>` : '') + (dem('bo') ? `<span>Đã bỏ ${dem('bo')}</span>` : '') +
      (coFile.length ? `<span class="ft-so" title="Dán vào nút Chọn số ở trang Tạo video để dừng / bỏ video AI của các cảnh này">Cảnh dùng footage: <code>${esc(window.HD_CHUOI_SO ? window.HD_CHUOI_SO(coFile) : coFile.join(', '))}</code> <button class="nut-vien nho" data-ft="chepSo">${ic('copy')}Chép số</button></span>` : '') +
      (f.ghiCong ? `<button class="nut-vien nho" data-ft="ghiCong" title="${esc(`Dán vào mô tả video YouTube:\n${f.ghiCong}`)}">${ic('copy')}Chép ghi nguồn</button>` : '') +
      ((d.loiDoc || []).length ? `<span class="mo" title="${esc(d.loiDoc.join('\n'))}">${d.loiDoc.length} dòng trong file bị bỏ qua (rê chuột để xem)</span>` : ''));
    datHtml($('#ftBang'), d.canh.map((x) => {
      const k = x.clip;
      const clip = k && x.trangThai !== 'bo'
        ? (k.tay
          ? `<div class="ft-clip"><div><b>${esc(TEN_NGUON_FT[k.nguon] || k.nguon)}</b> · tải tay<br><small>${esc(k.tenGoc || '')}${k.byte ? ` · ${k.byte >= 1048576 ? `${(k.byte / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(k.byte / 1024))} KB`}` : ''}</small></div></div>`
          : `<div class="ft-clip">${k.anh ? `<img src="${esc(k.anh)}" alt="" loading="lazy">` : ''}<div><b>${esc(TEN_NGUON_FT[k.nguon] || k.nguon)}</b> · ${esc(k.tacGia || '?')}<br><small>${giayDep(k.giay)} · ${k.w}×${k.h}</small></div></div>`)
        : x.coSan && x.trangThai === 'xong' ? '<small class="mo">File có sẵn trong thư mục</small>' : '';
      const nut = [
        k && !k.tay && x.trangThai !== 'bo' ? `<button class="nut-vien nho" data-ft="doi" data-so="${x.so}" title="Tải clip khác cho cảnh này${x.conLuaChon ? ` (còn ${x.conLuaChon} lựa chọn)` : ' (tìm thêm)'}"${f.dangChay ? ' disabled' : ''}>${ic('refresh-cw')}Đổi clip</button>` : '',
        `<button class="nut-vien nho${tay.bat && tay.so === x.so ? ' dang' : ''}" data-ft="tay" data-so="${x.so}" title="Mở trang tìm của cảnh này để tự chọn và tải clip (tải tay)"${f.dangChay ? ' disabled' : ''}>${ic('external-link')}Tải tay</button>`,
        k && k.trang ? `<button class="nut-vien nho" data-ft="xem" data-url="${esc(k.trang)}" title="Mở trang gốc của clip">${ic('external-link')}</button>` : '',
        x.trangThai === 'xong' && k ? `<button class="nut-vien nho" data-ft="bo" data-so="${x.so}" title="Không dùng footage cho cảnh này (file chuyển vào thư mục _bo)">${ic('x')}Bỏ</button>` : '',
        x.trangThai === 'bo' ? `<button class="nut-vien nho" data-ft="layLai" data-so="${x.so}">${ic('rotate-ccw')}Lấy lại</button>` : ''
      ].join('');
      return `<div class="ft-dong tt-${x.trangThai}${tay.bat && tay.so === x.so ? ' ft-dang-tay' : ''}"><div class="ft-canh">${esc(x.canh)}</div>` +
        `<div class="ft-tu"><span>${esc(x.tuKhoa.join(' · '))}</span>${x.tranh.length ? `<small>Tránh: ${esc(x.tranh.join(', '))}</small>` : ''}${x.ghiChu ? `<small>${esc(x.ghiChu)}</small>` : ''}</div>` +
        `<div class="ft-can">${x.giay ? `cần ${giayDep(x.giay)}` : ''}</div>` +
        `<div class="ft-tt"><span class="the-tt">${TT_FOOTAGE[x.trangThai] || x.trangThai}</span>${x.loi ? `<small class="do">${esc(x.loi)}</small>` : ''}</div>` +
        `<div class="ft-k">${clip}</div><div class="ft-nut">${nut}</div></div>`;
    }).join(''));
  }
  const TEN_NGUON_FT = { pexels: 'Pexels', pixabay: 'Pixabay', coverr: 'Coverr', wikimedia: 'Wikimedia', nasa: 'NASA', mixkit: 'Mixkit', storyblocks: 'Storyblocks' };
  /** 1.6.6: khung Tải tay — cảnh đang chờ bạn tải, từ khoá, tiến độ file đang tải. */
  function veTay(f) {
    const t = f.tay || {}, d = f.ds;
    $('#ftTayMo').disabled = !d || !!f.dangChay;
    $('#ftTayTrang').disabled = !d || !!f.dangChay;
    if (t.bat && document.activeElement !== $('#ftTayTrang')) $('#ftTayTrang').value = t.trang || 'pexels';
    else if (!t.bat && veTay.bat) $('#ftTayTrang').value = (f.caiDat && f.caiDat.tayTrang) || 'pexels';   // vừa đóng: về trang đã chọn
    veTay.bat = !!t.bat;
    // 1.9.1: hai nút Pexels / Mixkit — tải tay lại cảnh lỗi / toàn bộ.
    const soLoi = d ? d.canh.filter((x) => x.trangThai === 'loi').length : 0;
    const soTatCa = d ? d.canh.filter((x) => x.trangThai !== 'bo').length : 0;
    $('#ftTayLoi').disabled = !d || !!f.dangChay || !soLoi;
    $('#ftTayTatCa').disabled = !d || !!f.dangChay || !soTatCa;
    datHtml($('#ftTayLoi'), `${ic('rotate-ccw')}<span>Tải tay lại cảnh lỗi${soLoi ? ` (${soLoi})` : ''}</span>`);
    datHtml($('#ftTayTatCa'), `${ic('download')}<span>Tải tay toàn bộ${soTatCa ? ` (${soTatCa})` : ''}</span>`);
    $('#ftTayLoi').classList.toggle('dang', !!t.bat && t.cheDo === 'loi');
    $('#ftTayTatCa').classList.toggle('dang', !!t.bat && t.cheDo === 'tatCa');
    datHtml($('#ftTayMo'), `${ic('external-link')}<span>${t.bat ? 'Mở lại trang của cảnh' : 'Mở trang tải tay'}</span>`);
    const khung = $('#ftTayDang');
    khung.hidden = !t.bat;
    if (!t.bat) return;
    const g = t.dangTai;
    const tienDo = g ? `<div class="ft-tay-tai">${ic('download')}Đang tải cảnh <b>${esc(g.canh)}</b>: ${esc(g.ten)} — ${g.tong ? `${Math.round(g.nhan * 100 / g.tong)}%` : `${(g.nhan / 1048576).toFixed(1)} MB`}</div>` : '';
    const cheDo = t.cheDo && t.cheDo !== 'thieu' ? ` · tải tay ${esc(t.tenCheDo)}` : '';
    const conChu = t.cheDo === 'loi' ? `còn ${t.con} cảnh Lỗi` : t.cheDo === 'tatCa' ? `còn ${t.con} cảnh chưa tải lại` : `còn ${t.con} cảnh chưa có footage`;
    const xongChu = t.cheDo === 'loi' ? '✓ Hết cảnh Lỗi (hoặc đã bỏ qua).' : t.cheDo === 'tatCa' ? '✓ Đã đi hết mọi cảnh (trừ cảnh bỏ qua).' : '✓ Mọi cảnh đã có footage (hoặc đã bỏ qua).';
    const chu = t.so != null
      ? `<div><b>${esc(t.tenTrang)}</b>${cheDo} · chờ bạn tải cảnh <b class="ft-tay-so">${esc(t.canh)}</b> — từ khoá <code>${esc(t.tuKhoa)}</code>${t.soTuKhoa > 1 ? ` <small class="mo">(cụm ${t.k + 1}/${t.soTuKhoa})</small>` : ''}</div>` +
        `<small class="mo">Chọn clip trong cửa sổ ${esc(t.tenTrang)} rồi bấm Download → app lưu thành số cảnh và mở cảnh kế. Phiên này đã lưu ${t.xong} clip · ${conChu}${t.boQua && t.boQua.length ? ` · bỏ qua ${t.boQua.length}` : ''}.</small>`
      : `<div><b>${esc(t.tenTrang)}</b>${cheDo} · ${xongChu} Phiên này lưu ${t.xong} clip.</div><small class="mo">Muốn tải lại một cảnh: bấm <b>Tải tay</b> ở dòng của cảnh đó.</small>`;
    const canhBao = [t.xemTrung && `⚠ Trang clip đang mở: clip này đã dùng ở ${t.xemTrung} — chọn clip khác.`, t.trung && `⚠ ${t.trung}.`].filter(Boolean);
    datHtml($('#ftTayChu'), tienDo + canhBao.map((c) => `<div class="ft-tay-trung">${esc(c)}</div>`).join('') + chu);
    for (const id of ['#ftTayTuKhoa', '#ftTayChep', '#ftTayBoQua']) $(id).disabled = t.so == null;
    $('#ftTayTuKhoa').disabled = t.so == null || t.soTuKhoa < 2;
  }
  function ganFootage() {
    $('#ftLuuKhoa').onclick = async () => {
      const m = { rong: +$('#ftRong').value, boQuaDaCo: $('#ftBoQua').checked, boHienDai: $('#ftHienDai').checked, dungWikimedia: $('#ftWikimedia').checked, dungNasa: $('#ftNasa').checked, cachDuAn: +$('#ftCachDuAn').value };
      if ($('#ftPexels').value.trim()) m.pexelsKey = $('#ftPexels').value.trim();
      if ($('#ftPixabay').value.trim()) m.pixabayKey = $('#ftPixabay').value.trim();
      if ($('#ftCoverr').value.trim()) m.coverrKey = $('#ftCoverr').value.trim();
      const r = await api.call('footageDatCaiDat', m);
      if (r && r.ok) { S.footage.caiDat = r.caiDat; napFootage(); toast('Đã lưu khoá và cài đặt footage'); } else toast(`Lưu lỗi: ${(r && r.loi) || '?'}`, true);
    };
    $('#ftMoFile').onclick = async () => {
      const r = await api.call('footageMoFile', { duAn: (duAnHienTai() || {}).id });
      if (!r) return;
      if (!r.ok) { toast(`Không mở được: ${r.loi}`, true); return; }
      toast(`Đã mở ${r.so} cảnh${r.loi && r.loi.length ? ` · ${r.loi.length} dòng bỏ qua` : ''}`);
    };
    $('#ftChay').onclick = async () => {
      const f = S && S.footage;
      if (!f || !f.ds) return;
      const r = await api.call(f.dangChay ? 'footageDung' : 'footageChay');
      if (r && r.ok === false) toast(r.loi || 'Không chạy được', true);
    };
    $('#ftTimLai').onclick = async () => {
      if (!await xacNhan('Tìm lại footage cho mọi cảnh?', 'Clip app đã tải chuyển vào thư mục _bo (không xoá), rồi app tìm và tải lại theo cách chấm khớp từ khoá mới. File bạn tự đặt vào thư mục và cảnh đã Bỏ giữ nguyên.', 'Tìm lại')) return;
      const r = await api.call('footageTimLai');
      if (r && r.ok === false) toast(r.loi, true); else if (r) toast(`Tìm lại ${r.so} cảnh…`);
    };
    $('#ftXoaDs').onclick = async () => {
      if (!await xacNhan('Đóng danh sách footage?', 'File đã tải trong thư mục lưu vẫn giữ nguyên.', 'Đóng')) return;
      const r = await api.call('footageXoaDs');
      if (r && r.ok === false) toast(r.loi, true);
    };
    const goiTay = async (lenh, tham) => {
      const r = await api.call(lenh, tham);
      if (r && r.ok === false) toast(r.loi || 'Lỗi', true);
      else if (r && r.het) toast(((S.footage || {}).tay || {}).cheDo === 'loi' ? 'Hết cảnh Lỗi' : 'Mọi cảnh đã có footage');
      return r;
    };
    $('#ftTayMo').onclick = () => goiTay('footageTayMo', { trang: $('#ftTayTrang').value });
    $('#ftTayTrang').onchange = () => { const t = S.footage && S.footage.tay; if (t && t.bat) goiTay('footageTayMo', { trang: $('#ftTayTrang').value, so: t.so == null ? undefined : t.so }); };
    $('#ftTayLoi').onclick = () => goiTay('footageTayMo', { cheDo: 'loi', trang: $('#ftTayCheDoTrang').value });   // 1.9.1
    $('#ftTayTatCa').onclick = async () => {
      const d = S.footage && S.footage.ds;
      if (!d) return;
      const so = d.canh.filter((x) => x.trangThai !== 'bo').length, coClip = d.canh.filter((x) => x.trangThai === 'xong').length;
      const tenTrang = TEN_NGUON_FT[$('#ftTayCheDoTrang').value] || 'Pexels';
      if (!await xacNhan(`Tải tay toàn bộ ${so} cảnh trên ${tenTrang}?`, `App mở lần lượt trang tìm ${tenTrang} của từng cảnh (cảnh đã Bỏ thì không). Mỗi cảnh bạn chọn clip và tự bấm Download, app lưu thành số cảnh rồi mở cảnh kế.${coClip ? ` ${coClip} cảnh đã có clip: clip cũ chỉ chuyển vào thư mục _bo khi bạn tải clip mới — muốn giữ cảnh nào thì bấm Bỏ qua cảnh.` : ''}`, 'Bắt đầu')) return;
      goiTay('footageTayMo', { cheDo: 'tatCa', trang: $('#ftTayCheDoTrang').value });
    };
    $('#ftTayTuKhoa').onclick = () => goiTay('footageTayTuKhoa');
    $('#ftTayBoQua').onclick = () => goiTay('footageTayBoQua');
    $('#ftTayHien').onclick = () => goiTay('footageTayHien');
    $('#ftTayDong').onclick = () => goiTay('footageTayDong');
    $('#ftTayChep').onclick = async () => {
      const t = S.footage && S.footage.tay;
      if (!t || !t.tuKhoa) return;
      await navigator.clipboard.writeText(t.tuKhoa);
      toast(`Đã chép "${t.tuKhoa}" — dán vào ô tìm của trang`);
    };
    $('#ftChonThuMuc').onclick = () => api.call('footageChonThuMuc');
    $('#ftThuMucDuAn').onclick = async () => {   // 1.6.5
      const r = await api.call('footageThuMucDuAn', { duAn: (duAnHienTai() || {}).id });
      if (r && r.ok) toast(`Lưu vào ${r.thuMuc}`); else toast((r && r.loi) || 'Lỗi', true);
    };
    $('#ftMoThuMuc').onclick = () => { const d = S.footage && S.footage.ds; if (d) api.call('moThuMuc', { dir: d.thuMuc }); };
    for (const a of $$('#trang-footage a[data-link]')) a.onclick = (e) => { e.preventDefault(); api.call('moLink', { url: a.dataset.link }); };
    $('#trang-footage').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-ft]');
      if (!b || b.disabled) return;
      const so = +b.dataset.so;
      if (b.dataset.ft === 'xem') { api.call('moLink', { url: b.dataset.url }); return; }
      if (b.dataset.ft === 'ghiCong') {
        await navigator.clipboard.writeText(S.footage.ghiCong || '');
        toast('Đã chép phần ghi nguồn — dán vào mô tả video');
        return;
      }
      if (b.dataset.ft === 'chepSo') {
        const d = S.footage.ds;
        await navigator.clipboard.writeText(window.HD_CHUOI_SO(d.canh.filter((x) => x.trangThai === 'xong').map((x) => x.so)));
        toast('Đã chép số cảnh — dán vào nút Chọn số ở trang Tạo video');
        return;
      }
      if (b.dataset.ft === 'tay') { goiTay('footageTayMo', { trang: $('#ftTayTrang').value, so }); return; }
      const lenh = { doi: 'footageDoi', bo: 'footageBo', layLai: 'footageLayLai' }[b.dataset.ft];
      if (!lenh) return;
      b.disabled = true;
      const r = await api.call(lenh, { so });
      if (r && r.ok === false) toast(r.loi || 'Lỗi', true);
      else if (lenh === 'footageDoi') toast(`Cảnh ${so}: đã đổi clip`);
    });
  }
  /** [3,5,9,10,11] → "3, 5, 9-11" (dán được vào ô Chọn số). */
  window.HD_CHUOI_SO = (ds) => {
    const so = [...new Set(ds)].sort((a, b) => a - b), ra = [];
    for (let i = 0; i < so.length; i++) { let k = i; while (k + 1 < so.length && so[k + 1] === so[k] + 1) k++; ra.push(k > i ? `${so[i]}-${so[k]}` : String(so[i])); i = k; }
    return ra.join(', ');
  };

  // ── Âm thanh (1.9.0): hiệu ứng âm thanh theo _am_thanh.xlsx qua Freesound (CC0) / ElevenLabs (src/main/am-thanh.js) ─────
  const TT_AM = { cho: 'Chờ', tim: 'Đang tìm…', tai: 'Đang tải…', xong: 'Đã có', loi: 'Lỗi', bo: 'Đã bỏ' };
  const TEN_LOAI_AM = { CHUYEN: 'Chuyển cảnh', NHAN: 'Nhấn', DAN: 'Dẫn', SFX: 'Tiếng vật', NEN: 'Tiếng nền' };
  const TEN_NGUON_AM = { freesound: 'Freesound', elevenlabs: 'ElevenLabs', 'co-san': 'Có sẵn' };
  function napAmThanh() {
    const a = S && S.amThanh;
    if (!a) return;
    const c = a.caiDat;
    $('#amFreesound').value = ''; $('#amEleven').value = '';
    $('#amFreesound').placeholder = c.coFreesound ? `Đã có khoá …${c.freesoundDuoi} — dán khoá mới để đổi` : 'Dán khoá API Freesound';
    $('#amEleven').placeholder = c.coEleven ? `Đã có khoá …${c.elevenDuoi} — dán khoá mới để đổi` : 'Dán khoá API ElevenLabs (tuỳ chọn)';
    $('#amNguon').value = c.nguon || 'auto';
    $('#amSoBan').value = String(c.soBan || 2);
    $('#amBoQua').checked = c.boQuaDaCo !== false;
    if (document.activeElement !== $('#amCachDuAn')) $('#amCachDuAn').value = String(c.cachDuAn != null ? c.cachDuAn : 7);
    veAmThanh();
  }
  function veAmThanh() {
    const a = S && S.amThanh;
    if (!a) return;
    const c = a.caiDat, d = a.ds;
    $('#amFreesoundGhi').textContent = c.coFreesound ? `✓ Đã lưu khoá (…${c.freesoundDuoi}).` : 'Chưa có khoá.';
    $('#amElevenGhi').textContent = c.coEleven ? `✓ Đã lưu khoá (…${c.elevenDuoi}).` : 'Chưa có khoá.';
    const ls = a.lichSu || {};
    $('#amLichSuGhi').textContent = !ls.cachDuAn ? 'Đang tắt.' : ls.soTieng ? `Đang tránh ${ls.soTieng} tiếng của các dự án gần nhất.` : 'Chưa có tiếng nào của dự án khác.';
    $('#amTenDs').textContent = d ? ` — ${d.ten} (${d.muc.length} tiếng)` : '';
    if (document.activeElement !== $('#amThuMuc')) $('#amThuMuc').value = d ? d.thuMuc : '';
    for (const id of ['#amChonThuMuc', '#amMoThuMuc']) $(id).disabled = !d;
    $('#amXoaDs').disabled = !d || !!a.dangChay;
    $('#amMoFile').disabled = !!a.dangChay;
    const nut = $('#amChay');
    nut.disabled = !d;
    nut.classList.toggle('dung', !!a.dangChay);
    datHtml(nut, a.dangChay ? `${ic('pause')}<span>Dừng</span>` : `${ic('download')}<span>Tải âm thanh</span>`);
    if (!d) {
      datHtml($('#amTomTat'), '');
      datHtml($('#amBang'), `<div class="ft-trong">Chưa mở danh sách. Bấm <b>Mở file âm thanh…</b> và chọn file <code>&lt;tên&gt;_am_thanh.xlsx</code> (sheet <code>AM THANH</code>: cột <code>scene</code>, <code>loai</code>, <code>am_thanh</code>, <code>tu_khoa</code>…).</div>`);
      return;
    }
    const dem = (t) => d.muc.filter((x) => x.trangThai === t).length;
    const soFile = d.muc.reduce((s2, m) => s2 + (m.trangThai === 'xong' ? (m.ban || []).length : 0), 0);
    datHtml($('#amTomTat'),
      `<span>Đã có <b>${dem('xong')}</b>/${d.muc.length} tiếng${soFile ? ` · ${soFile} file` : ''}</span>` +
      (dem('loi') ? `<span class="do">Lỗi ${dem('loi')}</span>` : '') + (dem('bo') ? `<span>Đã bỏ ${dem('bo')}</span>` : '') +
      (d.boQuaDong ? `<span class="mo">${d.boQuaDong} dòng nối / ngắt nhạc (CapCut Draft Studio tự làm)</span>` : '') +
      ((d.loiDoc || []).length ? `<span class="do" title="${esc(d.loiDoc.join('\n'))}">${d.loiDoc.length} dòng trong file bị bỏ qua (rê chuột để xem)</span>` : ''));
    datHtml($('#amBang'), d.muc.map((m) => {
      const ban = (m.ban || []).map((b) => `<div class="am-ban"><b>${esc(TEN_NGUON_AM[b.nguon] || b.nguon)}</b>${b.tacGia && b.nguon === 'freesound' ? ` · ${esc(b.tacGia)}` : ''}${b.giay ? ` · ${b.giay}s` : ''}<br><small title="${esc(b.ten || '')}">${esc(String(b.tep || '').split(/[\\/]/).pop())}${b.nguon === 'freesound' ? ' · CC0' : ''}</small></div>`).join('');
      const nutAm = [
        m.trangThai !== 'bo' ? `<button class="nut-vien nho" data-am="doi" data-khoa="${esc(m.khoa)}" title="File cũ vào _bo, lấy tiếng khác"${a.dangChay ? ' disabled' : ''}>${ic('refresh-cw')}${m.trangThai === 'loi' ? 'Thử lại' : 'Đổi tiếng'}</button>` : '',
        (m.ban || []).some((b) => b.trang) ? `<button class="nut-vien nho" data-am="xem" data-url="${esc(m.ban.find((b) => b.trang).trang)}" title="Mở trang gốc của tiếng">${ic('external-link')}</button>` : '',
        m.trangThai === 'xong' ? `<button class="nut-vien nho" data-am="bo" data-khoa="${esc(m.khoa)}" title="Không dùng tiếng này (file vào _bo)"${a.dangChay ? ' disabled' : ''}>${ic('x')}Bỏ</button>` : '',
        m.trangThai === 'bo' ? `<button class="nut-vien nho" data-am="layLai" data-khoa="${esc(m.khoa)}">${ic('rotate-ccw')}Lấy lại</button>` : ''
      ].join('');
      const so = window.HD_CHUOI_SO ? window.HD_CHUOI_SO(m.canh) : m.canh.join(', ');
      return `<div class="am-dong tt-${m.trangThai}"><div class="am-canh" title="Cảnh dùng tiếng này">${esc(so)}</div>` +
        `<div class="am-loai"><span class="am-the am-${esc(m.loai)}">${esc(TEN_LOAI_AM[m.loai] || m.loai)}</span></div>` +
        `<div class="ft-tu"><span><b>${esc(m.ten)}</b>${m.tuKhoa.length > 1 ? ` · ${esc(m.tuKhoa.slice(1).join(' · '))}` : ''}</span>${m.moTa ? `<small>${esc(m.moTa)}</small>` : ''}</div>` +
        `<div class="ft-tt"><span class="the-tt">${TT_AM[m.trangThai] || m.trangThai}</span>${m.loi ? `<small class="do">${esc(m.loi)}</small>` : ''}</div>` +
        `<div class="am-k">${ban}</div><div class="ft-nut">${nutAm}</div></div>`;
    }).join(''));
  }
  function ganAmThanh() {
    $('#amLuuKhoa').onclick = async () => {
      const m = { nguon: $('#amNguon').value, soBan: +$('#amSoBan').value, boQuaDaCo: $('#amBoQua').checked, cachDuAn: +$('#amCachDuAn').value };
      if ($('#amFreesound').value.trim()) m.freesoundKey = $('#amFreesound').value.trim();
      if ($('#amEleven').value.trim()) m.elevenKey = $('#amEleven').value.trim();
      const r = await api.call('amDatCaiDat', m);
      if (r && r.ok) { S.amThanh.caiDat = r.caiDat; napAmThanh(); toast('Đã lưu khoá và cài đặt âm thanh'); } else toast(`Lưu lỗi: ${(r && r.loi) || '?'}`, true);
    };
    $('#amMoFile').onclick = async () => {
      const r = await api.call('amMoFile');
      if (!r) return;
      if (!r.ok) { toast(`Không mở được: ${r.loi}`, true); return; }
      toast(`Đã mở ${r.so} tiếng${r.loi && r.loi.length ? ` · ${r.loi.length} dòng lỗi` : ''}`);
    };
    $('#amChay').onclick = async () => {
      const a = S && S.amThanh;
      if (!a || !a.ds) return;
      const r = await api.call(a.dangChay ? 'amDung' : 'amChay');
      if (r && r.ok === false) toast(r.loi || 'Không chạy được', true);
    };
    $('#amXoaDs').onclick = async () => {
      if (!await xacNhan('Đóng danh sách âm thanh?', 'File đã tải trong thư mục SFX vẫn giữ nguyên.', 'Đóng')) return;
      const r = await api.call('amXoaDs');
      if (r && r.ok === false) toast(r.loi, true);
    };
    $('#amChonThuMuc').onclick = () => api.call('amChonThuMuc');
    $('#amMoThuMuc').onclick = () => { const d = S.amThanh && S.amThanh.ds; if (d) api.call('moThuMuc', { dir: d.thuMuc }); };
    for (const el of $$('#trang-amthanh a[data-link]')) el.onclick = (e) => { e.preventDefault(); api.call('moLink', { url: el.dataset.link }); };
    $('#trang-amthanh').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-am]');
      if (!b || b.disabled) return;
      if (b.dataset.am === 'xem') { api.call('moLink', { url: b.dataset.url }); return; }
      const lenh = { doi: 'amDoi', bo: 'amBo', layLai: 'amLayLai' }[b.dataset.am];
      if (!lenh) return;
      b.disabled = true;
      const r = await api.call(lenh, { khoa: b.dataset.khoa });
      if (r && r.ok === false) toast(r.loi || 'Lỗi', true);
      else if (lenh === 'amDoi') toast(`Đã đổi tiếng "${b.dataset.khoa}"`);
    });
  }

  // ── Motion (1.7.0): video motion graphic theo cảnh bằng Remotion (src/main/motion.js) ─────────────
  const TT_MOTION = { cho: 'Chờ', dang: 'Đang vẽ…', xong: 'Đã có', loi: 'Lỗi', bo: 'Đã bỏ' };
  /** Tóm tắt nội dung của một cảnh theo mẫu (để nhận ra cảnh trong danh sách). */
  function tomTatMotion(x) {
    const p = x.props || {};
    if (x.mau === 'BAN_DO') return (p.diem || []).map((d) => d.ten).join(p.tuyen ? ' → ' : ' · ');
    if (x.mau === 'DONG_THOI_GIAN') return (p.suKien || []).map((e) => `${e.hienTai ? '★ ' : ''}${e.nam}${e.nam && e.ten ? ' ' : ''}${e.ten}`).join(' · ');
    if (x.mau === 'CAU_KINH') return `“${String(p.cau || '').replace(/\*/g, '')}”${p.tham ? ` — ${p.tham}` : ''}`;
    if (x.mau === 'PHA_HE') return (p.nut || []).map((n) => n.ten).join(', ');
    if (x.mau === 'SO_SANH') return `${(p.trai || {}).tieuDe || ''} ⇄ ${(p.phai || {}).tieuDe || ''}: ${((p.trai || {}).dong || []).length} dòng`;
    return '';
  }
  function napMotion() {
    const m = S && S.motion;
    if (!m) return;
    const c = m.caiDat;
    $('#mtRong').value = String(c.rong);
    $('#mtFps').value = String(c.fps);
    $('#mtDuoi').value = String(c.duoi);
    $('#mtMau').value = c.mau;
    $('#mtGiaoDien').value = c.giaoDien || '';
    $('#mtThay').checked = c.thayVideoCu !== false;
    veMotion();
  }
  function veMotion() {
    const m = S && S.motion;
    if (!m) return;
    const d = m.ds;
    $('#mtTenDs').textContent = d ? ` — ${d.ten} (${d.canh.length} cảnh)` : '';
    const gdf = d && d.giaoDien && d.giaoDien.bo;
    $('#mtGiaoDienGhi').textContent = gdf
      ? `File chọn: ${(m.giaoDien || {})[gdf] || gdf}${d.giaoDien.mau ? ' · màu nhấn ' + d.giaoDien.mau : ''}${m.caiDat.giaoDien ? ' — đang dùng giao diện chọn ở đây' : ''}.`
      : 'Phông, màu chữ, cách làm nền ảnh — mỗi video một kiểu, trùng tên với bộ giao diện đồ họa chữ của CapCut Draft Studio.';
    if (document.activeElement !== $('#mtGoc')) $('#mtGoc').value = d ? d.goc : '';
    if (document.activeElement !== $('#mtThuMuc')) $('#mtThuMuc').value = d ? (d.thuMucVideo || `${d.goc}${d.goc.includes('\\') ? '\\' : '/'}Videos`) : '';
    for (const id of ['#mtChonGoc', '#mtMoGoc', '#mtChonThuMuc', '#mtMoThuMuc', '#mtThuMucMacDinh', '#mtXoaDs', '#mtQuet']) $(id).disabled = !d || (!!m.dangChay && id !== '#mtMoGoc' && id !== '#mtMoThuMuc');
    $('#mtThuMucMacDinh').disabled = !d || !d.thuMucVideo || !!m.dangChay;
    const nut = $('#mtChay');
    nut.disabled = !d;
    nut.classList.toggle('dung', !!m.dangChay);
    datHtml(nut, m.dangChay ? `${ic('pause')}<span>Dừng</span>` : `${ic('play')}<span>Tạo video</span>`);
    datHtml($('#mtTrinh'), m.taiTrinhDuyet != null ? `${ic('download')}Đang tải trình vẽ của Remotion (lần đầu): <b>${m.taiTrinhDuyet}%</b>`
      : m.trinhDuyet ? `<span class="mo">Trình vẽ: ${esc(m.trinhDuyet)}</span>` : '');
    if (!d) {
      datHtml($('#mtTomTat'), '');
      datHtml($('#mtBang'), `<div class="ft-trong">Chưa mở danh sách. Bấm <b>Mở file motion…</b> và chọn file <code>&lt;tên&gt;_motion.xlsx</code> (cột <code>scene</code>, <code>mau</code>, <code>tieu_de</code>, <code>noi_dung</code>, <code>phu</code>…). Nhờ skill chia cảnh xuất file này cho những cảnh nên làm bằng motion graphic.</div>`);
      return;
    }
    const dem = (t) => d.canh.filter((x) => x.trangThai === t).length;
    const coFile = d.canh.filter((x) => x.trangThai === 'xong').map((x) => x.so);
    const thieuAnh = d.canh.filter((x) => !x.anh).length, thieuAm = d.canh.filter((x) => !x.amThanh).length;
    datHtml($('#mtTomTat'),
      `<span>Đã có <b>${dem('xong')}</b>/${d.canh.length}</span>` +
      (dem('loi') ? `<span class="do">Lỗi ${dem('loi')}</span>` : '') + (dem('bo') ? `<span>Đã bỏ ${dem('bo')}</span>` : '') +
      (thieuAnh ? `<span title="Cảnh chưa có ảnh dùng nền tối">${thieuAnh} cảnh chưa có ảnh</span>` : '') +
      (thieuAm ? `<span title="Cảnh chưa có giọng đọc dùng số giây trong file (cột giay) hoặc độ dài mặc định của mẫu">${thieuAm} cảnh chưa có giọng đọc</span>` : '') +
      (coFile.length ? `<span class="ft-so" title="Dán vào nút Chọn số ở trang Tạo video để dừng / bỏ video AI của các cảnh này">Cảnh dùng motion: <code>${esc(window.HD_CHUOI_SO(coFile))}</code> <button class="nut-vien nho" data-mt="chepSo">${ic('copy')}Chép số</button></span>` : '') +
      ((d.loiDoc || []).length ? `<div class="mt-loi-doc do"><b>${d.loiDoc.length} dòng trong file bị bỏ qua — sửa file rồi mở lại:</b>${d.loiDoc.slice(0, 5).map((l) => `<span>${esc(l)}</span>`).join('')}${d.loiDoc.length > 5 ? `<span>… và ${d.loiDoc.length - 5} dòng khác</span>` : ''}</div>` : ''));
    const tenMau = m.mau || {};
    datHtml($('#mtBang'), d.canh.map((x) => {
      const p = x.props || {};
      const tieuDe = p.tieuDe || (x.mau === 'CAU_KINH' ? p.tham : '') || '';
      const giay = x.thoiLuong > 0 ? `giọng đọc ${giayDep(x.thoiLuong)}` : x.giay ? `${giayDep(x.giay)} (theo file)` : 'mặc định';
      const tien = x.trangThai === 'dang' ? `<div class="mt-tien"><i style="width:${Math.round((x.tienDo || 0) * 100)}%"></i></div><small>${Math.round((x.tienDo || 0) * 100)}%</small>` : '';
      const nut = [
        x.trangThai === 'xong' ? `<button class="nut-vien nho" data-mt="xem" data-so="${x.so}" title="Mở video">${ic('eye')}Xem</button>` : '',
        x.trangThai !== 'bo' ? `<button class="nut-vien nho" data-mt="lamLai" data-so="${x.so}" title="Vẽ lại video của cảnh này"${m.dangChay ? ' disabled' : ''}>${ic('refresh-cw')}${x.trangThai === 'xong' ? 'Tạo lại' : 'Tạo'}</button>` : '',
        x.trangThai === 'xong' ? `<button class="nut-vien nho" data-mt="bo" data-so="${x.so}" title="Không dùng motion cho cảnh này (video chuyển vào thư mục _bo)"${m.dangChay ? ' disabled' : ''}>${ic('x')}Bỏ</button>` : '',
        x.trangThai === 'bo' ? `<button class="nut-vien nho" data-mt="layLai" data-so="${x.so}">${ic('rotate-ccw')}Lấy lại</button>` : ''
      ].join('');
      return `<div class="mt-dong tt-${x.trangThai}"><div class="ft-canh">${esc(x.canh)}</div>` +
        `<div class="mt-anh">${x.anh ? `<img loading="lazy" src="${esc(fileUrl(x.anh))}" alt="">` : `<span title="Chưa có ảnh của cảnh — nền tối">${ic('image')}</span>`}</div>` +
        `<div class="mt-nd"><div class="mt-td"><b>${esc(tenMau[x.mau] || x.mau)}</b>${tieuDe ? ` · ${esc(tieuDe)}` : ''}</div><small>${esc(tomTatMotion(x))}</small></div>` +
        `<div class="ft-can">${giay}</div>` +
        `<div class="ft-tt"><span class="the-tt">${TT_MOTION[x.trangThai] || x.trangThai}</span>${tien}${x.loi ? `<small class="do">${esc(x.loi)}</small>` : ''}</div>` +
        `<div class="ft-nut">${nut}</div></div>`;
    }).join(''));
  }
  function ganMotion() {
    $('#mtLuu').onclick = async () => {
      const r = await api.call('motionDatCaiDat', { rong: +$('#mtRong').value, fps: +$('#mtFps').value, duoi: +$('#mtDuoi').value, mau: $('#mtMau').value, giaoDien: $('#mtGiaoDien').value, thayVideoCu: $('#mtThay').checked });
      if (r && r.ok) { S.motion.caiDat = r.caiDat; napMotion(); toast('Đã lưu cài đặt motion'); } else toast(`Lưu lỗi: ${(r && r.loi) || '?'}`, true);
    };
    $('#mtMoFile').onclick = async () => {
      const r = await api.call('motionMoFile', { duAn: (duAnHienTai() || {}).id });
      if (!r) return;
      if (!r.ok) { toast(`Không mở được: ${r.loi}`, true); return; }
      toast(`Đã mở ${r.so} cảnh${r.loi && r.loi.length ? ` · ${r.loi.length} dòng bỏ qua` : ''}`);
    };
    $('#mtChay').onclick = async () => {
      const m = S && S.motion;
      if (!m || !m.ds) return;
      const r = await api.call(m.dangChay ? 'motionDung' : 'motionChay');
      if (r && r.ok === false) toast(r.loi || 'Không chạy được', true);
    };
    $('#mtQuet').onclick = async () => { await api.call('motionQuet'); toast('Đã quét lại ảnh và giọng đọc'); };
    $('#mtXoaDs').onclick = async () => {
      if (!await xacNhan('Đóng danh sách motion?', 'Video đã tạo trong thư mục lưu vẫn giữ nguyên.', 'Đóng')) return;
      const r = await api.call('motionXoaDs');
      if (r && r.ok === false) toast(r.loi, true);
    };
    $('#mtChonGoc').onclick = () => api.call('motionChonGoc');
    $('#mtMoGoc').onclick = () => { const d = S.motion && S.motion.ds; if (d) api.call('moThuMuc', { dir: d.goc }); };
    $('#mtChonThuMuc').onclick = () => api.call('motionChonThuMucVideo');
    $('#mtThuMucMacDinh').onclick = () => api.call('motionVideoMacDinh');
    $('#mtMoThuMuc').onclick = () => { if ($('#mtThuMuc').value) api.call('moThuMuc', { dir: $('#mtThuMuc').value }); };
    $('#trang-motion').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-mt]');
      if (!b || b.disabled) return;
      const so = +b.dataset.so;
      if (b.dataset.mt === 'chepSo') {
        const d = S.motion.ds;
        await navigator.clipboard.writeText(window.HD_CHUOI_SO(d.canh.filter((x) => x.trangThai === 'xong').map((x) => x.so)));
        toast('Đã chép số cảnh — dán vào nút Chọn số ở trang Tạo video');
        return;
      }
      if (b.dataset.mt === 'xem') { api.call('motionMoVideo', { so }); return; }
      if (b.dataset.mt === 'lamLai') {
        b.disabled = true;
        const r = await api.call('motionChay', { so: [so] });
        if (r && r.ok === false) toast(r.loi || 'Lỗi', true);
        return;
      }
      const lenh = { bo: 'motionBo', layLai: 'motionLayLai' }[b.dataset.mt];
      if (!lenh) return;
      b.disabled = true;
      const r = await api.call(lenh, { so });
      if (r && r.ok === false) toast(r.loi || 'Lỗi', true);
    });
  }

  // ── Dashboard (1.8.0): dự án tổng, bật / tắt từng mục, Chạy tất cả, báo cáo, hẹn giờ (src/main/dashboard.js) ──────
  const DB_ICON = { anh: 'image', video: 'video', nhac: 'music', motion: 'wand-sparkles', footage: 'film', amthanh: 'volume-2', thumbnail: 'image-plus' };
  const DB_TRANG = { anh: 'anh', video: 'video', nhac: 'nhac', motion: 'motion', footage: 'footage', amthanh: 'amthanh', thumbnail: 'anh' };
  const DB_FILE = { anh: '" - prompt anh.txt"', video: '" - prompt animation.txt"', nhac: '" - nhac flowmusic.txt"', motion: '"_motion.xlsx"', footage: '"_footage.xlsx"', amthanh: '"_am_thanh.xlsx"', thumbnail: '" - thumbnail.txt"' };
  const DB_NGAN = { anh: 'Ảnh', video: 'Video', nhac: 'Nhạc', motion: 'Motion', footage: 'Footage', amthanh: 'Âm thanh', thumbnail: 'Thumbnail' };
  /** 3725 → "1 giờ 2 phút"; 75 → "1 phút 15 giây". */
  function thoiGianDep(s) {
    s = Math.max(0, Math.round(+s || 0));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), g = s % 60;
    return h ? `${h} giờ ${m} phút` : m ? `${m} phút ${g} giây` : `${g} giây`;
  }
  const luocNgay = (t) => { const d = new Date(t); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${gioHen(t)}`; };
  function napDash() {
    const d = S && S.dashboard;
    if (!d) return;
    $('#dbDsHen').__kyHieu = null;   // veHenDash dựng lại (kể cả khi đang có hẹn mới chưa lưu)
    $('#dbDsHen').__ep = true;
    veDash();
  }
  function htmlHenDash(h) {
    const d = S.dashboard, id = h.id || '';
    const lap = (v, t) => `<option value="${v}"${(h.lap || 'ngay') === v ? ' selected' : ''}>${t}</option>`;
    const goc = [...(d.dsGoc || []).map((x) => x.goc)];
    if (h.goc && !goc.includes(h.goc)) goc.unshift(h.goc);
    return `<div class="hen${h.bat ? '' : ' tat'}" data-dh-id="${esc(id)}">
      <div class="dong-cong-tac"><div><b>${id ? 'Bật hẹn giờ' : 'Hẹn mới (chưa lưu)'}</b><span class="trang-hen" data-dh="trang"></span></div>
        <label class="cong-tac"><input type="checkbox" data-dh="bat"${h.bat ? ' checked' : ''}><span></span></label></div>
      <div class="luoi-3 db-hen-luoi">
        <label>Giờ bắt đầu<input type="time" data-dh="batDau" value="${esc(h.batDau || '22:00')}"></label>
        <label>Giờ dừng <small>(trống = chạy tới hết)</small><span class="o-gio"><input type="time" data-dh="ketThuc" value="${esc(h.ketThuc || '')}"><button class="lien-ket" data-dh="boKetThuc" title="Bỏ giờ dừng">Bỏ</button></span></label>
        <label>Lặp lại<select data-dh="lap">${lap('ngay', 'Mỗi ngày')}${lap('mot', 'Chỉ một lần')}</select></label>
        <label>Dự án tổng<select data-dh="goc">${goc.map((g) => `<option value="${esc(g)}"${g === (h.goc || d.goc) ? ' selected' : ''}>${esc(g.split(/[\\/]/).pop())}</option>`).join('')}</select></label>
      </div>
      <div class="dong-o"><button class="nut-gradient nho" data-dh="luu"><i data-icon="check"></i>Lưu hẹn giờ</button><button class="nut-vien nho" data-dh="xoa"><i data-icon="trash-2"></i>Xoá hẹn</button></div>
    </div>`;
  }
  function veHenDash() {
    const d = S.dashboard;
    const hs = d.hen || [];
    // danh sách hẹn đổi (lưu / xoá / hẹn tới giờ tự tắt…) mà không có hẹn mới đang soạn, không đang gõ → dựng lại
    const ds = $('#dbDsHen');
    const dangSoan = $$('.hen', ds).some((x) => !x.dataset.dhId) || ds.contains(document.activeElement);
    const kyHieu = hs.map((h) => `${h.id}|${h.bat}|${h.batDau}|${h.ketThuc}|${h.lap}|${h.goc}`).join(';');
    if ((ds.__ep || !dangSoan) && ds.__kyHieu !== kyHieu) {
      ds.__kyHieu = kyHieu;
      ds.__ep = false;
      ds.innerHTML = hs.map(htmlHenDash).join('');
      veIcon(ds);
    }
    const bat = hs.filter((h) => h.bat).length, dang = hs.filter((h) => h.dang).length;
    const tong = $('#dbHenTong');
    tong.className = `trang-hen${dang ? ' chay' : bat ? ' bat' : ''}`;
    tong.textContent = hs.length ? `${hs.length} hẹn${bat ? ` · ${bat} đang bật` : ''}${dang ? ' · đang chạy theo hẹn' : ''}` : '';
    for (const el of $$('#dbDsHen .hen')) {
      const id = el.dataset.dhId, h = hs.find((x) => x.id === id) || {};
      const tr = $('[data-dh="trang"]', el);
      tr.className = `trang-hen${h.dang ? ' chay' : h.bat ? ' bat' : ''}`;
      tr.textContent = !id ? '' : h.dang ? `Đang chạy theo hẹn${d.henDang && d.henDang.den ? ` · dừng ${gioHen(d.henDang.den)}` : ' · tới hết'}` : h.bat && h.lanToi ? `Lần tới: ${ngayHen(h.lanToi)} · ${h.ten}` : 'Đang tắt';
      el.classList.toggle('tat', !$('[data-dh="bat"]', el).checked);
    }
  }
  /** Một thẻ mục trên Dashboard. */
  function htmlMucDash(k, m, d) {
    const tep = (d.tep || {})[k] || { ds: [] };
    const du = m.tong > 0 && m.xong >= m.tong;
    const trangThai = !m.bat ? 'tat' : m.dangChay ? 'dang' : (d.dang && m.xongMuc) || du ? 'xong' : m.ghiChu || m.loi ? 'loi' : 'cho';
    const nhan = { tat: 'Đang tắt', dang: 'Đang chạy', xong: du ? 'Đã đủ' : 'Xong lượt này', loi: m.ghiChu ? 'Cần xem' : 'Có lỗi', cho: d.dang ? 'Chờ' : 'Sẵn sàng' }[trangThai];
    const pt = m.tong ? Math.round((m.xong / m.tong) * 100) : 0;
    const tenTep = (f) => f.split(/[\\/]/).pop();
    const oTep = !tep.ds.length ? `<span class="do">Không thấy file ${DB_FILE[k]}</span>`
      : tep.ds.length === 1 ? `<span title="${esc(tep.ds[0].tep)}">${ic('file-text')}${esc(tenTep(tep.ds[0].tep))}</span>`
        : `<select data-db="tep" data-k="${k}" title="Có ${tep.ds.length} file cùng loại — chọn file dùng">${tep.ds.map((f) => `<option value="${esc(f.tep)}"${f.tep === tep.chon ? ' selected' : ''}>${esc(f.ten)}</option>`).join('')}</select>`;
    const dem = [];
    if (['anh', 'video', 'nhac', 'thumbnail'].includes(k)) {
      if (m.cho) dem.push(`Chờ ${m.cho}`);
      if (m.chay) dem.push(`Đang chạy ${m.chay}`);
      if (m.dung) dem.push(`Đã dừng ${m.dung}`);
    } else if (m.chay) dem.push('Đang chạy');
    if (m.loi) dem.push(`<span class="do">Lỗi ${m.loi}</span>`);
    if (m.giay) dem.push(`${ic('timer')}${thoiGianDep(m.giay)}`);
    const chon = (key, ds) => `<select data-db="${key}" data-k="${k}">${ds.map(([v, t]) => `<option value="${v}"${m[key] === v ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
    const tuyChon = [];
    if (k === 'anh' || k === 'video' || k === 'thumbnail') tuyChon.push(`<label>Chạy ở${chon('nen', [['muse', 'Muse'], ['flow', 'Google Flow']])}</label>`);
    if (k === 'anh' || k === 'thumbnail') tuyChon.push(`<label>Tỷ lệ${chon('tyLe', ['16:9', '9:16', '1:1', '4:3', '3:4'].map((x) => [x, x]))}</label>`);
    const ghi = [];
    if (m.ghiChu) ghi.push(`<span class="do">${ic('triangle-alert')}${esc(m.ghiChu)}</span>`);
    if (m.loiDoc) ghi.push(`<span class="do">Không đọc được file: ${esc(m.loiDoc)}</span>`);
    if (m.canhBao) ghi.push(`<span class="vang">${esc(m.canhBao)}</span>`);
    // danh sách số dài → gọn trong <details> (giữ đóng / mở qua các lần vẽ lại)
    const chiTiet = (ma, tom, ds) => `<details data-db-mo="${k}-${ma}"${U.dbMo.has(`${k}-${ma}`) ? ' open' : ''}><summary>${tom}</summary><span class="mo">${esc(ds)}</span></details>`;
    if (k === 'video' && m.boCanh) ghi.push(chiTiet('bo', `Không tạo video AI cho ${m.soBoCanh || ''} cảnh đã có motion / footage`, m.boCanh));
    if (k === 'motion' && m.choAnh) ghi.push(`<span>${m.choAnh} cảnh chưa có ảnh — vẽ khi ảnh về</span>`);
    if (m.soThieu && m.bat) ghi.push(chiTiet('thieu', `Còn thiếu ${m.soThieu} số`, m.thieu));
    if (m.loiCuoi) ghi.push(`<span class="do" title="${esc(m.loiCuoi)}">Lỗi gần nhất: ${esc(String(m.loiCuoi).slice(0, 140))}</span>`);
    return `<div class="db-muc tt-${trangThai}" data-k="${k}">
      <div class="db-muc-dau">${ic(DB_ICON[k])}<b>${esc(m.ten)}</b><span class="the-tt">${nhan}</span>
        <label class="cong-tac" title="Bật / tắt mục ${esc(m.ten)}"><input type="checkbox" data-db="bat" data-k="${k}"${m.bat ? ' checked' : ''}><span></span></label></div>
      <div class="db-tep">${oTep}</div>
      <div class="db-tien"><i style="width:${pt}%"></i></div>
      <div class="db-so"><b>${m.xong}</b>/${m.tong} đã có${m.tong ? ` · ${pt}%` : ''}</div>
      <div class="db-dem">${dem.join(' · ') || '<span class="mo">—</span>'}</div>
      ${tuyChon.length ? `<div class="db-tuy-chon">${tuyChon.join('')}</div>` : ''}
      ${ghi.length ? `<div class="db-ghi">${ghi.join('')}</div>` : ''}
      <button class="lien-ket db-mo-trang" data-db="moTrang" data-trang="${DB_TRANG[k]}">Mở trang ${esc(TEN_TRANG[DB_TRANG[k]])} ${ic('external-link')}</button>
    </div>`;
  }
  function veDash() {
    const d = S && S.dashboard;
    if (!d) return;
    const sel = $('#dbDsGoc');
    if (document.activeElement !== sel) {
      datHtml(sel, d.dsGoc && d.dsGoc.length ? d.dsGoc.map((x) => `<option value="${esc(x.goc)}"${x.goc === d.goc ? ' selected' : ''}>${esc(x.ten)}${x.con ? '' : ' (không thấy thư mục)'} — ${esc(x.goc)}</option>`).join('')
        : '<option value="">Chưa có dự án tổng — bấm "Chọn thư mục…"</option>');
      sel.value = d.goc || '';
    }
    const dang = !!d.dang;
    sel.disabled = dang;
    $('#dbChonGoc').disabled = dang;
    $('#dbBoGoc').disabled = dang || !d.goc;
    $('#dbMoGoc').disabled = !d.goc;
    $('#dbQuet').disabled = !d.goc;
    const chay = $('#dbChay');
    chay.checked = dang;
    chay.disabled = !d.goc;
    const phu = d.phu || {};
    const tep = d.tep || {};
    datHtml($('#dbGocGhi'), !d.goc ? '' :
      `<span>Dự án của app: <b>${esc(d.tenDuAn || '—')}</b>${d.duAnThumb ? ' (+ dự án phụ cho thumbnail)' : ''}</span>` +
      (d.thuMuc ? `<span class="mo">ảnh → ${esc(d.thuMuc.anh.split(/[\\/]/).pop())} · video → ${esc(d.thuMuc.video.split(/[\\/]/).pop())} · nhạc → ${esc(d.thuMuc.nhac.split(/[\\/]/).pop())} · thumbnail → ${esc(d.thuMuc.thumbnail.split(/[\\/]/).pop())}${d.thuMuc.amthanh ? ` · âm thanh → ${esc(d.thuMuc.amthanh.split(/[\\/]/).pop())}` : ''}</span>` : '') +
      `<span class="mo">Giọng đọc (Audio): ${phu.amThanh || 0} file · TTS: ${tep.tts && tep.tts.chon ? 'có file _tts.xlsx' : 'không có'} · Overlay CapCut: ${tep.overlay && tep.overlay.chon ? 'có file _overlay.xlsx' : 'không có'}</span>` +
      (d.loiQuet ? `<span class="do">${esc(d.loiQuet)}</span>` : ''));
    const thuTu = d.thuTu || Object.keys(d.muc || {});
    const bat = thuTu.filter((k) => d.muc[k].bat);
    datHtml($('#dbTrangThai'), !d.goc ? 'Chọn dự án tổng để bắt đầu.' : dang
      ? `Đang chạy${d.dang.nguon === 'hen' ? ' theo hẹn giờ' : ''} — ${thoiGianDep(d.dang.giay)} · ${thuTu.filter((k) => d.muc[k].dangChay).map((k) => DB_NGAN[k]).join(', ') || 'đang hoàn tất'}`
      : bat.length ? `Gạt để chạy ${bat.length} mục đang bật: ${bat.map((k) => DB_NGAN[k]).join(', ')}` : 'Chưa bật mục nào');
    const tong = thuTu.filter((k) => d.muc[k].bat).reduce((a, k) => ({ xong: a.xong + d.muc[k].xong, tong: a.tong + d.muc[k].tong, loi: a.loi + d.muc[k].loi }), { xong: 0, tong: 0, loi: 0 });
    const luot = (d.luot || [])[0];
    datHtml($('#dbTongSo'), !d.goc ? '' : [
      ['timer', 'Thời gian chạy', dang ? thoiGianDep(d.dang.giay) : luot ? `${thoiGianDep(luot.giay)} (lượt trước)` : '—'],
      ['circle-check', 'Đã có (mục đang bật)', `${tong.xong}/${tong.tong}`],
      ['triangle-alert', 'Lỗi', String(tong.loi)],
      ['zap', 'Mục đang chạy', dang ? String(thuTu.filter((k) => d.muc[k].dangChay).length) : '0']
    ].map(([i, t, v]) => `<div class="db-o"><span>${ic(i)}${t}</span><b>${esc(v)}</b></div>`).join(''));
    const muc = $('#dbMuc');
    if (!muc.contains(document.activeElement) || document.activeElement.type === 'checkbox') {
      datHtml(muc, d.goc ? thuTu.map((k) => htmlMucDash(k, d.muc[k], d)).join('') : '<div class="ft-trong">Bấm <b>Chọn thư mục…</b> và chọn thư mục dự án tổng (vd <code>G:\\My Drive\\TBN_16</code>).</div>');
    }
    datHtml($('#dbLuot'), !(d.luot || []).length ? '<div class="mo">Chưa có lượt chạy nào.</div>' :
      `<div class="db-luot-dau"><span>Bắt đầu</span><span>Dự án tổng</span><span>Thời gian</span><span>Kết quả</span><span>Từng mục (đã có / tổng, + mới trong lượt)</span><span>Lỗi</span></div>` +
      d.luot.map((l) => `<div class="db-luot-dong"><span>${luocNgay(l.batDau)}${l.nguon === 'hen' ? ' ⏰' : ''}</span><span title="${esc(l.goc)}">${esc(String(l.goc).split(/[\\/]/).pop())}</span>` +
        `<span>${thoiGianDep(l.giay)}</span><span class="${l.ketQua === 'xong' ? 'xanh' : 'vang'}">${l.ketQua === 'xong' ? 'Xong' : 'Đã dừng'}</span>` +
        `<span class="db-luot-muc">${Object.entries(l.muc || {}).map(([k, x]) => `<em>${DB_NGAN[k]} ${x.xong}/${x.tong}${x.xongThem ? ` (+${x.xongThem})` : ''}${x.giay ? ` · ${thoiGianDep(x.giay)}` : ''}${x.loi ? ` · <b class="do">${x.loi} lỗi</b>` : ''}</em>`).join('')}</span>` +
        `<span class="${l.loi ? 'do' : ''}">${l.loi || 0}</span></div>`).join(''));
    veHenDash();
  }
  function ganDash() {
    $('#dbChonGoc').onclick = async () => {
      const r = await api.call('dashChonGoc', { duAn: (duAnHienTai() || {}).id });
      if (!r) return;
      if (!r.ok) { toast(r.loi, true); return; }
      toast(r.them > 1 ? `Đã thêm ${r.them} dự án tổng` : 'Đã chọn dự án tổng');
    };
    $('#dbDsGoc').onchange = async (e) => {
      if (!e.target.value) return;
      const r = await api.call('dashDatGoc', { goc: e.target.value, duAn: (duAnHienTai() || {}).id });
      if (r && !r.ok) toast(r.loi, true);
    };
    $('#dbMoGoc').onclick = () => { if (S.dashboard.goc) api.call('moThuMuc', { dir: S.dashboard.goc }); };
    $('#dbQuet').onclick = async () => { await api.call('dashQuet'); toast('Đã đọc lại thư mục dự án tổng'); };
    $('#dbBoGoc').onclick = async () => {
      const g = S.dashboard.goc;
      if (!g || !await xacNhan('Bỏ dự án tổng khỏi danh sách?', `${esc(g)}<br>File trong thư mục và dự án của app vẫn giữ nguyên.`, 'Bỏ')) return;
      const r = await api.call('dashBoGoc', { goc: g });
      if (r && !r.ok) toast(r.loi, true);
    };
    $('#dbChay').onchange = async (e) => {
      const r = await api.call(e.target.checked ? 'dashChayTatCa' : 'dashDungTatCa');
      if (r && r.ok === false) { toast(r.loi || 'Không chạy được', true); e.target.checked = !e.target.checked; }
    };
    const trang = $('#trang-dashboard');
    trang.addEventListener('toggle', (e) => {
      const el = e.target;
      if (!el.dataset || !el.dataset.dbMo) return;
      if (el.open) U.dbMo.add(el.dataset.dbMo); else U.dbMo.delete(el.dataset.dbMo);
    }, true);
    trang.addEventListener('change', async (e) => {
      const el = e.target.closest('[data-db]');
      if (!el || !el.dataset.k) return;
      const k = el.dataset.k, loai = el.dataset.db;
      const r = loai === 'tep' ? await api.call('dashChonTep', { k, tep: el.value })
        : await api.call('dashDatMuc', { k, [loai]: loai === 'bat' ? el.checked : el.value });
      if (r && r.ok === false) toast(r.loi, true);
    });
    trang.addEventListener('click', async (e) => {
      const mo = e.target.closest('[data-db="moTrang"]');
      if (mo) { diToi(mo.dataset.trang); return; }
      const b = e.target.closest('[data-dh]');
      if (!b || !['luu', 'xoa', 'boKetThuc'].includes(b.dataset.dh)) return;
      const el = b.closest('.hen'), id = el.dataset.dhId;
      const o = (k) => $(`[data-dh="${k}"]`, el);
      if (b.dataset.dh === 'boKetThuc') { o('ketThuc').value = ''; return; }
      if (b.dataset.dh === 'xoa') {
        if (!id) { el.remove(); veHenDash(); return; }
        if (!await xacNhan('Xoá hẹn giờ?', `Xoá hẹn Chạy tất cả lúc ${esc(o('batDau').value)}.`, 'Xoá', true)) return;
        const r = await api.call('dashXoaHen', { id });
        if (!r || !r.ok) { toast((r && r.loi) || 'Không xoá được', true); return; }
        S.dashboard.hen = S.dashboard.hen.filter((h) => h.id !== id);
        napDash();
        toast('Đã xoá hẹn giờ');
        return;
      }
      const h = { bat: o('bat').checked, batDau: o('batDau').value, ketThuc: o('ketThuc').value, lap: o('lap').value, goc: o('goc') ? o('goc').value : '' };
      if (!h.batDau) { toast('Chọn giờ bắt đầu', true); return; }
      if (id) h.id = id;
      const r = await api.call('dashDatHen', h);
      if (!r || !r.ok) { toast((r && r.loi) || 'Không lưu được hẹn giờ', true); return; }
      const cu = S.dashboard.hen.find((x) => x.id === r.hen.id);
      S.dashboard.hen = cu ? S.dashboard.hen.map((x) => (x === cu ? { ...cu, ...r.hen } : x)) : [...S.dashboard.hen, r.hen];
      napDash();
      toast(h.bat ? `Đã hẹn Chạy tất cả lúc ${r.hen.batDau}${r.hen.ketThuc ? `, dừng ${r.hen.ketThuc}` : ''}` : 'Đã tắt hẹn giờ');
    });
    $('#dbThemHen').onclick = () => {
      if (!S.dashboard.goc) { toast('Chọn dự án tổng trước', true); return; }
      $('#dbDsHen').insertAdjacentHTML('beforeend', htmlHenDash({ bat: true, batDau: '22:00', lap: 'ngay', goc: S.dashboard.goc }));
      veIcon($('#dbDsHen')); veHenDash();
    };
  }

  // ── Khởi động ────────────────────────────────────────────────────────────
  veIcon(document);
  ganSuKien();
  ganFootage();
  ganAmThanh();
  ganMotion();
  ganDash();
  // 1.4.14: hàng đợi tới theo phần đổi (s.goiViec) — ghép vào bản đang có; gói lệch bản thì xin lại bản đủ.
  let xinDu = null;
  const nhanGoi = (s) => {
    const k = HD.ghepGoiViec(U.khoViec, s.goiViec);
    if (!k) { xinBanDu(); return false; }
    U.khoViec = k;
    s.viec = k.ds; delete s.goiViec;
    S = s;
    S.nhanLuc = s.luc || Date.now();
    return true;
  };
  const xinBanDu = () => xinDu || (xinDu = api.call('trangThaiDu').then((s) => {
    xinDu = null;
    const dau = !S;
    if (!nhanGoi(s)) return;
    apDuAn();
    if (dau) { for (const d of s.nhatKy || []) themLog(d); diToi(TEN_TRANG[U.trang] ? U.trang : 'anh'); } else ve();
  }));
  api.onState((s) => {
    if (!S) return;   // chưa có bản đủ đầu tiên
    if (!nhanGoi(s)) return;
    apDuAn();
    ve();
    if (U.trang === 'caidat') veCapNhat();
  });
  api.onLog(themLog);
  xinBanDu();
  // Thanh tiến độ + đồng hồ dự án mỗi giây. 1.4.5: cửa sổ thu nhỏ / bị che hết (document.hidden) thì bỏ qua cho
  // đỡ CPU, hiện lại thì vẽ ngay một lần.
  const moiGiay = () => { capNhatTienDo(); if (S) veDongHo(); };
  setInterval(() => { if (!document.hidden) moiGiay(); }, 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) moiGiay(); });
})();
