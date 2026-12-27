'use strict';
// ============================================================================
//  luong-nhac.js — MỘT LUỒNG FLOW MUSIC = một trang flowmusic.app chạy ngầm (cửa sổ ẩn, tắt tiếng)
//  của một tài khoản Google (dùng chung phiên đăng nhập với tài khoản Google Flow cùng tên).
//  Mỗi việc: mở SIDE CHAT MỚI (/session?side=1 — đúng địa chỉ nút "New side chat" của trang) → dán prompt NGUYÊN VĂN
//  → Gửi → chờ Producer tạo xong (thường 2 bài A/B) → trong 2 bài MỚI (không có trên trang trước khi gửi, chưa lưu
//  cho việc khác) lấy bài DÀI HƠN → tải MP3 bằng menu của chính trang (More options → Download → MP3).
//  1.8.5 (nhật ký người dùng 16/12/2026): trang chủ "/" của tài khoản đã đăng nhập giờ tự mở lại phiên GẦN NHẤT →
//  13 việc cùng rơi vào một phiên cũ có sẵn 20 bài, app lấy ngay bài cũ "Stone Stairway" cho cả 13 việc và rời trang
//  sau vài giây (Producer chưa kịp tạo gì). Trang vẫn ở phiên cũ → không gửi.
//  1.8.6 (soi trang thật đã đăng nhập 17/12/2026 + mã trang): Flow Music chuyển sang MỘT "main chat" liên tục cho mỗi
//  tài khoản ("from now on you and I will work together in this one, ongoing chat"); /session và /session?t=true đều
//  bị đưa về /session/<mainChatId>; phiên cũ thành "Side chats". Chỉ /session?side=1 (isSideQuery) mới là side chat
//  trống — gửi xong trang đổi thành /session/<id mới>. Cột Library bên phải liệt kê MỌI bài cũ (= "20 bài").
//  1.9.2 (nhật ký + tệp chẩn đoán 19–27/12/2026): thẻ "Which do you prefer?" (2 bài A/B) giấu nút tải → tải từ cột Library;
//  ô chat khoá vì hết credit → hết lượt (không phải "không điền được prompt"); máy chủ trả tin nhắn về ô chat → gửi lại;
//  máy chủ nhận chậm (trang đứng ở "Thinking") → chờ thêm thay vì bỏ rồi gửi trùng ở tài khoản khác.
//  Producer chỉ trả lời bằng chữ (hỏi lại) → nhắn thêm MỘT lần "tạo bài luôn" trong cùng phiên.
//  Trang báo hết credit / chạm giới hạn → trả {hetLuot}: điều phối cho tài khoản nghỉ, bài sang
//  tài khoản dự phòng. Tải hỏng → mở lại đúng phiên đó, tải lại bài đó (không gửi lại prompt).
// ============================================================================

const CHO_TRANG_MS = 30000;        // chờ trang có ô chat (hoặc báo cần đăng nhập)
const CHO_PHIEN_MS = +process.env.NHAC_CHO_PHIEN_MS || 45000;        // bấm Gửi mà chừng này chưa sang /session/<id> (trang cũng không báo đang gửi) → lỗi
const CHO_GUI_CHAM_MS = 180000;    // tin nhắn đã hiện, "Thinking" mà máy chủ chưa nhận → chờ tới chừng này
const TRA_CHU_MS = 3000;           // chữ nằm lại / quay về ô chat chừng này sau khi bấm Gửi = chưa gửi được → gửi lại
const SO_LAN_GUI = 3;
const LANG_IM_MS = 15000;          // gửi xong chừng này mà trang đứng yên, không bài, không đang làm → Producer chỉ trả lời chữ
const CHO_TAI_MS = 120000;         // bấm MP3 → trang tải file về (blob) — thường vài giây
const SO_LAN_TAI = 3;
const NHAC_LAI = 'Please create the song now from my description above, without asking any more questions.';
const CHO_PHIEN_MOI_MS = 12000;    // trang tự vào phiên cũ → bấm "New session" rồi chờ chừng này cho trang về phiên trống

function mmss(giay) { const g = Math.round(giay || 0); return `${Math.floor(g / 60)}:${String(g % 60).padStart(2, '0')}`; }

/** Trong các bài (theo thứ tự trên trang), xét 2 bài đầu, lấy bài dài hơn (bằng nhau / không đọc được → bài trên). */
function chonBaiDaiHon(ds) {
  const dau = ds.slice(0, 2);
  return dau.reduce((tot, c) => (!tot || (c.giay || 0) > (tot.giay || 0) ? c : tot), null);
}

class LuongNhac {
  /**
   * @param o.id, o.taiKhoan, o.wc (webContents cửa sổ ẩn), o.nguon (src/inject/nhac-trang.js), o.url (trang chủ flowmusic.app)
   * @param o.choTaiVe(ms) → {hua: Promise<{ok, duongDan, mime}|{ok:false, hetGio}>, huy(), daBatDau()}
   * @param o.log(muc, chu)
   */
  constructor(o) {
    Object.assign(this, { id: o.id, taiKhoan: o.taiKhoan, wc: o.wc, nguon: o.nguon, url: o.url,
      choTaiVe: o.choTaiVe, log: o.log || (() => {}), luuChanDoan: o.luuChanDoan || null });
    this.nen = 'fmusic';
    this.viec = null;
    this.huy = 0;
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

  /** loadURL có hạn (trang không trả lời thì thôi chờ, vòng sau tự hỏi lại). */
  async moTrang(url) {
    await Promise.race([this.wc.loadURL(url).catch(() => {}), new Promise((r) => setTimeout(r, 30000))]);
  }

  /** Gọi vào trang (tự tiêm nhac-trang.js), có hạn — trang sập / đứng thì báo lỗi, không chờ mãi. */
  async goi(bieuThuc, hanMs = 30000) {
    const lam = async () => {
      const co = await this.wc.executeJavaScript('!!(window.__fmusic && window.__fmusic.phienBan === 2)', true).catch(() => false);
      if (!co) await this.wc.executeJavaScript(this.nguon, true);
      return await this.wc.executeJavaScript(bieuThuc, true);
    };
    let hen;
    try {
      return await Promise.race([lam(), new Promise((_, tc) => { hen = setTimeout(() => tc(new Error('trang không trả lời')), hanMs); })]);
    } finally { clearTimeout(hen); }
  }

  /** Địa chỉ trang phiên <id> (cùng gốc với trang chủ đã cấu hình: https://www.flowmusic.app/session/<id>). */
  urlPhien(id) { try { return new URL(`session/${id}`, this.url).href; } catch (_) { return `https://www.flowmusic.app/session/${id}`; } }
  /** Trang riêng của một bài (đường tải cuối cùng khi trang phiên không có nút tải). */
  urlBai(id) { try { return new URL(`song/${encodeURIComponent(id)}`, this.url).href; } catch (_) { return `https://www.flowmusic.app/song/${id}`; } }
  /** Địa chỉ SIDE CHAT MỚI — mã trang: y(e) = e ? "/session/"+e+"?side=1" : "/session?side=1"; không có side=1 thì trang
   *  đưa về main chat của tài khoản (1.8.5 dùng /session?t=true nên vẫn rơi vào main chat). */
  urlMoi() { try { return new URL('session?side=1', this.url).href; } catch (_) { return 'https://www.flowmusic.app/session?side=1'; } }

  /** Mở phiên chat trống. Trang tự vào phiên cũ (có id) → bấm "New session"; vẫn không được → {loi}. */
  async _moPhienMoi(huyLuc) {
    await this.moTrang(this.urlMoi());
    let tt = await this._choTrang(huyLuc);
    if (tt.dung || tt.canDangNhap || !tt.coO) return tt;
    // Trang có thể chuyển địa chỉ ngay sau khi hiện ô chat → chờ đứng yên một chút rồi đọc lại.
    if (!(await this.ngu(1500, huyLuc))) return { dung: true };
    tt = (await this.goi('window.__fmusic.trangThai()', 5000).catch(() => null)) || tt;
    if (!tt.phien) return tt;
    const cu = tt.phien;
    this.log('warning', `[${this.id}] Flow Music tự mở lại phiên cũ ${cu.slice(0, 8)} — bấm "New side chat"`);
    await this.goi('window.__fmusic.moPhienMoi()', 10000).catch(() => null);
    for (const het = Date.now() + CHO_PHIEN_MOI_MS; Date.now() < het;) {
      if (!(await this.ngu(500, huyLuc))) return { dung: true };
      const t = await this.goi('window.__fmusic.trangThai()', 5000).catch(() => null);
      if (t && t.coO && !t.phien) return t;
    }
    return { ...tt, loi: `Flow Music không mở được phiên mới (trang tự vào phiên cũ ${cu.slice(0, 8)}) — không gửi vào phiên cũ để khỏi lấy nhầm bài có sẵn` };
  }

  /** Id các bài đã lưu cho việc KHÁC (điều phối truyền vào) — không bao giờ lưu một bài cho hai việc. */
  _daLay(ctx) { try { return new Set(ctx.baiDaLay ? ctx.baiDaLay() : []); } catch (_) { return new Set(); } }

  async chay(job, ctx) {
    this.viec = job;
    const huyLuc = this.huy;
    try {
      const r = await this._chay(job, ctx, huyLuc);
      // Lỗi trên trang (không phải dừng tay / hết lượt / chưa đăng nhập) → lưu HTML trang để soi (chan-doan-nhac).
      if (r && !r.ok && !r.dung && !r.hetLuot && !r.canDangNhap && this.luuChanDoan) {
        const p = await this._chanDoan(`nhac-${job.so}`);
        if (p) { r.loi = `${r.loi} — tệp chẩn đoán: ${p}`; }
      }
      return r;
    } catch (err) {
      return { ok: false, loi: `Lỗi luồng Flow Music: ${err.message}` };
    } finally {
      this.viec = null;
    }
  }

  async _chanDoan(ten) {
    try {
      const html = await this.goi('document.documentElement.outerHTML.slice(0, 3000000)', 8000);
      return html ? this.luuChanDoan(ten, `<!-- ${new Date().toISOString()} ${this.id} -->\n${html}`) : '';
    } catch (_) { return ''; }
  }

  /** Phiên trống chưa dùng được: {ok:false…} hoặc null (dùng được). */
  _loiPhienMoi(tt) {
    if (tt.dung) return { ok: false, dung: true };
    if (tt.canDangNhap) return { ok: false, canDangNhap: true, loi: 'Tài khoản chưa đăng nhập Flow Music (đăng nhập Google ở tài khoản Flow cùng tên)' };
    if (!tt.coO) return { ok: false, loi: 'Không mở được Flow Music (không thấy ô chat)' };
    if (tt.loi) return { ok: false, loi: tt.loi };
    if (tt.hetLuot) return { ok: false, hetLuot: true, loi: `Flow Music hết lượt: "${tt.hetLuot}"` };
    return null;
  }

  /**
   * Gửi prompt và chờ trang có địa chỉ /session/<id>. {ok:true, id} hoặc lỗi.
   *  - Chữ nằm lại / bị trả về ô chat (máy chủ từ chối, cú bấm không ăn) → tin nhắn CHƯA gửi → gửi lại (tối đa SO_LAN_GUI lần).
   *  - Tin nhắn đã hiện mà máy chủ chưa nhận ("Thinking") → chờ tới CHO_GUI_CHAM_MS, KHÔNG gửi lại (kẻo tạo trùng, tốn credit).
   */
  async _guiVaChoPhien(job, ctx, huyLuc) {
    const prompt = String(job.prompt);
    let baoTrang = '';
    for (let lan = 1; ; lan++) {
      ctx.capNhat({ buoc: lan > 1 ? `Đang gửi lại prompt (lần ${lan}/${SO_LAN_GUI})` : 'Đang gửi prompt' });
      const g = await this.goi(`window.__fmusic.gui(${JSON.stringify(prompt)})`);
      if (g && g.hetLuot) return { ok: false, hetLuot: true, loi: `Flow Music hết lượt: "${g.hetLuot}"` };
      if (!g || !g.ok) return { ok: false, loi: `Không gửi được prompt lên Flow Music (${g ? g.loi : '?'})` };
      const tu = Date.now();
      let traChuTu = 0, daBaoCham = false, traChu = false;
      for (;;) {
        if (!(await this.ngu(500, huyLuc))) return { ok: false, dung: true };
        const t = await this.goi('window.__fmusic.trangThai()', 5000).catch(() => null);
        const qua = Date.now() - tu;
        if (t) {
          if (t.phien) return { ok: true, id: t.phien };
          if (t.thongBao) baoTrang = t.thongBao;
          if (t.hetLuot) return { ok: false, hetLuot: true, loi: `Flow Music hết lượt: "${t.hetLuot}"` };
          if (t.oChu && !t.dangGui) {
            traChuTu = traChuTu || Date.now();
            if (Date.now() - traChuTu >= TRA_CHU_MS) { traChu = true; break; }
          } else traChuTu = 0;
          if (t.dangGui) {
            if (qua >= CHO_PHIEN_MS && !daBaoCham) {
              daBaoCham = true;
              ctx.capNhat({ buoc: 'Flow Music nhận chậm — đang chờ' });
              this.log('info', `[${this.id}] #${job.so}: máy chủ Flow Music nhận tin nhắn chậm (> ${CHO_PHIEN_MS / 1000} giây) — chờ thêm, không gửi lại`);
            }
            if (qua < CHO_GUI_CHAM_MS) continue;
          }
        }
        if (qua >= CHO_PHIEN_MS) break;
      }
      const kem = baoTrang ? ` ("${baoTrang}")` : '';
      if (traChu && lan < SO_LAN_GUI) {
        this.log('warning', `⚠ [${this.id}] #${job.so}: Flow Music trả prompt về ô chat, chưa gửi được${kem} — gửi lại (lần ${lan + 1}/${SO_LAN_GUI})`);
        if (!(await this.ngu(4000 * lan, huyLuc))) return { ok: false, dung: true };
        continue;
      }
      const t = await this.goi(`window.__fmusic.tinhTrang(${JSON.stringify(prompt)})`, 5000).catch(() => null);
      const c = t ? await this.goi(`window.__fmusic.cauHetLuot(${JSON.stringify(`${t.thongBao} ${t.chuTrang}`)})`, 5000).catch(() => '') : '';
      if (c) return { ok: false, hetLuot: true, loi: `Flow Music hết lượt: "${c}"` };
      return { ok: false, loi: traChu ? `Flow Music không nhận prompt (đã gửi ${lan} lần)${kem}` : `Bấm Gửi nhưng Flow Music không mở phiên mới${kem}` };
    }
  }

  /** Chờ trang có ô chat hoặc báo cần đăng nhập. */
  async _choTrang(huyLuc) {
    let tt = null;
    for (const het = Date.now() + CHO_TRANG_MS; Date.now() < het;) {
      tt = await this.goi('window.__fmusic.trangThai()', 5000).catch(() => null);
      if (tt && (tt.coO || tt.canDangNhap)) return tt;
      if (!(await this.ngu(500, huyLuc))) return { dung: true };
    }
    return tt || {};
  }

  async _chay(job, ctx, huyLuc) {
    const tk = this.taiKhoan.id;
    let truoc = new Set();
    let phien = job.nhacPhien && job.nhacPhien.tk === tk && job.nhacPhien.url ? job.nhacPhien : null;
    let chon = phien && phien.chon ? phien.chon : null;
    const daMoLai = !!phien;

    if (phien) {
      // Lần trước đã gửi prompt ở CHÍNH tài khoản này → mở lại đúng phiên đó, không gửi lại (gửi lại là tốn thêm credit).
      ctx.capNhat({ buoc: 'Mở lại phiên Flow Music cũ' });
      this.log('info', `[${this.id}] #${job.so}: mở lại phiên Flow Music đã gửi (${phien.url}) — không gửi lại prompt`);
      await this.moTrang(phien.url);
      const tt = await this._choTrang(huyLuc);
      if (tt.dung) return { ok: false, dung: true };
      if (tt.canDangNhap) return { ok: false, canDangNhap: true, loi: 'Tài khoản chưa đăng nhập Flow Music' };
    } else {
      ctx.capNhat({ buoc: 'Đang mở Flow Music' });
      let hong = this._loiPhienMoi(await this._moPhienMoi(huyLuc));
      if (hong) return hong;
      await ctx.choGui();
      if (this.huy !== huyLuc) return { ok: false, dung: true };
      // Bài đang có trên trang TRƯỚC khi gửi (thư viện, phiên cũ) không bao giờ là bài của việc này.
      let t0 = await this.goi('window.__fmusic.tinhTrang()', 5000).catch(() => null);
      if (t0 && t0.phien) {   // 1.9.2: trong lúc chờ tới lượt gửi, trang tự chuyển sang main chat (tài khoản mới) → mở lại phiên trống
        hong = this._loiPhienMoi(await this._moPhienMoi(huyLuc));
        if (hong) return hong;
        t0 = await this.goi('window.__fmusic.tinhTrang()', 5000).catch(() => null);
        if (t0 && t0.phien) return { ok: false, loi: `Flow Music không mở được phiên mới (trang tự vào phiên cũ ${t0.phien.slice(0, 8)}) — không gửi vào phiên cũ để khỏi lấy nhầm bài có sẵn` };
      }
      truoc = new Set(((t0 && t0.the) || []).map((b) => b.id));
      const g = await this._guiVaChoPhien(job, ctx, huyLuc);
      if (!g.ok) return g;
      const id = g.id;
      phien = { tk, url: this.urlPhien(id) };
      ctx.capNhat({ nhacPhien: phien });
      this.log('info', `[${this.id}] #${job.so} đã gửi → Flow Music đang tạo (phiên ${id.slice(0, 8)})`);
    }

    if (!chon) {
      ctx.capNhat({ buoc: 'Flow Music đang tạo nhạc' });
      const kq = await this._choBai(job, ctx, huyLuc, phien, truoc);
      if (!kq.ok) return kq;
      const bai = kq.the.slice(0, 2);
      // Giao diện mới ghi sẵn thời lượng trên hàng bài → khỏi đọc file nghe thử (mỗi bài có thể mất tới 15 s).
      const tl = bai.every((b) => b.giay > 0) ? {}
        : ((await this.goi(`window.__fmusic.thoiLuong(${JSON.stringify(bai.map((b) => b.id))})`, 40000).catch(() => ({}))) || {});
      for (const b of bai) b.giay = Number(tl[b.id]) || b.giay || 0;
      chon = chonBaiDaiHon(bai);
      const kia = bai.find((b) => b !== chon);
      chon.ghiChu = kia ? (chon.giay && kia.giay ? `bài dài hơn: ${mmss(chon.giay)} (bài kia ${mmss(kia.giay)})` : 'không đọc được thời lượng — lấy bài đầu')
        : (chon.giay ? mmss(chon.giay) : '');
      ctx.capNhat({ nhacPhien: { ...phien, chon } });
      this.log('info', `[${this.id}] #${job.so}: Flow Music tạo xong ${kq.the.length} bài — chọn "${chon.ten}"${chon.ghiChu ? ` (${chon.ghiChu})` : ''}`);
    }
    await this.goi('window.__fmusic.dungPhat()', 5000).catch(() => {});
    if (this._daLay(ctx).has(chon.id)) {
      ctx.capNhat({ nhacPhien: null });
      return { ok: false, loi: `Bài "${chon.ten}" đã lưu cho một việc nhạc khác — không lưu trùng; việc này sẽ tạo lại ở phiên mới` };
    }

    // Tải MP3 bằng menu của trang; hỏng thì mở lại phiên và tải lại ĐÚNG bài đó (lần cuối: trang riêng của bài).
    ctx.capNhat({ buoc: 'Đang tải về' });
    if (daMoLai) { const c = await this._choThayBai(chon.id, huyLuc); if (c.dung) return { ok: false, dung: true }; }
    let kq = null;
    for (let lan = 1; lan <= SO_LAN_TAI; lan++) {
      kq = await this._taiBai(chon, huyLuc);
      if (kq.ok) return { ok: true, files: kq.files, ghiChu: chon.ghiChu || '', clip: chon.id };
      if (kq.dung) return kq;
      if (lan < SO_LAN_TAI) {
        this.log('warning', `⚠ [${this.id}] #${job.so}: ${kq.loi} — tải lại bài này (lần ${lan + 1}/${SO_LAN_TAI}), không gửi lại prompt`);
        await this.goi('window.__fmusic.dongMenu()', 5000).catch(() => {});
        const trangBai = lan + 1 === SO_LAN_TAI && /khong-thay-(nut-more-options|bai)/.test(kq.loi);
        await this.moTrang(trangBai ? this.urlBai(chon.id) : phien.url);
        if (trangBai) { if (!(await this.ngu(3000, huyLuc))) return { ok: false, dung: true }; continue; }
        const tt = await this._choTrang(huyLuc);
        if (tt.dung) return { ok: false, dung: true };
        const c = await this._choThayBai(chon.id, huyLuc);
        if (c.dung) return { ok: false, dung: true };
      }
    }
    return kq;
  }

  /** Vừa mở lại phiên: chờ bài hiện ra trong chat (≤ 15 s). */
  async _choThayBai(id, huyLuc) {
    for (let i = 0; i < 30; i++) {
      const t = await this.goi('window.__fmusic.tinhTrang()', 5000).catch(() => null);
      if (t && t.the.some((b) => b.id === id)) return { ok: true };
      if (!(await this.ngu(500, huyLuc))) return { dung: true };
    }
    return { ok: false };
  }

  /** Chờ Producer tạo xong. {ok:true, the:[{id, ten}]} hoặc lỗi / hết lượt. */
  async _choBai(job, ctx, huyLuc, phien, truoc) {
    const batDau = Date.now();
    const bo = new Set([...(truoc || []), ...this._daLay(ctx)]);   // chỉ nhận bài MỚI của lần gửi này
    let imTu = 0, daNhac = false, lanCuoiPt = '', xongTruoc = '', coSan = null;
    for (const het = Date.now() + ctx.choToiDaGiay * 1000; Date.now() < het;) {
      if (!(await this.ngu(3000, huyLuc))) return { ok: false, dung: true };
      const t = await this.goi(`window.__fmusic.tinhTrang(${JSON.stringify(String(job.prompt))})`, 10000).catch(() => null);
      if (!t) { await this.moTrang(phien.url); continue; }   // trang sập / đứng → mở lại đúng phiên
      t.the = t.the.filter((b) => !bo.has(b.id));
      if (t.the.length) coSan = t.the;
      // Xong khi có bài mới, không còn hàng đang tạo, Producer không bận — và giống hệt lần hỏi trước (3 s) để không
      // bỏ sót bài thứ hai vừa hiện. Không đợi nút Send (giao diện mới không có nút đó khi ô trống).
      const dauXong = t.the.length && !t.dangTao.length && !t.ban ? t.the.map((b) => b.id).join(',') : '';
      if (dauXong && dauXong === xongTruoc) return { ok: true, the: t.the };
      xongTruoc = dauXong;
      if (dauXong) continue;
      if (t.dangTao.length) {
        const pt = t.dangTao.map((x) => (x.pt === null ? '…' : `${x.pt}%`)).join(' · ');
        if (pt !== lanCuoiPt) { lanCuoiPt = pt; ctx.capNhat({ buoc: `Flow Music đang tạo ${pt}` }); }
      }
      const imLang = !t.the.length && !t.dangTao.length && !t.ban && !t.dangNghi;
      if (!imLang) { imTu = 0; continue; }
      if (!imTu) imTu = Date.now();
      if (Date.now() - batDau < LANG_IM_MS || Date.now() - imTu < 6000) continue;
      // Producer đứng yên mà không có bài: hết credit? hay chỉ trả lời bằng chữ (hỏi lại)?
      const c = await this.goi(`window.__fmusic.cauHetLuot(${JSON.stringify(`${t.thongBao} ${t.chuTrang}`)})`, 5000).catch(() => '');
      if (c) return { ok: false, hetLuot: true, loi: `Flow Music hết lượt: "${c}"` };
      if (!daNhac) {
        daNhac = true;
        this.log('warning', `[${this.id}] #${job.so}: Producer chỉ trả lời bằng chữ, chưa tạo bài — nhắn thêm "tạo bài luôn" (một lần)`);
        const g = await this.goi(`window.__fmusic.gui(${JSON.stringify(NHAC_LAI)})`).catch(() => null);
        if (g && g.hetLuot) return { ok: false, hetLuot: true, loi: `Flow Music hết lượt: "${g.hetLuot}"` };
        if (!g || !g.ok) return { ok: false, loi: `Producer không tạo bài, nhắn thêm cũng không được (${g ? g.loi : '?'})` };
        imTu = 0;
        continue;
      }
      const duoi = String(t.chuTrang || '').replace(NHAC_LAI, '').trim().slice(-200);
      return { ok: false, loi: `Flow Music không tạo bài nào — Producer trả lời: "${duoi}"` };
    }
    // Hết giờ mà đã có ít nhất một bài xong (vd bài thứ hai của thẻ A/B tạo mãi không xong) → lấy bài đó, khỏi tạo lại.
    if (coSan) {
      this.log('warning', `[${this.id}] #${job.so}: quá ${ctx.choToiDaGiay} giây Flow Music vẫn báo đang tạo — lấy ${coSan.length} bài đã xong`);
      return { ok: true, the: coSan };
    }
    return { ok: false, loi: `Quá ${ctx.choToiDaGiay} giây Flow Music chưa tạo xong bài` };
  }

  /** Một lần tải MP3 của bài `chon`: More options → Download → MP3; tiến trình chính bắt file. */
  async _taiBai(chon, huyLuc) {
    const cho = this.choTaiVe(CHO_TAI_MS);
    const tm = await this.goi(`window.__fmusic.taiMp3(${JSON.stringify(chon.id)})`, 75000).catch((err) => ({ ok: false, loi: err.message }));
    if (!tm || !tm.ok) {
      cho.huy();
      return { ok: false, loi: `Không bấm được Download → MP3 của Flow Music (${tm ? tm.loi : '?'}${tm && tm.menu ? ` · menu: ${tm.menu.join(' | ')}` : ''})` };
    }
    let f = null;
    cho.hua.then((x) => { f = x; });
    while (!f) {
      if (!(await this.ngu(500, huyLuc))) { cho.huy(); return { ok: false, dung: true }; }
    }
    await this.goi('window.__fmusic.dongMenu()', 5000).catch(() => {});
    if (!f.ok) {
      const t = await this.goi('window.__fmusic.tinhTrang()', 5000).catch(() => null);
      return { ok: false, loi: f.hetGio ? `Bấm MP3 nhưng Flow Music không gửi file nào${t && t.thongBao ? ` ("${t.thongBao}")` : ''}` : f.loi };
    }
    return { ok: true, files: [{ duongDan: f.duongDan, mime: f.mime }] };
  }
}

module.exports = { LuongNhac, chonBaiDaiHon };
