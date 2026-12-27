'use strict';
// ============================================================================
//  footage-cat.js — 1.10.0: tải phim của Wikimedia Commons / NASA rồi cắt MỘT ĐOẠN thành MP4 cho CapCut.
//  Vì sao: Wikimedia chỉ có WebM / Ogg; phim NASA dài vài phút, đầu phim hay là bảng tên, giữa phim nhiều lần chuyển cảnh.
//  Cách: tải về thư mục tạm → ffprobe đọc cỡ + độ dài → xem nhỏ 4 hình / giây để tìm một đoạn liền (không cắt cảnh, không màn
//  đen / trắng) đủ dài → ffmpeg cắt đoạn đó, về 16:9, H.264, BỎ TIẾNG (lời dẫn / nhạc trong phim có thể có bản quyền riêng).
//  ffmpeg + ffprobe là bản đi kèm Remotion (đã có trong bộ cài từ 1.7.0) — không tải thêm gì.
// ============================================================================
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const TOI_DA_BYTE = 350 * 1024 * 1024;
const XEM = { w: 32, h: 18, fps: 4, giay: 90 };   // cửa sổ xem để tìm đoạn liền
const chan2 = (n) => Math.max(2, Math.round(n / 2) * 2);

/** Biến môi trường để ffmpeg của Remotion tìm thấy thư viện cạnh nó (Windows tự tìm DLL cùng thư mục). */
function moiTruong(thuMuc) {
  const e = { ...process.env };
  if (process.platform === 'linux') e.LD_LIBRARY_PATH = thuMuc;
  if (process.platform === 'darwin') e.DYLD_LIBRARY_PATH = thuMuc;
  return e;
}
function chayFf(thuMuc, ten, args, { dung, hanMs = 300000 } = {}) {
  return new Promise((xong, hong) => {
    const p = spawn(path.join(thuMuc, process.platform === 'win32' ? `${ten}.exe` : ten), args, { cwd: thuMuc, env: moiTruong(thuMuc), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    const ra = []; let loi = '', vi = '';
    const kiem = setInterval(() => { if (dung && dung()) { vi = 'đã dừng'; p.kill('SIGKILL'); } }, 300);
    const han = setTimeout(() => { vi = 'quá giờ'; p.kill('SIGKILL'); }, hanMs);
    const het = () => { clearInterval(kiem); clearTimeout(han); };
    p.stdout.on('data', (d) => ra.push(d));
    p.stderr.on('data', (d) => { loi = (loi + d).slice(-600); });
    p.on('error', (e) => { het(); hong(new Error(`không chạy được ${ten} (${e.code || e.message})`)); });
    p.on('close', (ma) => { het(); if (ma === 0 && !vi) xong(Buffer.concat(ra)); else hong(new Error(vi || `${ten} lỗi ${ma}: ${loi.trim().split('\n').pop() || '?'}`)); });
  });
}

/** ffprobe → { w, h, giay, fps }. */
async function doPhim(thuMuc, tep, o) {
  const j = JSON.parse(String(await chayFf(thuMuc, 'ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,avg_frame_rate,duration:format=duration', '-of', 'json', tep], o)));
  const s = (j.streams || [])[0];
  if (!s || !+s.width) throw new Error('file tải về không phải video');
  const [a, b] = String(s.avg_frame_rate || '').split('/').map(Number);
  return { w: +s.width, h: +s.height, giay: parseFloat((j.format || {}).duration) || parseFloat(s.duration) || 0, fps: a && b ? a / b : 0 };
}

/**
 * Tìm đoạn liền trong các hình xám nhỏ (buf = nhiều hình w×h byte nối nhau): cắt ở chỗ hai hình khác hẳn nhau, bỏ hình đen /
 * trắng / phẳng lì (bảng tên, chuyển cảnh). Trả { tu, dai } (giây): đoạn đầu tiên dài ≥ can, không có thì đoạn dài nhất.
 */
function timDoan(buf, { w = XEM.w, h = XEM.h, fps = XEM.fps, can = 6 } = {}) {
  const co = w * h, n = Math.floor(buf.length / co);
  const xau = [], khac = [0];
  for (let i = 0; i < n; i++) {
    let tong = 0, tong2 = 0, d = 0;
    for (let k = 0; k < co; k++) {
      const v = buf[i * co + k];
      tong += v; tong2 += v * v;
      if (i) d += Math.abs(v - buf[(i - 1) * co + k]);
    }
    const tb = tong / co, lech = Math.sqrt(Math.max(0, tong2 / co - tb * tb));
    xau.push(tb < 8 || tb > 247 || lech < 3);
    if (i) khac.push(d / co);
  }
  const doan = [];
  let dau = -1;
  for (let i = 0; i <= n; i++) {
    const cat = i === n || xau[i] || (dau >= 0 && khac[i] > 24);
    if (cat) { if (dau >= 0) doan.push({ tu: dau / fps, dai: (i - dau) / fps }); dau = i < n && !xau[i] ? i : -1; } else if (dau < 0) dau = i;
  }
  return doan.find((x) => x.dai >= can) || doan.sort((a, b) => b.dai - a.dai)[0] || null;
}

/** Độ dài đoạn cần cắt cho cảnh cần `giay` giây: dư chút để CapCut cắt, không rõ thì 10 giây. */
const daiCan = (giay) => (giay > 0 ? Math.max(giay * 1.3, giay + 1.5) : 10);

/** Tham số ffmpeg: cắt [tu, tu+dai], về 16:9 (cắt giữa), H.264 yuv420p, không tiếng. */
function thamSoCat({ vao, ra, tu, dai, w, h, fps, rong }) {
  const cw = Math.min(w, h * 16 / 9);
  const tw = chan2(Math.max(1280, Math.min(rong || 1920, cw))), th = chan2(tw * 9 / 16);
  const r = fps >= 23 && fps <= 61 ? [] : ['-r', '30'];
  return { tw, th, args: ['-y', '-hide_banner', '-loglevel', 'error', '-ss', tu.toFixed(2), '-i', vao, '-t', dai.toFixed(2), '-map', '0:v:0', '-an', '-sn', '-dn',
    '-vf', `crop=w='min(iw,ih*16/9)':h='min(ih,iw*9/16)',scale=${tw}:${th},format=yuv420p`, ...r, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-movflags', '+faststart', '-f', 'mp4', ra] };
}

/** Chọn đoạn của phim cho cảnh cần `giay` giây. */
async function chonDoan(thuMuc, tep, phim, giay, o) {
  const can = daiCan(giay);
  if (phim.giay && phim.giay <= can + 1) return { tu: 0, dai: phim.giay };
  // Phim dài: bỏ phần mở đầu (bảng tên), xem một khoảng 90 giây.
  const tuXem = phim.giay > XEM.giay ? Math.min(phim.giay * 0.1, phim.giay - can) : 0;
  const buf = await chayFf(thuMuc, 'ffmpeg', ['-hide_banner', '-loglevel', 'error', '-ss', tuXem.toFixed(2), '-i', tep, '-t', String(XEM.giay), '-map', '0:v:0', '-an',
    '-vf', `scale=${XEM.w}:${XEM.h},format=gray`, '-r', String(XEM.fps), '-c:v', 'rawvideo', '-f', 'image2pipe', 'pipe:1'], o);
  const d = timDoan(buf, { can: can + 0.6 });
  // Không có đoạn liền đủ 80% cảnh → phim cắt nhanh / toàn bảng chữ, để nguồn khác.
  if (!d || d.dai - 0.5 < (giay || 4) * 0.8) throw new Error('phim cắt cảnh liên tục, không có đoạn liền đủ dài');
  const dem = d.dai > can + 0.6 ? 0.3 : 0.25;
  return { tu: tuXem + d.tu + dem, dai: Math.min(can, d.dai - 2 * dem) };
}

/** Tải url → file, dừng khi vượt toiDa byte hoặc dung() = true. */
async function taiFile(fetch, url, headers, tep, { toiDa = TOI_DA_BYTE, dung } = {}) {
  const r = await fetch(url, { headers: headers || {} });
  if (!r.ok) throw new Error(`tải clip lỗi ${r.status}`);
  const dai = +(r.headers.get('content-length') || 0);
  const mb = (b) => `${Math.round(b / 1048576)} MB`;
  const bo = async () => { try { await r.body.cancel(); } catch (_) {} };
  if (dai > toiDa) { await bo(); throw Object.assign(new Error(`file quá nặng (${mb(dai)})`), { quaNang: true }); }
  const f = await fs.promises.open(tep, 'w');
  let tong = 0;
  try {
    const doc = r.body.getReader();
    for (;;) {
      const { done, value } = await doc.read();
      if (done) break;
      tong += value.length;
      if (dung && dung()) { try { await doc.cancel(); } catch (_) {} throw new Error('đã dừng'); }
      if (tong > toiDa) { try { await doc.cancel(); } catch (_) {} throw Object.assign(new Error(`file quá nặng (> ${mb(toiDa)})`), { quaNang: true }); }
      await f.write(value);
    }
  } finally { await f.close(); }
  if (tong < 1024 || (dai && tong < dai)) throw new Error('clip tải về rỗng / hỏng');
  return tong;
}

/**
 * Tải phim (thử lần lượt urls khi bản đầu quá nặng / lỗi) → cắt → <tep>.mp4. File dở nằm ở thư mục tạm / .part, lỗi thì xoá.
 * Trả { byte, w, h, giay, tu, url }.
 */
async function taiVaCat({ fetch, thuMucFf, urls, headers, tep, giay = 0, rong = 1920, hep = 1200, dung, toiDa }) {
  if (!thuMucFf || !fs.existsSync(thuMucFf)) throw new Error('thiếu bộ cắt phim (ffmpeg) trong bản cài');
  const tam = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'aas-footage-'));
  const goc = path.join(tam, 'goc'), phan = `${tep}.part`;
  try {
    let loi = null, url = '';
    for (const u of urls) {
      try { await taiFile(fetch, u, headers, goc, { dung, toiDa }); url = u; loi = null; break; } catch (e) { loi = e; if (dung && dung()) break; }
    }
    if (loi) throw loi;
    const phim = await doPhim(thuMucFf, goc, { dung });
    if (phim.w < hep || phim.w < phim.h * 1.3) throw new Error(`phim cỡ ${phim.w}×${phim.h} — bỏ`);
    const d = await chonDoan(thuMucFf, goc, phim, giay, { dung });
    const { args } = thamSoCat({ vao: goc, ra: phan, tu: d.tu, dai: d.dai, w: phim.w, h: phim.h, fps: phim.fps, rong });
    await fs.promises.mkdir(path.dirname(tep), { recursive: true });
    await chayFf(thuMucFf, 'ffmpeg', args, { dung, hanMs: 600000 });
    const ra = await doPhim(thuMucFf, phan, { dung });
    const byte = (await fs.promises.stat(phan)).size;
    if (byte < 1024 || !ra.giay) throw new Error('cắt phim ra file hỏng');
    await fs.promises.rm(tep, { force: true });
    await fs.promises.rename(phan, tep);
    return { byte, w: ra.w, h: ra.h, giay: Math.round(ra.giay * 10) / 10, tu: Math.round(d.tu * 10) / 10, url };
  } finally {
    await fs.promises.rm(phan, { force: true }).catch(() => {});
    await fs.promises.rm(tam, { recursive: true, force: true }).catch(() => {});
  }
}

module.exports = { taiVaCat, taiFile, timDoan, thamSoCat, daiCan, doPhim, chayFf, XEM, TOI_DA_BYTE };
