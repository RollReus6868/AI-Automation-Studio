'use strict';
// 1.6.0 — Kịch bản đầu-cuối FOOTAGE (node tests/e2e.js footage), chạy BÊN TRONG app thật, bấm qua giao diện:
// nhập khoá API → mở <tên>_footage.xlsx → Tải footage (API Pexels / Pixabay giả) → file 0003.mp4… đúng clip,
// Đổi clip, Bỏ / Lấy lại, Pexels hết lượt → Pixabay, tải clip hỏng → Lỗi có lý do, mở lại app giữ danh sách.
// FT_ANH=<thư mục> → chụp trang Footage (1440 và 1100 px) để xem bằng mắt.
const fs = require('fs');
const path = require('path');
const { net, BrowserWindow } = require('electron');

module.exports = function e2eFootage({ win, app, footage, LENH, dieuPhoi }) {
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
  const ghiApi = async () => (await net.fetch(`${process.env.MUSE_URL}/__ft/ghi`)).json();
  const cauHinh = (o) => net.fetch(`${process.env.MUSE_URL}/__ft/cau-hinh`, { method: 'POST', body: JSON.stringify(o) });
  const canh = (so) => footage.ds.canh.find((x) => x.so === so);
  const chup = async (ten) => {
    if (!process.env.FT_ANH) return;
    await ngu(400);
    fs.mkdirSync(process.env.FT_ANH, { recursive: true });
    fs.writeFileSync(path.join(process.env.FT_ANH, ten), (await win.webContents.capturePage()).toPNG());
  };
  /** Bấm "Tải footage" khi giao diện đã thấy lượt trước xong (nút không còn là "Dừng"), chờ lượt này xong. */
  const taiVaCho = async (ten) => {
    await cho(() => js("!document.querySelector('#ftChay').disabled && /Tải footage/.test(document.querySelector('#ftChay').textContent)"), 10000, `${ten}: nút Tải footage sẵn sàng`);
    const truoc = footage.luotXong;
    kiem(await bam('#ftChay'), `${ten}: bấm Tải footage`);
    await cho(() => footage.luotXong > truoc, 60000, `${ten}: tải xong`);
  };
  const videoMau = fs.statSync(path.join(__dirname, 'fixture-video.mp4')).size;

  win.webContents.once('did-finish-load', async () => {
    try {
      ghi('== E2E Footage (API Pexels / Pixabay giả) ==');
      await cho(() => js('!!window.__diToi'), 15000, 'giao diện sẵn sàng');
      await ngu(800);

      ghi('-- 1. Nhập khoá API qua giao diện');
      await js("window.__diToi('footage')");
      kiem(await js("!document.querySelector('#trang-footage').hidden && document.querySelector('#nav [data-trang=footage]').classList.contains('on')"), 'trang Footage hiện, nút thanh trái sáng');
      kiem(await js("document.querySelector('#ftChay').disabled && /Chưa mở danh sách/.test(document.querySelector('#ftBang').textContent)"), 'chưa mở danh sách: nút Tải footage tắt, có hướng dẫn');
      await go('#ftPexels', 'KHOA-PEXELS-E2E');
      await go('#ftPixabay', 'KHOA-PIXABAY-E2E');
      await bam('#ftLuuKhoa');
      await cho(() => footage.caiDat.pexelsKey === 'KHOA-PEXELS-E2E' && footage.caiDat.pixabayKey === 'KHOA-PIXABAY-E2E', 5000, 'lưu khoá');
      kiem(footage.caiDat.pexelsKey === 'KHOA-PEXELS-E2E' && footage.caiDat.pixabayKey === 'KHOA-PIXABAY-E2E', 'khoá lưu vào app');
      await cho(() => js("/…-E2E/.test(document.querySelector('#ftPexels').placeholder) && document.querySelector('#ftPexels').value === ''"), 5000, 'ô khoá xoá trắng, chỉ ghi đuôi khoá');
      kiem(await js("document.querySelector('#ftHienDai').checked") && footage.caiDat.boHienDai === true, '1.6.2: "Bỏ clip có đồ vật hiện đại" mặc định bật');
      kiem(await js("/Đã lưu khoá/.test(document.querySelector('#ftPexelsGhi').textContent) && !document.body.innerHTML.includes('KHOA-PEXELS-E2E')"), 'giao diện không chứa nguyên khoá');

      ghi('-- 2. Mở file footage, chọn thư mục lưu, Tải footage');
      const tep = path.join(tam, 'Thien_su_footage.xlsx');
      fs.copyFileSync(path.join(__dirname, 'fixture-footage.xlsx'), tep);
      const r = footage.napTep(tep);   // (nút "Mở file footage…" mở hộp chọn file của hệ điều hành — gọi thẳng phần sau hộp chọn)
      kiem(r.ok && r.so === 4 && r.loi.length === 2, `mở 4 cảnh, 2 dòng bỏ qua (${JSON.stringify(r)})`);
      const thu = path.join(tam, 'Project', 'Videos');
      footage.datThuMuc(thu);
      await cho(() => js("document.querySelectorAll('#ftBang .ft-dong').length === 4"), 5000, 'vẽ 4 dòng cảnh');
      kiem(await js("document.querySelector('#ftThuMuc').value") === thu, 'ô thư mục lưu hiện đúng');
      kiem(await js("/Thien_su \\(4 cảnh\\)/.test(document.querySelector('#ftTenDs').textContent) && /2 dòng trong file bị bỏ qua/.test(document.querySelector('#ftTomTat').textContent)"), 'tên danh sách + số dòng bỏ qua');
      await taiVaCho('lần 1');
      const ten = fs.existsSync(thu) ? fs.readdirSync(thu).sort() : [];
      ghi(`   thư mục: ${ten.join(', ')}`);
      kiem(ten.join() === '0003.mp4,0005.mp4,0009.mp4,0011.mp4,nguon-footage.txt', 'đủ 4 file đặt tên theo số cảnh + nguon-footage.txt');
      kiem(['0003', '0005', '0009', '0011'].every((c) => fs.existsSync(path.join(thu, `${c}.mp4`)) && fs.statSync(path.join(thu, `${c}.mp4`)).size === videoMau), 'file là clip tải về đủ byte');
      kiem(!ten.some((f) => f.endsWith('.part')), 'không còn file .part');
      const clip = Object.fromEntries(footage.ds.canh.map((x) => [x.canh, x.clip && x.clip.id]));
      kiem(JSON.stringify(clip) === JSON.stringify({ '0003': 'pexels-101', '0005': 'pixabay-201', '0009': 'pexels-301', '0011': 'pexels-401' }), `đúng clip từng cảnh, cảnh 9 không lấy lại clip của cảnh 3 (${JSON.stringify(clip)})`);
      const api1 = await ghiApi();
      kiem(api1.tai.includes('px101-1080') && !api1.tai.some((t) => /720|doc/.test(t)), 'tải bản 1080p ngang (không lấy 720p / dọc)');
      kiem(api1.goi.filter((g) => g.nguon === 'pexels').every((g) => g.auth === 'KHOA-PEXELS-E2E'), 'gọi Pexels với khoá ở Authorization');
      kiem(api1.goi.some((g) => g.nguon === 'pixabay' && /night sky/.test(g.q)), 'cảnh ghi nguon=pixabay tìm Pixabay');
      await cho(() => js("/Đã có 4\\/4/.test(document.querySelector('#ftTomTat').textContent)"), 5000, 'tóm tắt Đã có 4/4');
      kiem(await js("document.querySelector('#ftTomTat code').textContent") === '3, 5, 9, 11', 'dòng "Cảnh dùng footage" để dán vào Chọn số');
      kiem(await js("document.querySelectorAll('#ftBang .ft-dong.tt-xong').length === 4 && document.querySelectorAll('#ftBang .ft-clip img').length === 4"), '4 dòng Đã có, mỗi dòng có ảnh nhỏ của clip');
      kiem(/^0003\tPexels\tPexels 101\thttps:\/\/www\.pexels\.com\/video\/desert-dunes-101\//m.test(fs.readFileSync(path.join(thu, 'nguon-footage.txt'), 'utf8')), 'nguon-footage.txt ghi cảnh, nguồn, tác giả, link');
      await chup('footage-1440.png');

      ghi('-- 3. Đổi clip cảnh 3 (bấm nút trên dòng)');
      await bam('#ftBang [data-ft="doi"][data-so="3"]');
      // 1.8.1: cảnh "auto" có cả hai khoá → ứng viên gồm cả Pexels lẫn Pixabay (xen kẽ theo độ khớp).
      await cho(() => canh(3).clip && canh(3).clip.id !== 'pexels-101', 15000, 'đổi clip cảnh 3');
      const clip3 = canh(3).clip.id;
      kiem(['pexels-103', 'pixabay-501'].includes(clip3), `cảnh 3 sang clip kế tiếp hợp lệ (bỏ clip có "people" / "city") (${clip3})`);
      kiem((await ghiApi()).tai.includes(clip3 === 'pexels-103' ? 'px103-1080' : 'pb501-l') && fs.statSync(path.join(thu, '0003.mp4')).size === videoMau, 'file 0003.mp4 được thay');

      ghi('-- 4. Bỏ cảnh 9, Lấy lại');
      await bam('#ftBang [data-ft="bo"][data-so="9"]');
      await cho(() => canh(9).trangThai === 'bo', 5000, 'bỏ cảnh 9');
      kiem(!fs.existsSync(path.join(thu, '0009.mp4')) && fs.existsSync(path.join(thu, '_bo', '0009.mp4')), '0009.mp4 chuyển vào _bo (CapCut không còn thấy)');
      await cho(() => js("document.querySelector('#ftTomTat code') && document.querySelector('#ftTomTat code').textContent === '3, 5, 11'"), 5000, 'dòng số cảnh bớt cảnh 9');
      kiem(await js("document.querySelector('#ftTomTat code').textContent") === '3, 5, 11', 'Cảnh dùng footage: 3, 5, 11');
      await bam('#ftBang [data-ft="layLai"][data-so="9"]');
      await cho(() => canh(9).trangThai === 'xong', 5000, 'lấy lại cảnh 9');
      kiem(fs.existsSync(path.join(thu, '0009.mp4')), 'lấy lại: 0009.mp4 về chỗ cũ');

      ghi('-- 5. Pexels hết lượt (429) → Pixabay; tải clip hỏng → Lỗi có lý do; Tải lại');
      // Bước 5–7 dùng lại từ khoá của danh sách 1 → tắt "không dùng lại clip của dự án gần đây" (bước 8 kiểm riêng).
      footage.datCaiDat({ cachDuAn: 0 });
      const tep2 = path.join(tam, 'Ban_2_footage.csv');
      fs.writeFileSync(tep2, 'scene,tu_khoa,giay_can,tranh\n20,sand dunes wind,7,city\n22,olive tree,6,\n');
      await cauHinh({ pexels429: true, hongTai: ['px401-1080'] });
      // 1.6.5: file mới mở trong dự án có Drive (chép vào thư mục Drive trên máy) → <Drive>/<Tên dự án>/Videos, tự tạo.
      const drive = path.join(tam, 'GDrive');
      fs.mkdirSync(drive, { recursive: true });
      const da = dieuPhoi.duAn[0];
      LENH.datCaiDat({ duAn: da.id, driveBat: true, driveCach: 'may', thuMucDrive: drive });
      LENH.footageNapTep({ tep: tep2, duAn: da.id });
      const thu2 = footage.ds.thuMuc;
      kiem(thu2 === require('../src/main/drive').thuMucDich(drive, da.ten, 'video') && /Videos$/.test(thu2), `thư mục mặc định = Videos của dự án trên Drive (${thu2})`);
      kiem(await cho(() => js("document.querySelector('#ftThuMuc').value") .then((v) => v === thu2), 5000, 'ô thư mục hiện Videos của dự án') !== false, 'giao diện hiện thư mục Videos của dự án');
      kiem(await js("/dự án/.test(document.querySelector('#ftTenDs').textContent)"), 'tên dự án hiện cạnh danh sách');
      await taiVaCho('lần 2');
      kiem(canh(20).trangThai === 'xong' && canh(20).clip.id === 'pixabay-501', `cảnh 20 lấy Pixabay khi Pexels hết lượt, bỏ clip có "city" (${canh(20).clip && canh(20).clip.id})`);
      kiem(canh(22).trangThai === 'loi' && /không có clip khớp từ khoá/.test(canh(22).loi), `cảnh 22 lỗi có lý do (${canh(22).loi})`);
      kiem((await ghiApi()).goi.filter((g) => g.nguon === 'pexels' && ['sand dunes wind', 'olive tree'].includes(g.q)).length === 1, 'Pexels hết lượt chỉ bị gọi một lần');
      await cho(() => js("/Lỗi 1/.test(document.querySelector('#ftTomTat').textContent) && document.querySelector('#ftBang .tt-loi small.do')"), 5000, 'giao diện hiện Lỗi');
      kiem(await js("!!document.querySelector('#ftBang .tt-loi small.do')"), 'dòng lỗi hiện lý do');
      // Hết lượt hết hạn (giả: xoá mốc) + Pexels có lại, nhưng clip tải hỏng (404).
      footage.hetLuot = {};
      await cauHinh({ pexels429: false });
      await taiVaCho('lần 3');
      kiem(canh(22).trangThai === 'loi' && /tải clip lỗi 404/.test(canh(22).loi), `tải clip hỏng → Lỗi "tải clip lỗi 404" (${canh(22).loi})`);
      kiem(!fs.existsSync(path.join(thu2, '0022.mp4')) && !fs.existsSync(path.join(thu2, '0022.mp4.part')), 'tải hỏng không để lại file dở');
      await cauHinh({ hongTai: [] });
      await taiVaCho('lần 4');
      kiem(canh(22).trangThai === 'xong' && fs.existsSync(path.join(thu2, '0022.mp4')), 'Tải footage lần nữa: cảnh lỗi tải lại được');
      kiem(fs.existsSync(path.join(drive, require('../src/main/drive').tenThuMucDuAn(da.ten), 'Videos', '0022.mp4')), '1.6.5: clip nằm trong <Drive>/<Tên dự án>/Videos (thư mục tự tạo)');
      footage.datThuMuc(path.join(tam, 'khac'));
      await bam('#ftThuMucDuAn');
      await cho(() => footage.ds.thuMuc === thu2, 5000, 'nút Videos của dự án');
      kiem(footage.ds.thuMuc === thu2, 'nút "Videos của dự án" đặt lại thư mục lưu');
      LENH.datCaiDat({ duAn: da.id, driveBat: false });

      ghi('-- 5b. 1.6.2 Tìm lại tất cả (nút trên giao diện): clip cũ sang _bo, tải lại theo chấm khớp mới');
      const truocTL = footage.luotXong;
      await bam('#ftTimLai');
      await cho(() => js("!document.querySelector('#phu').hidden && /Tìm lại footage/.test(document.querySelector('#hopTieuDe').textContent)"), 5000, 'hộp xác nhận Tìm lại');
      kiem(await bam('#hopOk'), 'xác nhận Tìm lại');
      await cho(() => footage.luotXong > truocTL, 60000, 'tìm lại xong');
      kiem(fs.existsSync(path.join(thu2, '_bo', '0020.mp4')) && fs.existsSync(path.join(thu2, '0020.mp4')) && canh(20).clip && /^(pexels-103|pixabay-501)$/.test(canh(20).clip.id), `Tìm lại: clip cũ vào _bo, cảnh 20 tải lại clip khớp (${canh(20).clip && canh(20).clip.id})`);
      ghi('-- 6. Danh sách lưu trong dữ liệu app (mở lại app còn)');
      kiem(footage.store.data.footageDs && footage.store.data.footageDs.tep === tep2 && footage.store.data.footage.pexelsKey === 'KHOA-PEXELS-E2E', 'danh sách + khoá nằm trong du-lieu.json');
      footage.napTep(tep);
      kiem(canh(3).clip && canh(3).clip.id === clip3 && footage.ds.thuMuc === thu, 'mở lại file cũ: giữ clip đã chọn + thư mục lưu');
      ghi('-- 7. 1.6.6 Tải tay: app mở trang tìm của cảnh, NGƯỜI DÙNG bấm Download (bài kiểm giả lập cú bấm đó), app lưu <số cảnh>.mp4');
      const tep3 = path.join(tam, 'Tay_footage.csv');
      fs.writeFileSync(tep3, 'scene,tu_khoa,giay_can\n30,ancient harbor boats,6\n31,stone well village; old well water,6\n');
      LENH.datCaiDat({ duAn: da.id, driveBat: true, driveCach: 'may', thuMucDrive: drive });
      LENH.footageNapTep({ tep: tep3, duAn: da.id });
      const thu3 = footage.ds.thuMuc;
      kiem(thu3 === thu2, `Tải tay cũng lưu vào Videos của dự án (${thu3})`);
      const cuaSoTay = () => BrowserWindow.getAllWindows().find((w) => !w.isDestroyed() && /^Tải tay/.test(w.getTitle()));
      await cho(() => js("!document.querySelector('#ftTayMo').disabled"), 5000, 'nút Mở trang tải tay sẵn sàng');
      await js("(() => { const o = document.querySelector('#ftTayTrang'); o.value = 'pixabay'; return true; })()");
      kiem(await bam('#ftTayMo'), 'bấm Mở trang tải tay (Pixabay)');
      await cho(() => cuaSoTay() && /ancient%20harbor%20boats/.test(cuaSoTay().webContents.getURL()), 10000, 'cửa sổ tải tay mở trang của cảnh 30');
      let w = cuaSoTay();
      kiem(!!w && w.isVisible() && /cảnh 0030/.test(w.getTitle()), `cửa sổ HIỆN, tiêu đề ghi cảnh (${w && w.getTitle()})`);
      kiem(!!w && /trang=pixabay/.test(w.webContents.getURL()) && w.webContents.session !== win.webContents.session, 'mở đúng trang đã chọn, phiên riêng');
      await cho(() => js("!document.querySelector('#ftTayDang').hidden && /0030/.test(document.querySelector('#ftTayChu').textContent)"), 5000, 'giao diện hiện cảnh đang chờ');
      kiem(await js("document.querySelector('#ftChay').disabled && document.querySelector('#ftTimLai').disabled"), 'đang tải tay: nút tải bằng API tắt');
      await cho(() => w.webContents.executeJavaScript("!!document.querySelector('#tai')").catch(() => false), 10000, 'trang stock giả nạp xong');
      // File không phải video (ảnh) → app huỷ, không lưu.
      await w.webContents.executeJavaScript("document.querySelector('#anh').click()");
      await ngu(1500);
      kiem(!fs.existsSync(path.join(thu3, '0030.mp4')) && !fs.readdirSync(thu3).some((f) => /^0030|anh\.jpg/.test(f)) && canh(30).trangThai === 'cho', 'tải ảnh (không phải video) → huỷ, cảnh vẫn Chờ');
      // Người dùng bấm Download trên trang (giả lập trong bài kiểm — app không tự bấm).
      await w.webContents.executeJavaScript("document.querySelector('#tai').click()");
      await cho(() => canh(30).trangThai === 'xong', 15000, 'cảnh 30 lưu xong');
      kiem(fs.existsSync(path.join(thu3, '0030.mp4')) && fs.statSync(path.join(thu3, '0030.mp4')).size === videoMau && !fs.existsSync(path.join(thu3, '0030.mp4.part')), 'file tải tay lưu thành 0030.mp4 đủ byte, không còn .part');
      kiem(canh(30).clip && canh(30).clip.tay && canh(30).clip.nguon === 'pixabay' && /__stock\/tim/.test(canh(30).clip.trang), 'cảnh 30: nguồn Pixabay · tải tay, ghi trang gốc');
      await cho(() => /stone%20well%20village/.test(w.webContents.getURL()), 10000, 'tự chuyển trang cảnh 31');
      kiem(/stone%20well%20village/.test(w.webContents.getURL()) && /cảnh 0031/.test(w.getTitle()), 'tự mở trang của cảnh kế (31)');
      await cho(() => js("/0031/.test(document.querySelector('#ftTayChu').textContent)"), 5000, 'giao diện chuyển cảnh 31');
      kiem(await bam('#ftTayTuKhoa'), 'bấm Từ khoá khác');
      await cho(() => /old%20well%20water/.test(w.webContents.getURL()), 10000, 'mở cụm từ khoá thứ 2');
      kiem(/old%20well%20water/.test(w.webContents.getURL()), 'Từ khoá khác: trang tìm cụm thứ 2 của cảnh 31');
      await cho(() => w.webContents.executeJavaScript("document.querySelector('#q') && document.querySelector('#q').textContent === 'old well water'").catch(() => false), 10000, 'trang cụm 2 nạp xong');
      await w.webContents.executeJavaScript("document.querySelector('#tai').click()");
      await cho(() => canh(31).trangThai === 'xong', 15000, 'cảnh 31 lưu xong');
      kiem(fs.existsSync(path.join(thu3, '0031.mp4')), 'cảnh 31 lưu thành 0031.mp4');
      await cho(() => js("/Mọi cảnh đã có footage/.test(document.querySelector('#ftTayChu').textContent)"), 5000, 'giao diện báo xong mọi cảnh');
      kiem(await js("/Mọi cảnh đã có footage/.test(document.querySelector('#ftTayChu').textContent)"), 'hết cảnh: báo "Mọi cảnh đã có footage"');
      kiem(/^0030\tPixabay\t\t/m.test(fs.readFileSync(path.join(thu3, 'nguon-footage.txt'), 'utf8')), 'nguon-footage.txt ghi cảnh tải tay');
      if (process.env.FT_ANH) { await js("document.querySelector('#ftTayKhoi').scrollIntoView()"); await chup('footage-tay.png'); }
      // Tải lại cảnh 30 bằng nút "Tải tay" của dòng: clip cũ vào _bo.
      kiem(await bam('#ftBang [data-ft="tay"][data-so="30"]'), 'bấm Tải tay ở dòng cảnh 30');
      await cho(() => /ancient%20harbor/.test(w.webContents.getURL()) && /cảnh 0030/.test(w.getTitle()), 10000, 'mở lại trang cảnh 30');
      await cho(() => w.webContents.executeJavaScript("document.querySelector('#q') && /harbor/.test(document.querySelector('#q').textContent)").catch(() => false), 10000, 'trang cảnh 30 nạp xong');
      await w.webContents.executeJavaScript("document.querySelector('#tai').click()");
      await cho(() => fs.existsSync(path.join(thu3, '_bo', '0030.mp4')) && fs.existsSync(path.join(thu3, '0030.mp4')) && !footage.tay.dangTai, 15000, 'tải lại cảnh 30');
      kiem(fs.existsSync(path.join(thu3, '_bo', '0030.mp4')) && fs.existsSync(path.join(thu3, '0030.mp4')), 'tải lại một cảnh: clip cũ vào _bo, file mới thay chỗ');
      kiem(await bam('#ftTayDong'), 'bấm Đóng tải tay');
      await cho(() => !cuaSoTay() && !footage.tay.bat, 5000, 'đóng cửa sổ tải tay');
      kiem(!cuaSoTay() && !footage.tay.bat, 'cửa sổ tải tay đóng, hết chế độ tải tay');
      await cho(() => js("document.querySelector('#ftTayDang').hidden && !document.querySelector('#ftChay').disabled"), 5000, 'giao diện về bình thường');
      kiem(await js("document.querySelector('#ftTayDang').hidden && !document.querySelector('#ftChay').disabled"), 'đóng tải tay: nút Tải footage bật lại');

      ghi('-- 7b. 1.9.1 Tải tay lại cảnh lỗi / Tải tay toàn bộ (Pexels): app mở lần lượt, NGƯỜI DÙNG bấm Download');
      const boCua = (so) => (fs.existsSync(path.join(thu3, '_bo')) ? fs.readdirSync(path.join(thu3, '_bo')).filter((f) => f.startsWith(so)).length : 0);
      Object.assign(canh(31), { trangThai: 'loi', loi: 'giả lỗi' });
      footage.luu(footage.ds);
      await cho(() => js("!document.querySelector('#ftTayLoi').disabled && /\\(1\\)/.test(document.querySelector('#ftTayLoi').textContent)"), 5000, 'nút Tải tay lại cảnh lỗi (1)');
      kiem(await js("/Tải tay lại cảnh lỗi \\(1\\)/.test(document.querySelector('#ftTayLoi').textContent) && /Tải tay toàn bộ \\(2\\)/.test(document.querySelector('#ftTayTatCa').textContent)"), 'hai nút Pexels ghi số cảnh');
      kiem(await js("document.querySelector('#ftTayTrang').value") === 'pixabay', 'ô trang vẫn là Pixabay trước khi bấm');
      kiem(await bam('#ftTayLoi'), 'bấm Tải tay lại cảnh lỗi');
      await cho(() => cuaSoTay() && /stone%20well%20village/.test(cuaSoTay().webContents.getURL()), 10000, 'cửa sổ mở cảnh lỗi 31');
      w = cuaSoTay();
      kiem(!!w && /trang=pexels/.test(w.webContents.getURL()) && /cảnh 0031/.test(w.getTitle()), `chế độ lỗi: mở trang Pexels của cảnh 31 (${w && w.webContents.getURL()})`);
      kiem(footage.store.data.footage.tayTrang === 'pixabay', 'trang đã chọn ở ô Tải tay không đổi');
      await cho(() => js("/lại cảnh lỗi/.test(document.querySelector('#ftTayChu').textContent) && document.querySelector('#ftTayLoi').classList.contains('dang')"), 5000, 'giao diện ghi chế độ lỗi');
      kiem(await js("/lại cảnh lỗi/.test(document.querySelector('#ftTayChu').textContent) && /còn 1 cảnh Lỗi/.test(document.querySelector('#ftTayChu').textContent)"), 'khung Tải tay ghi chế độ + còn 1 cảnh Lỗi');
      await cho(() => w.webContents.executeJavaScript("document.querySelector('#q') && /stone well/.test(document.querySelector('#q').textContent)").catch(() => false), 10000, 'trang cảnh 31 nạp xong');
      await w.webContents.executeJavaScript("document.querySelector('#tai').click()");
      await cho(() => canh(31).trangThai === 'xong' && !footage.tay.dangTai, 15000, 'cảnh 31 tải lại xong');
      kiem(canh(31).trangThai === 'xong' && canh(31).clip.nguon === 'pexels' && boCua('0031') === 1, 'cảnh lỗi 31 lưu lại, nguồn Pexels, clip cũ vào _bo');
      await cho(() => js("/Hết cảnh Lỗi/.test(document.querySelector('#ftTayChu').textContent)"), 5000, 'báo hết cảnh lỗi');
      kiem(await js("/Hết cảnh Lỗi/.test(document.querySelector('#ftTayChu').textContent)"), 'hết cảnh lỗi: báo "Hết cảnh Lỗi", không mở cảnh 30 (đã có)');
      kiem(await bam('#ftTayTatCa'), 'bấm Tải tay toàn bộ');
      await cho(() => js("!document.querySelector('#phu').hidden && /Tải tay toàn bộ 2 cảnh/.test(document.querySelector('#hopTieuDe').textContent)"), 5000, 'hộp xác nhận Tải tay toàn bộ');
      kiem(await bam('#hopOk'), 'xác nhận Tải tay toàn bộ');
      await cho(() => /ancient%20harbor/.test(w.webContents.getURL()) && /cảnh 0030/.test(w.getTitle()), 10000, 'toàn bộ: mở cảnh 30 (đã có clip)');
      kiem(/trang=pexels/.test(w.webContents.getURL()) && /cảnh 0030/.test(w.getTitle()), 'toàn bộ: bắt đầu từ cảnh 30 dù đã có clip, trang Pexels');
      for (const [so, q] of [[30, 'harbor'], [31, 'stone well']]) {
        await cho(() => w.webContents.executeJavaScript(`document.querySelector('#q') && /${q}/.test(document.querySelector('#q').textContent)`).catch(() => false), 10000, `trang cảnh ${so} nạp xong`);
        const bo = path.join(thu3, '_bo', `00${so}.mp4`);
        fs.rmSync(bo, { force: true });   // _bo giữ một bản mỗi tên → xoá trước để thấy clip cũ chuyển vào
        await w.webContents.executeJavaScript("document.querySelector('#tai').click()");
        await cho(() => footage.tay.daLam.has(so) && !footage.tay.dangTai, 15000, `toàn bộ: cảnh ${so} tải lại`);
        kiem(footage.tay.daLam.has(so) && fs.existsSync(bo) && fs.existsSync(path.join(thu3, `00${so}.mp4`)) && canh(so).clip.nguon === 'pexels', `toàn bộ: cảnh ${so} lưu clip mới (Pexels), clip cũ vào _bo`);
      }
      await cho(() => js("/Đã đi hết mọi cảnh/.test(document.querySelector('#ftTayChu').textContent)"), 5000, 'báo đi hết mọi cảnh');
      kiem(await js("/Đã đi hết mọi cảnh/.test(document.querySelector('#ftTayChu').textContent)") && footage.tay.so == null, 'toàn bộ: đi hết 2 cảnh thì dừng, không vòng lại');
      if (process.env.FT_ANH) { win.show(); win.focus(); win.webContents.invalidate(); await ngu(800); await js("document.querySelector('#ftTayKhoi').scrollIntoView()"); await ngu(400); await chup('footage-tay-toan-bo.png'); }
      kiem(await bam('#ftTayDong'), 'đóng tải tay');
      await cho(() => !cuaSoTay() && !footage.tay.bat, 5000, 'đóng cửa sổ tải tay');
      await cho(() => js("document.querySelector('#ftTayTrang').value === 'pixabay'"), 5000, 'ô trang về Pixabay');
      kiem(await js("document.querySelector('#ftTayTrang').value") === 'pixabay', 'đóng: ô trang về trang đã chọn (Pixabay)');
      LENH.datCaiDat({ duAn: da.id, driveBat: false });

      ghi('-- 8. 1.8.1 Không dùng lại clip của các dự án gần đây (ô số dự án trên giao diện)');
      await js("(() => { document.querySelector('#ftCachDuAn').value = '7'; return true; })()");
      kiem(await bam('#ftLuuKhoa'), 'đặt 7 dự án, bấm Lưu');
      await cho(() => footage.caiDat.cachDuAn === 7, 5000, 'lưu số dự án');
      const tep4 = path.join(tam, 'Moi_footage.csv');
      fs.writeFileSync(tep4, 'scene,tu_khoa,giay_can\n40,olive tree,6\n');
      footage.napTep(tep4);
      footage.datThuMuc(path.join(tam, 'Moi'));   // trong thư mục tạm của bài kiểm
      await cho(() => js("/Đang tránh \\d+ clip của \\d+ dự án gần nhất/.test(document.querySelector('#ftLichSuGhi').textContent)"), 5000, 'giao diện báo đang tránh clip');
      kiem(await js("/Đang tránh \\d+ clip của \\d+ dự án gần nhất/.test(document.querySelector('#ftLichSuGhi').textContent)"), `giao diện: ${await js("document.querySelector('#ftLichSuGhi').textContent")}`);
      await taiVaCho('lần 5');
      kiem(canh(40).trangThai === 'loi' && /đã dùng ở dự án/.test(canh(40).loi), `clip olive duy nhất đã dùng ở dự án trước → không dùng lại, Lỗi có lý do (${canh(40).loi})`);
      kiem(!fs.existsSync(path.join(footage.ds.thuMuc, '0040.mp4')), 'không tải clip trùng');
      await js("(() => { document.querySelector('#ftCachDuAn').value = '0'; return true; })()");
      await bam('#ftLuuKhoa');
      await cho(() => footage.caiDat.cachDuAn === 0, 5000, 'tắt');
      await taiVaCho('lần 6');
      kiem(canh(40).trangThai === 'xong' && canh(40).clip.id === 'pexels-401', `0 dự án = cho dùng lại (${canh(40).clip && canh(40).clip.id})`);

      ghi('-- 9. 1.10.0 Coverr + Wikimedia + NASA: tự chọn trang theo cảnh, cắt phim thật bằng ffmpeg đi kèm, tải lỗi tự sang trang khác');
      kiem(await js("document.querySelector('#ftWikimedia').checked && document.querySelector('#ftNasa').checked"), 'Wikimedia + NASA mặc định bật');
      await go('#ftCoverr', 'KHOA-COVERR-E2E');
      await bam('#ftLuuKhoa');
      await cho(() => footage.caiDat.coverrKey === 'KHOA-COVERR-E2E', 5000, 'lưu khoá Coverr');
      await cho(() => js("/…-E2E/.test(document.querySelector('#ftCoverr').placeholder) && document.querySelector('#ftCoverr').value === ''"), 5000, 'ô khoá Coverr xoá trắng');
      kiem(await js("/…-E2E/.test(document.querySelector('#ftCoverr').placeholder) && !document.body.innerHTML.includes('KHOA-COVERR-E2E')"), 'khoá Coverr đã lưu, giao diện không hiện nguyên khoá');
      const tep5 = path.join(tam, 'Nhieu_nguon_footage.csv');
      fs.writeFileSync(tep5, 'scene,tu_khoa,giay_can\n50,earth from space,4\n51,jerusalem old city,4\n52,oil lamp,6\n53,desert dunes,6\n');
      footage.napTep(tep5);
      const thu5 = path.join(tam, 'NhieuNguon');
      footage.datThuMuc(thu5);
      await cauHinh({ hongTai: ['px101-1080', 'px103-1080', 'nasa~large.mp4'], goi: [], tai: [], ua: [] });
      await taiVaCho('lần 7');
      ghi(`   ${footage.ds.canh.map((x) => `${x.canh}: ${x.clip ? `${x.clip.id} ${x.clip.w}×${x.clip.h} ${x.clip.giay}s` : x.loi}`).join(' · ')}`);
      const clipCua = (so) => canh(so).clip || {};
      kiem(clipCua(50).id === 'nasa-Earth Views' && clipCua(50).w === 1440 && clipCua(50).h === 810 && clipCua(50).giay >= 4 && clipCua(50).giay <= 7, 'cảnh vũ trụ: NASA, bản large lỗi → tự lấy bản medium, cắt về 16:9 đúng độ dài');
      kiem(clipCua(51).id === 'wikimedia-2', 'địa danh: Wikimedia, bỏ clip CC BY-SA, lấy clip CC0');
      kiem(clipCua(52).id === 'coverr-den1', 'chỉ Coverr có clip → Coverr');
      kiem(clipCua(53).id === 'pixabay-501', `Pexels tải lỗi 404 → tự sang Pixabay (${clipCua(53).id})`);
      const api9 = await ghiApi();
      kiem(api9.tai.filter((t) => /^px/.test(t)).length === 1, 'chỉ thử Pexels một lần rồi chuyển trang');
      kiem(api9.goi.filter((g) => g.nguon === 'wikimedia').every((g) => /AIAutomationStudio\/.*github\.com/.test(g.ua)) && api9.ua.some((x) => /AIAutomationStudio\//.test(x)), 'Wikimedia: User-Agent ghi tên app + trang liên hệ');
      kiem(!api9.goi.some((g) => g.nguon === 'nasa' && !/earth/.test(g.q)), 'NASA chỉ được hỏi cho cảnh vũ trụ');
      kiem(fs.readdirSync(thu5).sort().join() === '0050.mp4,0051.mp4,0052.mp4,0053.mp4,nguon-footage.txt', `đủ 4 file, không còn file dở (${fs.readdirSync(thu5).join()})`);
      kiem(fs.readFileSync(path.join(thu5, '0051.mp4')).subarray(4, 8).toString() === 'ftyp', '0051.mp4 là MP4 thật (đã đổi từ WebM)');
      await cho(() => js("!!document.querySelector('#ftTomTat [data-ft=ghiCong]')"), 5000, 'nút Chép ghi nguồn');
      kiem(await js("/Videos by Coverr/.test(document.querySelector('#ftTomTat [data-ft=ghiCong]').title)"), 'có clip Coverr → nút Chép ghi nguồn');
      kiem(/Videos by Coverr: https:\/\/coverr\.co/.test(fs.readFileSync(path.join(thu5, 'nguon-footage.txt'), 'utf8')), 'nguon-footage.txt có đoạn dán vào mô tả');
      ghi('-- 9b. 1.10.0 Tải tay Mixkit');
      await js("(() => { document.querySelector('#ftTayTrang').value = 'mixkit'; return true; })()");
      await cho(() => js("(() => { const b = document.querySelector('#ftBang [data-ft=tay][data-so=\"53\"]'); return !!b && !b.disabled; })()"), 5000, 'nút Tải tay cảnh 53 sẵn sàng');
      kiem(await bam('#ftBang [data-ft="tay"][data-so="53"]'), 'bấm Tải tay cảnh 53 (Mixkit)');
      await cho(() => cuaSoTay() && /trang=mixkit/.test(cuaSoTay().webContents.getURL()), 10000, 'mở Mixkit');
      w = cuaSoTay();
      kiem(!!w && /trang=mixkit/.test(w.webContents.getURL()) && /cảnh 0053/.test(w.getTitle()), 'cửa sổ Tải tay mở trang Mixkit của cảnh 53');
      await cho(() => w.webContents.executeJavaScript("!!document.querySelector('#tai')").catch(() => false), 10000, 'trang nạp xong');
      await w.webContents.executeJavaScript("document.querySelector('#tai').click()");
      await cho(() => clipCua(53).nguon === 'mixkit', 15000, 'lưu clip Mixkit');
      kiem(clipCua(53).nguon === 'mixkit' && fs.statSync(path.join(thu5, '0053.mp4')).size === videoMau, 'clip Mixkit lưu thành 0053.mp4');
      await bam('#ftTayDong');
      await cho(() => !cuaSoTay(), 5000, 'đóng');

      if (process.env.FT_ANH) {
        win.setSize(1440, 900);
        await js("document.querySelector('#ftKhoaThe').scrollIntoView()"); await chup('footage-nguon-1440.png');
        await js("document.querySelector('#ftTayKhoi').scrollIntoView()"); await chup('footage-nguon-ds-1440.png');
        win.setSize(1100, 700);
        await js("document.querySelector('#ftKhoaThe').scrollIntoView()"); await chup('footage-nguon-1100.png');
        await chup('footage-1100.png');
        await js("document.querySelector('#ftTomTat').scrollIntoView()");
        await chup('footage-1100-ds.png');
      }
    } catch (err) {
      ghi('LỖI KỊCH BẢN: ' + err.stack);
      loi.push('ngoại lệ');
    }
    ghi(loi.length ? `KẾT QUẢ: ${loi.length} lỗi` : 'KẾT QUẢ: tất cả đạt');
    app.exit(loi.length ? 1 : 0);
  });
};
