'use strict';
// ============================================================================
//  luong.js — MỘT LUỒNG = một trang muse.ai chạy ngầm của một tài khoản.
//  Mỗi việc: mở chat phụ MỚI (/thread/new) → đính kèm ảnh → dán prompt → gửi
//  → chờ Muse trả ảnh/video → lấy file gốc. Chat mới cho mỗi việc nên không
//  bao giờ dính ngữ cảnh hay ảnh của prompt trước.
//
//  Việc đã có `thread` (dừng giữa chừng, tắt app) → mở lại đúng chat đó và chỉ
//  CHỜ LẤY KẾT QUẢ, không gửi lại prompt.
// ============================================================================

const hd = require('./hang-doi');
const { ensureDebugger, bamChuotThat } = require('../flow/main/paste');

// 1.4.9: hạn cho từng thao tác với trang Muse (biến môi trường chỉ để bài kiểm rút ngắn).
const HAN_GOI_MS = Number(process.env.MUSE_HAN_GOI_MS) || 60000;           // một lần hỏi trang (trạng thái, kết quả…)
const HAN_GUI_MS = Number(process.env.MUSE_HAN_GUI_MS) || 180000;          // gửi prompt (đính kèm ảnh ≤30 s, nút Gửi ≤60 s…)
const HAN_LAY_FILE_MS = Number(process.env.MUSE_HAN_LAY_FILE_MS) || 240000; // lấy file gốc (video vài chục MB)
const HAN_MO_TRANG_MS = Number(process.env.MUSE_HAN_MO_TRANG_MS) || 45000;
// 1.8.3: "đánh thức" trang chạy ẩn (hiện tạm trong suốt) khi khung video chưa có nguồn lẫn nút mở; mỗi lần hiện
// DANH_THUC_MS, cách nhau ≥ DANH_THUC_CACH_MS. (1.8.4: gốc lỗi thật là video phải bấm mở — xem videoDayDu.)
const DANH_THUC_MS = Number(process.env.MUSE_DANH_THUC_MS) || 12000;
const DANH_THUC_CACH_MS = Number(process.env.MUSE_DANH_THUC_CACH_MS) || 45000;
const CHAN_DOAN_VIDEO_TOI_DA = 6;   // tệp chẩn đoán video mỗi lần mở app (đủ để sửa, không làm đầy ổ)
let soChanDoanVideo = 0;

/** Promise có hạn: quá `ms` thì trả lỗi (promise gốc vẫn chạy nốt, kết quả về sau bị bỏ). */
function hanChot(p, ms, ten) {
  let h;
  return Promise.race([
    Promise.resolve(p).finally(() => clearTimeout(h)),
    new Promise((_, loi) => { h = setTimeout(() => loi(new Error(`${ten} không trả lời quá ${Math.round(ms / 1000)} giây`)), ms); })
  ]);
}

class Luong {
  /**
   * @param o.id, o.taiKhoan  ({id, ten, partition})
   * @param o.wc            webContents của trang chạy ngầm
   * @param o.nguon         mã trình trợ giúp src/inject/muse-trang.js
   * @param o.goc           địa chỉ gốc, mặc định https://muse.ai
   * @param o.log(muc, chu)
   * @param o.choTai(wc, ms) → { hua: Promise<{ok, duongDan, mime}>, huy() }  1.5.4: bắt file Muse tải qua nút ↓ của trình xem
   * @param o.luuChanDoan(ten, duLieu) → đường dẫn tệp chẩn đoán ('' = không lưu)
   * @param o.danhThuc(ms) → true nếu đã hiện tạm cửa sổ của trang (trong suốt, không nhận chuột) ms mili giây  (1.8.3)
   */
  constructor(o) {
    Object.assign(this, { id: o.id, taiKhoan: o.taiKhoan, wc: o.wc, nguon: o.nguon,
      goc: (o.goc || 'https://muse.ai').replace(/\/$/, ''), log: o.log || (() => {}), choTai: o.choTai || null,
      luuChanDoan: o.luuChanDoan || null, docB64: o.docB64 || null, danhThuc: o.danhThuc || null });
    this.viec = null;
    this.huy = 0;
    // Muse kẹt "Connecting..." quá lâu chừng này → coi là mất kết nối (vừa mở trang Muse cũng hiện thoáng qua).
    this.choKetNoiMs = Number(process.env.MUSE_CHO_KET_NOI_MS) || 60000;
  }

  get ranh() { return !this.viec; }

  dung() { this.huy++; }

  async ngu(ms, huyLuc) {
    const het = Date.now() + ms;
    while (Date.now() < het) {
      if (this.huy !== huyLuc) return false;
      await new Promise((r) => setTimeout(r, Math.min(250, het - Date.now())));
    }
    return this.huy === huyLuc;
  }

  async moTrang(url) {
    // 1.4.9: loadURL chỉ xong khi trang nạp HẾT — một tài nguyên của Muse treo là đứng mãi ở đây (việc kẹt "99%").
    try { await hanChot(this.wc.loadURL(url), HAN_MO_TRANG_MS, 'mở trang Muse'); } catch (_) { /* SPA tự chuyển hướng → ERR_ABORTED / quá hạn: chờ ô nhập bên dưới */ }
  }

  /**
   * Chạy mã trong trang. 1.4.9: có HẠN — trang ngầm sập (hết RAM) / đứng thì executeJavaScript không bao giờ trả lời,
   * việc đứng mãi ở "99%", nút Dừng cũng không ăn (nhật ký người dùng 11/2026). Quá hạn → ném lỗi như trang hỏng.
   */
  async goi(bieuThuc, hanMs = HAN_GOI_MS) {
    const co = await hanChot(this.wc.executeJavaScript('!!(window.__muse && window.__muse.phienBan === 1)', true), HAN_GOI_MS, 'trang Muse').catch(() => false);
    if (!co) await hanChot(this.wc.executeJavaScript(this.nguon, true), HAN_GOI_MS, 'trang Muse');
    return await hanChot(this.wc.executeJavaScript(bieuThuc, true), hanMs, 'trang Muse');
  }

  /**
   * 1.8.3 — trang chạy ẩn chưa nạp video: hiện tạm cửa sổ (main.js: trong suốt, không nhận chuột, không lấy tiêu điểm),
   * báo trang "đang được dùng" (giả lập tiêu điểm qua DevTools — không đổi gì của trang), bảo thẻ video nạp.
   */
  async danhThucTrang(job, lyDo, bao) {
    let hien = false;
    if (this.danhThuc) { try { hien = !!this.danhThuc(DANH_THUC_MS); } catch (_) {} }
    if (ensureDebugger(this.wc)) this.wc.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
    try { await this.goi('window.__muse.napVideo()', 15000); } catch (_) {}
    if (bao) this.log('info', `[${this.id}] #${job.so} 👁 ${lyDo} — ${hien ? 'hiện tạm trang Muse (trong suốt, không chắn chuột) vài giây' : 'nhắc trang Muse'} cho Muse nạp video.`);
  }

  /** 1.8.3: lưu tệp chẩn đoán video (tối đa CHAN_DOAN_VIDEO_TOI_DA tệp mỗi lần mở app) → đường dẫn hoặc ''. */
  async chanDoanVideo(job, ten) {
    if (!this.luuChanDoan || soChanDoanVideo >= CHAN_DOAN_VIDEO_TOI_DA) return '';
    const cd = await this.goi('window.__muse.chanDoanVideo()', 15000).catch(() => null);
    if (!cd) return '';
    soChanDoanVideo++;
    return this.luuChanDoan(`${ten}-${job.so}`, cd) || '';
  }

  /**
   * 1.8.4 — VIDEO Muse kiểu mới (tệp chẩn đoán người dùng 11/12/2026): trong chat chỉ có ảnh thu nhỏ + nút
   * "Open animated video <tệp>.mp4", video thật nằm ở trình xem. layFile() đã thử mở bằng JavaScript; ở đây:
   *  • canChuotThat (bấm JS không mở) → chuột thật vào nút mở → lấy video trình xem;
   *  • vẫn không tải được nguồn (hoặc canNutTai) → mở trình xem rồi bấm nút tải ↓ (bắt file ở will-download của phiên).
   * Cuối cùng đóng trình xem. Không được → tệp chẩn đoán, trả null.
   */
  async videoDayDu(job, f) {
    const k = f.chiSo || 0;
    let tot = null, cd = null, moDuoc = false, cach = '';
    try {
      if (f.canChuotThat) {
        const d = await this.goi(`window.__muse.diemVideo(${k})`);
        if (d && Number.isFinite(d.x)) {
          const bam = await bamChuotThat(this.wc, d.x, d.y);
          if (bam && bam.ok) {
            const r = await this.goi(`window.__muse.layVideoXem(${JSON.stringify({ k, hanMs: HAN_LAY_FILE_MS - 15000, cachLay: 'chuot-that' })})`, HAN_LAY_FILE_MS);
            if (r && r.file) tot = r.file; else { cd = r && r.chanDoan; moDuoc = !!(r && r.moDuoc); }
          }
        }
      } else {
        moDuoc = !!(await this.goi(`window.__muse.moVideoGiu(${k})`).catch(() => null) || {}).moDuoc;
      }
      if (!tot && moDuoc && this.choTai) {
        const n = await this.goi(`window.__muse.diemNutVideo('tai')`).catch(() => null);
        if (n && Number.isFinite(n.x)) {
          const ch = this.choTai(this.wc, 150000);
          await bamChuotThat(this.wc, n.x, n.y);
          const t = await ch.hua;
          if (t && t.ok && this.docB64) {
            const b64 = this.docB64(t.duongDan);
            if (b64 && b64.length > 1000) { tot = { loai: 'video', mime: /^video\//.test(t.mime || '') ? t.mime : 'video/mp4', w: f.w || 0, h: f.h || 0, cachLay: 'nut-tai', b64 }; cach = 'bằng nút tải ↓ của Muse'; }
          } else ch.huy();
        }
        if (!tot && !cd) cd = await this.goi('window.__muse.chanDoanVideo()').catch(() => null);
      }
    } finally {
      for (let lan = 0; lan < 2; lan++) {
        const c = await this.goi(`window.__muse.diemNutVideo('dong')`).catch(() => ({ daDong: true }));
        if (!c || c.daDong) break;
        if (Number.isFinite(c.x)) await bamChuotThat(this.wc, c.x, c.y); else await this.phimThat('Escape', 'Escape', 27);
        await new Promise((res) => setTimeout(res, 600));
        if (lan === 1) await this.phimThat('Escape', 'Escape', 27);
      }
    }
    if (tot) {
      this.log('info', `[${this.id}] #${job.so} lấy video ${cach || 'bằng chuột thật (Muse bỏ qua cú bấm tự động)'}${f.ten ? ` — ${f.ten}` : ''}`);
      return tot;
    }
    if (!cd) cd = await this.goi('window.__muse.chanDoanVideo()').catch(() => null);
    const p = cd && this.luuChanDoan && soChanDoanVideo < CHAN_DOAN_VIDEO_TOI_DA ? (soChanDoanVideo++, this.luuChanDoan(`video-khong-mo-${job.so}`, cd)) : '';
    this.log('warning', `[${this.id}] #${job.so} Muse đã có video${f.ten ? ` (${f.ten})` : ''} nhưng chưa lấy được${f.loiLay ? ` (${f.loiLay})` : ''}` +
      (p ? ` — đã lưu tệp chẩn đoán ${p}, gửi tệp này cho người phát triển.` : ''));
    return null;
  }

  /** Phím thật (kênh debugger) — Escape đóng trình xem khi không thấy nút ✕. */
  async phimThat(key, code, vk) {
    if (!ensureDebugger(this.wc)) return;
    try {
      await this.wc.debugger.sendCommand('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk });
      await this.wc.debugger.sendCommand('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk });
    } catch (_) { /* trang đã đóng */ }
  }

  /**
   * 1.5.4 — Ảnh Muse CỠ ĐẦY ĐỦ bằng chuột thật. Người dùng 19/11/2026 (1.5.3): vẫn tải về 498×280; trên Muse phải
   * "bấm thẳng vào ảnh" mới hiện đủ cỡ, kèm nút tải ↓ góc trên bên phải. Cú bấm do JavaScript tạo bị Muse bỏ qua.
   * Bước: bấm chuột thật vào ảnh → lấy ảnh của trình xem; vẫn nhỏ → bấm nút ↓ (bắt file ở will-download của phiên);
   * cuối cùng đóng trình xem (✕ hoặc Escape). Không được thì giữ ảnh cũ, ghi tệp chẩn đoán.
   * @returns file đủ cỡ hơn, hoặc null (giữ ảnh đang có)
   */
  async anhDayDu(job, f, ctx) {
    const k = f.chiSo || 0, png = !!(ctx && ctx.png);
    let tot = null, cd = null;
    try {
      const d = await this.goi(`window.__muse.diemAnh(${k})`);
      if (!d || !Number.isFinite(d.x)) { this.log('warning', `[${this.id}] #${job.so} ảnh ${f.w}×${f.h}: không thấy ảnh để bấm mở cỡ đầy đủ`); return null; }
      const bam = await bamChuotThat(this.wc, d.x, d.y);
      if (!bam || !bam.ok) { this.log('warning', `[${this.id}] #${job.so} không bấm chuột thật được vào ảnh (${(bam && bam.error) || 'debugger'})`); return null; }
      const r = await this.goi(`window.__muse.layAnhXem(${JSON.stringify({ k, png, hanMs: HAN_LAY_FILE_MS - 15000 })})`, HAN_LAY_FILE_MS);
      if (r && r.file) tot = r.file;
      else cd = r && r.chanDoan;
      if (!tot && r && r.moDuoc && this.choTai) {
        // Trình xem mở mà ảnh vẫn nhỏ → nút tải ↓ của trình xem (file gốc).
        const n = await this.goi(`window.__muse.diemNutXem('tai')`);
        if (n && Number.isFinite(n.x)) {
          const ch = this.choTai(this.wc, 45000);
          await bamChuotThat(this.wc, n.x, n.y);
          const t = await ch.hua;
          if (t && t.ok && this.docB64) {
            const b64 = this.docB64(t.duongDan);
            const x = await this.goi(`window.__muse.docAnhTai(${JSON.stringify({ b64, mime: t.mime, png })})`, HAN_LAY_FILE_MS).catch(() => null);
            if (x && x.b64 && x.w * x.h > f.w * f.h) tot = x;
          } else ch.huy();
        }
      }
    } finally {
      // Đóng trình xem: nút ✕ (chuột thật), không thấy thì Escape thật.
      for (let lan = 0; lan < 2; lan++) {
        const c = await this.goi(`window.__muse.diemNutXem('dong')`).catch(() => ({ daDong: true }));
        if (!c || c.daDong) break;
        if (Number.isFinite(c.x)) await bamChuotThat(this.wc, c.x, c.y); else await this.phimThat('Escape', 'Escape', 27);
        await new Promise((res) => setTimeout(res, 600));
        if (lan === 1) await this.phimThat('Escape', 'Escape', 27);
      }
    }
    if (tot && tot.w * tot.h > f.w * f.h) {
      this.log('info', `[${this.id}] #${job.so} ảnh đủ cỡ ${tot.w}×${tot.h} (trong chat chỉ ${f.w}×${f.h}) — lấy ${tot.cachLay === 'nut-tai' ? 'bằng nút tải ↓' : 'ở trình xem ảnh'}`);
      return { ...tot, chiSo: k };
    }
    const p = cd && this.luuChanDoan ? this.luuChanDoan(`anh-nho-${job.so}`, cd) : '';
    this.log('warning', `[${this.id}] #${job.so} chưa lấy được ảnh đủ cỡ, giữ ảnh ${f.w}×${f.h}` +
      (p ? ` — đã lưu tệp chẩn đoán ${p}, gửi tệp này cho người phát triển.` : ''));
    return null;
  }

  /**
   * Chạy một việc.
   * @param job
   * @param ctx { tinNhan, files:[{ten,mime,b64}], png, choToiDaGiay, choChuGiay,
   *              choGui():Promise (giãn nhịp theo tài khoản), capNhat(thay) }
   * @returns {ok, files} | {ok:false, loi, canDangNhap?, dung?, matKetNoi?, giuThread?}
   */
  async chay(job, ctx) {
    this.viec = job;
    const huyLuc = this.huy;
    try {
      return await this._chay(job, ctx, huyLuc);
    } catch (err) {
      return { ok: false, loi: `Lỗi luồng: ${err.message}`, giuThread: true };
    } finally {
      this.viec = null;
      // 1.3.4: cửa sổ luồng ẩn KHÔNG bị hãm (backgroundThrottling:false) → video kết quả Muse cứ phát lặp trong lúc
      // luồng chờ việc kế tiếp, tốn CPU / RAM vô ích. Lấy file xong thì dừng mọi video / âm thanh trên trang.
      try {
        if (!this.wc.isDestroyed()) this.wc.executeJavaScript("document.querySelectorAll('video, audio').forEach((m) => { try { m.pause(); } catch (e) {} }); 0", true).catch(() => {});
      } catch (_) {}
    }
  }

  async _chay(job, ctx, huyLuc) {
    const tiepTuc = !!job.thread;
    ctx.capNhat({ buoc: tiepTuc ? 'mo-lai' : 'mo-trang' });
    await this.moTrang(tiepTuc ? job.thread : `${this.goc}/thread/new`);

    // Chờ trang sẵn sàng: có ô nhập (đã đăng nhập) hoặc thấy màn đăng nhập.
    // 1.4.9: chờ theo GIỜ (30 s như cũ 120 × 250 ms), không theo số lần — mỗi lần hỏi có thể chờ tới hạn của nó.
    let tt = null;
    for (const hetSan = Date.now() + 30000; ;) {
      tt = await this.goi('window.__muse.trangThai()', 15000).catch(() => null);
      if (Date.now() >= hetSan && !(tt && (tt.coONhap || tt.canDangNhap))) break;
      if (tt && (tt.coONhap || tt.canDangNhap)) break;
      if (!(await this.ngu(250, huyLuc))) return { ok: false, dung: true, giuThread: true };
    }
    if (tt && tt.canDangNhap) return { ok: false, canDangNhap: true, loi: 'Tài khoản chưa đăng nhập Muse' };
    if (!tt || !tt.coONhap) return { ok: false, loi: 'Không mở được trang Muse (không thấy ô nhập)', giuThread: true };

    // Muse mất kết nối tới máy ảo của tài khoản ("Connecting...") → chat/ảnh/video không nạp: đừng gửi
    // (mất dấu chat, phí lượt) và đừng chờ suông 600 giây.
    for (const het = Date.now() + this.choKetNoiMs; tt && tt.matKetNoi && Date.now() < het;) {
      if (!(await this.ngu(1000, huyLuc))) return { ok: false, dung: true, giuThread: true };
      tt = await this.goi('window.__muse.trangThai()').catch(() => tt);
    }
    if (tt && tt.matKetNoi) return { ok: false, matKetNoi: true, loi: `Muse mất kết nối ("${tt.trangThaiMuse}")`, giuThread: true };

    if (!tiepTuc) {
      await ctx.choGui();
      if (this.huy !== huyLuc) return { ok: false, dung: true };
      ctx.capNhat({ buoc: 'gui', guiLuc: Date.now() });   // 1.4.12: ghi ngay — tắt app lúc này thì biết prompt có thể đã gửi
      const r = await this.goi(`window.__muse.gui(${JSON.stringify({ text: ctx.tinNhan, files: ctx.files || [] })})`, HAN_GUI_MS);
      if (!r || !r.ok) {
        if (r && r.loi === 'can-dang-nhap') return { ok: false, canDangNhap: true, loi: 'Tài khoản chưa đăng nhập Muse' };
        const GIAI_THICH = {
          'o-soan-tin-chua-nap': 'ô soạn tin của Muse không nạp xong sau 30 giây',
          'nut-gui-bi-tat': 'nút Gửi của Muse không bật được sau 60 giây',
          'gui-khong-an': 'bấm Gửi nhưng Muse không nhận',
          'khong-dinh-kem-duoc': 'không đính kèm được ảnh',
          'khong-dan-duoc-prompt': 'không dán được prompt vào ô soạn tin',
          'khong-thay-o-nhap': 'không thấy ô soạn tin'
        };
        const ma = r ? r.loi : '?';
        return { ok: false, loi: `Gửi prompt hỏng: ${GIAI_THICH[ma] || ma}${r && r.chu ? ` (${r.chu})` : ''}` };
      }
      ctx.capNhat({ thread: r.thread, buoc: 'tao' });
      this.log('info', `[${this.id}] #${job.so} đã gửi → ${r.thread}`);
    } else {
      ctx.capNhat({ buoc: 'tao' });
    }

    const het = Date.now() + ctx.choToiDaGiay * 1000;
    let coChuLuc = 0;
    let lanLoiTrang = 0;
    let lanLayHong = 0;
    let matTu = 0;
    let kqCuoi = null;   // 1.4.12: lần hỏi kết quả gần nhất (chế độ kiểm chat cũ: Muse còn đang tạo không)
    // 1.8.3: đánh thức trang ẩn cho Muse nạp video
    let choTu = 0, lanDanh = 0, soLanDanh = 0, daChanDoan = false;
    const batDauCho = Date.now();
    while (Date.now() < het) {
      if (!(await this.ngu(3000, huyLuc))) return { ok: false, dung: true, giuThread: true };
      let kq;
      try {
        kq = kqCuoi = await this.goi('window.__muse.ketQua()');
        lanLoiTrang = 0;
      } catch (err) {
        // Trang sập / đang nạp lại: mở lại chat rồi chờ tiếp, tối đa 3 lần liền.
        if (++lanLoiTrang > 3) return { ok: false, loi: `Trang Muse hỏng: ${err.message}`, giuThread: true };
        if (job.thread) await this.moTrang(job.thread);
        continue;
      }
      if (kq.canDangNhap) return { ok: false, canDangNhap: true, loi: 'Muse đòi đăng nhập lại', giuThread: true };
      // 1.5.1: gửi xong mà Muse chưa đổi địa chỉ khỏi /thread/new (Muse chậm khi nhiều luồng) → nhớ chat ngay khi có địa chỉ,
      // để hết giờ chờ còn mở lại / kiểm được chat này (nhật ký 17/11/2026: "#85 đã gửi → " rồi mất dấu chat).
      if (!job.thread && kq.thread) {
        ctx.capNhat({ thread: kq.thread });
        this.log('info', `[${this.id}] #${job.so} chat của việc: ${kq.thread}`);
      }
      matTu = kq.matKetNoi ? matTu || Date.now() : 0;
      if (matTu && Date.now() - matTu > this.choKetNoiMs) {
        return { ok: false, matKetNoi: true, loi: `Muse mất kết nối ("${kq.trangThaiMuse}") — chưa tải được kết quả`, giuThread: true };
      }

      // 1.8.3: video — khung video chưa có nguồn (Muse đã xong, trang ẩn chưa nạp) / Muse mới trả chữ / mở lại chat cũ mà
      // chưa thấy tin nào → hiện tạm trang cho Muse nạp (cách nhau DANH_THUC_CACH_MS). Hiện 2 lần vẫn chưa có nguồn → chẩn đoán.
      if (job.loai === 'video' && !hd.daXong('video', kq) && !kq.dangGo) {
        // 1.8.4: tệp chẩn đoán người dùng (11/12/2026) cho thấy trang KHÔNG bị ẩn (visibilityState visible) — lỗi thật là
        // Muse không còn đặt <video> trong chat (xem muse-trang.js nutMoVideo). Chỉ còn hiện tạm khi có khung video mà không
        // có cả nguồn lẫn nút mở (chưa gặp trên Muse thật), không hiện tạm suốt lúc Muse còn đang tạo nữa.
        const choNap = kq.soKhungVideo > kq.soVideo;
        if (choNap) {
          if (!choTu) choTu = Date.now();
          const sau = 0;
          if (Date.now() - choTu >= sau && Date.now() - lanDanh >= DANH_THUC_CACH_MS) {
            lanDanh = Date.now();
            soLanDanh++;
            await this.danhThucTrang(job, choNap ? 'Muse đã có video nhưng trang chạy ẩn chưa nạp' : 'chưa thấy video trong chat', soLanDanh === 1);
            continue;
          }
          if (choNap && soLanDanh >= 2 && !daChanDoan && Date.now() - lanDanh >= DANH_THUC_MS) {
            daChanDoan = true;
            const p = await this.chanDoanVideo(job, 'video-chua-nap');
            if (p) this.log('warning', `[${this.id}] #${job.so} đã hiện trang ${soLanDanh} lần mà video vẫn chưa nạp — đã lưu tệp chẩn đoán ${p}, gửi tệp này cho người phát triển.`);
          }
        } else choTu = 0;
      }

      if (hd.daXong(job.loai, kq)) {
        if (soLanDanh) this.log('info', `[${this.id}] #${job.so} video đã nạp sau ${Math.round((Date.now() - batDauCho) / 1000)} giây chờ (${soLanDanh} lần hiện tạm trang).`);
        ctx.capNhat({ buoc: 'tai' });
        // Chờ chút cho các khung khác (nếu Muse trả nhiều) nạp xong.
        await this.ngu(1500, huyLuc);
        // 1.4.9: lấy file có hạn — tải video gốc từ máy chủ Muse đứng giữa chừng là việc kẹt mãi ở bước "Đang tải".
        let files = null, loiLay = '';
        try {
          files = await this.goi(`window.__muse.layFile(${JSON.stringify({ png: !!ctx.png, hanMs: HAN_LAY_FILE_MS - 15000 })})`, HAN_LAY_FILE_MS);
        } catch (err) { loiLay = err.message; }
        let dung = (files || []).filter((f) => f.loai === (job.loai === 'video' ? 'video' : 'anh'));
        // 1.8.4: video Muse kiểu mới — bấm mở bằng JavaScript không ăn (canChuotThat) / nguồn của trình xem không tải được
        // (canNutTai) → chuột thật / nút tải ↓ của trình xem.
        for (let i = 0; i < dung.length; i++) {
          if (dung[i].loai !== 'video' || dung[i].b64) continue;
          const tot = await this.videoDayDu(job, dung[i]).catch((err) => { this.log('warning', `[${this.id}] #${job.so} lấy video lỗi: ${err.message}`); return null; });
          if (tot) dung[i] = tot;
        }
        dung = dung.filter((f) => f.b64);
        // 1.5.4: ảnh chỉ lấy được bản xem trước (Muse bỏ qua cú bấm JavaScript vào ảnh) → bấm CHUỘT THẬT mở trình xem.
        for (let i = 0; i < dung.length; i++) {
          if (!dung[i].canChuotThat) continue;
          const tot = await this.anhDayDu(job, dung[i], ctx).catch((err) => { this.log('warning', `[${this.id}] #${job.so} lấy ảnh đủ cỡ lỗi: ${err.message}`); return null; });
          if (tot) dung[i] = tot;
        }
        if (dung.length) return { ok: true, files: dung, chu: kq.chu };
        // Khung có mà chưa lấy được file → thử lại vòng sau, nhưng không mãi (quá hạn lấy file: thử thêm 1 lần).
        if (loiLay) this.log('warning', `[${this.id}] #${job.so} lấy file chưa được: ${loiLay}`);
        if (++lanLayHong >= (loiLay ? 2 : 5) || (loiLay && Date.now() >= het)) {
          return { ok: false, loi: `Muse đã trả kết quả nhưng không lấy được file${loiLay ? ` (${loiLay})` : ' (5 lần)'}`, giuThread: !loiLay };
        }
        continue;
      }

      if (kq.chu && !coChuLuc) coChuLuc = Date.now();
      // 1.4.12: Muse báo HẾT LƯỢT (vd "đã hết lượt tạo video trong 24 giờ qua") → báo ngay: tài khoản thôi nhận loại
      // việc này, việc sang tài khoản kế tiếp — không chờ đủ thời gian "trả chữ", không tính lỗi, không sang Flow.
      if (kq.chu && !kq.dangGo && !kq.soKhungAnh && !kq.soKhungVideo && hd.laHetLuot(kq.chu)) {
        return { ok: false, chanLoai: true, hetLuotLoai: true, loi: `Muse báo hết lượt tạo ${job.loai === 'video' ? 'video' : 'ảnh'}: "${kq.chu.slice(0, 200)}"` };
      }
      // Muse nói tài khoản bị chặn khu vực / 403 → báo ngay, khỏi chờ đủ thời gian "trả chữ".
      if (kq.chu && !kq.dangGo && !kq.soKhungAnh && !kq.soKhungVideo && hd.laChanKhuVuc(kq.chu)) {
        return { ok: false, chanLoai: true, loi: `Muse báo tài khoản bị chặn tạo ${job.loai === 'video' ? 'video' : 'ảnh'}: "${kq.chu.slice(0, 200)}"` };
      }
      const giay = coChuLuc ? (Date.now() - coChuLuc) / 1000 : 0;
      // Muse từ chối tạo từ ảnh / prompt này → báo ngay (chờ vài giây cho chắc không có khung nào nạp):
      // điều phối chuyển riêng việc này sang Flow.
      if (kq.chu && !kq.dangGo && !kq.soKhungAnh && !kq.soKhungVideo && giay >= 5 && hd.laTuChoi(kq.chu)) {
        return { ok: false, tuChoi: true, loi: `Muse từ chối tạo ${job.loai === 'video' ? 'video' : 'ảnh'}: "${kq.chu.slice(0, 200)}"` };
      }
      // 1.8.3: Muse báo đang làm ("…generating the video now", "Queued video scaling…") → chờ tiếp, không coi là trả chữ.
      if (hd.laTraLoiChu(kq, giay, ctx.choChuGiay) && !hd.laDangLam(kq.chuCuoi || kq.chu)) {
        return { ok: false, loi: `Muse trả lời chữ, không có ${job.loai === 'video' ? 'video' : 'ảnh'}: "${kq.chu.slice(0, 200)}"` };
      }
    }
    // 1.4.12: chỉ KIỂM chat cũ (việc dở sau khi tắt app) → báo "chưa xong" kèm Muse còn đang tạo hay không.
    // 1.8.3: Muse mới báo "đang tạo" bằng chữ (việc nền chưa xong) cũng là đang tạo — giữ chat, không gửi lại (video trùng).
    const dangLam = (k) => !!(k && (k.dangGo || k.soKhungAnh || k.soKhungVideo || !k.chu || hd.laDangLam(k.chuCuoi || k.chu)));
    if (job.loai === 'video' && kqCuoi && !kqCuoi.soVideo && (soLanDanh || kqCuoi.soKhungVideo) && !daChanDoan) {
      const p = await this.chanDoanVideo(job, 'video-khong-thay').catch(() => '');
      if (p) this.log('warning', `[${this.id}] #${job.so} hết giờ chờ chưa lấy được video — đã lưu tệp chẩn đoán ${p}, gửi tệp này cho người phát triển.`);
    }
    if (ctx.chiKiem) {
      const dangTao = dangLam(kqCuoi);
      return { ok: false, chuaXong: true, dangTao, loi: `Chưa thấy kết quả sau ${ctx.choToiDaGiay} giây`, giuThread: true };
    }
    // 1.5.1: hết giờ chờ mà Muse VẪN ĐANG TẠO (đang gõ / có khung chưa xong / chưa trả lời chữ) → báo kèm dangTao: điều phối
    // giữ chat, kiểm lại sau thay vì gửi lại ở tài khoản khác (nhật ký 17/11/2026: video Muse xong ở giây 301–305 thì app
    // đã bỏ chat, gửi lại tài khoản khác — tốn lượt, tài khoản bị tính lỗi oan rồi nghỉ 15 phút).
    const dangTao = dangLam(kqCuoi);
    return { ok: false, loi: `Quá ${ctx.choToiDaGiay} giây chưa thấy kết quả`, giuThread: true, dangTao, quaGio: true };
  }
}

module.exports = { Luong };
