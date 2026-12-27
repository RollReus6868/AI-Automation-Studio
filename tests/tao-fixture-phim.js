'use strict';
// Dựng tests/fixture-phim.webm (1440×1080, VP8): 1,5 s đen · 3 s cảnh A · 9 s cảnh B — giả phim cũ 4:3 của Wikimedia để kiểm bộ cắt.
// node tests/tao-fixture-phim.js  (chỉ chạy khi cần dựng lại; dùng ffmpeg đi kèm Remotion)
const fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib');
const { chayFf } = require('../src/main/footage-cat');
const ten = { win32: 'compositor-win32-x64-msvc', linux: 'compositor-linux-x64-gnu', darwin: process.arch === 'arm64' ? 'compositor-darwin-arm64' : 'compositor-darwin-x64' }[process.platform];
const ff = path.dirname(require.resolve(`@remotion/${ten}/package.json`));
const crc = (b) => { let c = 0xffffffff; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; } return (c ^ 0xffffffff) >>> 0; };
const khoi = (t, d) => { const l = Buffer.alloc(4), c = Buffer.alloc(4), x = Buffer.concat([Buffer.from(t), d]); l.writeUInt32BE(d.length); c.writeUInt32BE(crc(x)); return Buffer.concat([l, x, c]); };
const W = 1440, H = 1080;
const png = (mau) => {
  const i = Buffer.alloc(13); i.writeUInt32BE(W, 0); i.writeUInt32BE(H, 4); i[8] = 8; i[9] = 2;
  const r = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) r.set(mau(x, y), y * (1 + W * 3) + 1 + x * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), khoi('IHDR', i), khoi('IDAT', zlib.deflateSync(r)), khoi('IEND', Buffer.alloc(0))]);
};
(async () => {
  const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'phim-'));
  let n = 0;
  for (const [mau, giay] of [[() => [0, 0, 0], 1.5], [(x) => (x < W / 2 ? [220, 180, 60] : [60, 40, 20]), 3], [(x, y) => (y < H / 2 ? [30, 60, 120] : [210, 190, 140]), 9]]) {
    const p = png(mau);
    for (let i = 0; i < giay * 4; i++) fs.writeFileSync(path.join(tam, `${String(n++).padStart(4, '0')}.png`), p);
  }
  const ra = path.join(__dirname, 'fixture-phim.webm');
  await chayFf(ff, 'ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '4', '-i', path.join(tam, '%04d.png'), '-r', '8', '-c:v', 'libvpx', '-crf', '40', '-b:v', '60k', '-cpu-used', '4', ra]);
  fs.rmSync(tam, { recursive: true, force: true });
  console.log(ra, fs.statSync(ra).size);
})();
