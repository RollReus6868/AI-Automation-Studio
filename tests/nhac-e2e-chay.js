'use strict';
// Kịch bản đầu-cuối FLOW MUSIC (mục Tạo nhạc, 1.5.0), chạy BÊN TRONG app thật (MUSE_TEST). Chạy bằng: node tests/e2e.js nhac
// Trang Flow Music là bản GIẢ (tests/fixture-flowmusic.html) chép cấu trúc trang thật đo 17/11/2026: bài này kiểm phần
// của APP (tài khoản đi kèm Flow dùng chung phiên, gửi prompt nguyên văn, chờ 2 bài, chọn bài dài hơn, tải MP3 qua menu,
// đặt tên theo số prompt, 2 bài cùng lúc mỗi tài khoản, hết credit → tài khoản phụ, Producer chỉ trả lời chữ, tải hỏng
// → tải lại không gửi lại), KHÔNG kiểm được giao diện Flow Music thật.
const fs = require('fs');
const path = require('path');
const { session, net } = require('electron');

module.exports = function e2eNhac({ win, app, LENH, dieuPhoi, taiKhoan }) {
  const tam = process.env.MUSE_E2E_TAM;
  const nhatKyFile = path.join(tam, 'e2e-log.txt');
  const ghi = (s) => { fs.appendFileSync(nhatKyFile, s + '\n'); console.log(s); };
  const ngu = (ms) => new Promise((r) => setTimeout(r, ms));
  const loi = [];
  const kiem = (dk, ten) => { ghi(`${dk ? '  ✔' : '  ✘'} ${ten}`); if (!dk) loi.push(ten); };
  const datCD = (c) => { LENH.datCaiDat(c); for (const d of dieuPhoi.duAn) LENH.datCaiDat({ duAn: d.id, ...c }); };
  const cho = async (dk, ms, ten) => {
    const het = Date.now() + ms;
    while (Date.now() < het) { if (dk()) return true; await ngu(250); }
    ghi(`  ⏱ quá giờ chờ: ${ten}`);
    return false;
  };
  const viec = () => dieuPhoi.viec;
  const U = process.env.MUSE_URL;
  const fmGhi = async () => (await net.fetch(`${U}/__fm/ghi`)).json();
  const cauHinh = (o) => net.fetch(`${U}/__fm/cau-hinh`, { method: 'POST', body: JSON.stringify(o) });
  const dangNhap = (flowId) => session.fromPartition(`persist:flow-${flowId}`).cookies.set({ url: U, name: 'fmusic_tk', value: flowId });
  const xongHet = (ds) => () => ds.length && ds.every((j) => j.trangThai === 'xong' || j.trangThai === 'loi');
  const inViec = (ds) => { for (const j of ds) ghi(`   #${j.so} ${j.nen} ${j.loai} ${j.trangThai} tk=${j.taiKhoan} ${j.loi || ''} ${(j.files || []).map((f) => path.basename(f)).join(',')}`); };
  const dongNhatKy = (tu) => { for (const d of LENH.trangThai().nhatKy.slice(tu)) ghi(`   | ${d.chu}`); };
  /** Nội dung file mp3 giả: "ID3-fm:<id bài>:<số giây>". */
  const docBai = (f) => { const m = fs.readFileSync(f, 'utf8').match(/^ID3-fm:([^:]+):(\d+)$/); return m ? { id: m[1], giay: +m[2] } : null; };
  const luu = (id) => (taiKhoan.store.get('taiKhoan').taiKhoan || []).find((a) => a.id === id) || {};

  win.webContents.once('did-finish-load', async () => {
    try {
      ghi('== E2E Flow Music (trang flowmusic.app giả) ==');
      const nhac = path.join(tam, 'nhac');
      datCD({ nghiGiuaLanGui: 0, tuThuLai: 0, tuChayLaiLoi: 0, tuThuLaiFlow: 0, tuChayLaiLoiFlow: 0, tuThuLaiNhac: 0, tuChayLaiLoiNhac: 0, nghiNhac: 0,
        choNhacGiay: 120, thuMucNhac: nhac, tenNhac: '{stt}' });
      kiem(taiKhoan.ds.some((a) => a.id === 'nhac-flow-1' && a.nen === 'fmusic' && a.partition === 'persist:flow-flow-1' && a.ten === 'Flow 1'),
        'có sẵn tài khoản Flow Music "Flow 1" đi kèm tài khoản Google Flow (chung phiên persist:flow-flow-1)');
      kiem(!taiKhoan.ds.some((a) => a.nen === 'suno') && !fs.existsSync(path.join(app.getAppPath(), 'src', 'main', 'luong-suno.js')), 'không còn Suno');

      // 0) Kiểm tra: chưa đăng nhập → Chưa đăng nhập; đăng nhập (cookie trên phiên Flow) → Đã đăng nhập.
      ghi('-- 0. Kiểm tra tài khoản Flow Music');
      kiem(await LENH.kiemTaiKhoan({ id: 'nhac-flow-1' }) === 'can-dang-nhap', 'chưa đăng nhập → "Chưa đăng nhập"');
      await dangNhap('flow-1');
      kiem(await LENH.kiemTaiKhoan({ id: 'nhac-flow-1' }) === 'da-dang-nhap', 'đăng nhập ở phiên Google Flow → Flow Music "Đã đăng nhập" (dùng chung phiên)');
      const ua = session.fromPartition('persist:flow-flow-1').getUserAgent();
      kiem(/Electron\//.test(ua), `phiên giữ user agent thật như Flow (Google cho đăng nhập): ${ua}`);
      const soLop = win.contentView.children.length;
      LENH.moDangNhap({ id: 'nhac-flow-1', khung: { x: 300, y: 100, width: 800, height: 600 } });
      kiem(win.contentView.children.length === soLop + 1 && LENH.trangThai().dangNhap && LENH.trangThai().dangNhap.id === 'nhac-flow-1', 'mở khung đăng nhập Flow Music');
      await ngu(1000);
      await LENH.dongDangNhap();
      kiem(win.contentView.children.length === soLop, 'đóng khung đăng nhập');
      const xoa = await LENH.xoaTaiKhoan({ id: 'nhac-flow-1' });
      kiem(!xoa.ok && taiKhoan.tim('nhac-flow-1'), `không xoá riêng tài khoản Flow Music (${xoa.loi})`);
      await ngu(300);

      // 1) 3 prompt nhạc: gửi nguyên văn, 2 bài cùng lúc, mỗi lần tải bài dài hơn; tên theo số prompt.
      ghi('-- 1. Tạo 3 bài nhạc ở "Flow 1"');
      let nk = LENH.trangThai().nhatKy.length;
      const p1 = ['lofi chill piano, tiếng mưa, 80 bpm, instrumental', 'epic orchestral trailer', 'acoustic guitar ballad'];
      LENH.them({ duAn: 'mac-dinh', loai: 'nhac', nen: 'muse', prompts: p1, chay: true });
      const v1 = viec().filter((j) => j.loai === 'nhac');
      const daChayCungLuc = [];
      await cho(() => { daChayCungLuc.push(v1.filter((j) => j.trangThai === 'chay').length); return xongHet(v1)(); }, 150000, '3 bài nhạc xong');
      inViec(v1);
      dongNhatKy(nk);
      const g1 = await fmGhi();
      kiem(v1.length === 3 && v1.every((j) => j.nen === 'fmusic' && j.trangThai === 'xong' && j.taiKhoan === 'nhac-flow-1'), 'cả 3 việc nhạc xong ở tài khoản Flow Music "Flow 1"');
      kiem(JSON.stringify(g1.gui.map((g) => g.prompt)) === JSON.stringify(p1), `gửi NGUYÊN VĂN, đúng thứ tự prompt: ${JSON.stringify(g1.gui.map((g) => g.prompt))}`);
      kiem(g1.gui.every((g) => g.moi && g.tk === 'flow-1'), 'mỗi prompt một phiên chat mới');
      kiem(Math.max(...daChayCungLuc) === 2, `2 bài chạy cùng lúc mỗi tài khoản (tối đa thấy ${Math.max(...daChayCungLuc)})`);
      const f1 = v1.map((j) => j.files[0] || '');
      kiem(f1.map((f) => path.relative(nhac, f)).join() === '001.mp3,002.mp3,003.mp3' && f1.every((f) => fs.existsSync(f)),
        `file nhạc đặt tên theo số prompt trong thư mục đã chọn: ${f1.map((f) => path.relative(tam, f)).join(', ')}`);
      const b1 = f1.map((f) => (fs.existsSync(f) ? docBai(f) : null));
      const dai = (b, g) => b && b.giay === g;
      kiem(b1.filter(Boolean).length === 3 && b1.every((b) => dai(b, 178) || dai(b, 200)), `mỗi việc tải bài DÀI HƠN (2:58 / 3:20): ${JSON.stringify(b1)}`);
      kiem(g1.tai.length === 3 && g1.tai.every((t) => t.dd === 'mp3'), `mỗi việc tải đúng 1 file, định dạng MP3 qua menu của trang (${g1.tai.map((t) => t.id).join(', ')})`);
      kiem(g1.hoiWav >= 6, `đọc thời lượng 2 bài của mỗi lần (${g1.hoiWav} lần hỏi file nghe thử)`);
      kiem(LENH.trangThai().nhatKy.slice(nk).some((d) => /Việc #\d+ xong nhạc \(bài dài hơn: (2:58 \(bài kia 2:29\)|3:20 \(bài kia 2:41\))\)/.test(d.chu)), 'nhật ký ghi thời lượng 2 bài và bài được chọn');
      const tamNhac = path.join(app.getPath('userData'), 'nhac-tai-tam');
      kiem(!fs.existsSync(tamNhac) || !fs.readdirSync(tamNhac).length, 'file tạm đã được chuyển hết sang thư mục nhạc');
      kiem(!fs.existsSync(path.join(app.getPath('userData'), 'flow-tai-tam', 'khac')), 'phần tải về của tab Flow không giành file nhạc (phiên dùng chung)');

      // 2) "Flow 1" hết credit → bài tạo lại ở "Flow 2"; Flow 1 nghỉ (lưu mốc); tài khoản Google Flow "Flow 1" không nghỉ.
      ghi('-- 2. Flow Music "Flow 1" hết credit → tạo lại ở "Flow 2"');
      const f2 = LENH.themTaiKhoan({ ten: 'Flow 2', nen: 'flow' });
      const m2 = `nhac-${f2.id}`;
      kiem(taiKhoan.tim(m2) && taiKhoan.tim(m2).partition === `persist:flow-${f2.id}`, 'thêm tài khoản Google Flow là có tài khoản Flow Music đi kèm');
      await dangNhap(f2.id);
      await cauHinh({ hetCredit: ['flow-1'] });
      nk = LENH.trangThai().nhatKy.length;
      LENH.them({ duAn: 'mac-dinh', loai: 'nhac', prompts: ['jazz cafe saxophone'], chay: true });
      const v2 = viec().filter((j) => j.loai === 'nhac' && !v1.includes(j));
      await cho(xongHet(v2), 150000, 'bài nhạc tạo lại ở Flow 2 xong');
      inViec(v2);
      dongNhatKy(nk);
      const gui2 = (await fmGhi()).gui.slice(g1.gui.length);
      kiem(gui2.map((g) => g.tk).join() === `flow-1,${f2.id}`, `gửi ở "Flow 1" rồi TẠO LẠI ở "Flow 2" (${gui2.map((g) => g.tk)})`);
      kiem(v2[0] && v2[0].trangThai === 'xong' && v2[0].taiKhoan === m2 && new RegExp(`-${f2.id}$`).test((docBai(v2[0].files[0] || '') || {}).id || ''), 'file tải về là bài của "Flow 2"');
      kiem(path.basename(v2[0].files[0] || '') === '001 (2).mp3', `không ghi đè bài cũ cùng tên (${path.basename(v2[0].files[0] || '')})`);
      kiem(luu('nhac-flow-1').hetLuotDen > Date.now() + 5 * 3600e3 && /out of credits/.test(luu('nhac-flow-1').lyDoHetLuot || ''),
        `Flow Music "Flow 1" được đánh dấu hết lượt (đã LƯU): ${luu('nhac-flow-1').lyDoHetLuot}`);
      kiem(!(luu('flow-1').hetLuotDen > 0) && !dieuPhoi._nghi('flow-1'), 'tài khoản Google Flow "Flow 1" vẫn chạy ảnh / video bình thường');
      kiem(LENH.trangThai().nhatKy.slice(nk).some((d) => /↪ #\d+ Flow Music hết lượt: ".*out of credits.*\(ở "Flow 1"\) — tạo lại ở "Flow 2"/.test(d.chu)), 'nhật ký báo chuyển sang Flow 2');

      // 3) Producer chỉ trả lời bằng chữ (hỏi lại) → app nhắn thêm một lần, rồi có bài.
      ghi('-- 3. Producer chỉ trả lời bằng chữ → nhắn thêm "tạo bài luôn"');
      await cauHinh({ chiChu: 1 });
      const g3 = await fmGhi();
      nk = LENH.trangThai().nhatKy.length;
      LENH.them({ duAn: 'mac-dinh', loai: 'nhac', prompts: ['một bài gì đó vui vui'], chay: true });
      const v3 = viec().filter((j) => j.prompt === 'một bài gì đó vui vui');
      await cho(xongHet(v3), 150000, 'bài mục 3 xong');
      inViec(v3);
      dongNhatKy(nk);
      const gui3 = (await fmGhi()).gui.slice(g3.gui.length);
      kiem(gui3.length === 2 && gui3[0].moi && !gui3[1].moi && gui3[1].phien === gui3[0].phien && /create the song now/i.test(gui3[1].prompt),
        `nhắn thêm MỘT lần trong cùng phiên (${JSON.stringify(gui3.map((g) => [g.phien, g.prompt]))})`);
      kiem(v3[0] && v3[0].trangThai === 'xong' && fs.existsSync(v3[0].files[0] || ''), 'rồi tải được bài');

      // 4) Lần mở menu đầu không có MP3 → tải lại đúng bài, KHÔNG gửi lại prompt.
      ghi('-- 4. Tải hỏng → tải lại, không gửi lại prompt');
      await cauHinh({ hongTai: 1 });
      const g4 = await fmGhi();
      nk = LENH.trangThai().nhatKy.length;
      LENH.them({ duAn: 'mac-dinh', loai: 'nhac', prompts: ['piano mưa đêm'], chay: true });
      const v4 = viec().filter((j) => j.prompt === 'piano mưa đêm');
      await cho(xongHet(v4), 150000, 'bài mục 4 xong');
      inViec(v4);
      dongNhatKy(nk);
      const g4b = await fmGhi(), nk4 = LENH.trangThai().nhatKy.slice(nk).map((d) => d.chu);
      kiem(g4b.gui.length - g4.gui.length === 1, `chỉ gửi MỘT lần dù lần tải đầu hỏng (${g4b.gui.length - g4.gui.length})`);
      kiem(v4[0] && v4[0].trangThai === 'xong' && fs.existsSync(v4[0].files[0] || ''), 'tải được ở lần sau');
      kiem(nk4.some((x) => /tải lại bài này \(lần 2\/3\), không gửi lại prompt/.test(x)), 'nhật ký: tải lại đúng bài, không gửi lại prompt');

      // 4b) 1.8.5/1.8.6 — tài khoản có MỘT main chat (mọi địa chỉ không ?side=1 về phiên gần nhất, có sẵn bài cũ):
      //     mỗi việc vẫn một side chat MỚI, lấy bài MỚI, không trùng.
      ghi('-- 4b. Main chat cố định → mỗi việc một side chat mới, mỗi việc một bài khác nhau');
      await cauHinh({ veCu: 1 });
      const g5 = await fmGhi();
      nk = LENH.trangThai().nhatKy.length;
      const p5 = ['cello buồn D minor 72 bpm', 'kèn horn hành trình F major', 'trống trận chiến 100 bpm'];
      LENH.them({ duAn: 'mac-dinh', loai: 'nhac', prompts: p5, chay: true });
      const v5 = viec().filter((j) => p5.includes(j.prompt));
      await cho(xongHet(v5), 150000, 'bài mục 4b xong');
      inViec(v5);
      dongNhatKy(nk);
      const g5b = await fmGhi(), gui5 = g5b.gui.slice(g5.gui.length), tai5 = g5b.tai.slice(g5.tai.length);
      kiem(v5.length === 3 && v5.every((j) => j.trangThai === 'xong'), 'cả 3 việc xong');
      kiem(gui5.length === 3 && gui5.every((g) => g.moi) && new Set(gui5.map((g) => g.phien)).size === 3,
        `mỗi prompt gửi ở một phiên MỚI, không vào phiên cũ (${JSON.stringify(gui5.map((g) => [g.phien, g.moi]))})`);
      const b5 = v5.map((j) => (fs.existsSync(j.files[0] || '') ? docBai(j.files[0]) : null));
      kiem(b5.every(Boolean) && new Set(b5.map((b) => b.id)).size === 3, `3 file là 3 bài KHÁC nhau (${b5.map((b) => b && b.id).join(', ')})`);
      kiem(v5.every((j, k) => b5[k] && gui5.some((g) => g.prompt === j.prompt && b5[k].id.startsWith(`${g.phien}-`))),
        'mỗi file là bài của đúng phiên đã gửi prompt của việc đó');
      kiem(tai5.length === 3, `tải đúng 3 lần (${tai5.map((t) => t.id).join(', ')})`);
      // Trang vẫn ở phiên cũ cả khi mở /session?side=1 (veCu 2) → KHÔNG gửi vào phiên cũ, báo lỗi rõ.
      await cauHinh({ veCu: 2 });
      const g6 = await fmGhi();
      nk = LENH.trangThai().nhatKy.length;
      LENH.them({ duAn: 'mac-dinh', loai: 'nhac', prompts: ['sáo trúc buổi sớm'], chay: true });
      const v6 = viec().filter((j) => j.prompt === 'sáo trúc buổi sớm');
      await cho(() => v6.length && v6.every((j) => j.trangThai === 'loi' || j.trangThai === 'xong' || /không mở được phiên mới/.test(j.loi || '')), 90000, 'bài mục 4b-2 dừng');
      inViec(v6);
      dongNhatKy(nk);
      const gui6 = (await fmGhi()).gui.slice(g6.gui.length);
      kiem(!gui6.length, `không gửi prompt vào phiên cũ (${gui6.length} lần gửi)`);
      kiem(LENH.trangThai().nhatKy.slice(nk).some((d) => /không mở được phiên mới \(trang tự vào phiên cũ ph\d+\)/.test(d.chu)) && v6[0].trangThai !== 'xong',
        'việc báo "không mở được phiên mới", không lấy bài cũ');
      await LENH.dungViec({ ids: v6.map((j) => j.id) });
      await cauHinh({ veCu: 0 });

      // 4c) 1.8.7 — giao diện mới thật (17/12/2026): bài trong chat là [data-clip-row] trong tin nhắn, Library nạp TRỄ
      //     liệt kê mọi bài cũ, ô trống không có nút Send. Phải lấy đúng bài của chat, và tải NGAY khi xong.
      ghi('-- 4c. Giao diện mới: lấy bài trong chat (không lấy Library), tải ngay khi xong');
      await cauHinh({ veCu: 1, moi: 1 });
      dieuPhoi.nghiDen = {}; dieuPhoi.loiLienTiep = {};   // tài khoản vừa bị cho nghỉ ở mục 4b-2
      const g7 = await fmGhi();
      nk = LENH.trangThai().nhatKy.length;
      const p7 = ['đàn hạc bình minh', 'kèn đồng chiến thắng', 'sáo trầm hoàng hôn'];
      const t7 = Date.now();
      LENH.them({ duAn: 'mac-dinh', loai: 'nhac', prompts: p7, chay: true });
      const v7 = viec().filter((j) => p7.includes(j.prompt));
      await cho(xongHet(v7), 120000, 'bài mục 4c xong');
      const giay7 = Math.round((Date.now() - t7) / 1000);
      inViec(v7);
      dongNhatKy(nk);
      const g7b = await fmGhi(), gui7 = g7b.gui.slice(g7.gui.length);
      kiem(v7.length === 3 && v7.every((j) => j.trangThai === 'xong'), 'cả 3 việc xong');
      const b7 = v7.map((j) => (fs.existsSync(j.files[0] || '') ? docBai(j.files[0]) : null));
      kiem(gui7.length === 3 && v7.every((j, k) => b7[k] && gui7.some((g) => g.prompt === j.prompt && g.moi && b7[k].id.startsWith(`${g.phien}-`))),
        `mỗi file là bài trong chat của đúng phiên đã gửi, không phải bài cũ trong Library (${b7.map((b) => b && b.id).join(', ')})`);
      kiem(giay7 < 60, `tải ngay khi Flow Music xong — 3 bài trong ${giay7} s (trước đây chờ tới hết hạn 600 s)`);
      kiem(!LENH.trangThai().nhatKy.slice(nk).some((d) => /chỉ trả lời bằng chữ|Quá \d+ giây/.test(d.chu)), 'không nhắn thừa "tạo bài luôn", không quá giờ');

      // 4d) 1.9.2 — thẻ A/B "Which do you prefer?" (trang thật 27/12/2026): hàng bài trong thẻ không có More options → tải bài dài hơn từ cột
      //     Library, KHÔNG bỏ phiếu thay người dùng; Library không có bài → No preference → Skip rồi tải.
      ghi('-- 4d. Thẻ "Which do you prefer?" (2 bài A/B)');
      const chayMot = async (prompt, ten) => {
        const g = await fmGhi(), nk0 = LENH.trangThai().nhatKy.length;
        LENH.them({ duAn: 'mac-dinh', loai: 'nhac', prompts: [prompt], chay: true });
        const v = viec().filter((j) => j.prompt === prompt);
        await cho(xongHet(v), 150000, ten);
        inViec(v); dongNhatKy(nk0);
        const g2 = await fmGhi();
        return { j: v[0], b: v[0] && fs.existsSync(v[0].files[0] || '') ? docBai(v[0].files[0]) : null, gui: g2.gui.slice(g.gui.length), tai: g2.tai.slice(g.tai.length),
          phieu: g2.phieu.slice(g.phieu.length), tuChoi: g2.tuChoi.slice(g.tuChoi.length), nk: LENH.trangThai().nhatKy.slice(nk0).map((d) => d.chu) };
      };
      await cauHinh({ ab: 1 });
      let x = await chayMot('kèn horn cung điện A/B', 'bài thẻ A/B xong');
      const dai2 = (b) => b && (b.giay === 178 || b.giay === 200);
      kiem(x.j && x.j.trangThai === 'xong' && dai2(x.b) && x.b.id.startsWith(`${x.gui[0].phien}-`), `tải được bài DÀI HƠN của thẻ A/B (${JSON.stringify(x.b)})`);
      kiem(x.gui.length === 1 && x.tai.length === 1 && !x.phieu.length, `gửi 1 lần, tải 1 lần từ Library, không bỏ phiếu thay người dùng (phiếu: ${x.phieu.length})`);
      kiem(x.nk.some((c) => /tạo xong 2 bài — chọn .*bài dài hơn/.test(c)) && !x.nk.some((c) => /khong-thay-nut-more-options/.test(c)), 'chờ đủ 2 bài rồi mới chọn, không còn lỗi "khong-thay-nut-more-options"');
      await cauHinh({ ab: 1, khongThuVien: 1 });
      x = await chayMot('oud sa mạc A/B', 'bài thẻ A/B không có Library xong');
      kiem(x.j && x.j.trangThai === 'xong' && dai2(x.b) && x.gui.length === 1, `Library không có bài → vẫn tải được bài dài hơn (${JSON.stringify(x.b)})`);
      kiem(x.phieu.join() === 'Skip', `bỏ qua thẻ bằng "Skip", không chấm bài nào (${x.phieu.join()})`);
      await cauHinh({ khongThuVien: 0 });

      // 4e) 1.9.2 — máy chủ từ chối tin nhắn (chữ quay về ô chat) → gửi lại; máy chủ nhận chậm → chờ, không gửi trùng.
      ghi('-- 4e. Gửi: bị trả chữ về ô chat / máy chủ nhận chậm');
      await cauHinh({ traChu: 1 });
      x = await chayMot('trống taiko bình minh', 'bài bị trả chữ xong');
      kiem(x.j && x.j.trangThai === 'xong' && x.b && x.tuChoi.length === 1 && x.gui.length === 1, `bị từ chối 1 lần → gửi lại, có bài (từ chối ${x.tuChoi.length}, nhận ${x.gui.length})`);
      kiem(x.nk.some((c) => /trả prompt về ô chat, chưa gửi được \("Something went wrong\. Try again\."\) — gửi lại \(lần 2\/3\)/.test(c)), 'nhật ký ghi câu báo của trang + gửi lại');
      await cauHinh({ guiCham: 9000 });   // NHAC_CHO_PHIEN_MS = 4000 trong bài kiểm
      x = await chayMot('sáo ney đêm trăng', 'bài máy chủ nhận chậm xong');
      kiem(x.j && x.j.trangThai === 'xong' && x.b && x.gui.length === 1, `máy chủ nhận chậm → chờ, chỉ gửi MỘT lần (${x.gui.length})`);
      kiem(x.nk.some((c) => /nhận tin nhắn chậm .* chờ thêm, không gửi lại/.test(c)), 'nhật ký báo máy chủ nhận chậm');
      await cauHinh({ guiCham: 0 });

      // 4f) 1.9.2 — hết credit: ô chat bị khoá → báo đúng "hết lượt", tài khoản nghỉ, không phải lỗi "không điền được prompt".
      ghi('-- 4f. Hết credit: ô chat bị khoá');
      await cauHinh({ hetCredit: [], khoaChat: ['flow-1'] });
      kiem(await LENH.kiemTaiKhoan({ id: 'nhac-flow-1' }) === 'da-dang-nhap', 'bỏ mốc hết lượt của Flow 1 (chạy trước, ô chat đang khoá)');
      x = await chayMot('cello lặng trong đền', 'bài mục 4f xong');
      kiem(luu('nhac-flow-1').hetLuotDen > Date.now() + 5 * 3600e3 && /You're out of credits\. Upgrade to continue using Flow Music\./.test(luu('nhac-flow-1').lyDoHetLuot || ''),
        `"Flow 1" được đánh dấu hết lượt: ${luu('nhac-flow-1').lyDoHetLuot}`);
      kiem(x.j && x.j.trangThai === 'xong' && x.j.taiKhoan === m2 && x.gui.length === 1 && x.gui[0].tk === f2.id, 'bài tạo ở tài khoản còn credit, không gửi gì ở tài khoản hết credit');
      kiem(!x.nk.some((c) => /khong-dien-duoc-prompt|o-chat-bi-khoa/.test(c)), 'không báo nhầm "không điền được prompt"');
      await cauHinh({ khoaChat: [], veCu: 0, moi: 0 });

      // 5) Kiểm tra "Flow 1" (Flow Music) = bỏ mốc hết lượt.
      ghi('-- 5. Kiểm tra bỏ mốc hết lượt');
      await cauHinh({ hetCredit: [] });
      kiem(await LENH.kiemTaiKhoan({ id: 'nhac-flow-1' }) === 'da-dang-nhap' && !(luu('nhac-flow-1').hetLuotDen > Date.now()), 'Kiểm tra bỏ mốc hết lượt');
      // 6) Đăng xuất tài khoản Flow Music = đăng xuất cả Google Flow cùng tên (chung phiên).
      await LENH.dangXuat({ id: m2 });
      kiem(taiKhoan.tim(m2).trangThai === 'can-dang-nhap' && taiKhoan.tim(f2.id).trangThai === 'can-dang-nhap', 'đăng xuất một bên là cả hai đều "Chưa đăng nhập"');
    } catch (err) {
      ghi('LỖI KỊCH BẢN: ' + err.stack);
      loi.push('ngoại lệ');
    }
    ghi(loi.length ? `KẾT QUẢ: ${loi.length} lỗi` : 'KẾT QUẢ: tất cả đạt');
    app.exit(loi.length ? 1 : 0);
  });
};
