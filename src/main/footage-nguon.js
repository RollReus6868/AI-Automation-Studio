'use strict';
// ============================================================================
//  footage-nguon.js — 1.10.0: ba nguồn footage thêm vào trang Footage, đều qua API chính thức:
//    Coverr            api.coverr.co (khoá miễn phí của người dùng; gói Demo 50 lượt / giờ, phải ghi nguồn Coverr trong mô tả video)
//    Wikimedia Commons commons.wikimedia.org/w/api.php (không cần khoá; CHỈ lấy Public domain / CC0; file WebM / Ogg → phải đổi MP4)
//    NASA              images-api.nasa.gov (không cần khoá; chỉ dùng cho cảnh vũ trụ / Trái Đất nhìn từ không gian; phim dài → cắt một đoạn)
//  Phần nhận dạng chủ đề cảnh (chuDe) quyết định cảnh nào hỏi trang nào. Thuần (không mạng, không Electron) để kiểm bằng node.
//  Library of Congress KHÔNG dùng: từ 9/2026 loc.gov chặn API JSON bằng trang chống bot Cloudflare (403) — không lách.
// ============================================================================
const { DIA_DANH } = require('./motion-dia-danh');

const chuan = (s) => ` ${String(s || '').toLowerCase().replace(/&[a-z#0-9]+;/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim()} `;
const boThe = (s) => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

// ── Chủ đề của cảnh ─────────────────────────────────────────────────────────
// Chỉ nhận chữ chắc chắn là vũ trụ: "night sky stars" KHÔNG tính (Pexels / Pixabay hợp hơn; NASA trả bản tin có người dẫn).
const TU_VU_TRU = ['from space', 'outer space', 'deep space', 'space station', 'earth orbit', 'orbiting', 'planet', 'planets', 'planet earth', 'earth globe',
  'galaxy', 'galaxies', 'nebula', 'cosmos', 'universe', 'mars', 'jupiter', 'saturn', 'venus', 'moon surface', 'lunar surface', 'solar flare', 'solar flares', 'sun surface',
  'solar system', 'asteroid', 'asteroids', 'comet', 'supernova', 'black hole', 'astronaut', 'astronauts', 'spacewalk', 'spacecraft', 'rocket launch', 'hubble', 'nasa'];
/** Phim tư liệu / phim cũ thật → Wikimedia được ưu tiên khi khớp ngang nhau. */
const RE_TU_LIEU = / (archival|archive|newsreel|silent film|old film|vintage film|film reel footage|historical footage|historic footage|documentary footage|1[89]\d\d|1[89]\d0s) /;
const TEN_CHUNG = new Set(['cana', 'mari', 'nain', 'gath', 'dan', 'philadelphia', 'memphis', 'mount nebo', 'arabia', 'goshen', 'israel']);
const DIA_DANH_THAT = new Set([...DIA_DANH.map((d) => chuan(d[2]).trim()).filter((t) => t.length >= 4 && !TEN_CHUNG.has(t)),
  'israel', 'israeli', 'jordan', 'ethiopia', 'ethiopian', 'nile', 'giza', 'cairo', 'luxor', 'karnak', 'palestine', 'greece', 'turkey', 'italy', 'iraq', 'iran', 'lebanon', 'euphrates', 'tigris',
  'carthage', 'nubia', 'sudan', 'axum', 'aksum', 'lalibela', 'sahara', 'judean', 'negev', 'galilee', 'egyptian', 'capernaum', 'western wall', 'colosseum', 'acropolis']);
/** 'vuTru' | 'tuLieu' (phim tư liệu) | 'diaDanh' (tên nơi thật) | 'thuong' — xét từ khoá của cảnh. */
function chuDe(tuKhoa) {
  const cum = (Array.isArray(tuKhoa) ? tuKhoa : [tuKhoa]).map(chuan);
  if (cum.some((c) => TU_VU_TRU.some((t) => c.includes(` ${t} `)))) return 'vuTru';
  if (cum.some((c) => RE_TU_LIEU.test(c))) return 'tuLieu';
  if (cum.some((c) => [...DIA_DANH_THAT].some((t) => c.includes(` ${t} `)))) return 'diaDanh';
  return 'thuong';
}
/** Tên nơi thật có trong một cụm từ khoá: "jerusalem old city" → ['jerusalem']. */
const noiTrong = (cum) => { const c = chuan(cum); return [...DIA_DANH_THAT].filter((t) => c.includes(` ${t} `)); };
// Chữ tả cảnh quan chung đi kèm tên nơi: Wikimedia tìm theo nơi là đủ ("jerusalem old city" → clip Cổng Đa-mách vẫn hợp).
const TU_CANH_QUAN = new Set(['city', 'wall', 'walls', 'gate', 'temple', 'ruins', 'ruin', 'street', 'streets', 'town', 'village', 'river', 'desert', 'mountain', 'mountains', 'hill', 'hills', 'valley', 'sea', 'lake',
  'shore', 'coast', 'beach', 'landscape', 'view', 'skyline', 'market', 'church', 'churches', 'pyramid', 'pyramids', 'monument', 'boats', 'boat', 'water', 'land', 'field', 'fields', 'rocks', 'cliffs', 'sky', 'people']);
/** Cụm chỉ gồm tên nơi + chữ tả cảnh quan / chữ chung → [tên nơi], còn có vật / việc cụ thể khác → [] (phải khớp như thường). */
function noiChung(cum, laChung) {
  const noi = noiTrong(cum);
  if (!noi.length) return [];
  let con = chuan(cum);
  for (const n of noi) con = con.split(` ${n} `).join(' ');
  return con.trim().split(/\s+/).filter(Boolean).every((w) => TU_CANH_QUAN.has(w) || laChung(w)) ? noi : [];
}
/**
 * Cảnh phim tư liệu ở Wikimedia: "archival footage city street 1920s" → { cum: 'city street', tu: 1920, den: 1929 }; không ghi thập niên
 * thì nhận phim quay 1888–1969. Chữ "archival footage…" không có trong tên file nên bỏ khi tìm.
 */
function tuLieu(cum) {
  const c = chuan(cum), m = c.match(/ (1[89]\d)(\d)(s?) /);
  const con = c.replace(/ (archival|archive|newsreel|silent|old|vintage|historical|historic|documentary|film|films|reel|footage|black and white|1[89]\d\ds?)(?= )/g, ' ').replace(/\s+/g, ' ').trim();
  return { cum: con, tu: m ? (m[3] ? +`${m[1]}0` : +`${m[1]}${m[2]}` - 5) : 1888, den: m ? (m[3] ? +`${m[1]}9` : +`${m[1]}${m[2]}` + 5) : 1969 };
}
const TEN_CHU_DE = { vuTru: 'cảnh vũ trụ', tuLieu: 'phim tư liệu', diaDanh: 'địa danh thật', thuong: '' };

// ── Clip kho lưu trữ (Wikimedia, NASA) hay là tin tức, bài giảng, sự kiện — không phải cảnh nền ──
const TU_KHO = ['news', 'interview', 'briefing', 'conference', 'press', 'podcast', 'episode', 'lecture', 'tutorial', 'how to', 'speech', 'statement', 'remarks',
  'ceremony', 'inauguration', 'president', 'trump', 'biden', 'obama', 'minister', 'embassy', 'election', 'politics', 'political', 'protest', 'protests', 'demonstration', 'riot',
  'war', 'military', 'army', 'soldier', 'marines', 'navy', 'troops', 'police', 'attack', 'bombing', 'airstrike', 'terror', 'terrorism', 'settler', 'demolition', 'occupation', 'conflict',
  'funeral', 'massacre', 'refugee', 'anthem', 'logo', 'wikipedia', 'wikimedia', 'wikimania', 'screencast', 'size comparison', 'trailer', 'advertisement', 'commercial', 'song', 'concert',
  'visit', 'visits', 'secretary', 'ambassador', 'vice president', 'prime minister', 'white house', 'dignitaries', 'netanyahu', 'pence', 'rubio', 'official', 'parliament', 'congress', 'missile', 'holocaust', 'yad vashem',
  'voice of america', 'voa', 'speeches', 'interviews', 'meeting', 'general', 'commander', 'army s', 'memorial', 'campaign', 'propaganda',
  'surgery', 'medical', 'microscope', 'microscopy', 'porn', 'nude', 'nudity', 'erotic', 'sex'];
const TU_KHO_WIKI = ['cartoon', 'cartoons', 'animated', 'animation', 'animations', 'noveltoons', 'comedy', 'theatrical', 'short films', 'video game', 'gameplay', 'museum', 'exhibition', 'narrated', 'nasa', 'demonstration of',
  'experiment', 'laboratory', 'zoo', 'dog', 'football', 'soccer', 'basketball', 'sport', 'sports', 'race', 'racing', 'settlers', 'story', 'struggle', 'moment', 'fever', 'sepsis', 'disease', 'virus', 'covid 19', 'vaccine', 'health', 'cdc', 'centers for disease control',
  'usaid', 'unicef', 'clashes', 'diaspora', 'ahmed', 'announcement', 'awareness', 'safety', 'training', 'program', 'project', 'welcome', 'message', 'explains', 'explained', 'introduction', 'tour', 'course', 'lesson', 'campaigns',
  'stockyards', 'dam', 'satellite pictures'];
const TU_KHO_NASA = ['this week', 'what s up', 'science live', 'expert', 'we asked', 'ask', 'profile', 'profiles', 'tips', 'teaser', 'social', 'event', 'downlink', 'media', 'recap',
  'overview', 'mission overview', 'year in review', 'highlights', 'update', 'report', 'live demo', 'video file', 'crew', 'crewmates', 'goddard day', 'goddard goes', 'down to earth', 'anniversary', 'years', 'humanity', 'how', 'twitch', 'educational', 'students', 'student', 'team', 'engineer', 'scientist', 'scientists', 'training', 'testing', 'equipment', 'administrator', 'benefits'];

// ── Coverr ─────────────────────────────────────────────────────────────────
/** GET /videos?query=…&urls=true → clip. mp4_download = file MP4 có Content-Disposition (Coverr tự tính một lượt tải). */
function chuanCoverr(json) {
  return ((json && json.hits) || []).filter((v) => v && v.id && !v.is_vertical && v.is_ai_generated !== true && v.urls && (v.urls.mp4_download || v.urls.mp4)).map((v) => {
    const w = +v.max_width || 1920, h = +v.max_height || 1080;
    return {
      id: `coverr-${v.id}`, nguon: 'coverr', w, h, giay: +v.duration || 0, trang: `https://coverr.co/videos/${encodeURIComponent(v.id)}`,
      tacGia: 'Coverr', tacGiaUrl: 'https://coverr.co', anh: v.thumbnail || v.poster || '',
      chu: chuan(`${v.title || ''} ${(v.tags || []).join(' ')} ${v.description || ''}`).trim(),
      giayPhep: 'Giấy phép Coverr', tep: { url: v.urls.mp4_download || v.urls.mp4, w, h }
    };
  });
}

// ── Wikimedia Commons ──────────────────────────────────────────────────────
const RONG_PHIM_CU = 900;
const WIKI_TOI_DA_GIAY = 600;      // phim tư liệu
const WIKI_NGAN_GIAY = 180;        // cảnh khác: phim dài hơn thường là phóng sự có người dẫn
/** Chỉ nhận Public domain / CC0 không kèm hạn chế (quyền nhân thân, nhãn hiệu…). */
function giayPhepTuDo(em) {
  const v = (k) => boThe(((em || {})[k] || {}).value);
  if (v('Restrictions')) return '';
  const ngan = v('LicenseShortName'), ma = v('License').toLowerCase();
  if (/^cc0\b|^cc-zero/i.test(ngan) || ma === 'cc0') return 'CC0';
  if (/^public domain$|^pd\b|^pd-/i.test(ngan) || ma === 'pd') return 'Public domain';
  return '';
}
const DM_BAO_TRI = /^(video display resolution|videos? of \d{4}|videos? taken|.* videos in \d{4}$|ogv videos|\d{4}-\d\d-\d\d|cc-|cc0|pd\b|pd-|self-published|uploaded|files?\b|media\b|pages\b|taken with|videos? by|videos? uploaded|webm videos|ogg|all\b|license|licence|flickr|public domain|artworks|user\b|.*\b(uploads?|review needed|migration|missing|needing|wikidata|sdc|structured data|high-resolution|hd videos|youtube)\b)/i;
function chuanWikimedia(json, rong, chonTep) {
  const trang = ((json && json.query && json.query.pages) || []);
  const ds = (Array.isArray(trang) ? trang : Object.values(trang)).slice().sort((a, b) => (a.index || 0) - (b.index || 0));
  return ds.map((p) => {
    const v = (p.videoinfo || [])[0];
    if (!v) return null;
    const em = v.extmetadata || {}, giayPhep = giayPhepTuDo(em);
    const w = +v.width || 0, h = +v.height || 0, giay = +v.duration || 0;
    const ten = String(p.title || '').replace(/^File:/, '').replace(/\.\w{3,4}$/, '');
    const dmTho = p.categories ? p.categories.map((c) => String(c.title || '').replace(/^[^:]+:/, '')) : String((em.Categories || {}).value || '').split('|');
    // Năm quay (tên file / danh mục "Videos of 1897", "1903 films") — để nhận ra phim tư liệu.
    const nam = +((`${ten} ${dmTho.join(' ')}`.match(/(?:^|[^\d])(18[89]\d|19[0-6]\d)(?!\d)/) || [])[1] || 0);
    const hep = nam ? RONG_PHIM_CU : 1200;   // phim cũ quét cỡ nhỏ vẫn nhận
    // Bản dùng được: đủ rộng (phim 4:3 sẽ được cắt về 16:9), không quá dài (phải tải cả file mới cắt được).
    if (!giayPhep || w < hep || !h || w < h * 1.3 || giay < 2 || giay > WIKI_TOI_DA_GIAY) return null;
    const teps = (v.derivatives || []).filter((d) => /^video\/(webm|mp4)/i.test(d.type || '') && /\.(webm|mp4)(\?|$)/i.test(d.src || '') && +d.width >= hep)
      .map((d) => ({ url: d.src, w: +d.width, h: +d.height }));
    if (/webm|ogg|mp4/i.test(v.mime || '') && v.url && !teps.some((t) => t.w >= w)) teps.push({ url: v.url, w, h });
    const tep = chonTep(teps, rong);
    if (!tep) return null;
    // Danh mục hiển thị của trang file (clshow=!hidden); không có thì lấy danh sách gộp trong extmetadata. Bỏ danh mục bảo trì.
    const dm = dmTho.filter((c) => c && !DM_BAO_TRI.test(c.trim()));
    return {
      id: `wikimedia-${p.pageid}`, nguon: 'wikimedia', w, h, giay, trang: v.descriptionurl || `https://commons.wikimedia.org/?curid=${p.pageid}`,
      tacGia: boThe((em.Artist || {}).value).slice(0, 80), tacGiaUrl: '', anh: v.thumburl || '', tieuDe: ten,
      chu: chuan(`${ten} ${dm.join(' ')}`).trim(), giayPhep, nam, canCat: true, tep
    };
  }).filter(Boolean);
}

// ── NASA ───────────────────────────────────────────────────────────────────
const NASA_TOI_DA_GIAY = 900;
/** Tiêu đề kiểu cảnh nền (góc nhìn, bay qua, mô phỏng…) — phim NASA khác là bản tin / giải thích có người dẫn → không lấy (đo 28/12/2026). */
const RE_NASA_NEN = / (views?|flyover|flyby|fly over|time lapse|timelapse|animation|b roll|broll|zoom|seen from|captures|visualization|simulation|rotating|rotation|spin|spinning|loop|flares?|eruption|expanding|orbiting|sunrise|sunset) /;
/** /search không cho biết độ dài / cỡ → giay 0; lúc tải mới hỏi /metadata + /asset (tepNasa). */
function chuanNasa(json) {
  return ((json && json.collection && json.collection.items) || []).map((it) => {
    const d = (it.data || [])[0];
    if (!d || !d.nasa_id || d.media_type !== 'video') return null;
    // KSC-07-S-00003… = bản tin / phim nội bộ Kennedy có người dẫn, tiêu đề không nói gì về hình.
    if (/^KSC[-_]?\d\d-S-/i.test(d.nasa_id) || /^KSC-\d\d-S-/i.test(d.title || '')) return null;
    if (!RE_NASA_NEN.test(chuan(d.title))) return null;
    const anh = (it.links || []).find((l) => l.rel === 'preview') || (it.links || []).find((l) => l.render === 'image') || {};
    return {
      id: `nasa-${d.nasa_id}`, nguon: 'nasa', nasaId: d.nasa_id, w: 1920, h: 1080, giay: 0, trang: `https://images.nasa.gov/details/${encodeURIComponent(d.nasa_id)}`,
      tacGia: `NASA${d.center ? ` (${d.center})` : ''}`, tacGiaUrl: '', anh: String(anh.href || '').replace(/^http:/, 'https:'), tieuDe: d.title || '',
      // Khớp từ khoá theo TIÊU ĐỀ (thẻ của NASA quá rộng: phim dựng kính viễn vọng cũng có thẻ "galaxy"); thẻ chỉ để xét chữ cần tránh.
      chu: chuan(d.title).trim(), chuTranh: chuan((d.keywords || []).join(' ')).trim(), giayPhep: 'NASA (không bản quyền)', canCat: true, tep: { url: '', w: 1920, h: 1080 }
    };
  }).filter(Boolean);
}
/** "0:03:20" / "0:52:34" / "70.2 s" → giây (0 = không rõ). */
function docGiay(s) {
  const t = String(s == null ? '' : s).trim();
  const m = t.match(/^(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)$/);
  if (m) return (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3];
  return parseFloat(t) || 0;
}
const httpsNasa = (u) => String(u || '').replace(/^http:(\/\/[\w.-]*nasa\.gov)/i, 'https:$1');
/** Từ /asset + metadata.json → { urls (thử lần lượt), giay, w, h } hoặc ném lỗi có lý do. */
function tepNasa(asset, meta, { giay: can = 0, rong = 1920 } = {}) {
  const href = ((asset && asset.collection && asset.collection.items) || []).map((x) => httpsNasa(x.href));
  const m = meta || {};
  const giay = docGiay(m['QuickTime:Duration'] || m['QuickTime:TrackDuration'] || m['Composite:Duration']);
  const w = +m['QuickTime:ImageWidth'] || +m['QuickTime:SourceImageWidth'] || 0, h = +m['QuickTime:ImageHeight'] || +m['QuickTime:SourceImageHeight'] || 0;
  if (giay > NASA_TOI_DA_GIAY) throw new Error(`phim NASA dài ${Math.round(giay / 60)} phút — bỏ`);
  if (giay && can && giay < can * 0.8) throw new Error('phim NASA ngắn hơn cảnh');
  if (w && (w < 1200 || w < h * 1.3)) throw new Error(`phim NASA cỡ ${w}×${h} — bỏ`);
  const co = (k) => href.find((u) => new RegExp(`~${k}\\.mp4$`, 'i').test(u));
  const thu = rong <= 1280 ? ['medium', 'large'] : ['large', 'medium'];
  if (giay && giay <= 60) thu.push('orig');
  const urls = [...new Set(thu.map(co).filter(Boolean))];
  if (!urls.length) throw new Error('NASA không có bản MP4 của phim này');
  return { urls, giay, w, h };
}

/** Phần ghi nguồn để dán vào mô tả video ('' = không cần). clips = clip đang dùng của mọi cảnh. */
function chuGhiCong(clips) {
  const ds = (clips || []).filter(Boolean), dong = [];
  if (ds.some((c) => c.nguon === 'coverr')) dong.push('Videos by Coverr: https://coverr.co');
  if (ds.some((c) => c.nguon === 'nasa')) dong.push('Space footage courtesy of NASA: https://images.nasa.gov');
  const wiki = [...new Map(ds.filter((c) => c.nguon === 'wikimedia').map((c) => [c.id, c])).values()];
  if (wiki.length) dong.push('Wikimedia Commons (public domain / CC0):', ...wiki.map((c) => `- ${c.tieuDe || c.id}${c.giayPhep ? ` (${c.giayPhep})` : ''}: ${c.trang}`));
  return dong.join('\n');
}

module.exports = { chuDe, noiChung, tuLieu, RONG_PHIM_CU, TEN_CHU_DE, TU_KHO, TU_KHO_WIKI, TU_KHO_NASA, chuanCoverr, chuanWikimedia, giayPhepTuDo, chuanNasa, tepNasa, docGiay, chuGhiCong, NASA_TOI_DA_GIAY, WIKI_TOI_DA_GIAY, WIKI_NGAN_GIAY };
