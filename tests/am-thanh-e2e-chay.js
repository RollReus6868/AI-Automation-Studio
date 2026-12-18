'use strict';
// 1.9.0 — Kịch bản đầu-cuối ÂM THANH (node tests/e2e.js amthanh), chạy BÊN TRONG app thật, bấm qua giao diện:
// nhập khoá Freesound + ElevenLabs → mở <tên>_am_thanh.xlsx → Tải âm thanh (API giả) → SFX/<cụm từ khoá>.mp3 chỉ tiếng CC0,
// tiếng Freesound không có → ElevenLabs tạo, Đổi tiếng, Bỏ / Lấy lại, Dashboard chạy mục Âm thanh (SFX) của dự án tổng.
// AM_ANH=<thư mục> → chụp trang Âm thanh (1440 và 1100 px) và thẻ Dashboard để xem bằng mắt.
const fs = require('fs');
const path = require('path');
const { net } = require('electron');

module.exports = function e2eAmThanh({ win, app, amThanh, dashboard, LENH }) {
  const tam = process.env.MUSE_E2E_TAM;
  const nhatKyFile = path.join(tam, 'e2e-log.txt');
  const ghi = (s) => { fs.appendFileSync(nhatKyFile, s + '\n'); console.log(s); };
  const ngu = (ms) => new Promise((r) => setTimeout(r, ms));
  const loi = [];
  const kiem = (dk, ten) => { ghi(`${dk ? '  ✔' : '  ✘'} ${ten}`); if (!dk) loi.push(ten); };
  const cho = async (dk, ms, ten) => {
    const het = Date.now() + ms;
    while (Date.now() < het) { if (await dk()) return true; await ngu(200); }
    ghi(`  ⏱ quá giờ chờ: ${ten}`);
    return false;
  };
  const js = (ma) => win.webContents.executeJavaScript(ma);
  const bam = (sel) => js(`(() => { const b = document.querySelector(${JSON.stringify(sel)}); if (!b || b.disabled) return false; b.click(); return true; })()`);
  const go = (sel, v) => js(`(() => { const o = document.querySelector(${JSON.stringify(sel)}); o.value = ${JSON.stringify(v)}; o.dispatchEvent(new Event('input')); return true; })()`);
  const ghiApi = async () => (await net.fetch(`${process.env.MUSE_URL}/__am/ghi`)).json();
  const cauHinh = (o) => net.fetch(`${process.env.MUSE_URL}/__am/cau-hinh`, { method: 'POST', body: JSON.stringify(o) });
  const muc = (k) => amThanh.ds.muc.find((m) => m.khoa === k);
  const chup = async (ten, rong) => {
    if (!process.env.AM_ANH) return;
    if (rong) { win.setSize(rong, 900); await ngu(700); }
    await ngu(400);
    fs.mkdirSync(process.env.AM_ANH, { recursive: true });
    fs.writeFileSync(path.join(process.env.AM_ANH, ten), (await win.webContents.capturePage()).toPNG());
  };
  const giong = fs.statSync(path.join(__dirname, 'fixture-giong.mp3')).size;

  win.webContents.once('did-finish-load', async () => {
    try {
      ghi('== E2E Âm thanh (API Freesound / ElevenLabs giả) ==');
      await cho(() => js('!!window.__diToi'), 15000, 'giao diện sẵn sàng');
      await ngu(800);

      ghi('-- 1. Trang Âm thanh, nhập khoá qua giao diện');
      await js("window.__diToi('amthanh')");
      kiem(await js("!document.querySelector('#trang-amthanh').hidden && document.querySelector('#nav [data-trang=amthanh]').classList.contains('on') && document.querySelector('#tieuDeTrang').textContent === 'Âm thanh'"), 'trang Âm thanh hiện, nút thanh trái sáng, tiêu đề đúng');
      kiem(await js("document.querySelector('#amChay').disabled && /Chưa mở danh sách/.test(document.querySelector('#amBang').textContent)"), 'chưa mở danh sách: nút Tải âm thanh tắt, có hướng dẫn');
      kiem(await js("document.querySelector('#amNguon').value === 'auto' && document.querySelector('#amSoBan').value === '2' && document.querySelector('#amBoQua').checked"), 'mặc định: nguồn tự động, 2 bản, bỏ qua file có sẵn');
      await go('#amFreesound', 'FS-E2E-KHOA');
      await go('#amEleven', 'EL-E2E-KHOA');
      await bam('#amLuuKhoa');
      await cho(() => amThanh.caiDat.freesoundKey === 'FS-E2E-KHOA' && amThanh.caiDat.elevenKey === 'EL-E2E-KHOA', 5000, 'lưu khoá');
      kiem(amThanh.caiDat.freesoundKey === 'FS-E2E-KHOA' && amThanh.caiDat.elevenKey === 'EL-E2E-KHOA', 'khoá lưu vào app');
      await cho(() => js("/…KHOA/.test(document.querySelector('#amFreesound').placeholder) && document.querySelector('#amFreesound').value === ''"), 5000, 'ô khoá xoá trắng, chỉ ghi đuôi khoá');
      kiem(await js("/Đã lưu khoá/.test(document.querySelector('#amFreesoundGhi').textContent) && !document.body.innerHTML.includes('FS-E2E-KHOA') && !document.body.innerHTML.includes('EL-E2E-KHOA')"), 'giao diện không chứa nguyên khoá');

      ghi('-- 2. Mở file âm thanh, Tải âm thanh');
      const duAn = path.join(tam, 'After50_A3');
      fs.mkdirSync(duAn, { recursive: true });
      const tep = path.join(duAn, 'After50_A3_am_thanh.xlsx');
      fs.copyFileSync(path.join(__dirname, 'fixture-am-thanh.xlsx'), tep);
      await cauHinh({ khongCo: ['raven', 'caw'] });   // Freesound không có tiếng quạ → ElevenLabs tạo
      const r = LENH.amNapTep({ tep });   // (nút "Mở file âm thanh…" mở hộp chọn file của hệ điều hành — gọi thẳng phần sau hộp chọn)
      kiem(r.ok && r.so === 6 && r.boQua === 3 && r.loi.length === 3, `mở 6 tiếng, 3 dòng nối nhạc / chỉ file, 3 dòng lỗi (${JSON.stringify(r)})`);
      const sfx = path.join(duAn, 'SFX');
      await cho(() => js("document.querySelectorAll('#amBang .am-dong').length === 6"), 5000, 'vẽ 6 dòng tiếng');
      kiem(await js("document.querySelector('#amThuMuc').value") === sfx, 'thư mục lưu mặc định: SFX cạnh file');
      kiem(await js("/After50_A3 \\(6 tiếng\\)/.test(document.querySelector('#amTenDs').textContent) && /3 dòng nối/.test(document.querySelector('#amTomTat').textContent) && /3 dòng trong file bị bỏ qua/.test(document.querySelector('#amTomTat').textContent)"), 'tên danh sách + số dòng bỏ qua');
      await chup('amthanh-truoc.png');
      const truoc = amThanh.luotXong;
      kiem(await bam('#amChay'), 'bấm Tải âm thanh');
      await cho(() => js("/Dừng/.test(document.querySelector('#amChay').textContent)") , 5000, 'nút đổi thành Dừng khi đang tải');
      await cho(() => amThanh.luotXong > truoc, 90000, 'tải xong');
      const ten = fs.existsSync(sfx) ? fs.readdirSync(sfx).sort() : [];
      ghi(`   SFX: ${ten.join(', ')}`);
      kiem(ten.join('|') === ['deep cinematic boom 2.mp3', 'deep cinematic boom.mp3', 'nguon-am-thanh.txt', 'raven caw distant.mp3', 'short riser.mp3',
        'soft whoosh transition 2.mp3', 'soft whoosh transition.mp3', 'wheat field wind ambience.mp3', 'wooden door creak.mp3'].join('|'), 'đủ file đặt tên theo cụm từ khoá đầu (2 bản cho tiếng nhiều cảnh) + nguon-am-thanh.txt');
      kiem(ten.filter((f) => f.endsWith('.mp3')).every((f) => fs.statSync(path.join(sfx, f)).size === giong) && !ten.some((f) => f.endsWith('.part')), 'file đủ byte, không còn .part');
      const api = await ghiApi();
      kiem(api.goi.length > 0 && api.goi.every((g) => g.auth === 'Token FS-E2E-KHOA') && api.goi.every((g) => /license:"Creative Commons 0"/.test(g.filter)), 'gọi Freesound với khoá ở Authorization, lọc CC0');
      kiem(api.goi.some((g) => g.q === 'wheat field wind ambience' && /duration:\[8 TO 180\]/.test(g.filter)) && api.goi.some((g) => g.q === 'soft whoosh transition' && /duration:\[0\.2 TO 4\]/.test(g.filter)), 'độ dài tìm theo loại (tiếng nền dài, chuyển cảnh ngắn)');
      const ids = amThanh.ds.muc.flatMap((m) => m.ban.filter((b) => b.nguon === 'freesound').map((b) => +b.id.split('-')[1]));
      kiem(ids.length === 7 && ids.every((id) => id % 4 !== 0), `chỉ tải tiếng CC0 (bỏ tiếng CC BY) (${ids.join(',')})`);
      const qua = muc('raven caw distant');
      kiem(qua.ban.length === 1 && qua.ban[0].nguon === 'elevenlabs', 'Freesound không có tiếng quạ → ElevenLabs tạo');
      const tao = api.tao.find((t) => /raven caw distant/.test(t.text));
      kiem(tao && tao.khoa === 'EL-E2E-KHOA' && tao.fmt === 'mp3_44100_128' && !('duration_seconds' in tao), `gọi ElevenLabs đúng khoá, MP3 (${JSON.stringify(tao)})`);
      await cho(() => js("/Đã có 6\\/6 tiếng/.test(document.querySelector('#amTomTat').textContent)"), 5000, 'tóm tắt Đã có 6/6');
      kiem(await js("document.querySelectorAll('#amBang .am-dong.tt-xong').length === 6 && /ElevenLabs/.test(document.querySelector('#amBang').textContent) && /CC0/.test(document.querySelector('#amBang').textContent)"), '6 dòng Đã có, ghi nguồn Freesound CC0 / ElevenLabs');
      kiem(/^deep cinematic boom\.mp3\tFreesound\tnguoi[123]\t/m.test(fs.readFileSync(path.join(sfx, 'nguon-am-thanh.txt'), 'utf8')), 'nguon-am-thanh.txt ghi file, nguồn, tác giả');
      await chup('amthanh-1440.png', 1440);
      await chup('amthanh-1100.png', 1100);
      if (process.env.AM_ANH) { await js("document.querySelector('#trang-amthanh .cuon').scrollTop = 99999"); await chup('amthanh-bang-1100.png'); await js("window.resizeTo && 0"); win.setSize(1440, 900); await ngu(500); await chup('amthanh-bang-1440.png'); }
      win.setSize(1440, 900);

      ghi('-- 3. Đổi tiếng cửa gỗ (bấm nút trên dòng)');
      const cu = muc('wooden door creak').ban[0].id;
      await bam('#amBang [data-am="doi"][data-khoa="wooden door creak"]');
      await cho(() => muc('wooden door creak').ban[0] && muc('wooden door creak').ban[0].id !== cu && muc('wooden door creak').trangThai === 'xong', 15000, 'đổi tiếng');
      kiem(muc('wooden door creak').ban[0].id !== cu && fs.existsSync(path.join(sfx, '_bo', 'wooden door creak.mp3')) && fs.existsSync(path.join(sfx, 'wooden door creak.mp3')), 'tiếng mới, file cũ vào _bo');

      ghi('-- 4. Bỏ tiếng boom, Lấy lại');
      await cho(() => js("!!document.querySelector('#amBang [data-am=\"bo\"][data-khoa=\"deep cinematic boom\"]:not([disabled])')"), 5000, 'nút Bỏ sẵn sàng');
      await bam('#amBang [data-am="bo"][data-khoa="deep cinematic boom"]');
      await cho(() => muc('deep cinematic boom').trangThai === 'bo', 5000, 'bỏ tiếng boom');
      kiem(!fs.existsSync(path.join(sfx, 'deep cinematic boom.mp3')) && !fs.existsSync(path.join(sfx, 'deep cinematic boom 2.mp3')) && fs.existsSync(path.join(sfx, '_bo', 'deep cinematic boom 2.mp3')), 'cả hai bản boom vào _bo (CapCut không còn thấy)');
      await cho(() => js("!!document.querySelector('#amBang .am-dong.tt-bo [data-am=\"layLai\"]')"), 5000, 'nút Lấy lại hiện');
      await bam('#amBang [data-am="layLai"][data-khoa="deep cinematic boom"]');
      await cho(() => muc('deep cinematic boom').trangThai === 'xong', 5000, 'lấy lại');
      kiem(fs.existsSync(path.join(sfx, 'deep cinematic boom.mp3')) && fs.existsSync(path.join(sfx, 'deep cinematic boom 2.mp3')), 'lấy lại: hai bản về chỗ cũ');

      ghi('-- 5. Dashboard: dự án tổng có _am_thanh.xlsx → mục Âm thanh (SFX) chạy khi Chạy tất cả');
      const g = path.join(tam, 'Kenh', 'A4_Video');
      fs.mkdirSync(g, { recursive: true });
      fs.copyFileSync(path.join(__dirname, 'fixture-am-thanh.xlsx'), path.join(g, 'A4_Video_am_thanh.xlsx'));
      fs.mkdirSync(path.join(g, 'SFX'));
      fs.writeFileSync(path.join(g, 'SFX', 'short riser.mp3'), fs.readFileSync(path.join(__dirname, 'fixture-giong.mp3')));   // bạn tự đặt sẵn
      await js("window.__diToi('dashboard')");
      const c = dashboard.chonGoc(path.join(tam, 'Kenh'));
      kiem(c.ok, `chọn thư mục cha → thêm dự án con có _am_thanh.xlsx (${JSON.stringify(c)})`);
      for (const k of ['anh', 'video', 'nhac', 'motion', 'footage', 'thumbnail']) dashboard.datMuc(k, { bat: false });
      await cho(() => js("!!document.querySelector('.db-muc[data-k=amthanh]')"), 6000, 'thẻ Âm thanh (SFX) trên Dashboard');
      kiem(await js("/Âm thanh \\(SFX\\)/.test(document.querySelector('.db-muc[data-k=amthanh]').textContent) && /A4_Video_am_thanh\\.xlsx/.test(document.querySelector('.db-muc[data-k=amthanh]').textContent)"), 'thẻ Âm thanh ghi đúng file');
      dashboard.nho = null;
      kiem(dashboard.trangThai().muc.amthanh.tong === 6 && dashboard.trangThai().muc.amthanh.xong === 1, 'thẻ đếm 6 tiếng, 1 đã có (file đặt sẵn)');
      const luot = dashboard.duLieu.luot.length;
      await js("document.querySelector('#dbChay').click()");
      await cho(() => dashboard.duLieu.luot.length > luot, 90000, 'lượt Dashboard xong');
      const l = dashboard.duLieu.luot[0] || { muc: {} };
      ghi(`   lượt: ${JSON.stringify(l.muc.amthanh)}`);
      kiem(l.ketQua === 'xong' && l.muc.amthanh && l.muc.amthanh.xong === 6 && l.muc.amthanh.tong === 6 && l.muc.amthanh.loi === 0, 'lượt Dashboard: Âm thanh 6/6, không lỗi');
      const sfx2 = fs.readdirSync(path.join(g, 'SFX')).filter((f) => f.endsWith('.mp3')).sort();
      kiem(sfx2.length === 8 && sfx2.includes('raven caw distant.mp3'), `Dashboard tải vào SFX của dự án tổng (${sfx2.join(', ')})`);
      kiem(amThanh.ds.muc.find((m) => m.khoa === 'short riser').ban[0].coSan === true, 'file đặt sẵn không bị tải đè');
      const dung1 = new Set(muc('soft whoosh transition').ban.map((b) => b.id));
      kiem(amThanh.store.data.amThanhLichSu && Object.keys(amThanh.store.data.amThanhLichSu).length === 2, 'lịch sử nhớ 2 danh sách');
      const daDung = new Set(Object.values(amThanh.store.data.amThanhLichSu).find((v) => v.ten === 'After50_A3').ids);
      kiem([...dung1].every((id) => !daDung.has(id) || /elevenlabs/.test(id)), 'dự án sau không dùng lại tiếng Freesound của dự án trước');
      await chup('dashboard-amthanh.png', 1440);

      ghi('-- 6. Mở lại app: còn danh sách, khoá');
      kiem(amThanh.store.data.amThanh.freesoundKey === 'FS-E2E-KHOA' && amThanh.store.data.amThanhDs && amThanh.store.data.amThanhDs.muc.length === 6, 'du-lieu.json giữ khoá + danh sách');
    } catch (e) {
      loi.push(`ngoại lệ: ${e.stack || e.message}`);
      ghi(`  ✘ ngoại lệ: ${e.stack || e.message}`);
    }
    ghi(loi.length ? `KẾT QUẢ: ${loi.length} lỗi\n - ${loi.join('\n - ')}` : 'KẾT QUẢ: mọi bước PASS');
    app.exit(loi.length ? 1 : 0);
  });
};
