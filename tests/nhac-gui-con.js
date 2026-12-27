'use strict';
// Tiến trình con của tests/run.js (1.9.2): phần GỬI của luồng Flow Music với đồng hồ giả (Date.now chạy theo giấc ngủ giả).
const { LuongNhac } = require('../src/main/luong-nhac');
/** Trang giả cho phần GỬI (1.9.2): kich(n lần gửi) → chuỗi trạng thái trangThai() trả lần lượt (giữ trạng thái cuối). */
function guiGia(kich, o = {}) {
  const tp = { gui: 0, moTrang: [], taiMp3: [], q: [], phien: o.phien || '', bamMoi: 0 };
  const goi = async (bt) => {
    if (/moPhienMoi\(\)/.test(bt)) { tp.bamMoi++; tp.phien = ''; return { ok: true }; }
    if (/trangThai\(\)/.test(bt)) { const x = tp.q.length > 1 ? tp.q.shift() : tp.q[0]; if (x && x.phien) tp.phien = x.phien; return { coO: true, daDangNhap: true, phien: tp.phien, ...(o.dau && !tp.gui ? o.dau : {}), ...(x || {}) }; }
    if (/\.gui\(/.test(bt)) { tp.gui++; const r = kich(tp.gui); if (r.tra) return r.tra; tp.q = r.tt; return { ok: true }; }
    if (/tinhTrang\(/.test(bt)) {
      if (o.chuyenMuon && !tp.gui && !tp.daChuyen) { tp.daChuyen = true; tp.phien = 'main-chat-1'; }
      return { phien: tp.phien, the: tp.gui && tp.phien ? [{ id: 'b1', ten: 'Bai', giay: 61 }] : [], dangTao: [], ban: false, dangNghi: false, chuTrang: '', thongBao: '' };
    }
    if (/cauHetLuot\(/.test(bt)) return '';
    if (/taiMp3\(/.test(bt)) { tp.taiMp3.push(1); tp.choTai({ ok: true, duongDan: '/tam/b1.mp3', mime: 'audio/mpeg' }); return { ok: true }; }
    return true;
  };
  return { tp, goi };
}
const chayGui = async (kich, o) => {
  const nk = [], { tp, goi } = guiGia(kich, o), l = luongNhacGia(tp, goi, nk), j = { so: 4, prompt: 'horn' };
  // Đồng hồ giả: mỗi lần ngủ là thời gian trôi đúng chừng đó (chờ 45 s / 180 s không mất giây nào thật).
  const that = Date.now; let troi = 0;
  l.ngu = async (ms) => { troi += ms; return true; };
  const moTrang0 = l.moTrang; l.moTrang = async (u) => { await moTrang0(u); if (o && o.phienKhiMo) tp.phien = o.phienKhiMo; };
  Date.now = () => that() + troi;
  try { return { r: await l._chay(j, ctxNhac(j), 0), tp, nk, j, giay: Math.round(troi / 1000) }; } finally { Date.now = that; }
};

function luongNhacGia(tp, goi, nhatKy) {
  const l = new LuongNhac({ id: 'N1', taiKhoan: { id: 'nhac-flow-1' }, wc: {}, nguon: '', url: 'https://www.flowmusic.app/', log: (m, c) => nhatKy.push(`[${m}] ${c}`),
    choTaiVe: () => { let res; const hua = new Promise((r) => { res = r; }); tp.choTai = res; return { hua, huy: () => {} }; } });
  l.goi = goi; l.moTrang = async (u) => { tp.moTrang.push(u); if (/\/session\?side=1$/.test(u)) tp.phien = ''; };
  return l;
}
const ctxNhac = (j) => ({ choToiDaGiay: 600, choGui: async () => {}, capNhat: (t) => Object.assign(j, t) });
const XONG = { phien: 'ph-moi-1' }, GUI = { dangGui: true }, TRA = { oChu: true, thongBao: 'Something went wrong' };
const lap = (x, n) => Array.from({ length: n }, () => x);
(async () => {
  const ca = {
    thuong: [() => ({ tt: [GUI, XONG] })],
    traChu: [(n) => ({ tt: n === 1 ? [GUI, TRA] : [GUI, XONG] })],
    traChuMai: [() => ({ tt: [GUI, TRA] })],
    cham: [() => ({ tt: [...lap(GUI, 130), XONG] })],
    chamMai: [() => ({ tt: [GUI] })],
    khoa: [() => ({ tra: { ok: false, loi: 'o-chat-bi-khoa', hetLuot: "You're out of credits." } })],
    khoaTruoc: [() => ({ tt: [XONG] }), { dau: { oKhoa: true, hetLuot: "You're out of credits." } }],
    nhay: [() => ({ tt: [GUI, XONG] }), { chuyenMuon: true }]
  };
  const ra = {};
  for (const [ten, [kich, o]] of Object.entries(ca)) {
    const { r, tp, nk, giay } = await chayGui(kich, o);
    ra[ten] = { ok: r.ok, loi: r.loi || '', hetLuot: !!r.hetLuot, gui: tp.gui, giay, moMoi: tp.moTrang.filter((u) => /side=1$/.test(u)).length, nk: nk.join('\n') };
  }
  process.stdout.write(JSON.stringify(ra));
})();
