'use strict';
// ============================================================================
//  AI Automation Studio — tiến trình chính (Electron)
//  Gộp Muse Automation Studio + Flow Automation Studio: MỘT hàng đợi chung,
//  hai nền tảng. Cửa sổ giao diện + các luồng chạy ngầm (mỗi luồng một cửa sổ
//  ẩn trong phiên của tài khoản: muse.ai hoặc Google Flow) + đăng nhập + file
//  + cập nhật. Phần "background" của engine Flow nằm ở src/flow/may-flow.js.
// ============================================================================

const { app, BrowserWindow, WebContentsView, ipcMain, session, dialog, shell, net, powerSaveBlocker } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn, execFile } = require('child_process');

const pkg = require('./package.json');
const { Store } = require('./src/main/store');
const { QuanLyTaiKhoan, idNhac } = require('./src/main/tai-khoan');
const { DieuPhoi } = require('./src/main/dieu-phoi');
const { Luong } = require('./src/main/luong');
const { LuongNhac } = require('./src/main/luong-nhac');
const { BoCapNhat, layRepo } = require('./src/main/cap-nhat');
const hd = require('./src/main/hang-doi');
const { QuanLyTabFlow, FLOW_URL } = require('./src/flow/tab-flow');
const { taoMayFlow } = require('./src/flow/may-flow');
const { LuongFlow } = require('./src/flow/luong-flow');
const { DownloadManager } = require('./src/flow/main/downloads');
const { locVeoSettings } = require('./src/flow/main/kiem-truoc');
const { xoaDuAnFlow } = require('./src/flow/main/xoa-du-an');
const { xoaChatChuotThat, nenThuChuotThat } = require('./src/main/xoa-chat-muse');
const { chepLenDrive, timThuMucDrive, thuMucDich, tenThuMucDuAn } = require('./src/main/drive');
const { DriveWeb } = require('./src/main/drive-web');
const { ensureDebugger } = require('./src/flow/main/paste');
const DD = require('./src/main/don-dep');   // 1.4.12 dọn dữ liệu thừa (khác donDep = dọn chat / dự án Flow)
const { QuanLyFootage } = require('./src/main/footage');   // 1.6.0 tải footage theo cảnh (Pexels, Pixabay; 1.10.0: Coverr, Wikimedia, NASA)
const { taiVaCat } = require('./src/main/footage-cat');    // 1.10.0 cắt phim Wikimedia / NASA thành MP4
const { QuanLyMotion, taoTienTrinhCon } = require('./src/main/motion');   // 1.7.0 video motion graphic theo cảnh (Remotion)
const { QuanLyDashboard } = require('./src/main/dashboard');   // 1.8.0 Dashboard: chạy cả quy trình của một dự án tổng
const { QuanLyAmThanh } = require('./src/main/am-thanh');   // 1.9.0 tải hiệu ứng âm thanh theo _am_thanh.xlsx (Freesound / ElevenLabs)

// Thư mục dữ liệu riêng (phiên đăng nhập, cài đặt, hàng đợi) — PHẢI trước whenReady.
app.setPath('userData', process.env.MUSE_DATA_DIR ||
  path.join(app.getPath('appData'), 'AIAutomationStudio'));

const GOC_MUSE = (process.env.MUSE_URL || 'https://muse.ai').replace(/\/$/, '');
const NGUON_TRANG = fs.readFileSync(path.join(__dirname, 'src/inject/muse-trang.js'), 'utf8');
// 1.5.0: mục Tạo nhạc chạy trên Google Flow Music — luồng mở trang chủ (= phiên chat mới).
const NHAC_URL = process.env.NHAC_URL || 'https://www.flowmusic.app/';
// 1.4.0: Google Drive (tài khoản nền 'drive' — chỉ để tải kết quả lên Drive). Bài kiểm: trang Drive giả.
const DRIVE_GOC = (process.env.DRIVE_URL || 'https://drive.google.com').replace(/\/$/, '');
const NGUON_NHAC = fs.readFileSync(path.join(__dirname, 'src/inject/nhac-trang.js'), 'utf8');
const DUOI_ANH = /\.(png|jpe?g|webp|gif|bmp)$/i;
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp' };

let win = null;
let store, storeFlow, taiKhoan, dieuPhoi, capNhat, tabsFlow, mayFlow, taiVeFlow, footage, motion, dashboard, amThanh;
const nhatKy = [];
let henBao = null;
let soDongGhi = 0;

// ── Nhật ký + đẩy trạng thái cho giao diện ─────────────────────────────────
// 1.4.0: dòng nhật ký gom lại, ghi file mỗi 0,5 s (bất đồng bộ) — trước đây MỖI dòng là một lần ghi đĩa đồng bộ, chặn
// tiến trình chính (engine Flow ghi hàng chục dòng mỗi phút mỗi tab). Thoát app thì ghi nốt (ghiNhatKyNgay).
let choGhiLog = [];
let henGhiLog = null;
let dangGhiLog = Promise.resolve();
const tepNhatKy = () => path.join(app.getPath('userData'), 'nhat-ky.txt');
function ghiNhatKy() {
  henGhiLog = null;
  if (!choGhiLog.length) return;
  const chu = choGhiLog.join('');
  const soDong = choGhiLog.length;
  choGhiLog = [];
  dangGhiLog = dangGhiLog.then(async () => {
    try {
      const tep = tepNhatKy();
      // 1.3.4: file nhật ký không phình mãi — quá 20 MB thì đổi thành nhat-ky-cu.txt (giữ 1 bản cũ) rồi ghi file mới.
      if (Math.floor((soDongGhi - soDong) / 500) !== Math.floor(soDongGhi / 500) && (await fs.promises.stat(tep).catch(() => ({ size: 0 }))).size > 20 * 1024 * 1024) {
        await fs.promises.rename(tep, path.join(app.getPath('userData'), 'nhat-ky-cu.txt'));
      }
      await fs.promises.appendFile(tep, chu);
    } catch (_) {}
  });
}
function ghiNhatKyNgay() {
  clearTimeout(henGhiLog); henGhiLog = null;
  if (!choGhiLog.length) return;
  try { fs.appendFileSync(tepNhatKy(), choGhiLog.join('')); } catch (_) {}
  choGhiLog = [];
}
function log(muc, chu) {
  const dong = { t: Date.now(), muc, chu: String(chu) };
  nhatKy.push(dong);
  if (nhatKy.length > 800) nhatKy.splice(0, nhatKy.length - 800);
  soDongGhi++;
  choGhiLog.push(`${new Date(dong.t).toISOString()} [${muc}] ${dong.chu}\n`);
  if (!henGhiLog) henGhiLog = setTimeout(ghiNhatKy, 500);
  if (win && !win.isDestroyed()) win.webContents.send('log', dong);
}

/**
 * Báo trạng thái cho giao diện, gom 250 ms. 1.4.0: hàng đợi lớn thì gom thưa hơn (mỗi lần báo là gửi cả hàng đợi và
 * giao diện vẽ lại — 2.000 việc ≈ 0,75 s, tối đa 1 s); cửa sổ đang thu nhỏ thì thôi báo, mở lại thì báo ngay.
 */
let boLoBao = false;
const nhipBao = () => Math.min(1000, 250 + Math.floor(((dieuPhoi && dieuPhoi.viec.length) || 0) / 4));
function baoTrangThai() {
  if (henBao) return;
  henBao = setTimeout(() => {
    henBao = null;
    if (!win || win.isDestroyed() || !dieuPhoi) return;
    if (win.isMinimized()) { boLoBao = true; return; }
    boLoBao = false;
    win.webContents.send('state', trangThaiGui());
  }, win && !win.isDestroyed() && !win.isFocused() ? Math.max(2000, nhipBao()) : nhipBao());
}
/** 1.4.4: cửa sổ app quay lại tiêu điểm → báo ngay (lúc không dùng app thì chỉ báo 2 giây một lần, bớt CPU). */
function baoNgay() {
  if (henBao) { clearTimeout(henBao); henBao = null; }
  if (!win || win.isDestroyed() || !dieuPhoi || win.isMinimized()) return;
  boLoBao = false;
  win.webContents.send('state', trangThaiGui());
}

/**
 * 1.3.4 — Ghi RAM của app vào nhật ký (mỗi 10 phút khi đang chạy) theo TỪNG phần: giao diện, lõi app, GPU, từng
 * luồng Muse / Flow Music, từng tab Flow. Người dùng gửi nhật ký là biết phần nào ngốn RAM, không phải đoán từ Task Manager.
 */
function docRam() {
  const nhan = new Map();
  const gan = (wc, ten) => { try { if (wc && !wc.isDestroyed()) nhan.set(wc.getOSProcessId(), ten); } catch (_) {} };
  if (win && !win.isDestroyed()) gan(win.webContents, 'giao diện');
  const ngan = (id) => { const p = String(id).split(' · '); return p.length > 2 ? `${p[0]} · ${p[p.length - 1]}` : String(id); };
  for (const [l, w] of viewCuaLuong) if (w && !w.isDestroyed()) gan(w.webContents, ngan(l.id));
  for (const t of (tabsFlow && tabsFlow.tabs) || []) { try { gan(t.view.webContents, `Flow ${t.id}`); } catch (_) {} }
  if (dangNhap) { try { gan(dangNhap.view.webContents, 'khung đăng nhập'); } catch (_) {} }
  const phan = new Map(), cpu = new Map();
  let tong = 0, tongCpu = 0;
  for (const m of app.getAppMetrics()) {
    const kb = (m.memory && m.memory.workingSetSize) || 0;
    tong += kb;
    const ten = nhan.get(m.pid) || (m.type === 'Browser' ? 'lõi app' : m.type === 'GPU' ? 'GPU' : 'khác');
    phan.set(ten, (phan.get(ten) || 0) + kb);
    // 1.4.4: CPU trung bình từ lần đọc trước (100 = một nhân chạy hết sức) → quy ra % cả máy.
    const c = (m.cpu && m.cpu.percentCPUUsage) || 0;
    tongCpu += c;
    cpu.set(ten, (cpu.get(ten) || 0) + c);
  }
  const nhan1 = Math.max(1, os.cpus().length);
  return { tong, phan: [...phan.entries()].sort((a, b) => b[1] - a[1]),
    cpu: tongCpu / nhan1, cpuPhan: [...cpu.entries()].map(([t, c]) => [t, c / nhan1]).sort((a, b) => b[1] - a[1]) };
}
function baoRam() {
  const { tong, phan, cpu, cpuPhan } = docRam();
  const gb = (kb) => (kb / 1048576).toFixed(1).replace('.', ',');
  const soTrang = phan.filter(([t]) => /· L\d+$|^Flow /.test(t)).length;
  log(tong > 6 * 1048576 ? 'warning' : 'info', `🧠 RAM app: ${gb(tong)} GB — ${phan.slice(0, 10).map(([t, kb]) => `${t} ${gb(kb)}`).join(' · ')}` +
    (tong > 6 * 1048576 && soTrang > 2 ? ` — ${soTrang} trang Muse/Flow chạy cùng lúc, mỗi trang thường 1–1,5 GB: máy chậm thì giảm số luồng / tab mỗi tài khoản.` : ''));
  // 1.4.4: CPU từng phần (trung bình từ lần ghi trước) — biết chắc phần nào ngốn CPU.
  const pt = (x) => `${Math.round(x)}%`;
  log(cpu > 70 ? 'warning' : 'info', `⚙ CPU app: ${pt(cpu)} cả máy — ${cpuPhan.filter(([, c]) => c >= 0.5).slice(0, 10).map(([t, c]) => `${t} ${pt(c)}`).join(' · ') || 'gần như không dùng'}` +
    (cpu > 70 && soTrang > 1 ? ` — ${soTrang} trang Muse/Flow chạy cùng lúc: máy nóng / chậm thì giảm "Chạy cùng lúc" hoặc số luồng / tab mỗi tài khoản.` : ''));
}

/** 1.4.14: hàng đợi gửi giao diện theo phần đổi (HD.taoGoiViec); `du` = gửi bản đủ (giao diện mới mở / xin lại). */
const goiViec = hd.taoGoiViec();
function trangThaiGui(du) {
  const s = trangThai();
  s.goiViec = goiViec.lay(s.viec, du);
  delete s.viec;
  return s;
}
function trangThai() {
  return {
    ...dieuPhoi.trangThai(),
    taiKhoan: taiKhoan.list(),
    capNhat: capNhat ? capNhat.trangThai() : null,
    phienBan: pkg.version,
    ramMayGB: Math.round(os.totalmem() / 1073741824 * 10) / 10,   // 1.4.13: gợi ý ô RAM tối đa
    nenTang: process.platform,
    footage: footage ? footage.trangThai() : null,   // 1.6.0
    amThanh: amThanh ? amThanh.trangThai() : null,   // 1.9.0
    motion: motion ? motion.trangThai() : null,      // 1.7.0
    dashboard: dashboard ? dashboard.trangThai() : null,   // 1.8.0
    dangNhap: dangNhap ? { id: dangNhap.id, khung: dangNhap.view.getBounds() } : null
  };
}

// ── Phiên theo tài khoản ──────────────────────────────────────────────────
const daCauHinh = new Set();
function phien(tk) {
  const ses = session.fromPartition(tk.partition);
  if (!daCauHinh.has(tk.partition)) {
    daCauHinh.add(tk.partition);
    if (tk.nen === 'drive') {
      // 1.4.0 Google Drive: đăng nhập Google như phiên Flow — giữ nguyên user agent thật của app (bỏ chữ "Electron"
      // thì Google báo "trình duyệt không an toàn", lỗi đã gặp 15/10/2026). Không tải gì về qua phiên này.
    } else if (tk.nen === 'flow' || tk.nen === 'fmusic') {
      // Google Flow: giữ nguyên phiên như Flow Automation Studio (đã chạy thật). Tải về theo TỪNG
      // tab: Electron đưa webContents vào will-download nên biết chắc file nào của tab nào.
      // 1.5.0: Flow Music dùng CHUNG phiên này (cùng tài khoản Google, user agent thật — bỏ chữ "Electron"
      // thì Google không cho đăng nhập). File nhạc do cửa sổ Flow Music tải thì ganTaiNhac nhận, phần Flow bỏ qua.
      taiVeFlow.attach(ses);
      ganTaiNhac(ses);
    } else {
      // Muse (đăng nhập Meta): bỏ chữ "Electron/…" khỏi user agent — đã chạy thật từ Muse Automation Studio.
      // Xin Muse giao diện tiếng Anh (nhãn đã đo); Muse vẫn hiện tiếng Việt thì muse-trang.js cũng hiểu.
      ses.setUserAgent(ses.getUserAgent().replace(/\s(Electron|AIAutomationStudio|ai-automation-studio|MuseAutomationStudio|muse-automation-studio)\/\S+/gi, ''), 'en-US,en');
      ganTaiMuse(ses);   // 1.5.4: ảnh gốc tải bằng nút ↓ của trình xem ảnh Muse
    }
  }
  return ses;
}

/**
 * Tải về của luồng Flow Music: luồng đăng ký chờ trước khi bấm MP3 (theo webContents của cửa sổ luồng),
 * will-download của phiên đó lưu file vào thư mục tạm rồi báo đường dẫn. Phiên này dùng chung với tab Flow:
 * tải của tab Flow không ai chờ ở đây thì để phần tải về của Flow lo (taiVeFlow bỏ qua wc có trong bangNhac).
 */
const choTaiNhac = new Map();   // webContents.id → { thuMuc, xong(kq) }
const wcNhac = new Set();       // webContents.id của mọi cửa sổ Flow Music (tải của chúng không phải của tab Flow)
function ganTaiNhac(ses) {
  ses.on('will-download', (_e, item, wc) => {
    const c = wc && choTaiNhac.get(wc.id);
    if (!c) return;
    choTaiNhac.delete(wc.id);
    c.batDau();
    fs.mkdirSync(c.thuMuc, { recursive: true });
    const ten = slugThuMuc(item.getFilename().replace(/\.[^.]+$/, '')) || 'nhac';
    const duoi = (item.getFilename().match(/\.[a-z0-9]{2,4}$/i) || ['.mp3'])[0];
    const p = path.join(c.thuMuc, `${Date.now()}-${ten}${duoi}`);
    item.setSavePath(p);
    item.once('done', (_ev, st) => {
      const mime = hd.mimeTuDuoi(p);
      c.xong(st === 'completed' ? { ok: true, duongDan: p, mime: /octet/.test(mime) ? item.getMimeType() || 'audio/mpeg' : mime }
        : { ok: false, loi: `Tải file từ Flow Music không xong (${st})` });
    });
  });
}
function choTaiVeNhac(wc, ms) {
  let hen = null, daBatDau = false;
  const hua = new Promise((res) => {
    hen = setTimeout(() => { choTaiNhac.delete(wc.id); res({ ok: false, hetGio: true }); }, ms);
    choTaiNhac.set(wc.id, {
      thuMuc: path.join(app.getPath('userData'), 'nhac-tai-tam'),
      batDau: () => { daBatDau = true; clearTimeout(hen); },   // đã bắt đầu tải → chờ tới khi xong, không cắt giữa chừng
      xong: res
    });
  });
  return { hua, huy: () => { clearTimeout(hen); choTaiNhac.delete(wc.id); }, daBatDau: () => daBatDau };
}

/**
 * 1.5.4 — Ảnh gốc Muse tải bằng nút ↓ của trình xem ảnh (luồng bấm chuột thật khi ảnh trong chat chỉ là bản xem
 * trước). Chỉ nhận tải của cửa sổ đang chờ (choTaiMuse); tải khác (người dùng bấm ↓ ở "Mở tab") để Electron lo.
 */
const choTaiMuseDs = new Map();   // webContents.id → { xong(kq) }
function ganTaiMuse(ses) {
  ses.on('will-download', (_e, item, wc) => {
    const c = wc && choTaiMuseDs.get(wc.id);
    if (!c) return;
    choTaiMuseDs.delete(wc.id);
    const thuMuc = path.join(app.getPath('userData'), 'muse-tai-tam');
    fs.mkdirSync(thuMuc, { recursive: true });
    const duoi = (item.getFilename().match(/\.[a-z0-9]{2,5}$/i) || ['.png'])[0];
    const p = path.join(thuMuc, `${Date.now()}-${wc.id}${duoi}`);
    item.setSavePath(p);
    item.once('done', (_ev, st) => {
      const mime = hd.mimeTuDuoi(p);
      c.xong(st === 'completed' ? { ok: true, duongDan: p, mime: /octet/.test(mime) ? item.getMimeType() || 'image/png' : mime }
        : { ok: false, loi: `Tải ảnh từ Muse không xong (${st})` });
    });
  });
}
function choTaiMuse(wc, ms) {
  let hen = null;
  const hua = new Promise((res) => {
    hen = setTimeout(() => { choTaiMuseDs.delete(wc.id); res({ ok: false, hetGio: true }); }, ms);
    choTaiMuseDs.set(wc.id, { xong: (kq) => { clearTimeout(hen); res(kq); } });
  });
  return { hua, huy: () => { clearTimeout(hen); choTaiMuseDs.delete(wc.id); } };
}
/** Đọc file ảnh vừa tải (base64) rồi xoá file tạm. */
function docB64Xoa(p) {
  try { return fs.readFileSync(p).toString('base64'); } finally { fs.rm(p, { force: true }, () => {}); }
}
/** 1.5.4: không lấy được ảnh Muse đủ cỡ → lưu HTML khung ảnh + lớp phủ trình xem để sửa theo giao diện Muse thật. */
function luuChanDoanAnh(ten, cd) {
  try {
    const thuMuc = process.env.MUSE_DATA_DIR ? path.join(app.getPath('userData'), 'chan-doan-muse')
      : path.join(app.getPath('documents'), 'AI Automation Studio', 'chan-doan-muse');
    fs.mkdirSync(thuMuc, { recursive: true });
    const t = new Date(), so = (n) => String(n).padStart(2, '0');
    const p = path.join(thuMuc, `${ten}-${t.getFullYear()}${so(t.getMonth() + 1)}${so(t.getDate())}-${so(t.getHours())}${so(t.getMinutes())}${so(t.getSeconds())}.html`);
    const esc = (x) => String(x || '').replace(/</g, '&lt;');
    fs.writeFileSync(p, `<!-- Chẩn đoán ảnh Muse nhỏ · ${t.toISOString()}\n url: ${esc(cd.url)}\n` +
      `\n Ảnh trên trang:\n${(cd.anh || []).map((x) => '  ' + esc(x)).join('\n')}\n\n Nút đang hiện:\n${(cd.nut || []).map((x) => '  ' + esc(x)).join('\n')} -->\n` +
      `<h3>Tin nhắn có ảnh</h3>\n${cd.khung || ''}\n<h3>Lớp phủ trình xem</h3>\n${cd.lop || ''}\n`, 'utf8');
    return p;
  } catch (_) { return ''; }
}
const tuyChonLuongMuse = () => ({ choTai: choTaiMuse, docB64: docB64Xoa, luuChanDoan: luuChanDoanAnh });

const WEB_PREFS = (tk) => (tk.nen === 'flow'
  // Engine Flow chạy trong main world, nói chuyện với tiến trình chính qua preload-flow.js (contextBridge).
  ? { session: phien(tk), preload: path.join(__dirname, 'src/flow/main/preload-flow.js'), backgroundThrottling: false,
    contextIsolation: true, nodeIntegration: false, sandbox: false }
  : { session: phien(tk), backgroundThrottling: false, contextIsolation: true, sandbox: true, spellcheck: false });
function ganWc(wc) {
  wc.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) wc.loadURL(url);
    return { action: 'deny' };
  });
  wc.setAudioMuted(true);
}
/** Trình duyệt HIỆN trong khung của trang Tài khoản (đăng nhập). */
function taoView(tk) {
  const v = new WebContentsView({ webPreferences: WEB_PREFS(tk) });
  ganWc(v.webContents);
  return v;
}
/**
 * Trang chạy ngầm = một CỬA SỔ ẨN riêng (show:false), KHÔNG phải WebContentsView ẩn.
 * Đo 10/10/2026: WebContentsView setVisible(false) (hoặc đặt ngoài khung) → document.visibilityState
 * = 'hidden', requestAnimationFrame dừng → Muse KHÔNG nạp ô soạn tin, không bao giờ có nút Send.
 * Cửa sổ show:false + backgroundThrottling:false thì trang luôn 'visible' và chạy bình thường,
 * kể cả sau show()/hide() và khi cửa sổ chính thu nhỏ.
 */
function taoCuaSoAn(tk, tieuDe) {
  // 1.4.8: trang Muse chạy ngầm có preload riêng — "Máy mượt" cho hoạt hình JavaScript chạy thưa, dừng video tự phát.
  const muse = (tk.nen || 'muse') === 'muse';
  const nhe = !dieuPhoi || dieuPhoi.caiDat.nheMay !== false;
  const w = new BrowserWindow({
    show: false, width: 1280, height: 800, skipTaskbar: !xemLuong, title: tieuDe,
    icon: path.join(__dirname, 'icons', process.platform === 'win32' ? 'icon.ico' : 'icon256.png'),
    autoHideMenuBar: true,
    webPreferences: muse ? { ...WEB_PREFS(tk), preload: path.join(__dirname, 'src/main/preload-muse.js'), additionalArguments: [`--muse-nhe=${nhe ? 1 : 0}`] } : WEB_PREFS(tk)
  });
  ganWc(w.webContents);
  // 1.4.0: trang chạy ngầm nhận ưu tiên CPU thấp hơn (đổi trang có thể sang tiến trình mới → áp lại mỗi lần nạp xong).
  // 1.4.4: trang mới nạp (tài liệu mới) → chèn lại CSS tắt hiệu ứng động.
  w.webContents.on('dom-ready', () => { datUuTien(w.webContents); cssDong.delete(w.webContents); datHieuUng(w.webContents); });
  // Người dùng bấm X khi đang xem luồng → chỉ ẩn, luồng vẫn chạy.
  w.on('close', (e) => { if (!appDangThoat && !w.__huy) { e.preventDefault(); w.hide(); } });
  return w;
}
/**
 * 1.5.2 — "Hiện tab đang chạy" / "Mở tab" ở cột chi tiết của việc.
 *  - Việc đang chạy, không chỉ chat (hoặc chỉ đúng chat đang chạy) → hiện cửa sổ của luồng / tab Flow đang chạy nó (bấm X chỉ
 *    ẩn lại, việc vẫn chạy).
 *  - Chat cũ của việc (Muse) → mở cửa sổ XEM riêng bằng phiên của đúng tài khoản (không đụng luồng đang chạy); mỗi chat một
 *    cửa sổ, bấm lại thì đưa cửa sổ đó lên trước. Đóng cửa sổ xem là đóng hẳn.
 */
const cuaSoXemChat = new Map();   // thread → BrowserWindow
function xemTabViec(id, thread) {
  const j = dieuPhoi.viec.find((v) => v.id === id);
  if (!j) return { ok: false, loi: 'Không thấy việc' };
  const x = j.trangThai === 'chay' ? dieuPhoi._luongCuaViec(j) : null;
  if (x && (!thread || thread === j.thread)) {
    const w = x.luong.nen === 'flow' ? x.luong.tab && x.luong.tab.view : viewCuaLuong.get(x.luong);
    if (w && !w.isDestroyed()) {
      thoiDanhThuc(w, false);   // 1.8.3: đang hiện tạm trong suốt → hiện thật
      w.setSkipTaskbar(false);
      w.show();
      w.focus();
      log('info', `👁 Hiện tab đang chạy #${j.so} (${w.getTitle()}) — bấm X trên cửa sổ đó chỉ ẩn đi, việc vẫn chạy.`);
      return { ok: true, dangChay: true };
    }
  }
  if (!thread) return { ok: false, loi: 'Việc không còn chạy ở tab nào — mở chat của việc ở danh sách bên dưới' };
  const chat = dieuPhoi.dsChat(j).find((c) => c.thread === thread);
  if (!chat) return { ok: false, loi: 'Việc này không có chat đó' };
  const tk = taiKhoan.tim(chat.tk);
  if (!tk) return { ok: false, loi: 'Tài khoản của chat này đã bị xoá' };
  let w = cuaSoXemChat.get(thread);
  if (w && !w.isDestroyed()) { w.show(); w.focus(); return { ok: true }; }
  w = new BrowserWindow({
    show: true, width: 1280, height: 860, title: `Chat #${j.so} · ${tk.ten}`, autoHideMenuBar: true,
    icon: path.join(__dirname, 'icons', process.platform === 'win32' ? 'icon.ico' : 'icon256.png'),
    webPreferences: { session: phien(tk), contextIsolation: true, sandbox: true, spellcheck: false }
  });
  w.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  w.on('page-title-updated', (e) => e.preventDefault());
  w.on('closed', () => { if (cuaSoXemChat.get(thread) === w) cuaSoXemChat.delete(thread); });
  cuaSoXemChat.set(thread, w);
  w.loadURL(thread).catch(() => {});
  log('info', `👁 Mở chat của #${j.so} ở "${tk.ten}": ${thread}`);
  return { ok: true };
}

function dongCuaSoAn(w) {
  if (!w || w.isDestroyed()) return;
  if (dangDanhThuc.has(w)) { clearTimeout(dangDanhThuc.get(w)); dangDanhThuc.delete(w); }
  w.__huy = true;
  w.destroy();
}

/**
 * Mỗi lần mở app: bỏ cờ "đang chạy / tự chạy lại sau F5" của engine Flow lần trước. Tab mới đánh số
 * lại từ flow1 — không bỏ thì tab flow1 vừa mở sẽ tự khôi phục mẻ dở của flow1 phiên trước, trong
 * khi hàng đợi đã đưa các việc đó về hàng chờ. Giữ 30 dự án engine gần nhất cho khỏi phình file.
 */
/**
 * 1.4.5: bớt CPU — engine lưu dự án (veoProjects) bằng cách đọc CẢ kho, thêm mục của mình, ghi lại CẢ kho, gần như mỗi
 * lần một prompt đổi trạng thái; mỗi mẻ thêm một mục mới (~15–20 KB) và kho chỉ được cắt lúc mở app (donKhoFlow) → chạy
 * 2.000 việc là 3–4 MB chép qua lại mỗi lần lưu. Cắt ngay lúc ghi: giữ các dự án mới nhất (dự án đang chạy luôn mới nhất
 * vì lưu là đặt lại timestamp) và dự án đang được nhắc tới trong trạng thái chạy của engine.
 */
function catVeoProjects(arg) {
  const vp = arg && arg.veoProjects;
  if (!vp || typeof vp !== 'object') return arg;
  const ten = Object.keys(vp);
  const giuToiDa = Math.max(30, 3 * (((tabsFlow && tabsFlow.tabs) || []).length));
  if (ten.length <= giuToiDa) return arg;
  const moc = (k) => Math.max((vp[k] && vp[k].timestamp) || 0, (vp[k] && vp[k].startTime) || 0);
  const dang = storeFlow.get(['veoRunState', 'autoResumeProject', 'activeRunningProject']);
  const nhac = new Set([dang.autoResumeProject, dang.activeRunningProject, dang.veoRunState && dang.veoRunState.projectName].filter(Boolean));
  const giu = new Set(ten.sort((a, b) => moc(b) - moc(a)).slice(0, giuToiDa));
  for (const k of nhac) if (k in vp) giu.add(k);
  return { ...arg, veoProjects: Object.fromEntries([...giu].map((k) => [k, vp[k]])) };
}

function donKhoFlow() {
  storeFlow.remove(['veoRunState', 'veoState', 'autoResumeProject', 'activeRunningProject']);
  const { veoProjects } = storeFlow.get('veoProjects');
  if (veoProjects && typeof veoProjects === 'object') {
    const ten = Object.keys(veoProjects);
    if (ten.length > 30) {
      const giu = ten.sort((a, b) => ((veoProjects[b] && veoProjects[b].startTime) || 0) - ((veoProjects[a] && veoProjects[a].startTime) || 0)).slice(0, 30);
      storeFlow.set({ veoProjects: Object.fromEntries(giu.map((k) => [k, veoProjects[k]])) });
    }
  }
}

// ── 1.4.0: máy mượt — hạ ưu tiên CPU các trang chạy ngầm ─────────────────────
// Mỗi luồng Muse / Flow Music / tab Flow là một trang web thật (tiến trình riêng). Chạy nhiều luồng thì các trang này giành
// CPU với giao diện app và các phần mềm khác → máy giật. Hạ chúng xuống "dưới bình thường": máy rảnh thì vẫn chạy đủ
// nhanh, máy bận thì giao diện / phần mềm người dùng đang dùng được ưu tiên trước. Tắt ở Cài đặt → Chạy.
const daHaUuTien = new Set();
function datUuTien(wc) {
  try {
    if (!wc || wc.isDestroyed()) return;
    const pid = wc.getOSProcessId();
    if (!pid) return;
    const nhe = !dieuPhoi || dieuPhoi.caiDat.nheMay !== false;
    if (nhe === daHaUuTien.has(pid)) return;
    os.setPriority(pid, nhe ? os.constants.priority.PRIORITY_BELOW_NORMAL : os.constants.priority.PRIORITY_NORMAL);
    if (nhe) daHaUuTien.add(pid); else daHaUuTien.delete(pid);
  } catch (_) {}
}
function datUuTienMoiLuong() {
  for (const w of viewCuaLuong.values()) if (w && !w.isDestroyed()) { datUuTien(w.webContents); datHieuUng(w.webContents); }
  for (const t of (tabsFlow && tabsFlow.tabs) || []) { try { datUuTien(t.view.webContents); datHieuUng(t.view.webContents); } catch (_) {} }
  if (daHaUuTien.size > 500) daHaUuTien.clear();
}

// 1.4.4: bớt CPU — trang chạy ngầm ẩn nhưng vẫn "visible" (backgroundThrottling:false) nên cứ vẽ ~60 khung/giây mọi
// hiệu ứng CSS lặp mãi (vòng xoay chờ, ánh lấp lánh "đang tạo"…) suốt mấy phút chờ kết quả, nhân với số luồng / tab.
// Khi bật "Máy mượt": chèn CSS (lớp người dùng) cho mọi hiệu ứng CSS chạy xong ngay một lần. Chỉ đụng CSS animation
// (sự kiện animationend vẫn bắn, menu / hộp thoại vẫn đóng mở như cũ); không đụng transition, không đổi cách bấm / đọc trang.
const CSS_TAT_DONG = '*,*::before,*::after{animation-duration:.01ms!important;animation-delay:0s!important;animation-iteration-count:1!important}';
const cssDong = new WeakMap();   // webContents → khoá CSS đã chèn ('dang' khi đang chèn)
async function datHieuUng(wc) {
  try {
    if (!wc || wc.isDestroyed()) return;
    const nhe = !dieuPhoi || dieuPhoi.caiDat.nheMay !== false;
    // 1.4.8: trang Muse chạy ngầm (preload-muse.js) — bật / tắt hoạt hình thưa + dừng video theo "Máy mượt".
    wc.executeJavaScript(`window.__museNhe !== undefined && (window.__museNhe = ${nhe}); undefined`, true).catch(() => {});
    const k = cssDong.get(wc);
    if (nhe && !k) {
      cssDong.set(wc, 'dang');
      const khoa = await wc.insertCSS(CSS_TAT_DONG, { cssOrigin: 'user' });
      if (cssDong.get(wc) === 'dang') cssDong.set(wc, khoa);
    } else if (!nhe && k) {
      cssDong.delete(wc);
      if (k !== 'dang') await wc.removeInsertedCSS(k);
    }
  } catch (_) {}
}

// ── Luồng chạy ngầm ───────────────────────────────────────────────────────
const viewCuaLuong = new Map();

/**
 * 1.8.3 — "đánh thức" cửa sổ luồng Muse chạy ẩn: hiện tạm `ms` mili giây rồi ẩn lại. Nhật ký người dùng 11/12/2026:
 * video Muse đã xong mà luồng ẩn mãi báo "đang tạo"; bấm "Hiện tab" thì 13–15 giây sau app tải được → trang Muse chỉ
 * nạp video khi cửa sổ được hiện thật. Hiện TRONG SUỐT (opacity 0), không nhận chuột, không lấy tiêu điểm, không lên
 * thanh tác vụ → người dùng không thấy, không bị cướp bàn phím / chuột. Người dùng đang xem cửa sổ đó → không đụng.
 */
const dangDanhThuc = new Map();   // BrowserWindow → hẹn ẩn lại
function danhThucCuaSo(w, ms) {
  if (!w || w.isDestroyed() || xemLuong) return false;
  if (dangDanhThuc.has(w)) return true;
  if (w.isVisible()) return false;   // đang hiện (người dùng bấm "Hiện tab") — trang đã được vẽ
  try {
    w.setOpacity(0);
    w.setIgnoreMouseEvents(true);
    w.setFocusable(false);
    w.setSkipTaskbar(true);
    w.showInactive();
  } catch (_) { return false; }
  dangDanhThuc.set(w, setTimeout(() => thoiDanhThuc(w, true), Math.max(1000, ms || 12000)));
  return true;
}
/** Thôi đánh thức: `an` = ẩn lại (hết giờ); false = người dùng muốn xem cửa sổ → để hiện, trả lại độ đục / chuột. */
function thoiDanhThuc(w, an) {
  const h = dangDanhThuc.get(w);
  if (h === undefined) return;
  clearTimeout(h);
  dangDanhThuc.delete(w);
  try {
    if (w.isDestroyed()) return;
    if (an) w.hide();
    w.setOpacity(1);
    w.setIgnoreMouseEvents(false);
    w.setFocusable(true);
  } catch (_) {}
}
let xemLuong = !!process.env.MUSE_SHOW_LANES;

/**
 * @param duAnId  1.3.0: luồng Muse / tab Flow RIÊNG của một dự án (null = luồng dùng chung, Flow Music). Tab Flow chạy
 *                trên dự án Flow riêng của dự án đó (chưa có thì mở dự án Flow MỚI, không dùng dự án Flow cũ).
 */
function taoLuong(tk, stt, duAnId) {
  const tenDa = duAnId ? (dieuPhoi.duAn.find((d) => d.id === duAnId) || { ten: duAnId }).ten : '';
  const id = `${tk.ten}${tenDa ? ` · ${tenDa}` : ''} · L${stt}`;
  if (tk.nen === 'flow') {
    const tkDuAn = duAnId ? { ...tk, flowUrl: dieuPhoi.flowUrlCua(duAnId, tk.id) } : tk;
    return new LuongFlow({ id, taiKhoan: tkDuAn, tabs: tabsFlow, may: mayFlow, log,
      thuMucTam: path.join(app.getPath('userData'), 'flow-tai-tam', slugThuMuc(`${tk.id}-${duAnId ? `${duAnId}-` : ''}${stt}`)),
      // Bài kiểm (MUSE_DATA_DIR) ghi vào thư mục dữ liệu tạm, không rơi vào Tài liệu của máy.
      thuMucChanDoan: process.env.MUSE_DATA_DIR ? path.join(app.getPath('userData'), 'chan-doan-flow')
        : path.join(app.getPath('documents'), 'AI Automation Studio', 'chan-doan-flow'),
      docAnh, luuUrl: (tkId, url) => {
        if (!url) {
          // Dự án Flow đã lưu không còn (Flow báo 404): quên địa chỉ + ảnh đã tải lên dự án đó (phải tải lại).
          if (duAnId) dieuPhoi.boFlowTen(tkId, duAnId); else taiKhoan.sua(tkId, { flowUrl: '' });
          baoTrangThai();
          return;
        }
        if (duAnId) {
          if (dieuPhoi.datFlowUrl(duAnId, tkId, url)) log('info', `📁 Dự án "${tenDa}" chạy trên dự án Flow riêng của "${tk.ten}": ${url}`);
        } else {
          taiKhoan.sua(tkId, { flowUrl: url });
          if (taiKhoan.tim(tkId).flowUrl === url) log('info', `📁 Nhớ trang dự án Flow của "${tk.ten}": ${url}`);
        }
        baoTrangThai();
      } });
  }
  if (tk.nen === 'fmusic') {
    const w = taoCuaSoAn(tk, `Flow Music · ${id}`);
    // Trang tự phát bài vừa tạo xong → cửa sổ ngầm tắt tiếng (không phát ra loa của máy).
    w.webContents.setAudioMuted(true);
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    const wcId = w.webContents.id;
    wcNhac.add(wcId);
    w.webContents.once('destroyed', () => wcNhac.delete(wcId));
    if (xemLuong) w.showInactive();
    const l = new LuongNhac({ id, taiKhoan: tk, wc: w.webContents, nguon: NGUON_NHAC, url: NHAC_URL, log,
      choTaiVe: (ms) => choTaiVeNhac(w.webContents, ms), luuChanDoan: (ten, html) => ghiChanDoan('chan-doan-nhac', ten, html) });
    viewCuaLuong.set(l, w);
    return l;
  }
  // Giữ kích thước thật 1280×800 (không thu nhỏ): trang quá nhỏ có thể không vẽ ảnh.
  const w = taoCuaSoAn(tk, `Muse · ${id}`);
  if (xemLuong) w.showInactive();
  const l = new Luong({ id, taiKhoan: tk, wc: w.webContents, nguon: NGUON_TRANG, goc: GOC_MUSE, log, ...tuyChonLuongMuse(),
    danhThuc: (ms) => danhThucCuaSo(w, ms) });
  viewCuaLuong.set(l, w);
  return l;
}

/** 1.4.13: RAM (MB) trang của một luồng Muse / Flow Music — để làm mới luồng khi trang phình quá ngưỡng. */
function ramLuong(l) {
  const w = viewCuaLuong.get(l);
  if (!w || w.isDestroyed()) return 0;
  const pid = w.webContents.getOSProcessId();
  const m = app.getAppMetrics().find((x) => x.pid === pid);
  return m && m.memory ? m.memory.workingSetSize / 1024 : 0;
}
/** 1.4.13: RAM cả app (byte) — mọi tiến trình: giao diện, lõi, GPU, trang Muse / Flow / Flow Music. */
function ramApp() {
  return app.getAppMetrics().reduce((t, m) => t + ((m.memory && m.memory.workingSetSize) || 0), 0) * 1024;
}

function huyLuong(l) {
  if (l.nen === 'flow') { l.dong(); return; }
  const w = viewCuaLuong.get(l);
  viewCuaLuong.delete(l);
  dongCuaSoAn(w);
}

// ── Đăng nhập: một trình duyệt hiện trong khung của trang Tài khoản ─────────
let dangNhap = null;   // { id, view }

function moDangNhap(id, khung) {
  dongDangNhap(false);
  const tk = taiKhoan.tim(id);
  if (!tk) return { ok: false, loi: 'Không tìm thấy tài khoản' };
  const v = taoView(tk);
  win.contentView.addChildView(v);
  dangNhap = { id, view: v };
  datKhungDangNhap(khung);
  v.webContents.loadURL(tk.nen === 'flow' ? (tk.flowUrl || FLOW_URL) : tk.nen === 'fmusic' ? NHAC_URL : tk.nen === 'drive' ? `${DRIVE_GOC}/drive/my-drive` : GOC_MUSE).catch(() => {});
  baoTrangThai();
  return { ok: true };
}

function datKhungDangNhap(k) {
  if (!dangNhap || !k) return;
  dangNhap.view.setBounds({ x: Math.round(k.x), y: Math.round(k.y),
    width: Math.max(200, Math.round(k.width)), height: Math.max(200, Math.round(k.height)) });
}

/**
 * Đóng khung đăng nhập: gỡ khỏi cửa sổ NGAY rồi mới kiểm tài khoản (chạy nền, cửa sổ ẩn riêng).
 * Lỗi 15/10/2026: gỡ khung SAU khi kiểm xong (trang tới 25 s) → khung đăng nhập là lớp native nằm đè lên
 * mọi mục khác, hộp thoại (vd "Xoá tài khoản?") cũng phải chờ — trông như app treo.
 */
async function dongDangNhap(kiem = true) {
  if (!dangNhap) return;
  const { id, view } = dangNhap;
  dangNhap = null;
  const url = (() => { try { return view.webContents.getURL(); } catch (_) { return ''; } })();
  try { win.contentView.removeChildView(view); } catch (_) {}
  try { view.webContents.close(); } catch (_) {}
  baoTrangThai();
  const tk = taiKhoan.tim(id);
  if (!kiem || !tk) return;
  if (tk.nen === 'flow' && /\/project\//.test(url) && url !== tk.flowUrl) {
    // Người dùng đang mở một dự án Flow lúc bấm Xong → luồng chạy đúng dự án đó.
    taiKhoan.sua(id, { flowUrl: url });
    if (taiKhoan.tim(id).flowUrl === url) log('info', `📁 Nhớ trang dự án Flow của "${tk.ten}": ${url}`);
    else log('warning', `⚠ Không nhận được địa chỉ dự án Flow "${url}" — báo cho người phát triển.`);
  }
  kiemTaiKhoan(id).catch((e) => log('warning', `👤 Không kiểm được "${tk.ten}": ${e.message}`));
  // 1.5.0: tài khoản Flow Music đi kèm dùng chung phiên → kiểm luôn (đăng nhập Google xong là biết Flow Music chạy được chưa).
  const nhac = tk.nen === 'flow' && taiKhoan.tim(idNhac(tk.id));
  if (nhac) kiemTaiKhoan(nhac.id).catch(() => {});
}

async function docTrangThai(wc, ms) {
  const het = Date.now() + ms;
  let tt = null;
  while (Date.now() < het) {
    try {
      await wc.executeJavaScript(NGUON_TRANG, true);
      tt = await wc.executeJavaScript('window.__muse.trangThai()', true);
      if (tt.coONhap || tt.canDangNhap) return tt;
    } catch (_) {}
    await new Promise((r) => setTimeout(r, 500));
  }
  return tt;
}

/** Kiểm đăng nhập (và đọc mức dùng token) mà không mở gì lên màn hình. */
/** Google Flow: đăng nhập = phiên có cookie SID / __Secure-1PSID của google.com (cách của Flow Automation Studio). */
async function daDangNhapFlow(tk) {
  if (process.env.DRIVE_URL && tk.nen === 'drive') return true;   // bài kiểm: trang Drive giả tự báo cần đăng nhập
  try {
    const cookies = await phien(tk).cookies.get({ domain: '.google.com' });
    return cookies.some((c) => c.name === 'SID' || c.name === '__Secure-1PSID');
  } catch (_) { return false; }
}

async function kiemTaiKhoan(id, nguoiBam = false) {
  const tk = taiKhoan.tim(id);
  if (!tk) return null;
  // Người dùng tự bấm Kiểm tra = muốn thử lại: bỏ mốc "Muse chặn video" (lần chạy sau thử tạo video lại).
  // Không bỏ ở lần kiểm tự động lúc mở app — không thì mỗi lần mở app lại phí một lượt gửi video bị chặn.
  if (nguoiBam && (tk.chanVideoDen || 0) > Date.now()) {
    taiKhoan.sua(id, { chanVideoDen: 0 });
    log('info', `👤 "${tk.ten}": đã bỏ đánh dấu "Muse chặn video" — lần chạy sau thử tạo video lại ở tài khoản này`);
  }
  // 1.3.7: bấm Kiểm tra = xem lại tài khoản từ đầu — bỏ màu đỏ "việc gần nhất lỗi" (đang nghỉ / hết lượt vẫn đỏ tới giờ).
  if (nguoiBam && dieuPhoi && dieuPhoi.ketQuaTk) delete dieuPhoi.ketQuaTk[id];
  if (tk.nen === 'drive') {
    const co = await daDangNhapFlow(tk);
    taiKhoan.sua(id, { trangThai: co ? 'da-dang-nhap' : 'can-dang-nhap' });
    log(co ? 'success' : 'warning', `👤 "${tk.ten}": ${co ? 'đã đăng nhập Google — dùng để tải ảnh / video lên Google Drive' : 'CHƯA đăng nhập Google'}`);
    baoTrangThai();
    return co ? 'da-dang-nhap' : 'can-dang-nhap';
  }
  if (tk.nen === 'flow') {
    const co = await daDangNhapFlow(tk);
    taiKhoan.sua(id, { trangThai: co ? 'da-dang-nhap' : 'can-dang-nhap' });
    log(co ? 'success' : 'warning', `👤 "${tk.ten}": ${co ? 'đã đăng nhập Google' : 'CHƯA đăng nhập Google'}` +
      (co ? (tk.flowUrl ? ` · dự án Flow: ${tk.flowUrl}` : ' · chưa chọn dự án Flow (app sẽ tự mở dự án mới)') : ''));
    baoTrangThai();
    return co ? 'da-dang-nhap' : 'can-dang-nhap';
  }
  if (tk.nen === 'fmusic') {
    const w = taoCuaSoAn(tk, 'Flow Music · kiểm tài khoản');
    w.webContents.setAudioMuted(true);
    w.webContents.loadURL(NHAC_URL).catch(() => {});
    let tt = null;
    for (const het = Date.now() + 25000; Date.now() < het;) {
      try {
        await w.webContents.executeJavaScript(NGUON_NHAC, true);
        tt = await w.webContents.executeJavaScript('window.__fmusic.trangThai()', true);
        if (tt.daDangNhap || tt.canDangNhap) break;
      } catch (_) {}
      await new Promise((r) => setTimeout(r, 500));
    }
    dongCuaSoAn(w);
    const kq = tt && tt.daDangNhap ? 'da-dang-nhap' : tt && tt.canDangNhap ? 'can-dang-nhap' : 'chua-kiem';
    // Bấm Kiểm tra = người dùng muốn thử lại tài khoản: bỏ mốc "hết lượt" Flow Music đã nhớ.
    const coHetLuot = (tk.hetLuotDen || 0) > Date.now();
    taiKhoan.sua(id, { trangThai: kq, ...(nguoiBam ? { hetLuotDen: 0 } : {}) });
    log(kq === 'da-dang-nhap' ? 'success' : 'warning', `👤 "${tk.ten}": ${kq === 'da-dang-nhap' ? 'đã đăng nhập Flow Music' : kq === 'can-dang-nhap' ? 'CHƯA đăng nhập Flow Music (đăng nhập Google ở tài khoản Flow cùng tên)' : 'không kiểm được (mạng?)'}` +
      (coHetLuot && nguoiBam ? ' · đã bỏ đánh dấu "hết lượt", lần chạy sau dùng lại tài khoản này' : ''));
    baoTrangThai();
    return kq;
  }
  const w = taoCuaSoAn(tk, 'Muse · kiểm tài khoản');
  w.webContents.loadURL(GOC_MUSE).catch(() => {});
  const tt = await docTrangThai(w.webContents, 25000);
  const kq = tt && tt.coONhap ? 'da-dang-nhap' : tt && tt.canDangNhap ? 'can-dang-nhap' : 'chua-kiem';
  const hm = kq === 'da-dang-nhap'
    ? await w.webContents.executeJavaScript('window.__muse.hanMuc()', true).catch(() => null) : null;
  taiKhoan.sua(id, { trangThai: kq, ...(hm && hm.ok ? { hanMuc: { luc: Date.now(), muc: hm.muc } } : {}) });
  dongCuaSoAn(w);
  const token = hm && hm.ok ? ' · ' + hm.muc.map((m) => `${m.ten}: ${m.chu}`).join(' · ')
    : kq === 'da-dang-nhap' ? ' (chưa đọc được mức token)' : '';
  log(kq === 'da-dang-nhap' ? 'success' : 'warning',
    `👤 "${tk.ten}": ${kq === 'da-dang-nhap' ? 'đã đăng nhập Muse' : kq === 'can-dang-nhap' ? 'CHƯA đăng nhập' : 'không kiểm được (mạng?)'}${token}`);
  baoTrangThai();
  return kq;
}
/** Cập nhật mức token của mọi tài khoản (lần lượt; đang cập nhật thì bỏ qua lần gọi mới). */
let dangCapNhatToken = null;
function capNhatToken() {
  dangCapNhatToken = dangCapNhatToken || (async () => {
    try { for (const a of taiKhoan.list()) if (a.nen === 'muse') await kiemTaiKhoan(a.id); } finally { dangCapNhatToken = null; }
  })();
  return dangCapNhatToken;
}

/**
 * Xoá đoạn chat trên Muse của một tài khoản (cửa sổ ẩn riêng).
 * @param threads  [url…] chỉ xoá các chat đó; bỏ trống → xoá MỌI chat phụ ("Main chat" Muse không cho xoá).
 */
let dangXoaChat = false;
// ── 1.4.0: tải thẳng lên drive.google.com bằng phiên tài khoản Drive (src/main/drive-web.js) ──
let driveWeb = null;
// ── 1.4.12: dọn dữ liệu thừa (bộ nhớ đệm phiên, phiên tài khoản đã xoá, file tạm, nhật ký / chẩn đoán / bộ cài cũ) ──
/** Thư mục phiên đang mở: phiên của mọi trang (cửa sổ, luồng, tab Flow) + phiên đã cấu hình trong lần chạy này. */
function phienDangMo() {
  const ra = new Set([session.defaultSession.storagePath]);
  for (const w of require('electron').webContents.getAllWebContents()) { try { if (w.session.storagePath) ra.add(w.session.storagePath); } catch (_) {} }
  for (const p of daCauHinh) { try { const s = session.fromPartition(p).storagePath; if (s) ra.add(s); } catch (_) {} }
  return [...ra].filter(Boolean);
}
function moiTruongDonDep() {
  return {
    userData: app.getPath('userData'),
    partitions: taiKhoan.ds.map((a) => a.partition),
    dangMo: phienDangMo(),
    fileViec: dieuPhoi.viec.flatMap((j) => [...(j.files || []), ...(j.thamChieu || [])]).filter((f) => typeof f === 'string'),
    duAnIds: dieuPhoi.duAn.map((d) => d.id),
    thuMucChanDoan: ['chan-doan-flow', 'chan-doan-muse', 'chan-doan-drive', 'chan-doan-nhac'].map(thuMucChanDoan),
    phienBan: pkg.version
  };
}
/** 1.4.14: môi trường dọn dữ liệu tạm của MỘT dự án (DD.thuDuAn). `fileDuAn` mặc định = file các việc hiện có của dự án. */
function moiTruongDuAn(id, fileDuAn) {
  return {
    userData: app.getPath('userData'), duAnId: id, tkIds: taiKhoan.ds.map((a) => a.id),
    fileDuAn: fileDuAn || dieuPhoi.viec.filter((j) => j.duAn === id).flatMap((j) => [...(j.files || []), ...(j.thamChieu || [])]),
    fileConDung: dieuPhoi.viec.filter((j) => j.duAn !== id).flatMap((j) => [...(j.files || []), ...(j.thamChieu || [])]).filter((f) => typeof f === 'string')
  };
}
/** 1.4.14: xoá dự án rồi dọn luôn dữ liệu tạm của nó (kết quả tạm, file Flow tải dở, file tạm của việc). */
async function xoaDuAnVaDon(id) {
  const ten = (dieuPhoi.duAn.find((d) => d.id === id) || {}).ten || id;
  const r = dieuPhoi.xoaDuAn(id);
  if (!r.ok) return r;
  try {
    const kq = await DD.thuDuAn(moiTruongDuAn(id, r.fileDuAn));
    const x = await DD.xoaDs(kq.xoa);
    log('success', `🗑 Đã xoá dự án "${ten}"` + (kq.xoa.length ? ` — dọn ${DD.docByte(kq.byte)} dữ liệu tạm của dự án` +
      (x.khongXoa ? ` (${x.khongXoa} mục đang được dùng chưa xoá được)` : '') : ' — không có dữ liệu tạm nào phải dọn') + '.');
    return { ok: true, daDon: kq.byte, khongXoa: x.khongXoa };
  } catch (err) {
    log('warning', `🗑 Đã xoá dự án "${ten}" — dọn dữ liệu tạm lỗi: ${err.message}`);
    return { ok: true, daDon: 0 };
  }
}
let dangDon = false;
async function donDuLieu(muc) {
  if (dangDon) return { ok: false, loi: 'Đang dọn — chờ lần dọn trước xong.' };
  dangDon = true;
  try {
    const truoc = await DD.quet(moiTruongDonDep());
    // Phiên đang mở (giao diện app, luồng / tab còn chạy): dọn bộ nhớ đệm qua API của phiên — giữ đăng nhập, không
    // xoá file trên đĩa mà trang đang dùng.
    if (muc.includes('cache')) {
      const cache = truoc.muc.find((m) => m.ma === 'cache');
      for (const goc of cache.api) {
        const tk = taiKhoan.ds.find((a) => path.resolve(app.getPath('userData'), 'Partitions', DD.tenPhien(a.partition)).toLowerCase() === path.resolve(goc).toLowerCase());
        const ses = tk ? session.fromPartition(tk.partition) : path.resolve(goc) === path.resolve(app.getPath('userData')) ? session.defaultSession : null;
        if (!ses) continue;
        try {
          await ses.clearCache();
          await ses.clearCodeCaches({});
          await ses.clearStorageData({ storages: ['shadercache', 'cachestorage'] });
        } catch (err) { log('warning', `🧹 Không dọn được bộ nhớ đệm của "${tk ? tk.ten : 'giao diện app'}": ${err.message}`); }
      }
    }
    const r = await DD.donDep(truoc, muc);
    const sau = await DD.quet(moiTruongDonDep());
    const theoMuc = truoc.muc.filter((m) => muc.includes(m.ma)).map((m) => {
      const s = sau.muc.find((x) => x.ma === m.ma);
      return { ten: m.ten, byte: Math.max(0, m.byte - (s ? s.byte : 0)) };
    });
    const daDon = theoMuc.reduce((t, m) => t + m.byte, 0);
    log('success', `🧹 Đã dọn ${DD.docByte(daDon)}: ${theoMuc.filter((m) => m.byte).map((m) => `${m.ten.toLowerCase()} ${DD.docByte(m.byte)}`).join(', ') || 'không có gì để dọn'}` +
      (r.khongXoa ? ` — ${r.khongXoa} mục đang được dùng chưa xoá được (đóng app mở lại rồi dọn tiếp)` : '') + '.');
    return { ok: true, daDon, khongXoa: r.khongXoa, loi: r.loi, ...DD.tomTat(sau) };
  } catch (err) {
    log('error', `🧹 Dọn dữ liệu lỗi: ${err.message}`);
    return { ok: false, loi: err.message };
  } finally { dangDon = false; }
}

/**
 * 1.6.5: thư mục Videos của một dự án — cùng chỗ app đưa video của dự án lên Drive:
 * Drive bật + chép vào thư mục Drive trên máy → <thư mục Drive>/<Tên dự án>/Videos (vd G:\My Drive\Epic_18\Videos);
 * còn lại → <thư mục lưu video của dự án>/<Tên dự án>/Videos.
 */
function thuMucVideosDuAn(duAnId) {
  if (!dieuPhoi) return null;
  const d = dieuPhoi.duAn.find((x) => x.id === duAnId) || dieuPhoi.duAn[0];
  if (!d) return null;
  const c = dieuPhoi.cd(d.id);
  if (c.driveBat && c.driveCach !== 'web' && c.thuMucDrive) return { thuMuc: thuMucDich(c.thuMucDrive, d.ten, 'video'), ten: d.ten, drive: true };
  return { thuMuc: path.join(dieuPhoi.thuMucRa('video', d.id), tenThuMucDuAn(d.ten), 'Videos'), ten: d.ten, drive: false };
}

/**
 * 1.7.0 — tiến trình con vẽ video motion (src/main/motion-tien-trinh.js): Electron chạy như Node (ELECTRON_RUN_AS_NODE).
 * Bản cài: trang mẫu (src/motion/bundle) và bộ dựng hình của Remotion (compositor, có ffmpeg) nằm ở app.asar.unpacked
 * (asarUnpack trong package.json) vì Chrome và tiến trình compositor không đọc được bên trong app.asar.
 */
const ngoaiAsar = (p) => String(p).replace(/app\.asar(?=[\\/])/, 'app.asar.unpacked');
function thuMucCompositor() { return app.isPackaged ? thuMucFfmpeg() : null; }
/** 1.10.0: thư mục có ffmpeg / ffprobe đi kèm Remotion (cả khi chạy từ nguồn) — cắt phim Wikimedia / NASA thành MP4. */
function thuMucFfmpeg() {
  const ten = { win32: 'compositor-win32-x64-msvc', darwin: process.arch === 'arm64' ? 'compositor-darwin-arm64' : 'compositor-darwin-x64', linux: 'compositor-linux-x64-gnu' }[process.platform];
  if (!ten) return null;
  try { return ngoaiAsar(path.dirname(require.resolve(`@remotion/${ten}/package.json`))); } catch (_) { return null; }
}
function taoTienTrinhMotion() {
  return taoTienTrinhCon({
    tep: path.join(__dirname, 'src', 'main', 'motion-tien-trinh.js'),
    execPath: process.execPath,
    env: { ELECTRON_RUN_AS_NODE: '1' },
    cwd: path.join(app.getPath('userData'), 'motion-engine'),
    bundle: ngoaiAsar(path.join(__dirname, 'src', 'motion', 'bundle')),
    binariesDirectory: thuMucCompositor()
  });
}

/** 1.6.0: tải một clip footage về file tạm (.part) rồi đổi tên — tải hỏng giữa chừng không để lại file dở. */
async function taiFootageVe(url, tep) {
  const r = await net.fetch(url);
  if (!r.ok) throw new Error(`tải clip lỗi ${r.status}`);
  const tam = `${tep}.part`;
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 1024) throw new Error('clip tải về rỗng / hỏng');
  await fs.promises.writeFile(tam, buf);
  await fs.promises.rm(tep, { force: true });
  await fs.promises.rename(tam, tep);
  return buf.length;
}

/** 1.10.0: tải phim Wikimedia / NASA rồi cắt một đoạn thành MP4 (src/main/footage-cat.js). */
const taiFootageCat = (o) => taiVaCat({ fetch: (u, x) => net.fetch(u, x), thuMucFf: thuMucFfmpeg(), ...o });

/**
 * 1.6.6 — Tải tay footage: cửa sổ HIỆN của trang stock (phiên riêng persist:stock-<trang>, user agent mặc định của app,
 * không chỉnh gì để lách trang). App chỉ mở trang tìm của cảnh; bạn tự đăng nhập, chọn clip, bấm Download. Mọi file tải
 * trong phiên này lúc đang Tải tay → footage.tayNhanTai đặt tên <số cảnh>.mp4 trong thư mục Videos của dự án.
 */
let cuaSoTay = null;
const phienTayDaGan = new Set();
function phienTay(trang) {
  const ten = `persist:stock-${trang}`;
  const ses = session.fromPartition(ten);
  if (!phienTayDaGan.has(ten)) {
    phienTayDaGan.add(ten);
    ses.on('will-download', (_e, item, wc) => {
      let trangUrl = '';
      try { trangUrl = wc && !wc.isDestroyed() ? wc.getURL() : ''; } catch (_) {}
      // 1.8.1: truyền cả địa chỉ tải + trang đang mở để nhận ra clip đã dùng ở dự án gần đây (trùng → huỷ).
      const r = footage && footage.tayNhanTai(item.getFilename(), item.getURL(), trangUrl);
      if (!r) return;   // không ở chế độ tải tay → Electron tự hỏi nơi lưu
      if (r.loi) { item.cancel(); log('warning', `🖐 ${r.loi}`); return; }
      try { fs.mkdirSync(path.dirname(r.tep), { recursive: true }); } catch (_) {}
      item.setSavePath(r.tepTam);
      item.on('updated', () => footage.tayTienDo(item.getReceivedBytes(), item.getTotalBytes()));
      item.once('done', (_ev, st) => {
        try { footage.tayXongTai(st === 'completed', trangUrl, st); } catch (e) { log('error', `🖐 Lưu clip tải tay lỗi: ${e.message}`); }
      });
    });
  }
  return ses;
}
function moCuaSoTay(trang, url, tieuDe) {
  if (cuaSoTay && !cuaSoTay.isDestroyed() && cuaSoTay.__trang !== trang) { cuaSoTay.__doiTrang = true; cuaSoTay.destroy(); cuaSoTay = null; }
  if (!cuaSoTay || cuaSoTay.isDestroyed()) {
    const ses = phienTay(trang);
    const w = new BrowserWindow({
      show: true, width: 1320, height: 900, title: tieuDe, autoHideMenuBar: true,
      icon: path.join(__dirname, 'icons', process.platform === 'win32' ? 'icon.ico' : 'icon256.png'),
      webPreferences: { session: ses, contextIsolation: true, sandbox: true, spellcheck: false }
    });
    w.__trang = trang;
    // Cửa sổ con (đăng nhập Google / Apple của trang) mở trong cùng phiên để giữ đăng nhập.
    w.webContents.setWindowOpenHandler(({ url: u }) => (/^https?:/.test(u)
      ? { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, webPreferences: { session: ses, contextIsolation: true, sandbox: true } } }
      : { action: 'deny' }));
    w.on('page-title-updated', (e) => e.preventDefault());
    // 1.8.1: mở trang của một clip đã dùng ở dự án gần đây → cảnh báo trên tiêu đề cửa sổ (chỉ đọc địa chỉ trang).
    const xemTrang = (_e, u) => {
      if (!footage || w.isDestroyed()) return;
      const r = footage.tayXemTrang(u);
      w.setTitle(r.trung ? `⚠ Clip này đã dùng ở ${r.trung} — chọn clip khác · ${w.__tieuDe || ''}` : (w.__tieuDe || ''));
    };
    w.webContents.on('did-navigate', xemTrang);
    w.webContents.on('did-navigate-in-page', xemTrang);
    w.on('closed', () => {
      if (cuaSoTay === w) cuaSoTay = null;
      if (!w.__doiTrang && footage) footage.tayDaDong();
    });
    cuaSoTay = w;
  }
  cuaSoTay.__tieuDe = tieuDe;
  cuaSoTay.setTitle(tieuDe);
  cuaSoTay.loadURL(url).catch(() => {});
  if (cuaSoTay.isMinimized()) cuaSoTay.restore();
  cuaSoTay.show();
}
function dongCuaSoTay() {
  if (cuaSoTay && !cuaSoTay.isDestroyed()) cuaSoTay.close();
}

/** Ghi một tệp HTML chẩn đoán vào thư mục `ten` (Tài liệu/AI Automation Studio/<ten>); trả đường dẫn, lỗi → ''. */
function ghiChanDoan(thuMuc, ten, html) {
  try {
    const d = thuMucChanDoan(thuMuc);
    fs.mkdirSync(d, { recursive: true });
    const t = new Date(), so = (n) => String(n).padStart(2, '0');
    const p = path.join(d, `${ten}-${t.getFullYear()}${so(t.getMonth() + 1)}${so(t.getDate())}-${so(t.getHours())}${so(t.getMinutes())}${so(t.getSeconds())}.html`);
    fs.writeFileSync(p, html, 'utf8');
    return p;
  } catch (_) { return ''; }
}
function thuMucChanDoan(ten) {
  return process.env.MUSE_DATA_DIR ? path.join(app.getPath('userData'), ten) : path.join(app.getPath('documents'), 'AI Automation Studio', ten);
}
async function lenDriveWeb(x) {
  if (!driveWeb) {
    driveWeb = new DriveWeb({
      goc: DRIVE_GOC, timTk: (id) => taiKhoan.tim(id), store, ganDebugger: ensureDebugger,
      thuMucDem: path.join(app.getPath('userData'), 'drive-tam'),
      taoCuaSo: (tk) => { const w = taoCuaSoAn(tk, `Google Drive · ${tk.ten}`); if (xemLuong) w.showInactive(); return w; },
      dongCuaSo: (w) => dongCuaSoAn(w),
      luuChanDoan: (ten, html) => {
        try {
          const d = thuMucChanDoan('chan-doan-drive');
          fs.mkdirSync(d, { recursive: true });
          const t = new Date(), so = (n) => String(n).padStart(2, '0');
          const p = path.join(d, `${ten}-${t.getFullYear()}${so(t.getMonth() + 1)}${so(t.getDate())}-${so(t.getHours())}${so(t.getMinutes())}${so(t.getSeconds())}.html`);
          fs.writeFileSync(p, html, 'utf8');
          return p;
        } catch (_) { return ''; }
      }
    });
  }
  const r = await driveWeb.len(x);
  if (r.canDangNhap && taiKhoan.tim(x.tkId)) { taiKhoan.sua(x.tkId, { trangThai: 'can-dang-nhap' }); baoTrangThai(); }
  return r;
}

let dangTaiNhieu = false;
/** 1.3.0: xoá chat Muse không được → lưu HTML khung danh sách chat + menu để người dùng gửi lại (Muse đổi giao diện). */
function luuChanDoanMuse(tk, r) {
  try {
    const cd = r && r.chanDoan;
    if (!cd) return '';
    const thuMuc = process.env.MUSE_DATA_DIR ? path.join(app.getPath('userData'), 'chan-doan-muse')
      : path.join(app.getPath('documents'), 'AI Automation Studio', 'chan-doan-muse');
    fs.mkdirSync(thuMuc, { recursive: true });
    const t = new Date(), so = (n) => String(n).padStart(2, '0');
    const p = path.join(thuMuc, `xoa-chat-${t.getFullYear()}${so(t.getMonth() + 1)}${so(t.getDate())}-${so(t.getHours())}${so(t.getMinutes())}${so(t.getSeconds())}.html`);
    const esc = (x) => String(x || '').replace(/</g, '&lt;');
    fs.writeFileSync(p, `<!-- Chẩn đoán xoá chat Muse · ${esc(tk.ten)} · ${t.toISOString()}\n url: ${esc(cd.url)}\n lỗi: ${esc(cd.loi || r.loi)}\n` +
      ` số hàng chat: ${cd.soHang} · có nút ⋯: ${cd.soHangCoNut}${cd.thongBao ? `\n thông báo Muse: ${esc(cd.thongBao)}` : ''} -->\n<h3>Danh sách chat</h3>\n${cd.danhSach || ''}\n<h3>Menu / hộp thoại đang mở</h3>\n${cd.menu || ''}\n`, 'utf8');
    return p;
  } catch (_) { return ''; }
}
async function xoaChat(id, threads) {
  const tk = taiKhoan.tim(id);
  if (!tk) return { ok: false, loi: 'Không tìm thấy tài khoản' };
  if (tk.nen !== 'muse') return { ok: false, loi: 'Xoá chat chỉ dành cho tài khoản Muse' };
  if (dangXoaChat) return { ok: false, loi: 'Đang xoá chat — đợi xong đã' };
  if (!threads && dieuPhoi.coViecDangChay()) return { ok: false, loi: 'Đang chạy hàng chờ — bấm Dừng trước khi xoá toàn bộ chat' };
  dangXoaChat = true;
  const w = taoCuaSoAn(tk, 'Muse · xoá đoạn chat');
  const wc = w.webContents;
  const mo = async (url) => { wc.loadURL(url).catch(() => {}); const tt = await docTrangThai(wc, 25000); return !!(tt && tt.coONhap); };
  let da = 0, hong = 0, chanDoan = '', lyDo = '', chuotThat = false;
  const ghiHong = (r) => {
    if (r && r.loi && !lyDo) lyDo = r.loi;
    if (!chanDoan && r && r.chanDoan) chanDoan = luuChanDoanMuse(tk, r);
  };
  // 1.3.2: bấm bằng JavaScript không xoá được (Muse bỏ qua cú bấm isTrusted = false) → thử lại bằng chuột thật;
  // được thì các chat sau của lượt này đi thẳng đường chuột thật.
  const thuChuotThat = async (r, dangMo) => {
    if (!nenThuChuotThat(r)) return r;
    const t = await xoaChatChuotThat(wc, { dangMo });
    if (t.ok) {
      if (!chuotThat) log('info', `🖱 "${tk.ten}": Muse không nhận cú bấm tự động khi xoá chat (${r.loi}) — chuyển sang bấm chuột thật.`);
      chuotThat = true;
      return t;
    }
    // Chẩn đoán lấy lại SAU lần chuột thật (giữ HTML menu / hộp xác nhận của cả hai lần thử).
    return { ...r, chanDoan: null, loi: `${r.loi} · chuột thật: ${t.loi || 'không xoá được'}` };
  };
  const chanDoanSau = async (r) => {
    const cd = await wc.executeJavaScript('window.__muse.chanDoanXoa()', true).catch(() => null);
    return cd ? { ...r, chanDoan: { ...cd, loi: r.loi } } : r;
  };
  try {
    if (threads) {
      for (const url of threads) {
        if (!(await mo(url))) { hong++; ghiHong(null); continue; }
        let r = chuotThat ? await xoaChatChuotThat(wc, { dangMo: true }) : await wc.executeJavaScript('window.__muse.xoaChatDangMo()', true).catch(() => null);
        if (!chuotThat) r = await thuChuotThat(r, true);
        if (r && r.ok) da++; else { hong++; ghiHong(r && !r.chanDoan ? await chanDoanSau(r) : r); }
      }
    } else {
      if (!(await mo(GOC_MUSE))) return { ok: false, loi: 'Không mở được Muse (chưa đăng nhập?)' };
      for (;;) {
        if (chuotThat) {
          const r = await xoaChatChuotThat(wc, {});
          if (r.het) break;
          if (!r.ok) { hong++; ghiHong(await chanDoanSau(r)); break; }
          if (++da % 10 === 0) log('info', `🗑 "${tk.ten}": đã xoá ${da} đoạn chat…`);
          continue;
        }
        let r = await wc.executeJavaScript('window.__muse.xoaNhieuChat({ toiDa: 10 })', true).catch(() => null);
        if (r) da += r.da;
        if (r && !r.ok) {
          const t = await thuChuotThat(r, false);
          if (t.ok) { da++; continue; }
          r = t;
        }
        if (!r || !r.ok) { hong++; ghiHong(r && r.chanDoan ? r : r && await chanDoanSau(r)); break; }
        if (!r.da) break;
        log('info', `🗑 "${tk.ten}": đã xoá ${da} đoạn chat…`);
      }
    }
  } finally {
    dongCuaSoAn(w);
    dangXoaChat = false;
  }
  log(hong ? 'warning' : 'success', `🗑 "${tk.ten}": đã xoá ${da} đoạn chat trên Muse${hong ? ` · ${hong} không xoá được${lyDo ? ` (${lyDo})` : ''}` : ''}` +
    (chanDoan ? ` — đã lưu tệp chẩn đoán ${chanDoan}, gửi tệp này cho người phát triển để sửa theo giao diện Muse mới.` : ''));
  return { ok: true, da, hong, loi: lyDo, chanDoan };
}

/**
 * Chạy hết hàng chờ → dọn theo tuỳ chọn trong Cài đặt: xoá chat Muse của các việc đã xong, xoá dự án
 * Flow đã dùng (lần chạy sau app tự mở dự án mới). Lỗi chỉ ghi nhật ký, không chặn tắt máy.
 */
async function donDep({ muse, flow, duAn }) {
  for (const [tkId, ds] of muse) {
    const tk = taiKhoan.tim(tkId);
    if (!tk) continue;
    log('info', `🗑 "${tk.ten}": tự xoá ${ds.length} đoạn chat Muse của việc đã xong…`);
    const r = await xoaChat(tkId, ds.map((x) => x.thread));
    if (r.ok) dieuPhoi.boThread(ds.map((x) => x.id));
    else log('warning', `⚠ "${tk.ten}": không tự xoá được chat Muse — ${r.loi}`);
  }
  for (const tkId of flow) {
    const tk = taiKhoan.tim(tkId);
    // 1.3.0: mỗi dự án của app có dự án Flow riêng trên tài khoản → xoá đúng dự án Flow của dự án vừa chạy xong.
    const url = duAn ? dieuPhoi.flowUrlCua(duAn, tkId) : tk && tk.flowUrl;
    if (!tk || !url) continue;
    // Đợi luồng Flow của tài khoản (của dự án này) đóng tab (điều phối đóng ở nhịp kế tiếp) — tab còn mở trên
    // dự án sẽ nhớ lại đúng địa chỉ dự án vừa xoá.
    const cuaDuAn = (x) => x.taiKhoanId === tkId && (!duAn || x.duAn === duAn);
    for (let i = 0; i < 20 && dieuPhoi.luong.some(cuaDuAn); i++) await new Promise((r) => setTimeout(r, 500));
    if (duAn ? dieuPhoi.duAnDangChay(duAn) || dieuPhoi.luong.some(cuaDuAn) : dieuPhoi.dangChay) {
      log('warning', `⚠ "${tk.ten}": dự án đang chạy lại — bỏ qua tự xoá dự án Flow.`);
      continue;
    }
    log('info', `🗑 "${tk.ten}": tự xoá dự án Flow ${url}…`);
    const r = await xoaDuAnFlow(url, {
      taoCuaSo: () => taoCuaSoAn(tk, 'Flow · xoá dự án'), dongCuaSo: dongCuaSoAn, trangChu: FLOW_URL,
      choMs: Number(process.env.FLOW_CHO_SAN_SANG_MS) || 25000
    });
    if (r.ok) {
      if (!duAn || tk.flowUrl === url) taiKhoan.sua(tkId, { flowUrl: '' });
      dieuPhoi.boFlowTen(tkId, duAn);
      log('success', `🗑 "${tk.ten}": đã xoá dự án Flow — lần chạy sau app tự mở dự án mới.`);
    } else {
      log('warning', `⚠ "${tk.ten}": không tự xoá được dự án Flow — ${r.lyDo}. Dự án vẫn giữ nguyên.` +
        (r.chiTiet ? ` Chẩn đoán: ${JSON.stringify(r.chiTiet)}` : ''));
    }
    baoTrangThai();
  }
}

// ── File ──────────────────────────────────────────────────────────────────
function docFile(p) {
  const duoi = path.extname(p).slice(1).toLowerCase();
  return { ten: path.basename(p), mime: MIME[duoi] || 'image/png', b64: fs.readFileSync(p).toString('base64') };
}
function ghiFile(dich, buf) {
  fs.mkdirSync(path.dirname(dich), { recursive: true });
  fs.writeFileSync(dich, buf);
}
/** File Flow đã tải về thư mục tạm → chuyển sang chỗ kết quả (khác ổ đĩa thì chép rồi xoá). */
function chuyenFile(tu, den) {
  fs.mkdirSync(path.dirname(den), { recursive: true });
  try { fs.renameSync(tu, den); } catch (err) {
    if (err.code !== 'EXDEV' && err.code !== 'EPERM') throw err;
    fs.copyFileSync(tu, den);
    try { fs.unlinkSync(tu); } catch (_) {}
  }
}
/** Ảnh gửi lên kho Flow (UPLOAD_IMAGES_TO_FLOW đọc {dataUrl, name, type}). */
function docAnh(p) {
  const f = docFile(p);
  return { dataUrl: `data:${f.mime};base64,${f.b64}`, name: f.ten, type: f.mime };
}
const slugThuMuc = (s) => String(s).replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 60);
function anhTrongThuMuc(dir) {
  return fs.readdirSync(dir).filter((f) => DUOI_ANH.test(f)).sort(hd.soSanhTuNhien).map((f) => path.join(dir, f));
}
/** Chép ảnh nhân vật vào thư mục dữ liệu, để xoá/di chuyển ảnh gốc không làm hỏng nhân vật. */
function chepAnhNhanVat(nvId, ds) {
  const dir = path.join(app.getPath('userData'), 'nhan-vat', nvId);
  fs.mkdirSync(dir, { recursive: true });
  return ds.map((p) => {
    if (p.startsWith(dir)) return p;
    const dich = path.join(dir, `${Date.now().toString(36)}-${path.basename(p)}`);
    fs.copyFileSync(p, dich);
    return dich;
  });
}

// ── Lệnh từ giao diện ─────────────────────────────────────────────────────
const LENH = {
  trangThai: () => ({ ...trangThai(), nhatKy }),
  trangThaiDu: () => ({ ...trangThaiGui(true), nhatKy }),   // 1.4.14: giao diện xin bản đủ (mở lần đầu / gói lệch)
  them: (p) => dieuPhoi.them(p),
  quetDaCo: (p) => dieuPhoi.quetDaCo(p),   // 1.4.2
  // 1.3.0: Chạy / Dừng theo dự án (có duAn) — không có duAn = mọi dự án như bản cũ.
  chay: ({ duAn } = {}) => (duAn ? dieuPhoi.chayDuAn(duAn) : dieuPhoi.chayTatCa()),
  dung: ({ duAn } = {}) => (duAn ? dieuPhoi.dungDuAn(duAn) : dieuPhoi.dungTatCa()),
  taoLai: ({ ids, chay }) => dieuPhoi.taoLai(ids, chay),
  dungViec: ({ ids }) => dieuPhoi.dungViec(ids),
  chayViec: ({ ids }) => dieuPhoi.chayViec(ids),
  doiTaiKhoan: ({ ids }) => dieuPhoi.doiTaiKhoan(ids || []),   // 1.4.9: nút "Đổi tài khoản" ở việc đang chạy / treo
  kiemViecDo: ({ ids } = {}) => dieuPhoi.kiemViecDo(Array.isArray(ids) ? ids : null),
  // 1.5.2: cột chi tiết — hiện tab (cửa sổ) đang chạy việc, hoặc mở một chat Muse việc đã chạy; tải video từ chat đó.
  xemTabViec: ({ id, thread } = {}) => xemTabViec(id, thread),
  taiTuChat: ({ id, thread } = {}) => dieuPhoi.taiTuChat(id, thread),   // 1.4.12: nút "Kiểm tra việc dở" (Muse); không có ids = mọi việc dở
  xoaViec: ({ ids }) => dieuPhoi.xoaViec(ids),
  suaViec: ({ id, thay }) => dieuPhoi.suaViec(id, thay),
  // 1.4.0: đổi prompt nhiều việc, đổi ngay sang Muse / Flow, đưa lên Google Drive, chạy lại tài khoản đang nghỉ.
  doiPrompt: ({ ids, ...p }) => dieuPhoi.doiPrompt(ids || [], p),
  doiNenViec: ({ ids, nen, chay = true }) => dieuPhoi.doiNenViec(ids || [], nen, chay),
  lenDriveViec: ({ ids }) => dieuPhoi.lenDriveViec(ids || []),
  chayLaiTaiKhoan: ({ id }) => dieuPhoi.chayLaiTaiKhoan(id),
  boDanhDau: ({ id }) => dieuPhoi.boDanhDau(id),   // 1.4.7: bỏ cảnh báo "nghi bị Google đánh dấu"
  chayLaiMoiTaiKhoan: () => {
    const ds = taiKhoan.list().filter((a) => { const sk = dieuPhoi.sucKhoeTk()[a.id]; return sk && sk.muc === 'loi' && a.trangThai !== 'can-dang-nhap'; });
    for (const a of ds) dieuPhoi.chayLaiTaiKhoan(a.id);
    return { ok: true, so: ds.length };
  },
  /** Thư mục Google Drive trên máy (Google Drive cho máy tính) của dự án: hộp chọn thư mục. */
  chonThuMucDrive: async ({ duAn } = {}) => {
    const goiY = timThuMucDrive()[0];
    const r = await dialog.showOpenDialog(win, { title: 'Thư mục Google Drive trên máy (vd G:\\My Drive)', defaultPath: goiY || undefined, properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    dieuPhoi.datCaiDat({ thuMucDrive: r.filePaths[0] }, duAn);
    return r.filePaths[0];
  },
  timDrive: () => timThuMucDrive(),
  datThuMucDrive: ({ duAn, thuMuc }) => { dieuPhoi.datCaiDat({ thuMucDrive: String(thuMuc || '') }, duAn); return true; },
  taoDuAn: ({ ten, taiKhoan: ds, chaySong, tuDuAn, boLoai }) => dieuPhoi.taoDuAn(ten, ds, chaySong, tuDuAn, boLoai),
  datTaiKhoanDuAn: ({ id, taiKhoan: ds, chaySong, boLoai }) => dieuPhoi.datTaiKhoanDuAn(id, ds, chaySong, boLoai),
  doiTenDuAn: ({ id, ten }) => dieuPhoi.doiTenDuAn(id, ten),
  xoaDuAn: ({ id }) => xoaDuAnVaDon(id),
  thuDuLieuDuAn: async ({ id }) => { const r = await DD.thuDuAn(moiTruongDuAn(id)); return { byte: r.byte, soKetQua: r.soKetQua }; },
  luuNhanVat: (nv) => {
    const id = nv.id || `nv-${Date.now().toString(36)}`;
    dieuPhoi.luuNhanVat({ id, ten: String(nv.ten || '').trim() || 'Nhân vật', moTa: nv.moTa || '',
      anh: chepAnhNhanVat(id, (nv.anh || []).filter((p) => fs.existsSync(p))) });
    return { ok: true, id };
  },
  xoaNhanVat: ({ id }) => {
    dieuPhoi.xoaNhanVat(id);
    try { fs.rmSync(path.join(app.getPath('userData'), 'nhan-vat', id), { recursive: true, force: true }); } catch (_) {}
  },
  luuMauPrompt: ({ ds }) => dieuPhoi.luuMauPrompt(ds),
  // 1.3.0: { duAn, ...cài đặt } → lưu vào cài đặt RIÊNG của dự án đó.
  datHenGio: ({ loai, hen }) => dieuPhoi.datHenGio(loai, hen),
  dungHen: ({ loai, id }) => dieuPhoi.dungHen(id || loai),
  xoaHenGio: ({ id }) => dieuPhoi.xoaHenGio(id),   // 1.4.14
  datCaiDat: (c) => { const { duAn, ...m } = c || {}; const r = dieuPhoi.datCaiDat(m, duAn); if ('nheMay' in m) datUuTienMoiLuong(); return r; },
  /** 1.4.5: "Lưu làm cài đặt mặc định" — áp cho dự án mới và mọi dự án đang có (giữ thư mục / mẫu tên riêng). */
  datCaiDatMacDinh: (c) => { const { duAn, ...m } = c || {}; const r = dieuPhoi.datMacDinh(m, duAn); if ('nheMay' in m) datUuTienMoiLuong(); return r; },

  themTaiKhoan: ({ ten, nen }) => { const a = taiKhoan.them(ten, nen); baoTrangThai(); return a; },
  suaTaiKhoan: ({ id, thay }) => { taiKhoan.sua(id, thay); baoTrangThai(); },
  xoaTaiKhoan: async ({ id }) => {
    if (dangNhap && dangNhap.id === id) await dongDangNhap(false);
    const r = taiKhoan.xoa(id);
    if (r.ok) { try { await session.fromPartition(r.taiKhoan.partition).clearStorageData(); } catch (_) {} }
    baoTrangThai();
    return r;
  },
  dangXuat: async ({ id }) => {
    const tk = taiKhoan.tim(id);
    if (!tk) return;
    await session.fromPartition(tk.partition).clearStorageData();
    // 1.5.0: tài khoản Flow và Flow Music đi kèm dùng chung phiên → đăng xuất một bên là đăng xuất cả hai.
    const cung = taiKhoan.list().filter((a) => a.partition === tk.partition);
    for (const a of cung) taiKhoan.sua(a.id, { trangThai: 'can-dang-nhap' });
    log('warning', `🚪 Đã đăng xuất "${tk.ten}"${cung.length > 1 ? ' (cả Google Flow và Flow Music — dùng chung đăng nhập)' : ''}`);
    baoTrangThai();
  },
  kiemTaiKhoan: ({ id }) => kiemTaiKhoan(id, true),
  capNhatToken: () => capNhatToken(),
  xoaChatTaiKhoan: ({ id }) => xoaChat(id),
  /** Xoá chat Muse của các việc đã chọn (việc nào còn đường dẫn chat). */
  xoaChatViec: async ({ ids }) => {
    const ds = dieuPhoi.viec.filter((j) => ids.includes(j.id) && j.thread && j.taiKhoan && j.trangThai !== 'chay');
    let da = 0, hong = 0;
    for (const tkId of new Set(ds.map((j) => j.taiKhoan))) {
      const r = await xoaChat(tkId, ds.filter((j) => j.taiKhoan === tkId).map((j) => j.thread));
      if (!r.ok) return r;
      da += r.da; hong += r.hong;
    }
    dieuPhoi.boThread(ds.map((j) => j.id));
    return { ok: true, da, hong, boQua: ids.length - ds.length };
  },
  moDangNhap: ({ id, khung }) => moDangNhap(id, khung),
  khungDangNhap: ({ khung }) => datKhungDangNhap(khung),
  dongDangNhap: () => dongDangNhap(true),
  xemLuong: ({ bat }) => {
    xemLuong = !!bat;
    for (const w of [...viewCuaLuong.values(), ...tabsFlow.tabs.map((t) => t.view)]) {
      if (w.isDestroyed()) continue;
      w.setSkipTaskbar(!xemLuong);
      if (xemLuong) w.showInactive(); else w.hide();
    }
  },

  chonAnh: async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Ảnh', extensions: ['png', 'jpg', 'jpeg', 'webp'] }] });
    return r.canceled ? [] : r.filePaths;
  },
  chonThuMucAnh: async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    return { thuMuc: r.filePaths[0], anh: anhTrongThuMuc(r.filePaths[0]) };
  },
  /** 1.2.9: thư mục lưu video "Ảnh xong → tự tạo video" RIÊNG của một dự án (trang Tạo ảnh). */
  chonThuMucVideoDuAn: async ({ id }) => {
    const r = await dialog.showOpenDialog(win, { title: 'Thư mục lưu video tạo từ ảnh của dự án này', properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    dieuPhoi.datThuMucVideoDuAn(id, r.filePaths[0]);
    return r.filePaths[0];
  },
  boThuMucVideoDuAn: ({ id }) => dieuPhoi.datThuMucVideoDuAn(id, ''),
  chonThuMucRa: async ({ loai, duAn }) => {
    const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    dieuPhoi.datCaiDat({ [{ video: 'thuMucVideo', nhac: 'thuMucNhac' }[loai] || 'thuMucAnh']: r.filePaths[0] }, duAn);
    return r.filePaths[0];
  },
  // 1.4.3: nút "Quét thư mục…" — chọn thư mục đang có file đánh số làm dở để quét (file mới cũng lưu vào đó).
  chonThuMucQuet: async ({ duAn, loai }) => {
    const d = dieuPhoi.duAn.find((x) => x.id === duAn);
    const truoc = (d && d.thuMucQuet && d.thuMucQuet[loai]) || dieuPhoi.thuMucRa(loai, duAn);
    const ten = { video: 'video', nhac: 'nhạc' }[loai] || 'ảnh';
    const r = await dialog.showOpenDialog(win, { title: `Chọn thư mục đang có ${ten} đánh số làm dở để quét`, defaultPath: truoc || undefined, properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    return dieuPhoi.datThuMucQuet(duAn, loai, r.filePaths[0]);
  },
  boThuMucQuet: ({ duAn, loai }) => dieuPhoi.datThuMucQuet(duAn, loai, ''),
  // 1.4.9: "Tạo video từ thư mục ảnh" theo dõi thư mục — ảnh mới thêm vào tự thành việc video.
  theoDoiThuMuc: (p) => dieuPhoi.theoDoiThuMuc(p),
  boTheoDoiThuMuc: ({ duAn }) => dieuPhoi.boTheoDoiThuMuc(duAn),
  nhapPrompt: async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Văn bản', extensions: ['txt', 'csv', 'md'] }] });
    return r.canceled ? null : fs.readFileSync(r.filePaths[0], 'utf8').replace(/^\uFEFF/, '');
  },
  // 1.4.6: file .txt prompt video RIÊNG từng ảnh (Ảnh xong → tự tạo video / Tạo video từ thư mục ảnh): dòng N ↔ ảnh N.
  nhapPromptRieng: async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Chọn file .txt prompt video riêng từng ảnh', properties: ['openFile'], filters: [{ name: 'Văn bản', extensions: ['txt', 'csv', 'md'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    return { ten: path.basename(r.filePaths[0]), noiDung: fs.readFileSync(r.filePaths[0], 'utf8').replace(/^\uFEFF/, '') };
  },
  nhapNhieuFile: async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Văn bản', extensions: ['txt', 'csv', 'md'] }] });
    if (r.canceled) return [];
    return r.filePaths.sort(hd.soSanhTuNhien).map((p) => ({
      ten: path.basename(p).replace(/\.[^.]+$/, ''), noiDung: fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')
    }));
  },
  luuBanSao: async ({ file }) => {
    if (!file || !fs.existsSync(file)) return { ok: false, loi: 'File không còn' };
    const r = await dialog.showSaveDialog(win, { defaultPath: path.basename(file) });
    if (r.canceled || !r.filePath) return { ok: false };
    fs.copyFileSync(file, r.filePath);
    return { ok: true };
  },
  moFile: ({ file }) => shell.openPath(file),
  hienTrongThuMuc: ({ file }) => { if (file && fs.existsSync(file)) shell.showItemInFolder(file); },
  moThuMuc: ({ dir }) => { fs.mkdirSync(dir, { recursive: true }); return shell.openPath(dir); },
  moThuMucDuLieu: () => shell.openPath(app.getPath('userData')),
  // 1.4.12: Cài đặt → Cả app → "Dọn dữ liệu thừa…" (src/main/don-dep.js).
  quetDuLieu: async () => DD.tomTat(await DD.quet(moiTruongDonDep())),
  donDuLieu: ({ muc }) => donDuLieu(muc || []),
  moLink: ({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); },
  tonTai: ({ files }) => (files || []).map((f) => fs.existsSync(f)),
  xoaNhatKy: () => { nhatKy.length = 0; },
  /** Xuất nhật ký đang hiện ra file .txt (người dùng chọn chỗ lưu). */
  xuatNhatKy: async ({ chu }) => {
    const d = new Date(), h = (n) => String(n).padStart(2, '0');
    const ten = `nhat-ky-${d.getFullYear()}${h(d.getMonth() + 1)}${h(d.getDate())}-${h(d.getHours())}${h(d.getMinutes())}.txt`;
    const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), ten),
      filters: [{ name: 'Văn bản', extensions: ['txt'] }] });
    if (r.canceled || !r.filePath) return { ok: false };
    const xd = process.platform === 'win32' ? '\r\n' : '\n';
    fs.writeFileSync(r.filePath, '\uFEFF' + String(chu || '').split(/\r?\n/).join(xd) + xd, 'utf8');
    return { ok: true, file: r.filePath };
  },
  /** Hộp chọn thư mục lưu khi tải về hàng loạt (bài kiểm thử thay bằng hàm giả). */
  chonThuMucTai: async ({ soFile }) => {
    const r = await dialog.showOpenDialog(win, { title: `Chọn thư mục lưu ${soFile} file`, properties: ['openDirectory', 'createDirectory'] });
    return r.canceled ? '' : r.filePaths[0] || '';
  },
  /**
   * Tải về hàng loạt các việc đã chọn vào một thư mục, đặt tên lại theo `mau` (mặc định {stt}).
   * File trên máy còn → chép. Mất (vd việc làm trước 1.0.2, file nằm chỗ khác đã bị xoá) mà việc Muse còn
   * chat → mở lại ĐÚNG chat cũ trong cửa sổ ẩn và lấy file — KHÔNG gửi lại prompt, không tốn lượt.
   */
  taiNhieu: async ({ ids, mau, tuChat = true }) => {
    if (dangTaiNhieu) return { ok: false, loi: 'Đang tải về — đợi lượt trước xong đã' };
    mau = String(mau || '').trim() || hd.MAU_TEN_ANH_MAC_DINH;
    const ke = hd.keHoachTai(dieuPhoi.viec.filter((j) => (ids || []).includes(j.id)), (f) => fs.existsSync(f));
    if (!tuChat) { ke.khongDuoc.push(...ke.tuChat); ke.tuChat = []; }
    const soViec = new Set(ke.coFile.map((x) => x.j)).size + ke.tuChat.length;
    if (!soViec) {
      return { ok: false, loi: ke.chuaXong && !ke.khongDuoc.length ? 'Các việc đã chọn chưa xong' : 'Các việc đã chọn không còn file trên máy, cũng không còn chat Muse để lấy lại' };
    }
    const thuMuc = await LENH.chonThuMucTai({ soFile: soViec });
    if (!thuMuc) return { ok: false };
    dangTaiNhieu = true;
    const daDung = new Set();
    // Không bao giờ ghi đè: trùng tên (file có sẵn, hoặc hai việc cùng số thứ tự) → thêm (2), (3)…
    const dich = (j, mime, i) => {
      const d = dieuPhoi.duAn.find((x) => x.id === j.duAn) || { ten: 'Du_an' };
      const goc = path.join(thuMuc, hd.tenFile(d, j, mime, i, mau));
      let p = goc;
      for (let n = 2; fs.existsSync(p) || daDung.has(p); n++) p = goc.replace(/(\.[^.\\/]+)$/, ` (${n})$1`);
      daDung.add(p);
      fs.mkdirSync(path.dirname(p), { recursive: true });
      return p;
    };
    let da = 0, layLai = 0;
    const hong = [...ke.khongDuoc.map((j) => `#${j.so}: không còn file, cũng không còn chat`)];
    try {
      for (const { j, i, nguon } of ke.coFile) {
        try { fs.copyFileSync(nguon, dich(j, hd.mimeTuDuoi(nguon), i)); da++; } catch (err) { hong.push(`#${j.so}: ${err.message}`); }
      }
      // Lấy lại từ chat: mỗi tài khoản một cửa sổ ẩn, lần lượt từng chat.
      const theoTk = new Map();
      for (const j of ke.tuChat) theoTk.set(j.taiKhoan, [...(theoTk.get(j.taiKhoan) || []), j]);
      for (const [tkId, ds] of theoTk) {
        const tk = taiKhoan.tim(tkId);
        if (!tk) { hong.push(...ds.map((j) => `#${j.so}: tài khoản đã bị xoá khỏi app`)); continue; }
        log('info', `⬇ "${tk.ten}": lấy lại ${ds.length} file từ chat Muse cũ…`);
        const w = taoCuaSoAn(tk, 'Muse · tải lại từ chat');
        const l = new Luong({ id: 'tai-lai', taiKhoan: tk, wc: w.webContents, nguon: NGUON_TRANG, goc: GOC_MUSE, log, ...tuyChonLuongMuse() });
        try {
          for (const j of ds) {
            // Bản sao có thread → luồng chỉ mở chat và chờ lấy kết quả, không bao giờ gửi prompt.
            const r = await l.chay({ ...j, files: [] }, {
              tinNhan: '', files: [], png: dieuPhoi.cd(j.duAn).png, choToiDaGiay: 90, choChuGiay: 30,
              choGui: async () => {}, capNhat: () => {}
            });
            if (!r.ok) { hong.push(`#${j.so}: ${r.loi || 'không lấy được từ chat'}`); continue; }
            const cu = j.files || [];
            const moi = r.files.map((f, i) => { const p = dich(j, f.mime, i); fs.writeFileSync(p, Buffer.from(f.b64, 'base64')); return p; });
            layLai += moi.length;
            da += moi.length;
            // File cũ đã mất → app trỏ sang bản vừa tải để còn xem / nối video.
            j.files = moi.map((p, i) => (cu[i] && fs.existsSync(cu[i]) ? cu[i] : p));
            j.tam = false;
            dieuPhoi.luu();
            log('info', `⬇ #${j.so} lấy lại từ chat → ${moi[0]}`);
          }
        } finally {
          dongCuaSoAn(w);
        }
      }
    } finally {
      dangTaiNhieu = false;
      baoTrangThai();
    }
    for (const h of hong) log('warning', `⬇ ${h}`);
    log(hong.length ? 'warning' : 'success', `⬇ Đã tải ${da} file về ${thuMuc}${layLai ? ` (${layLai} file lấy lại từ chat Muse)` : ''}${hong.length ? ` · ${hong.length} việc không tải được` : ''}`);
    return { ok: true, da, layLai, hong: hong.length, thuMuc };
  },

  // 1.6.0 Footage (Pexels / Pixabay qua API chính thức) — src/main/footage.js
  footageDatCaiDat: (c) => footage.datCaiDat(c),
  footageMoFile: async ({ duAn } = {}) => {
    const r = await dialog.showOpenDialog(win, { title: 'Mở danh sách footage (<tên>_footage.xlsx)', properties: ['openFile'],
      filters: [{ name: 'Danh sách footage', extensions: ['xlsx', 'csv'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    return footage.napTep(r.filePaths[0], duAn);   // 1.6.5: lưu vào thư mục Videos của dự án đang mở
  },
  footageNapTep: ({ tep, duAn }) => footage.napTep(tep, duAn),
  footageThuMucDuAn: ({ duAn } = {}) => footage.veThuMucDuAn(duAn),
  footageChonThuMuc: async () => {
    const d = footage.ds;
    const r = await dialog.showOpenDialog(win, { title: 'Thư mục lưu footage (vd thư mục Videos của project CapCut Draft Studio)',
      defaultPath: d && d.thuMuc, properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    footage.datThuMuc(r.filePaths[0]);
    return r.filePaths[0];
  },
  footageChay: () => {
    const loi = footage.loiTruocChay();
    if (loi) return { ok: false, loi };
    footage.chay().catch((e) => log('error', `❌ Footage: ${e.message}`));   // chạy nền, giao diện theo dõi qua trạng thái
    return { ok: true };
  },
  footageDung: () => footage.dungLai(),
  footageTimLai: () => {   // 1.6.2: clip cũ sang _bo, tìm + tải lại theo cách chấm khớp mới
    const r = footage.timLai();
    if (!r.ok) return r;
    const loi = footage.loiTruocChay();
    if (loi) return { ok: false, loi };
    footage.chay().catch((e) => log('error', `❌ Footage: ${e.message}`));
    return r;
  },
  footageDoi: ({ so }) => footage.doi(so),
  footageBo: ({ so }) => footage.bo(so),
  footageLayLai: ({ so }) => footage.layLai(so),
  footageXoaDs: () => footage.xoaDs(),
  // 1.6.6 Tải tay: app mở trang tìm của cảnh, bạn tự bấm Download, app đặt tên + lưu vào thư mục của danh sách.
  footageTayMo: ({ trang, so, cheDo } = {}) => footage.tayBatDau({ trang, so, cheDo }),   // 1.9.1 cheDo: loi / tatCa (Pexels)
  footageTayTuKhoa: () => footage.tayTuKhoaKhac(),
  footageTayBoQua: () => footage.tayBoQua(),
  footageTayHien: () => { if (cuaSoTay && !cuaSoTay.isDestroyed()) { cuaSoTay.show(); cuaSoTay.focus(); return { ok: true }; } return footage.tay.bat ? footage.tayMoCanh() : { ok: false, loi: 'Chưa mở Tải tay' }; },
  footageTayDong: () => footage.tayDong(),

  // 1.9.0 Âm thanh (Freesound CC0 / ElevenLabs) theo file _am_thanh.xlsx — src/main/am-thanh.js
  amDatCaiDat: (c) => amThanh.datCaiDat(c),
  amMoFile: async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Mở file âm thanh (<tên>_am_thanh.xlsx)', properties: ['openFile'],
      filters: [{ name: 'File âm thanh theo cảnh', extensions: ['xlsx', 'csv'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    return amThanh.napTep(r.filePaths[0]);   // lưu vào thư mục SFX cạnh file
  },
  amNapTep: ({ tep, thuMuc }) => amThanh.napTep(tep, thuMuc),
  amChonThuMuc: async () => {
    const d = amThanh.ds;
    const r = await dialog.showOpenDialog(win, { title: 'Thư mục lưu âm thanh (thư mục SFX trong folder VIDEO của project CapCut Draft Studio)',
      defaultPath: d && d.thuMuc, properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    amThanh.datThuMuc(r.filePaths[0]);
    return r.filePaths[0];
  },
  amChay: () => {
    const loi = amThanh.loiTruocChay();
    if (loi) return { ok: false, loi };
    amThanh.chay().catch((e) => log('error', `❌ Âm thanh: ${e.message}`));
    return { ok: true };
  },
  amDung: () => amThanh.dungLai(),
  amDoi: ({ khoa }) => amThanh.doi(khoa),
  amBo: ({ khoa }) => amThanh.bo(khoa),
  amLayLai: ({ khoa }) => amThanh.layLai(khoa),
  amXoaDs: () => amThanh.xoaDs(),

  // 1.8.0 Dashboard — src/main/dashboard.js
  dashChonGoc: async ({ duAn } = {}) => {
    const r = await dialog.showOpenDialog(win, { title: 'Chọn thư mục dự án tổng (chứa file prompt ảnh, animation, nhạc, motion, footage…)',
      defaultPath: dashboard.duLieu.goc || undefined, properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    return dashboard.chonGoc(r.filePaths[0], duAn);
  },
  dashDatGoc: ({ goc, duAn }) => dashboard.chonGoc(goc, duAn),
  dashBoGoc: ({ goc }) => dashboard.boGoc(goc),
  dashDatDuAn: ({ id }) => dashboard.datDuAn(id),
  dashDatMuc: ({ k, ...thay }) => dashboard.datMuc(k, thay),
  dashChonTep: ({ k, tep }) => dashboard.chonTep(k, tep),
  dashChayTatCa: () => dashboard.chayTatCa(),
  dashDungTatCa: () => dashboard.dungTatCa(),
  dashQuet: () => { dashboard.nho = null; return { ok: true }; },
  dashDatHen: (h) => dashboard.datHen(h),
  dashXoaHen: ({ id }) => dashboard.xoaHen(id),

  // 1.7.0 Motion graphic theo cảnh (Remotion) — src/main/motion.js
  motionDatCaiDat: (c) => motion.datCaiDat(c),
  motionMoFile: async ({ duAn } = {}) => {
    const r = await dialog.showOpenDialog(win, { title: 'Mở danh sách motion (<tên>_motion.xlsx)', properties: ['openFile'],
      filters: [{ name: 'Danh sách motion', extensions: ['xlsx', 'csv'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    return motion.napTep(r.filePaths[0], duAn);
  },
  motionNapTep: ({ tep, duAn }) => motion.napTep(tep, duAn),
  motionChonGoc: async () => {
    const d = motion.ds;
    const r = await dialog.showOpenDialog(win, { title: 'Thư mục dự án (có Audio, images, Videos bên trong)', defaultPath: d && d.goc,
      properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    return motion.datGoc(r.filePaths[0]);
  },
  motionChonThuMucVideo: async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Thư mục lưu video motion (thư mục Videos của project CapCut Draft Studio)',
      defaultPath: motion.thuMucRa() || undefined, properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    return motion.datThuMucVideo(r.filePaths[0]);
  },
  motionVideoMacDinh: () => motion.datThuMucVideo(''),
  motionQuet: () => motion.quet(),
  motionChay: ({ so } = {}) => {
    if (!motion.ds) return { ok: false, loi: 'Chưa mở danh sách motion' };
    if (motion.dangChay) return { ok: false, loi: 'Đang tạo video' };
    motion.chay(Array.isArray(so) && so.length ? so : undefined).catch((e) => log('error', `❌ Motion: ${e.message}`));   // chạy nền
    return { ok: true };
  },
  motionDung: () => motion.dungLai(),
  motionBo: ({ so }) => motion.bo(so),
  motionLayLai: ({ so }) => motion.layLai(so),
  motionXoaDs: () => motion.xoaDs(),
  motionMoVideo: ({ so }) => {
    const x = motion.ds && motion.ds.canh.find((y) => y.so === so);
    return x && x.tepRa ? shell.openPath(x.tepRa) : null;
  },

  kiemCapNhat: () => capNhat && capNhat.kiemTra(),
  caiCapNhat: ({ epBuoc }) => capNhat && capNhat.caiDat({ moLai: true, epBuoc: !!epBuoc })
};

// ── Engine Flow trong các tab Flow (thay chrome.runtime / chrome.storage của tiện ích) ──
ipcMain.handle('flow:message', async (event, message) => {
  try {
    return await mayFlow.handleEngineMessage(message, event.sender);
  } catch (err) {
    log('error', `❌ Lỗi xử lý ${message && message.action}: ${err.message}`);
    return { success: false, ok: false, error: err.message };
  }
});
ipcMain.handle('flow:storage', async (event, { op, arg }) => {
  switch (op) {
    case 'get': {
      // veoSettings là cài đặt của MẺ đang giao cho CHÍNH tab hỏi (mỗi tab một mẻ khác nhau) —
      // engine đọc lại sau mỗi lần tự F5. Lọc selector sai đã bị bỏ trước mẻ (kiem-truoc.js).
      const kq = storeFlow.get(arg);
      const hoi = arg == null || arg === 'veoSettings' || (Array.isArray(arg) && arg.includes('veoSettings')) ||
        (typeof arg === 'object' && !Array.isArray(arg) && 'veoSettings' in arg);
      const tab = tabsFlow.findByWcId(event.sender.id);
      if (hoi && tab && tab.caiDatEngine) kq.veoSettings = tab.caiDatEngine;
      return locVeoSettings(kq);
    }
    case 'set': return storeFlow.set(catVeoProjects(arg)) && undefined;
    case 'remove': return storeFlow.remove(arg) && undefined;
    case 'clear': return undefined;          // không cho engine xoá sạch kho của cả app
    default: return undefined;
  }
});

ipcMain.handle('app', async (_e, lenh, duLieu) => {
  const f = LENH[lenh];
  if (!f) return { ok: false, loi: `Lệnh lạ: ${lenh}` };
  try {
    const r = await f(duLieu || {});
    baoTrangThai();
    return r;
  } catch (err) {
    log('error', `Lỗi lệnh ${lenh}: ${err.message}`);
    return { ok: false, loi: err.message };
  }
});

// ── Cửa sổ ────────────────────────────────────────────────────────────────
function taoCuaSo() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1100, minHeight: 680,
    backgroundColor: '#120f24', title: `AI Automation Studio ${pkg.version}`,
    icon: path.join(__dirname, 'icons', process.platform === 'win32' ? 'icon.ico' : 'icon256.png'),
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'src/main/preload-ui.js'), contextIsolation: true, sandbox: false }
  });
  win.loadFile(path.join(__dirname, 'src/ui/index.html'));
  win.webContents.on('did-finish-load', () => baoTrangThai());
  // 1.4.0: thu nhỏ thì thôi báo trạng thái (giao diện không ai xem) — mở lại thì báo ngay.
  win.on('restore', () => { if (boLoBao) baoTrangThai(); });
  // 1.4.4: không dùng app thì giao diện chỉ được báo 2 giây một lần; quay lại app → báo ngay cho khỏi thấy cũ.
  win.on('focus', () => baoNgay());
  // Đóng cửa sổ chính = thoát app (các cửa sổ luồng ẩn không được giữ app sống).
  win.on('closed', () => { win = null; app.quit(); });
}

app.whenReady().then(() => {
  // 1.3.4: du-lieu.json ~2 MB với vài trăm việc, mỗi lần đổi trạng thái là ghi lại cả file (đồng bộ, chặn tiến trình
  // chính) — gom ghi mỗi 1,5 s thay vì 0,25 s. Thoát app vẫn ghi nốt (store.close()).
  store = new Store(path.join(app.getPath('userData'), 'du-lieu.json'), (m) => log('warning', m), { nhipMs: 1500 });
  taiKhoan = new QuanLyTaiKhoan(store, log);
  // 1.6.0: tải footage theo cảnh qua API chính thức của từng trang (FOOTAGE_*_URL: máy chủ giả của bài kiểm).
  footage = new QuanLyFootage({
    store, log, bao: () => baoTrangThai(),
    fetch: (u, o) => net.fetch(u, o),
    taiVe: taiFootageVe,
    taiVeCat: taiFootageCat,   // 1.10.0
    uaWiki: `AIAutomationStudio/${pkg.version} (https://github.com/RollReus6868/AI-Automation-Studio)`,
    thuMucGoc: thuMucChanDoan(''),
    thuMucDuAn: thuMucVideosDuAn,   // 1.6.5
    tay: { mo: moCuaSoTay, dong: dongCuaSoTay },   // 1.6.6
    mauTay: process.env.FOOTAGE_TAY_URL || '',     // bài kiểm: trang stock giả
    goc: { pexels: process.env.FOOTAGE_PEXELS_URL || undefined, pixabay: process.env.FOOTAGE_PIXABAY_URL || undefined,
      coverr: process.env.FOOTAGE_COVERR_URL || undefined, wikimedia: process.env.FOOTAGE_WIKIMEDIA_URL || undefined, nasa: process.env.FOOTAGE_NASA_URL || undefined }
  });
  // 1.9.0: hiệu ứng âm thanh theo _am_thanh.xlsx qua API Freesound / ElevenLabs (AM_*_URL: máy chủ giả của bài kiểm).
  amThanh = new QuanLyAmThanh({
    store, log, bao: () => baoTrangThai(),
    fetch: (u, o) => net.fetch(u, o),
    goc: { freesound: process.env.AM_FREESOUND_URL || undefined, elevenlabs: process.env.AM_ELEVEN_URL || undefined }
  });
  // 1.7.0: video motion graphic theo cảnh — vẽ ở tiến trình con (Remotion + Chrome Headless Shell / Chrome / Edge).
  motion = new QuanLyMotion({ store, log, bao: () => baoTrangThai(), thuMucDuAn: thuMucVideosDuAn, taoTienTrinh: taoTienTrinhMotion });

  // ── Google Flow: kho của engine (thay chrome.storage.local), tab ngầm, tải về, "background" ──
  // 1.4.5: kho engine Flow gom ghi 1 giây (engine lưu dự án gần như mỗi lần prompt đổi trạng thái), không thụt lề.
  storeFlow = new Store(path.join(app.getPath('userData'), 'flow-engine.json'), (m) => log('warning', m), { nhipMs: 1000 });
  storeFlow.prettyPrint = false;
  donKhoFlow();
  tabsFlow = new QuanLyTabFlow({
    taoCuaSo: (acc, tieuDe) => { const w = taoCuaSoAn(acc, tieuDe); if (xemLuong) w.showInactive(); return w; },
    dongCuaSo: dongCuaSoAn, log,
    // Chỉ dùng cho kiểm thử: FLOW_TEST_NGUON=<module> thay engine / trình tiêm bằng bản giả.
    nguon: process.env.FLOW_TEST_NGUON ? require(path.resolve(process.env.FLOW_TEST_NGUON)) : undefined
  });
  taiVeFlow = new DownloadManager({
    getSettings: () => ({}),
    findTabByWcId: (id) => tabsFlow.findByWcId(id),
    boQuaWc: (id) => wcNhac.has(id),   // 1.5.0: cửa sổ Flow Music dùng chung phiên — tải của nó không phải của tab Flow
    dirForTab: (tab) => (tab && tab.thuMucTai) || path.join(app.getPath('userData'), 'flow-tai-tam', 'khac'),
    log: (muc, chu) => { if (muc !== 'success') log(muc, chu); },
    notifyTab: (tabId, payload) => {
      const t = tabsFlow.find(tabId);
      if (t && payload && payload.action === 'DOWNLOAD_DONE') {
        if (t.onTai) { try { t.onTai(payload.path); } catch (err) { log('error', err.message); } }
        setTimeout(() => mayFlow.theoDoiAnhThamChieu(t, 'tải về').catch(() => {}), 800);
      }
      return tabsFlow.dispatch(tabId, payload);
    }
  });
  mayFlow = taoMayFlow({
    tabs: tabsFlow, taiVe: taiVeFlow, log,
    layCaiDat: () => dieuPhoi.caiDat.flow,
    conViec: () => dieuPhoi.viec.some((j) => j.trangThai === 'cho' || j.trangThai === 'chay'),
    thongBao: () => {},
    // Tài khoản Flow lỗi: dự án còn tài khoản Flow khác (hoặc ảnh chuyển được sang Muse) → cho nghỉ, dừng tab của nó,
    // việc sang tài khoản khác ngay (như Muse).
    nghiTaiKhoan: (tkId, ms, lyDo) => {
      if (!dieuPhoi.coDuPhong(tkId)) return false;
      dieuPhoi._choNghi(tkId, lyDo, ms);
      for (const x of dieuPhoi.luong) if (x.taiKhoanId === tkId && !x.luong.ranh) x.luong.dung(lyDo);
      return true;
    },
    nghiCaMay: (ms, lyDo, tru) => dieuPhoi.nghiCaFlow(ms, lyDo, tru),
    ghiBatThuong: (tkId) => dieuPhoi.ghiBatThuong(tkId)   // 1.4.7: nhận ra tài khoản bị Google đánh dấu
  });

  dieuPhoi = new DieuPhoi({
    store, taiKhoan, taoLuong, huyLuong, docFile, ghiFile, chuyenFile, log, bao: baoTrangThai, ramLuong, ramApp,   // 1.4.13: RAM
    thuMucRaMacDinh: path.join(app.getPath('documents'), 'AI Automation Studio'),
    thuMucTam: path.join(app.getPath('userData'), 'ket-qua-tam'),
    tonTai: (p) => fs.existsSync(p),
    // 1.4.2: quét thư mục lưu (tìm số đã có file) — đường dẫn tương đối "/", sâu tối đa 3 cấp thư mục con.
    dsFile: (goc) => {
      const ra = [];
      const di = (thuMuc, tien, sau) => {
        let ds = [];
        try { ds = fs.readdirSync(thuMuc, { withFileTypes: true }); } catch (_) { return; }
        for (const e of ds) {
          if (ra.length >= 200000) return;
          if (e.isFile()) ra.push(tien + e.name);
          else if (e.isDirectory() && sau > 0) di(path.join(thuMuc, e.name), `${tien}${e.name}/`, sau - 1);
        }
      };
      if (goc) di(goc, '', 3);
      return ra;
    },
    donDep: (don) => donDep(don),
    lenDrive: (x) => chepLenDrive(x),                                   // 1.4.0
    lenDriveWeb: (x) => lenDriveWeb(x),
    chayLaiFlow: (id) => mayFlow && mayFlow.chayLaiNgay && mayFlow.chayLaiNgay(id),
    // 1.3.7: Flow cho tài khoản nghỉ mà dự án không còn tài khoản Flow nào khác (máy Flow tự tạm dừng tab) → thẻ tài khoản đỏ.
    nghiFlow: (id) => {
      const so = mayFlow && mayFlow.soAnToanCua ? mayFlow.soAnToanCua(id) : null;
      return so && so.dangNghi ? { den: so.nghiDen, lyDo: so.lyDoNghi || 'Flow báo lỗi, tự chạy lại khi hết giờ nghỉ' } : null;
    },
    hetLuot: () => {
      if (dieuPhoi.caiDat.tatMayKhiXong) {
        // 1.4.9: còn dự án theo dõi thư mục ảnh (ảnh mới vào là tự chạy) → không tắt máy.
        if (dieuPhoi.coTheoDoiTuChay()) log('warning', '⏻ Không tắt máy dù bật "Tắt máy khi xong": còn dự án đang theo dõi thư mục ảnh, ảnh mới vào sẽ tự tạo video. Bấm "Dừng theo dõi" (trang Tạo video) hoặc Dừng dự án nếu muốn tắt máy khi xong.');
        else mayFlow.handleEngineMessage({ action: 'TRIGGER_SHUTDOWN', delay: 60 }, { id: -1 });
      }
      if (taiKhoan.ds.some((a) => a.nen === 'muse')) capNhatToken();   // chạy xong hàng chờ → cập nhật mức token Muse
    }
  });
  // 1.8.0: Dashboard — dự án tổng (một thư mục chứa mọi file đầu vào), bật / tắt từng mục, Chạy tất cả, báo cáo, hẹn giờ.
  dashboard = new QuanLyDashboard({ store, dieuPhoi, motion, footage, amThanh, log, bao: () => baoTrangThai(), duAnMacDinh: () => (dieuPhoi.duAn[0] || {}).id });
  setInterval(() => { try { dashboard.tick(); } catch (err) { log('error', `❌ Dashboard: ${err.message}`); } }, 2000);

  capNhat = new BoCapNhat({
    phienBan: pkg.version, repo: layRepo(pkg), platform: process.platform, arch: process.arch,
    execPath: process.execPath, isPackaged: app.isPackaged, env: process.env,
    thuMuc: app.getPath('userData'), apiGoc: process.env.MUSE_UPDATE_API,
    fetch: (u, o) => net.fetch(u, o), spawn,
    execFile: (c, a) => new Promise((r, j) => execFile(c, a, (e, out) => (e ? j(e) : r(out)))),
    thoatApp: () => app.quit(), moFinder: (p) => shell.showItemInFolder(p), moLink: (u) => shell.openExternal(u),
    coTabDangChay: () => dieuPhoi.coViecDangChay(), log, gui: () => baoTrangThai()
  });

  taoCuaSo();
  log('info', `AI Automation Studio ${pkg.version} đã mở. Dữ liệu: ${app.getPath('userData')}`);
  // 1.4.0: rà ưu tiên CPU của các trang chạy ngầm (trang mới / bật tắt "máy mượt").
  setInterval(datUuTienMoiLuong, 15000);
  // 1.3.4: RAM từng phần vào nhật ký mỗi 10 phút khi đang chạy (MUSE_RAM_MS đổi nhịp cho bài kiểm).
  setInterval(() => { try { if (dieuPhoi.dangChay || dieuPhoi.luong.length) baoRam(); } catch (_) {} },
    parseInt(process.env.MUSE_RAM_MS, 10) || 10 * 60 * 1000);

  // 1.3.6: có hẹn giờ đang bật (hoặc đang chạy theo hẹn) → giữ máy không tự ngủ, để tới giờ app còn chạy được.
  // Chỉ chặn máy NGỦ (màn hình vẫn tắt bình thường); tắt hết hẹn thì thôi chặn.
  let chanNgu = -1;
  const xetChanNgu = () => {
    try {
      const dh = dashboard ? dashboard.duLieu : {};
      const can = dieuPhoi.henGio.some((h) => h.bat) || dieuPhoi.henDangChay.size > 0 || (dh.hen || []).some((h) => h.bat) || !!dh.henDang;   // 1.8.0: hẹn của Dashboard
      if (can && chanNgu < 0) { chanNgu = powerSaveBlocker.start('prevent-app-suspension'); log('info', '⏰ Có hẹn giờ chạy: giữ máy không tự ngủ để tới giờ app chạy được.'); }
      else if (!can && chanNgu >= 0) { powerSaveBlocker.stop(chanNgu); chanNgu = -1; }
    } catch (_) {}
  };
  xetChanNgu();
  setInterval(xetChanNgu, 15000);

  // 1.4.12: việc Muse đã gửi từ lần chạy trước (app tắt đột ngột) → mở lại chat cũ kiểm, xong rồi thì tải về (không tạo lại).
  setTimeout(() => { try { dieuPhoi.kiemKhiMo(); } catch (err) { log('error', `❌ Kiểm việc dở: ${err.message}`); } },
    parseInt(process.env.MUSE_KIEM_KHI_MO_MS, 10) || 8000);
  if (!process.env.MUSE_NO_UPDATE_CHECK) {
    setTimeout(() => capNhat.kiemTra({ imLang: true }), 5000);
    setInterval(() => capNhat.kiemTra({ imLang: true }), 4 * 3600 * 1000);
  }
  // Bài kiểm thử: MUSE_TEST=tests/<bài>.js nhận đúng các đối tượng app đang dùng.
  if (process.env.MUSE_TEST) require(path.resolve(process.env.MUSE_TEST))({ win, app, LENH, dieuPhoi, taiKhoan, nhatKy, tabsFlow, mayFlow, storeFlow, docRam, baoRam, store, footage, motion, dashboard, amThanh });
});

let dangThoat = false;       // đang cài bản mới lúc thoát
let appDangThoat = false;    // app đang thoát → cửa sổ luồng được đóng thật (không chỉ ẩn)
app.on('before-quit', (e) => {
  appDangThoat = true;
  if (dangThoat) return;
  if (capNhat && capNhat.nenCaiKhiThoat()) {
    e.preventDefault();
    dangThoat = true;
    capNhat.caiDat({ moLai: false, epBuoc: true, thoat: true }).then((r) => { if (!r.ok) app.exit(0); });
    return;
  }
  try { dieuPhoi && dieuPhoi.dong(); } catch (_) {}
  try { motion && motion.dangChay && motion.dungLai(); } catch (_) {}   // 1.7.0: tắt tiến trình vẽ + Chrome của nó
  try { amThanh && amThanh.dangChay && amThanh.dungLai(); } catch (_) {}   // 1.9.0
  try { tabsFlow && tabsFlow.closeAll(); } catch (_) {}
  try { store && store.close(); } catch (_) {}
  try { storeFlow && storeFlow.close(); } catch (_) {}
  ghiNhatKyNgay();
});

app.on('window-all-closed', () => app.quit());
