// ============================================================================
//  nhac-trang.js — trình trợ giúp tiêm vào trang Google Flow Music (flowmusic.app), window.__fmusic.
//  MỌI chỗ dò giao diện Flow Music nằm ở file này. Đo trên trang thật 17/11/2026 (tài khoản Free,
//  giao diện nửa Việt nửa Anh — nhãn aria tiếng Anh):
//   - trang chủ "/" và trang phiên "/session/<id>": ô chat textarea[aria-label="Chat message"]
//     (placeholder "Cùng sáng tác nào..." / "Ask Producer..."), nút gửi button[aria-label="Send message"]
//     (disabled khi ô trống; lúc Producer đang làm thì đổi thành nút ■ dừng);
//   - gửi xong trang chuyển sang /session/<id>, hiện "Thinking" → "Creating "<tên>"…" → mỗi bài một hàng
//     đang tạo: <span>27%</span> + h4[role=status] "Generating <tên>..." → xong thành thẻ bài
//     [role=button][aria-label="Open details for <tên>"] chứa a[href="/song/<id>"] và các nút
//     "Play/Pause <tên>", "Remix …", "Make a 15s Shorts video for …", "Share link for …", "Like …",
//     "Dislike …", "More options for <tên>". Một lần gửi ra 2 bài (A/B).
//   - Tải: "More options for <tên>" → menu Remix / Details / Download ▸ / Share… / Create video / Add to… /
//     Split stems / Report / Delete; Download ▸ → Download video / Get stems / M4A / MP3 / WAV.
//     Bấm MP3: trang gọi /__api/download/audio/<id>?format=mp3, tạo blob rồi bấm <a download="<tên>.mp3">
//     → Electron bắt bằng will-download. Toast "Success · Downloaded <tên>.mp3".
//   - Thời lượng bài không ghi trên thẻ: đọc metadata file nghe thử mà chính trang phát
//     (storage.googleapis.com/producer-app-public/clips/<id>.m4a).
//   - Đã đăng nhập: thanh bên có button[aria-label="Settings menu"] (menu ghi "<n> credits").
//   - 1.8.6 (soi trang thật đã đăng nhập 17/12/2026): MỘT "main chat" cố định mỗi tài khoản — "/", "/session",
//     "/session?t=true" đều về /session/<mainChatId>. Side chat trống = /session?side=1 (menu Side chats → "New side chat");
//     gửi xong trang thay địa chỉ bằng /session/<id>. Cột Library bên phải có thẻ của MỌI bài cũ.
//   - 1.8.7 (đo trên trang thật 17/12/2026 bằng DevTools của "Hiện tab"): bài trong CHAT là
//     [data-clip-row][role=button][aria-label="Play <tên>"] nằm trong tin nhắn [data-quote-role="producer"]
//     (cha: [data-producer-turn] [data-turn-key]); bên trong: a[href="/song/<id>"], [data-art-duration] "1:24",
//     [data-row-actions] có button "More options for <tên>". Library cũng là [data-clip-row] + thẻ cũ
//     [aria-label^="Open details for"] nhưng KHÔNG nằm trong [data-quote-role]. Bài đang tạo: [data-generating-row]
//     (có %), hàng chưa xong aria-busy="true". Producer đang trả lời: button "Stop generating". Ô trống thì KHÔNG
//     có nút "Send message" (chỉ "Add audio or image", "Voice mode") — đừng coi đó là đang bận. Mỗi lần gửi ra 1 bài.
//   - 1.9.2 (tệp chẩn đoán 19–27/12/2026 + mã trang + soi trang thật 27/12/2026):
//     · Thỉnh thoảng một lần gửi ra 2 bài trong thẻ [role=group][data-song-list-card] "Which do you prefer?" — hàng bài
//       trong thẻ KHÔNG có "More options" cho tới khi bỏ phiếu: button "Choose the first take" / "Choose the second take"
//       (bấm → hộp "Delete the other song?" Keep both / Delete), "No preference" → menu Both are good / Both are bad / Skip.
//       Đang tạo dở bài thứ hai thì các nút này disabled. Cột Library có hàng của CẢ HAI bài kèm "More options" (đủ
//       Download ▸ MP3) dù chưa bỏ phiếu → tải từ đó, không bỏ phiếu thay người dùng.
//     · Hết credit: ô chat bị khoá (textarea disabled) + dòng "You're out of credits. Upgrade to continue using Flow Music."
//       ngay trên ô chat ([data-chat-prompt-pad]).
//     · Gửi xong, chưa có địa chỉ phiên: tin nhắn có data-turn-key="draft:…" + [data-typing-bubble] cho tới khi máy chủ nhận.
//       Máy chủ từ chối → trang TRẢ CHỮ VỀ ô chat và bỏ tin nhắn (failSend → "promptBox") → phải bấm Gửi lại.
//     · Tài khoản mới: /session?side=1 có thể bị đưa sang main chat muộn (lời chào "I'm your personal music producer").
// ============================================================================
(function () {
  if (window.__fmusic && window.__fmusic.phienBan === 2) return;

  const $$ = (s, g) => Array.from((g || document).querySelectorAll(s));
  const nhinThay = (e) => !!(e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none');
  const chu = (e) => String((e && (e.innerText || e.textContent)) || '').replace(/\s+/g, ' ').trim();
  const ngu = (ms) => new Promise((r) => setTimeout(r, ms));

  const NHAN = {
    oChat: 'textarea[aria-label="Chat message"]',
    nutGui: 'button[aria-label="Send message"]',
    the: '[role="button"][aria-label^="Open details for"]',
    tinNhan: '[data-quote-role], [data-producer-turn]',
    theChon: '[data-song-list-card]',
    nutChon: /^choose the (first|second) take$/i,
    khongChon: /^no preference$/i,
    boQua: /^skip$/i,
    vungSoan: '[data-chat-prompt-pad], [data-phone-chat-composer]',
    dangGui: '[data-turn-key^="draft:"], [data-typing-bubble]',
    ngoaiChat: '[data-library-panel], [data-side-panel], [data-player-slot]',
    nutThem: 'button[aria-label^="More options for"]',
    caiDatTk: 'button[aria-label="Settings menu"]',
    dangNhap: /^(sign in|log in|sign up|get started|đăng nhập|đăng ký|bắt đầu)$/i,
    dung: /^(stop|dừng)/i,
    dangTao: /^(generating|đang tạo)\b/i,
    taiVe: /^(download|tải xuống|tải về)$/i,
    mp3: /^mp3$/i,
    phienMoi: /^(new session|new chat|phiên mới|cuộc trò chuyện mới)$/i,
    sideMoi: /^(new side chat|cuộc trò chuyện phụ mới)$/i,
    // Producer trả lời "hết credit / chạm giới hạn" thay vì tạo bài (chưa thấy câu thật — đoán rộng, VI/EN).
    hetLuot: /(out of|not enough|no more|insufficient|run out of|ran out of|used (up )?all( of)?( your)?)\s+(daily\s+)?credits?|credits? (left|remaining)\s*:?\s*0\b|(daily|generation|usage) limit|limit reached|reached (your|the) (daily )?(limit|quota)|upgrade (your plan )?to (keep|continue)|hết credit|không đủ credit|hết lượt|đã đạt giới hạn/i
  };

  /** Bấm như chuột thật (Radix mở menu ở pointerdown). */
  function bam(e) {
    const r = e.getBoundingClientRect();
    const o = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0 };
    const p = { ...o, pointerId: 1, isPrimary: true, pointerType: 'mouse' };
    for (const t of ['pointerover', 'pointerenter', 'mouseover', 'mouseenter', 'pointermove', 'mousemove']) {
      e.dispatchEvent(new (t.startsWith('pointer') ? PointerEvent : MouseEvent)(t, p));
    }
    e.dispatchEvent(new PointerEvent('pointerdown', p));
    e.dispatchEvent(new MouseEvent('mousedown', o));
    e.dispatchEvent(new PointerEvent('pointerup', p));
    e.dispatchEvent(new MouseEvent('mouseup', o));
    e.dispatchEvent(new MouseEvent('click', o));
  }
  /** Gán giá trị cho ô nhập React (setter gốc + sự kiện input). */
  function dien(el, giaTri) {
    const goc = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
    el.focus();
    goc.set.call(el, giaTri);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  const oChat = () => $$(NHAN.oChat).find(nhinThay) || $$(NHAN.oChat)[0] || null;
  const nutGui = () => $$(NHAN.nutGui).find(nhinThay) || null;
  const nutDung = () => $$('button').find((b) => nhinThay(b) && NHAN.dung.test(String(b.getAttribute('aria-label') || '').trim())) || null;

  /** Giao diện mới (main chat + side chat, 12/2026): trang có tin nhắn đánh dấu [data-quote-role]. */
  const giaoDienMoi = () => !!document.querySelector('[data-quote-role]');
  const trongChat = (el) => !!el.closest(NHAN.tinNhan) && !el.closest(NHAN.ngoaiChat);
  const giayCua = (s) => { const m = String(s || '').match(/(\d+):(\d{2})/); return m ? Number(m[1]) * 60 + Number(m[2]) : 0; };

  /** Các bài đã xong: [{id, ten, el, giay}] theo thứ tự trên trang. Giao diện mới: CHỈ bài trong chat của phiên này. */
  function dsThe() {
    const ra = [];
    if (giaoDienMoi()) {
      for (const el of $$('[data-clip-row]')) {
        if (!trongChat(el) || el.getAttribute('aria-busy') === 'true') continue;
        const a = el.querySelector('a[href*="/song/"]');
        const m = a && String(a.getAttribute('href') || '').match(/\/song\/([^/?#]+)/);
        const giay = giayCua(chu(el.querySelector('[data-art-duration]')));
        if (!m || !giay || ra.some((x) => x.id === m[1])) continue;   // chưa có thời lượng = chưa xong
        ra.push({ id: m[1], ten: chu(a) || String(el.getAttribute('aria-label') || '').replace(/^(play|pause)\s+/i, ''), el, giay });
      }
      return ra;
    }
    for (const el of $$(NHAN.the)) {
      const a = el.querySelector('a[href*="/song/"]');
      const m = a && String(a.getAttribute('href') || '').match(/\/song\/([^/?#]+)/);
      if (!m || ra.some((x) => x.id === m[1])) continue;
      ra.push({ id: m[1], ten: String(el.getAttribute('aria-label') || '').replace(/^Open details for\s*/i, '').trim() || chu(a), el });
    }
    return ra;
  }
  /** Thẻ "Which do you prefer?" (2 bài A/B) đang chờ bỏ phiếu trong chat: {el, nut: [nút Choose…], san} hoặc null. */
  function theChon() {
    for (const el of $$(NHAN.theChon)) {
      if (el.closest(NHAN.ngoaiChat)) continue;
      const nut = $$('button', el).filter((b) => NHAN.nutChon.test(String(b.getAttribute('aria-label') || '').trim()));
      if (nut.length) return { el, nut, san: nut.some((b) => !b.disabled) };
    }
    return null;
  }
  /**
   * Nút "More options" của ĐÚNG bài id, ở bất cứ đâu trên trang: hàng trong chat → hàng ở cột Library → trang riêng của bài.
   * Bài A/B chưa bỏ phiếu thì hàng trong chat không có nút này, chỉ Library có.
   */
  function nutThemCua(id) {
    const cua = (el) => $$('a[href*="/song/"]', el).some((a) => (String(a.getAttribute('href') || '').match(/\/song\/([^/?#]+)/) || [])[1] === id);
    const hang = $$(`[data-clip-row], ${NHAN.the}`).filter(cua);
    for (const el of hang.filter((e) => !e.closest(NHAN.ngoaiChat)).concat(hang.filter((e) => e.closest(NHAN.ngoaiChat)))) {
      const nut = el.querySelector(NHAN.nutThem);
      if (nut) return { el, nut };
    }
    if ((location.pathname.match(/\/song\/([^/?#]+)/) || [])[1] === id) {
      const nut = $$('button[aria-label^="More options"]').find((b) => nhinThay(b) && !b.closest(`${NHAN.ngoaiChat}, [data-clip-row]`));
      if (nut) return { el: nut, nut };
    }
    return null;
  }
  const coBai = (id) => $$('a[href*="/song/"]').some((a) => String(a.getAttribute('href') || '').includes(`/song/${id}`));
  const mucMenu = () => $$('[role="menuitem"]').filter(nhinThay);

  /** Các hàng đang tạo: [{ten, pt}] ("Generating <tên>..." + "27%"; giao diện mới: [data-generating-row] / hàng aria-busy trong chat). */
  function dsDangTao() {
    const moi = $$('[data-generating-row], [data-clip-row][aria-busy="true"]').filter((e) => !e.closest(NHAN.ngoaiChat)).map((e) => {
      const pt = (chu(e).match(/(\d{1,3})\s*%/) || [])[1];
      return { ten: chu(e).replace(/\d{1,3}\s*%/, '').slice(0, 60), pt: pt ? Number(pt) : null };
    });
    // Bài thứ hai của thẻ A/B còn đang tạo (nút Choose chưa bấm được) → chưa xong.
    const c = theChon();
    if (c && !c.san && !moi.length && !/\bsaving\b/i.test(chu(c.el))) moi.push({ ten: 'bài thứ hai', pt: null });
    return moi.concat($$('[role="status"]').filter((e) => NHAN.dangTao.test(chu(e))).map((e) => {
      const hang = e.parentElement && e.parentElement.parentElement;
      const pt = hang ? (chu(hang).match(/(\d{1,3})\s*%/) || [])[1] : '';
      return { ten: chu(e).replace(NHAN.dangTao, '').replace(/\.{3}|…/g, '').trim(), pt: pt ? Number(pt) : null };
    }));
  }
  /** Chữ thông báo nổi (toast) đang hiện. */
  function thongBao() {
    return $$('[data-sonner-toast], [role="alert"], li[role="status"], [data-radix-toast-announce-exclude]')
      .filter((e) => nhinThay(e) && e.id !== '__next-route-announcer__').map(chu).filter(Boolean).join(' · ').slice(0, 400);   // announcer = tên trang cho trình đọc màn hình
  }

  /** Ô chat bị khoá (hết credit): câu của trang ngay trên ô chat. */
  function vungSoan() { const o = oChat(); return chu(o && o.closest(NHAN.vungSoan)); }

  window.__fmusic = {
    phienBan: 2,

    trangThai() {
      const o = oChat();
      const daDangNhap = !!$$(NHAN.caiDatTk)[0];
      const coNutDangNhap = $$('a, button').some((b) => nhinThay(b) && NHAN.dangNhap.test(chu(b)));
      return {
        coO: !!o, daDangNhap,
        canDangNhap: !daDangNhap && (coNutDangNhap || /accounts\.google\.com|\/login|\/sign-?in/i.test(location.href)),
        phien: (location.pathname.match(/\/session\/([^/?#]+)/) || [])[1] || '',
        // 1.9.2: ô chat bị khoá + câu "out of credits"; chữ còn trong ô (= chưa gửi / bị trả về); tin nhắn đang chờ máy chủ nhận.
        oKhoa: !!(o && o.disabled),
        hetLuot: o && o.disabled ? window.__fmusic.cauHetLuot(vungSoan()) : '',
        oChu: !!(o && String(o.value || '').trim()),
        dangGui: !!document.querySelector(NHAN.dangGui),
        thongBao: thongBao()
      };
    },

    /** Dán prompt vào ô chat rồi bấm Gửi. */
    async gui(prompt) {
      const o = oChat();
      if (!o) return { ok: false, loi: 'khong-thay-o-chat' };
      for (let i = 0; i < 40 && o.disabled; i++) {
        if (window.__fmusic.cauHetLuot(vungSoan())) break;
        await ngu(150);
      }
      if (o.disabled) return { ok: false, loi: `o-chat-bi-khoa: ${vungSoan().slice(0, 160)}`, hetLuot: window.__fmusic.cauHetLuot(vungSoan()) };
      dien(o, String(prompt));
      let nut = null;
      for (let i = 0; i < 40; i++) {
        nut = nutGui();
        if (nut && !nut.disabled && o.value) break;
        await ngu(150);
      }
      if (o.value !== String(prompt)) return { ok: false, loi: 'khong-dien-duoc-prompt' };
      if (!nut || nut.disabled) return { ok: false, loi: 'nut-gui-khong-bam-duoc' };
      bam(nut);
      return { ok: true };
    },

    /** Tình hình phiên: bài xong, bài đang tạo, Producer còn đang làm không, chữ trên trang (để đọc câu báo lỗi). */
    tinhTrang(prompt) {
      const the = dsThe().map(({ id, ten, giay }) => ({ id, ten, giay: giay || 0 }));
      const dangTao = dsDangTao();
      const main = document.querySelector('main') || document.body;
      let chuTrang = chu(main);
      if (prompt) chuTrang = chuTrang.split(String(prompt).replace(/\s+/g, ' ').trim()).join(' ');
      const dangNghi = /\bthinking\b|đang suy nghĩ/i.test(chuTrang.slice(-600)) || /creating\s*["“]/i.test(chuTrang);
      const g = nutGui();
      return {
        phien: (location.pathname.match(/\/session\/([^/?#]+)/) || [])[1] || '',
        the, dangTao,
        // Giao diện mới: ô trống thì không có nút Send → chỉ nút "Stop generating" mới là đang bận.
        ban: !!nutDung() || (!giaoDienMoi() && !g && !!oChat()),
        dangNghi,
        chuTrang: chuTrang.slice(-1500),
        thongBao: thongBao()
      };
    },

    /** Câu "hết credit / giới hạn" trong chữ (rỗng = không phải). */
    cauHetLuot(s) {
      const m = String(s || '').match(NHAN.hetLuot);
      if (!m) return '';
      const t = String(s);
      const i = Math.max(0, t.lastIndexOf('.', m.index) + 1);
      const doan = t.slice(i, i + 200);
      const het = doan.search(/[.!?](?=[^.!?]*$)/);   // cắt sau dấu câu cuối (bỏ chữ nút / thẻ dính sau câu)
      return (het >= 0 && het >= m.index - i ? doan.slice(0, het + 1) : doan).trim();
    },

    /** Thời lượng (giây) của các bài theo id — đọc metadata file nghe thử của trang. */
    async thoiLuong(ids, msToiDa) {
      const mot = (id) => new Promise((r) => {
        const a = new Audio();
        a.preload = 'metadata';
        a.muted = true;
        const xong = (v) => { try { a.removeAttribute('src'); a.load(); } catch (_) {} r(v); };
        a.onloadedmetadata = () => xong(Number.isFinite(a.duration) ? a.duration : 0);
        a.onerror = () => xong(0);
        setTimeout(() => xong(0), msToiDa || 15000);
        a.src = (window.__fmusicClip || 'https://storage.googleapis.com/producer-app-public/clips/') + encodeURIComponent(id) + '.m4a';
      });
      const ra = {};
      for (const id of ids || []) ra[id] = await mot(id);
      return ra;
    },

    /** Bấm More options của bài → Download ▸ → MP3. Tiến trình chính bắt file bằng will-download. */
    async taiMp3(id) {
      // Library nạp trễ sau khi bài xong → chờ; cột Library đang gập → mở ra; vẫn không có thì mới bỏ qua thẻ A/B.
      let t = nutThemCua(id);
      for (let i = 0; i < 40 && !t; i++) {
        if (i === 12) window.__fmusic.moThuVien();
        await ngu(250);
        t = nutThemCua(id);
      }
      if (!t && theChon()) {
        await window.__fmusic.boQuaChon();
        for (let i = 0; i < 60 && !t; i++) { await ngu(250); t = nutThemCua(id); }
      }
      if (!t) return { ok: false, loi: coBai(id) ? 'khong-thay-nut-more-options' : 'khong-thay-bai' };
      const nut = t.nut;
      t.el.scrollIntoView({ block: 'center' });
      let dl = null;
      for (let lan = 0; lan < 3 && !dl; lan++) {
        bam(nut);
        for (let i = 0; i < 15 && !dl; i++) { await ngu(150); dl = mucMenu().find((m) => NHAN.taiVe.test(chu(m))); }
      }
      if (!dl) return { ok: false, loi: 'menu-khong-co-download', menu: mucMenu().map(chu).slice(0, 20) };
      let mp3 = null;
      for (let lan = 0; lan < 3 && !mp3; lan++) {
        dl.focus();
        dl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', bubbles: true, cancelable: true }));
        for (let i = 0; i < 10 && !mp3; i++) { await ngu(150); mp3 = mucMenu().find((m) => NHAN.mp3.test(chu(m))); }
        if (!mp3) { bam(dl); for (let i = 0; i < 10 && !mp3; i++) { await ngu(150); mp3 = mucMenu().find((m) => NHAN.mp3.test(chu(m))); } }
      }
      if (!mp3) return { ok: false, loi: 'menu-download-khong-co-mp3', menu: mucMenu().map(chu).slice(0, 20) };
      mp3.click();
      return { ok: true };
    },

    /** Cột Library đang gập → bấm nút "Library" ở đầu chat để mở (hàng bài ở đó có More options). */
    moThuVien() {
      const nut = $$('[data-header-btn]').find((b) => nhinThay(b) && b.getAttribute('aria-pressed') === 'false' && /^(library|thư viện)$/i.test(chu(b) || String(b.getAttribute('aria-label') || '')));
      if (nut) bam(nut);
      return !!nut;
    },

    /** Thẻ "Which do you prefer?" → No preference → Skip (giữ cả hai bài, không chấm bài nào) → hàng bài có lại More options. */
    async boQuaChon() {
      const c = theChon();
      if (!c) return { ok: true, khongCo: true };
      const mo = $$('button', c.el).find((b) => NHAN.khongChon.test(chu(b)));
      if (!mo) return { ok: false, loi: 'khong-thay-nut-no-preference' };
      let bo = null;
      for (let lan = 0; lan < 3 && !bo; lan++) {
        bam(mo);
        for (let i = 0; i < 10 && !bo; i++) { await ngu(150); bo = mucMenu().find((m) => NHAN.boQua.test(chu(m))); }
      }
      if (!bo) return { ok: false, loi: 'menu-khong-co-skip', menu: mucMenu().map(chu).slice(0, 10) };
      bo.click();
      for (let i = 0; i < 60; i++) { await ngu(250); if (!theChon()) return { ok: true }; }
      return { ok: false, loi: 'bo-qua-khong-an' };
    },

    /** Trang vẫn ở main chat / phiên cũ → bấm "New side chat" (mục menu Side chats), không có thì "New session". */
    moPhienMoi() {
      const ds = $$('a, button, [role="button"], [role="menuitem"]').filter(nhinThay);
      const nhanCua = (b) => String(b.getAttribute('aria-label') || chu(b)).trim();
      const nut = ds.find((b) => NHAN.sideMoi.test(nhanCua(b))) || $$('[data-mono-new-session]').find(nhinThay) ||
        ds.find((b) => NHAN.phienMoi.test(nhanCua(b)));
      if (!nut) return { ok: false, loi: 'khong-thay-nut-new-session' };
      bam(nut);
      return { ok: true };
    },

    dongMenu() {
      for (let i = 0; i < 3; i++) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      return true;
    },

    /** Dừng nhạc trang tự phát sau khi tạo xong (cửa sổ ngầm đã tắt tiếng, đây chỉ để bớt tải). */
    dungPhat() {
      for (const a of $$('audio, video')) { try { a.pause(); } catch (_) {} }
      return true;
    }
  };
})();
undefined;
