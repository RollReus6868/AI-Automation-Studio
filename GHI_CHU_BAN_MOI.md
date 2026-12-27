# AI Automation Studio 1.10.0

- **Footage: thêm 3 trang tải tự động — Coverr, Wikimedia Commons, NASA** (bên cạnh Pexels, Pixabay), đều qua API chính thức.
  - **Coverr:** cần khoá miễn phí. Vào **coverr.co/developers** → đăng nhập → tạo ứng dụng → dán khoá vào *Footage → Khoá Coverr* → **Lưu**. Gói miễn phí 50 lượt tìm / giờ. App bỏ clip dọc và clip do AI tạo.
  - **Wikimedia Commons:** không cần khoá. Chỉ lấy phim **Public domain / CC0**, bỏ clip tin tức, chính trị. Hợp với địa danh thật và phim tư liệu cũ; kho nhỏ nên nhiều từ khoá không có clip.
  - **NASA:** không cần khoá. Chỉ tìm cho cảnh vũ trụ (từ khoá kiểu *earth from space, planet, solar flare*), chỉ lấy phim kiểu cảnh nền, bỏ bản tin và phim giải thích.
- **App tự chọn trang theo cảnh.** Mỗi cảnh, app tìm ở các trang hợp với cảnh đó rồi lấy clip khớp từ khoá nhất. Nhật ký ghi mỗi trang có bao nhiêu clip khớp và app chọn trang nào.
- **Tải lỗi thì tự sang trang khác.** Clip ở một trang tải không được → app lấy ngay clip của trang khác, tối đa 6 clip một cảnh. Trang nào hỏng 3 lần liền thì cảnh sau ưu tiên trang khác. Thử hết mới báo Lỗi, kèm lý do từng trang.
- **Phim Wikimedia / NASA được cắt sẵn.** Phim gốc dài hoặc là WebM, nên app tải về, tìm một đoạn liền (bỏ màn đen và chỗ chuyển cảnh), cắt đủ dài cho cảnh, về 16:9, đổi sang MP4 và **bỏ tiếng**. Mỗi cảnh loại này lâu hơn Pexels.
- **Ghi nguồn:** nút **Chép ghi nguồn** ở danh sách cảnh chép sẵn đoạn dán vào mô tả video. Có clip Coverr (khoá miễn phí) thì **bắt buộc** dán dòng *Videos by Coverr*. Đoạn này cũng nằm trong `nguon-footage.txt`.
- **Tải tay thêm Mixkit.** Mixkit cấm tải bằng máy nên bạn tự chọn và bấm Download như Pexels. Hai nút *Tải tay lại cảnh lỗi* / *Tải tay toàn bộ* chọn được Pexels hoặc Mixkit. Chỉ lấy clip ghi **Free License**; clip **Restricted License** không được dùng cho video kiếm tiền.
- File `_footage.xlsx`: cột `nguon` nhận thêm `coverr`, `wikimedia`, `nasa`. File cũ dùng bình thường.
- Muốn giống bản cũ: tắt *Dùng Wikimedia Commons* và *Dùng NASA*, để trống khoá Coverr.

## Bản 1.9.2

Sửa mục **Tạo nhạc (Flow Music)** theo nhật ký và trang thật ngày 27/12/2026.

- **Sửa lỗi "Không bấm được Download → MP3 (khong-thay-nut-more-options)".** Flow Music thỉnh thoảng làm 2 bài và hỏi *"Which do you prefer?"*; chưa chọn thì trang giấu nút tải. App giờ tải thẳng **bài dài hơn** từ cột Library của trang, không bấm chọn thay bạn. Library chưa có bài thì app bấm *No preference → Skip* (giữ cả hai bài) rồi tải.
- **Hết credit báo đúng.** Khi hết credit, Flow Music khoá ô chat; trước đây app báo nhầm "khong-dien-duoc-prompt" và thử lại vô ích. Giờ ghi rõ "hết lượt", cho tài khoản nghỉ và chuyển bài sang tài khoản còn credit ngay.
- **Sửa lỗi "Bấm Gửi nhưng Flow Music không mở phiên mới":**
  - Trang trả prompt về ô chat (máy chủ không nhận) → app gửi lại, tối đa 3 lần, và ghi câu báo của trang vào nhật ký.
  - Máy chủ nhận chậm (trang đứng ở "Thinking") → app chờ tới 3 phút thay vì bỏ sau 45 giây, để không tạo trùng tốn credit.
  - Tài khoản mới: trang tự nhảy sang khung chat chính ngay trước lúc gửi → app mở lại khung chat trống rồi mới gửi.
- Một bài đã xong mà bài thứ hai tạo mãi không xong → hết giờ chờ thì lấy bài đã xong, không tạo lại.
- **Bài đang báo Lỗi "khong-thay-nut-more-options":** bấm ▶ ở việc đó là app mở lại đúng tài khoản, đúng phiên cũ và tải bài đã tạo, không tốn thêm credit (trước đây ▶ tạo bài mới). Muốn bài khác thì bấm *Tạo lại*.
- Mọi thứ khác giữ nguyên như 1.9.1.

## Bản 1.9.1

- **Mới: hai nút Pexels trong khung Tải tay của trang Footage — "Tải tay lại cảnh lỗi" và "Tải tay toàn bộ".** Dành cho khi không có khoá API Pexels (Pexels đã ngừng cấp khoá mới).
  - **Tải tay lại cảnh lỗi:** app mở lần lượt trang tìm Pexels của **mọi cảnh đang Lỗi**, đúng từ khoá của cảnh.
  - **Tải tay toàn bộ:** app mở lần lượt **mọi cảnh** (trừ cảnh đã Bỏ), kể cả cảnh đã có clip. Clip cũ chỉ chuyển vào thư mục `_bo` khi bạn tải clip mới cho cảnh đó; cảnh muốn giữ clip cũ thì bấm **Bỏ qua cảnh**.
  - Mỗi cảnh bạn xem, chọn clip và **tự bấm Download** (một cú bấm). App đặt tên theo số cảnh (vd `0047.mp4`), lưu vào thư mục `Videos` rồi tự mở cảnh kế. Khung Tải tay ghi còn bao nhiêu cảnh.
- **Vì sao app không tự bấm Download thay bạn:** điều khoản Pexels (mục 8) cấm dùng chương trình / robot để tự thu thập nội dung và cấm sao chép hàng loạt. Bạn tự bấm thì đúng điều khoản; app chỉ lo mở đúng trang, đặt tên và cất file.
- Tải tay hỏng ở cảnh đã có file thì cảnh vẫn giữ **Đã có** (file cũ không bị đụng), không chuyển sang Lỗi.
- Pixabay vẫn tải bằng API như cũ. Nút **Mở trang tải tay** (Pexels / Pixabay / Storyblocks, cảnh Chờ + Lỗi) giữ nguyên.
- Mọi thứ khác giữ nguyên như 1.9.0.

## Bản 1.9.0

- **Mới: trang Âm thanh — app tự tìm và tải hiệu ứng âm thanh theo file `<tên>_am_thanh.xlsx`, bạn không phải tự đi tìm nữa.** Mỗi dòng tiếng chuyển cảnh, tiếng nhấn, tiếng dẫn, tiếng vật, tiếng nền (cột `loai` CHUYEN / NHAN / DAN / SFX / NEN) được tìm theo cột `tu_khoa` trên **Freesound** (chỉ lấy tiếng giấy phép **CC0**, đúng độ dài từng loại: chuyển cảnh ngắn, tiếng nền dài), rồi lưu vào thư mục `SFX` cạnh file. Tên file chính là cụm từ khoá đầu (vd `soft whoosh transition.mp3`), nên **CapCut Draft Studio 0.10.0** bật *Nhạc và hiệu ứng theo file âm thanh* là tự đặt đúng cảnh.
- Freesound không có tiếng hợp thì app nhờ **ElevenLabs** tạo tiếng từ từ khoá (nếu bạn dán khoá ElevenLabs; tính credit gói của bạn). Ở ô *Nguồn dùng* chọn được: tự động (Freesound trước), chỉ Freesound, hoặc chỉ ElevenLabs.
- Tiếng dùng ở nhiều cảnh (vd whoosh chuyển cảnh) tải **2 bản khác nhau** (`… 2.mp3`) để video không lặp y một tiếng. Tiếng đã dùng ở **7 dự án gần nhất** không bị lấy lại. Tiếng không hợp: **Đổi tiếng** (file cũ vào `_bo`) hoặc **Bỏ**. File `nguon-am-thanh.txt` ghi nguồn, tác giả, giấy phép từng file.
- **Dashboard có thêm mục Âm thanh (SFX):** để file `…_am_thanh.xlsx` trong thư mục dự án tổng, gạt **Chạy tất cả** là âm thanh tải cùng lúc với ảnh, video, nhạc, motion, footage. Nhạc nền đã có sẵn: mục Tạo nhạc lưu `BGM\001.mp3…`, CapCut Draft Studio 0.10.0 tự lấy thư mục `BGM` này.
- **Cách bắt đầu:** lấy khoá API miễn phí ở freesound.org/apiv2/apply (đăng nhập → tạo API credentials → cột *Client secret/Api key*) → mục **Âm thanh** → dán khoá → **Lưu** → **Mở file âm thanh…** → **Tải âm thanh**. Hoặc dùng Dashboard như trên.
- **Lưu ý:** tiếng CC0 dùng tự do, nhưng điều khoản API của Freesound ghi việc dùng API cho mục đích thương mại phải thoả thuận với Freesound (UPF). Kênh có kiếm tiền nên gửi thư hỏi họ, hoặc chọn *Chỉ ElevenLabs*.
- Mọi thứ khác giữ nguyên như 1.8.7.

## Bản 1.8.7

- **Sửa: Flow Music tạo xong bài mà app chờ rất lâu mới tải (có bài chờ tới hết 10 phút rồi báo "Quá 600 giây").** Mình đã soi trực tiếp cửa sổ Flow Music đang chạy trên máy bạn. Ở giao diện mới, bài vừa tạo nằm ngay trong chat nhưng **không còn dạng thẻ mà app tìm**. Thẻ đó giờ chỉ còn ở cột Library bên phải, nên app chỉ thấy bài khi Library hiện ra. Ngoài ra, khi ô nhập trống, Flow Music **không còn nút Gửi**, nên app tưởng Producer vẫn đang bận và cứ chờ.
- Giờ app đọc **đúng bài trong chat của phiên đó** (có tên và thời lượng). Bài xong, không còn hàng "đang tạo" và Producer không bận thì app **tải MP3 ngay**. Thời lượng lấy luôn trên hàng bài, không phải chờ đọc file nghe thử.
- **Sửa: số 001 lại bị lưu nhầm bài cũ "Stone Stairway".** Cột Library nạp xong sau lúc app ghi lại các bài có sẵn, nên bài cũ bị tưởng là bài mới. Giờ app không bao giờ lấy bài trong Library.
- Flow Music giờ tạo **một bài** mỗi lần gửi (trước là 2). App lưu bài đó; nếu có 2 bài thì vẫn lấy bài dài hơn như cũ.
- Khi tạo nhạc lỗi trên trang, app lưu trang lúc lỗi vào `Tài liệu\AI Automation Studio\chan-doan-nhac\` để gửi cho người phát triển.
- **Làm lại bài lưu nhầm:** cập nhật lên 1.8.7 → xoá `BGM\001.mp3` (đang là bài cũ "Stone Stairway") → chọn việc nhạc số 1 → **Tạo lại**. Các bài đang chờ sẽ tự chạy tiếp và tải ngay khi xong.
- Mọi thứ khác giữ nguyên như 1.8.6.

## Bản 1.8.6

- **Sửa tiếp lỗi tạo nhạc Flow Music: bản 1.8.5 báo "Flow Music không mở được phiên mới (trang tự vào phiên cũ …)" và không tạo bài nào.** Mình đã xem trực tiếp trang Flow Music đã đăng nhập trong app. Flow Music vừa đổi giao diện: mỗi tài khoản giờ chỉ có **một cuộc chat chính liên tục** ("this one, ongoing chat"). Các phiên cũ chuyển thành **Side chats**, còn cột Library bên phải hiện mọi bài cũ. Mọi địa chỉ mở phiên mới (trang chủ, `/session`, nút "New session" mà 1.8.5 dùng) đều quay về chat chính đó. Vì vậy 1.8.5 dừng lại, không gửi (đúng như thiết kế để không lấy nhầm bài cũ).
- Giờ mỗi bài nhạc mở một **side chat mới**, đúng như mục "New side chat" của Flow Music. Chat chính của bạn không bị gửi thêm gì. Vẫn giữ các lớp chặn của 1.8.5: chỉ nhận bài mới xuất hiện sau khi gửi, không lưu một bài cho hai số, không ra được side chat mới thì không gửi.
- **Chạy lại các bài nhạc đang dừng:** cập nhật lên 1.8.6 → trang Tài khoản → **Chạy lại TK đang nghỉ** (hai tài khoản Flow 6 / Flow 7 đang bị cho nghỉ 15 phút vì lỗi trên) → mở dự án "Video 1" → **Chạy dự án**. Thư mục `BGM` đang trống nên các bài sẽ được tạo đủ.
- Mọi thứ khác giữ nguyên như 1.8.5.

## Bản 1.8.5

- **Sửa: Tạo nhạc Flow Music chỉ ra một bài, các số sau đều là bài đó; vào tài khoản Flow Music cũng không thấy bài mới.** Flow Music đã đổi: khi tài khoản đã đăng nhập, trang chủ giờ tự mở lại phiên chat **gần nhất**. App mở trang chủ để có phiên mới như trước, nên cả 13 việc rơi vào cùng một phiên cũ có sẵn 20 bài. App tưởng bài cũ "Stone Stairway" là bài vừa tạo, tải nó về cho mọi số (001–013.mp3 cùng một bài), rồi rời trang sau vài giây trước khi Flow Music kịp tạo gì.
- Giờ mỗi việc mở **phiên mới** đúng như nút "New session" của Flow Music. Nếu trang vẫn tự vào phiên cũ thì app bấm "New session". Vẫn không ra được phiên mới thì app **không gửi** vào phiên cũ, báo lỗi rõ và thử lại sau.
- App chỉ nhận **bài mới xuất hiện sau khi gửi prompt**, không bao giờ lấy bài có sẵn trên trang. Một bài đã lưu cho số này thì không lưu cho số khác.
- **Lấy lại nhạc cho dự án vừa chạy:** cập nhật lên 1.8.5 → xoá các file `BGM\001.mp3` … `BGM\013.mp3` (đều là cùng một bài) → ở hàng đợi dự án lọc việc nhạc, chọn các việc đó → **Tạo lại**. Có thể dùng Dashboard → Chạy tất cả cũng được, vì app bỏ qua số đã có file nên phải xoá file trước.
- Mọi thứ khác giữ nguyên như 1.8.4.

## Bản 1.8.4

- **Sửa đúng gốc lỗi: Muse đã tạo xong video mà app không nhận, không tải về (thanh % lên chậm, như bị treo; bấm *Hiện tab* thì thấy video đã xong).** Nhờ các tệp chẩn đoán bạn gửi (`chan-doan-muse\video-khong-thay-….html`) mới thấy: Muse đã đổi cách hiện video — trong chat giờ chỉ có **ảnh thu nhỏ kèm nút "Open animated video …mp4" và thời lượng "0:10"**, video thật chỉ có sau khi bấm vào đó (giống cách ảnh đủ cỡ nằm trong trình xem). App cũ chờ một khung video không bao giờ xuất hiện → cứ báo "Muse đang tạo", hết giờ thì kiểm lại / gửi lại. Bản 1.8.3 đoán sai nguyên nhân (trang chạy ẩn) nên không hết lỗi — xin lỗi bạn.
- Giờ thấy ảnh thu nhỏ có nút mở video là app coi như **video đã xong**, tự **bấm mở trình xem video** và tải video gốc. Muse bỏ qua cú bấm tự động thì app bấm bằng **chuột thật** (vào cửa sổ ẩn, không đụng chuột của bạn); vẫn không tải được thì bấm **nút tải ↓** trong trình xem. Xong thì đóng trình xem. Nhật ký ghi `lấy video bằng chuột thật …` hoặc `lấy video bằng nút tải ↓ của Muse` kèm tên tệp Muse đặt.
- Vẫn không lấy được → app giữ chat (không gửi lại prompt, không tạo trùng) và lưu tệp chẩn đoán `Tài liệu\AI Automation Studio\chan-doan-muse\video-khong-mo-<số>-….html` (có cả phần trình xem video). Gặp dòng `Muse đã có video (…) nhưng chưa lấy được` trong nhật ký thì gửi tệp đó cho người phát triển.
- Bỏ việc hiện tạm trang trong suốt của 1.8.3 khi Muse mới trả lời chữ — không cần nữa; chỉ còn dùng khi trang có khung `<video>` mà chưa nạp nguồn. Phần sửa "Muse trả lời chữ 'đang tạo video' không bị tính là trả chữ" của 1.8.3 vẫn giữ.
- **Lấy lại video đang kẹt:** cập nhật lên 1.8.4, mở app → app tự kiểm các việc Muse dở và tải video đã xong. Việc nào vẫn đứng hoặc đã báo lỗi: chọn việc → cột Chi tiết → *Tab của việc này* → **Tải về** (không gửi lại prompt). Việc chỉ còn bản trùng thì chọn rồi xoá bớt.
- Mọi thứ khác giữ nguyên như 1.8.3.

## Bản 1.8.3

- **Sửa: video Muse đã tạo xong mà app không nhận ra, đứng mãi ở "Muse đang tạo video" (thanh % lên rất chậm, như bị treo).** Muse giờ chỉ nạp video khi trang của nó đang hiện trên màn hình, mà các luồng của app chạy ẩn — nên bấm *Hiện tab* thì thấy video đã xong, còn app thì không thấy. Giờ khi Muse đã có video (hoặc mới trả lời "đang tạo video") mà trang ẩn chưa nạp, app **hiện tạm trang đó vài giây ở chế độ trong suốt**: bạn không thấy, không bị chắn chuột hay bàn phím. Muse nạp video, app tải về như thường. Nhật ký ghi dòng `👁 … hiện tạm trang Muse` và `video đã nạp sau … giây chờ`.
- **Sửa: video bị tạo trùng / tài khoản bị tính lỗi oan.** Muse giờ thường trả lời chữ trước ("…and generating the video now", "Queued video scaling…") rồi mới gửi video vài phút sau. Trước đây chữ này bị coi là "Muse trả lời chữ, không có video", nên app gửi lại prompt ở tài khoản khác. Giờ app chờ tiếp, hết giờ thì giữ chat và kiểm lại; chỉ câu báo hỏng (vd "no video was generated…") mới chuyển tài khoản. Kiểm việc dở / *Tải về* từ chat cũ cũng hiện tạm trang như trên.
- Đã hiện trang 2 lần mà video vẫn không nạp → app lưu tệp chẩn đoán vào `Tài liệu\AI Automation Studio\chan-doan-muse\video-chua-nap-<số>-….html` (tối đa 6 tệp mỗi lần mở app). Gặp dòng này trong nhật ký thì gửi tệp đó cho người phát triển.
- **Lấy lại video đang kẹt:** cập nhật lên 1.8.3, mở app → app tự kiểm các việc Muse dở và tải những video đã xong. Việc nào vẫn đứng: chọn việc → cột Chi tiết → *Tab của việc này* → **Tải về**.
- Mọi thứ khác giữ nguyên như 1.8.2.

## Bản 1.8.2

- **Video motion mỗi video một giao diện.** 6 giao diện: Cổ điển (như cũ), Điện ảnh, Báo chí, Hiện đại, Hồ sơ, Sử thi — mỗi giao diện đổi phông chữ, màu chữ và cách làm nền ảnh của cảnh (độ tối, độ mờ, lớp màu nhấn, ánh sepia). Tên trùng với bộ giao diện đồ họa chữ của CapCut Draft Studio 0.8.0, nên một video dùng một kiểu cho cả hai.
- File motion chọn giao diện bằng sheet **GIAO DIEN** (`bo` = co-dien / dien-anh / bao-chi / hien-dai / ho-so / su-thi, `mau_nhan` = mã hex màu nhấn). Skill chia cảnh tự ghi sheet này theo kịch bản.
- Mục Motion → Cài đặt video có ô **Giao diện**: mặc định "Theo file motion"; chọn một giao diện thì giao diện đó thắng file (màu nhấn vẫn theo file nếu file có).
- File không có sheet GIAO DIEN vẽ y như bản cũ. Chữ mà phông của giao diện không có (vd chữ Hy Lạp) tự lấy phông Cổ điển.

## Bản 1.8.1

- **Footage không lặp lại giữa các video.** Clip đã dùng ở **7 dự án gần nhất** bị bỏ khi tìm (Tải footage, Đổi clip, Tìm lại); qua 7 dự án mới thì clip được dùng lại. Đổi số dự án ở mục Footage → thẻ Khoá API → ô **Không dùng lại clip của các dự án gần đây** (0 = cho dùng lại ngay) → **Lưu**. Dòng dưới ô ghi đang tránh bao nhiêu clip.
- Mỗi thư mục lưu (thư mục `Videos` của một video) tính là một dự án: hai file footage cùng lưu vào một thư mục (vd bản sửa của cùng video) không chặn nhau. App nhớ cả clip đã tải từ trước bản này (các danh sách app đã mở).
- Trang kết quả đầu toàn clip đã dùng thì app xem thêm trang 2. Vẫn không còn clip mới thì cảnh báo **Lỗi**, ghi rõ clip khớp đã dùng ở dự án nào — thêm cụm từ khoá khác cho cảnh đó, hoặc để cảnh dùng ảnh AI.
- **Tải tay** cũng tránh trùng: mở trang một clip đã dùng ở dự án gần đây (hoặc ở cảnh khác của video này) thì tiêu đề cửa sổ và khung Tải tay báo ⚠; bấm Download clip đó thì app huỷ file, nhắc chọn clip khác. App nhận ra clip qua địa chỉ trang clip / địa chỉ tải của Pexels và Pixabay; Storyblocks chỉ nhận ra khi bạn mở trang của clip.
- **Footage đa dạng hơn trong một video:** cảnh có cả khoá Pexels và Pixabay thì app tìm ở cả hai trang rồi mới chọn (nhiều lựa chọn hơn); clip cùng tác giả với clip đã dùng (thường cùng một buổi quay, nhìn giống nhau) hoặc có mô tả gần giống clip của cảnh lân cận bị xếp xuống sau.

## Bản 1.8.0

- **Mục mới: Dashboard** (đầu thanh bên trái) — quản lý và chạy cả quy trình của một video từ một chỗ.
  1. Để mọi file đầu vào của một video vào một thư mục (gọi là **dự án tổng**, vd `G:\My Drive\TBN_16`): `… - prompt anh.txt`, `… - prompt animation.txt`, `… - nhac flowmusic.txt`, `… - thumbnail.txt`, `…_motion.xlsx`, `…_footage.xlsx` — đúng các file skill chia cảnh xuất ra.
  2. Dashboard → **Chọn thư mục…**. Chọn thư mục cha chứa nhiều video (vd thư mục kênh có TBN_16, TBN_17…) thì app thêm cả vào danh sách, đổi qua lại bằng ô chọn.
  3. Bật / tắt từng mục rồi gạt **Chạy tất cả**.
- App tự gắn một **dự án của app cùng tên thư mục**: ảnh lưu thẳng vào `images` (001.png…), video từ ảnh vào `Videos` (cùng tên ảnh), nhạc vào `BGM`, thumbnail vào `thumbnail`. **Số nào đã có file thì bỏ qua** — chạy lại không làm lại cái đã có.
- **Sáu mục**, mỗi mục một công tắc: **Tạo ảnh** (chọn Muse / Google Flow, tỷ lệ), **Tạo video từ ảnh** (mỗi ảnh dùng đúng dòng của file animation; ảnh có sẵn mà thiếu video thì chỉ tạo video), **Tạo nhạc nền**, **Motion** (vẽ khi ảnh của cảnh về), **Footage**, **Thumbnail**. Tắt một mục giữa lúc chạy → việc của mục đó *Đã dừng*; bật lại → chạy tiếp.
- **Cảnh có trong file motion / footage không tạo video AI** (tiết kiệm lượt) — ảnh của cảnh vẫn tạo vì motion dùng làm nền. Tắt mục Motion / Footage thì các cảnh đó lại được tạo video AI.
- **Báo cáo**: mỗi thẻ mục ghi đã có / tổng, số còn thiếu, chờ / đang chạy / lỗi, lỗi gần nhất, thời gian chạy. Mọi mục xong thì lượt tự đóng và ghi vào **Báo cáo các lượt chạy** (thời gian, kết quả, từng mục được thêm bao nhiêu, bao nhiêu lỗi).
- **Hẹn giờ chuyển vào Dashboard** (cuối trang). Thêm loại hẹn mới **Chạy tất cả dự án tổng**: chọn giờ bắt đầu / giờ dừng / mỗi ngày hay một lần / dự án tổng — tới giờ app mở đúng dự án tổng đó và gạt Chạy tất cả, tới giờ dừng thì dừng. Hẹn giờ từng chức năng (Tạo ảnh / video / nhạc) như cũ nằm ngay bên dưới.
- Mọi thứ khác giữ nguyên như 1.7.0; các trang Tạo ảnh, Tạo video, Footage, Motion vẫn dùng riêng được như trước.

## Bản 1.7.0

- **Mục mới: Motion** (thanh bên trái, dưới *Footage*) — tạo **video motion graphic** cho những cảnh của kịch bản nên làm bằng đồ họa chuyển động, bằng **Remotion**. 5 mẫu:
  - **Bản đồ hành trình**: bản đồ cổ vùng đất Kinh Thánh (bờ biển, sông Giô-đanh, Nin, Ơ-phơ-rát, Ti-gơ-rơ, biển Ga-li-lê, Biển Chết), đường đi vẽ dần qua từng địa danh, mỗi nơi bật lên khi đường đi tới. App biết sẵn ~170 địa danh (Jerusalén / Giê-ru-sa-lem / Jerusalem đều được); nơi lạ ghi thêm toạ độ, vd `Mari @ 34.55, 40.89`.
  - **Dòng thời gian lớn**: trục vẽ dần, mốc bật lên lần lượt, mốc đang kể sáng hơn; nhiều mốc thì khung hình trôi theo.
  - **Câu Kinh Thánh toàn màn hình**: chữ hiện dần từng chữ, chữ nhấn màu vàng, dòng nguyên ngữ Hê-bơ-rơ / Hy Lạp phía trên, tham chiếu ở dưới.
  - **Cây phả hệ**: các thế hệ hiện lần lượt, đường nối vẽ từ cha xuống con, người đang kể tới tô màu.
  - **So sánh**: hai cột đối nhau, từng cặp dòng hiện xen kẽ, câu kết luận ở cuối.
- **Nền là ảnh AI của chính cảnh** (thư mục `images`), làm mờ và tối dần để chữ nổi lên. **Video dài bằng giọng đọc của cảnh** (thư mục `Audio`) cộng một đoạn đệm (mặc định 1 giây), lưu thành `Videos/0012.mp4` — CapCut Draft Studio thấy video có số cảnh thì dùng thay cho ảnh. Video không trong suốt (H.264) nên CapCut chạy nhẹ.
- Cách dùng:
  1. Nhờ skill chia cảnh xuất thêm file `<tên>_motion.xlsx` (skill tự chọn cảnh nào nên làm motion).
  2. Đặt file vào thư mục dự án (chỗ có `images` và `Audio`).
  3. Mục **Motion** → **Mở file motion…** → **Tạo video**.
- Video AI cũ cùng số cảnh (nếu có) chuyển vào thư mục `Videos/_bo`, không xoá. Mỗi dòng cảnh có **Xem**, **Tạo lại**, **Bỏ** / **Lấy lại**. Nút **Chép số** cho dãy số cảnh dùng motion — dán vào *Chọn số* ở trang Tạo video để khỏi tốn lượt tạo video AI cho các cảnh đó.
- Cài đặt: khung hình (720p / 1080p / 4K), số khung hình / giây (nên trùng project CapCut, mặc định 30), đệm sau giọng đọc, màu nhấn, thay video đã có.
- Dòng nào trong file ghi sai (địa danh lạ, thiếu mốc…), app báo rõ lý do ở đầu danh sách; các dòng khác vẫn chạy.
- Lần đầu bấm Tạo video, app tải trình vẽ của Remotion (~100 MB, một lần). Không tải được thì app dùng Chrome / Edge có sẵn trên máy.
- Mọi thứ khác giữ nguyên như 1.6.6.

## Bản 1.6.6

- **Footage: chế độ Tải tay.** Dùng khi không có khoá API (Pexels đã ngừng cấp khoá mới) hoặc muốn tự chọn clip, kể cả Storyblocks nếu bạn có gói. Mục Footage → mở file footage → khung **Tải tay** → chọn trang (Pexels / Pixabay / Storyblocks) → **Mở trang tải tay**.
- App mở một cửa sổ trang tìm video **đúng từ khoá của cảnh** đầu tiên còn thiếu footage. Lần đầu bạn tự đăng nhập trong cửa sổ đó; app nhớ đăng nhập riêng cho từng trang.
- Bạn xem, chọn clip và **tự bấm Download** (nên chọn bản MP4 1080p). App nhận file vừa tải, đặt tên theo số cảnh (vd `0047.mp4`), lưu vào thư mục lưu (mặc định thư mục `Videos` của dự án, Drive bật thì trong Drive) rồi **tự mở trang của cảnh kế**.
- Nút trong khung Tải tay: **Từ khoá khác** (cụm từ khoá kế của cảnh), **Chép từ khoá**, **Bỏ qua cảnh** (cảnh đó dùng ảnh AI), **Hiện cửa sổ**, **Đóng tải tay**. Mỗi dòng cảnh có nút **Tải tay** để tải lại riêng cảnh đó; clip cũ của cảnh chuyển vào `_bo`.
- File tải không phải video (vd ảnh) thì app huỷ, không lưu. Clip tải tay được ghi vào `nguon-footage.txt` (cảnh, trang, link trang clip).
- App **không tự bấm gì** trên trang Pexels / Pixabay / Storyblocks: mỗi clip do bạn chọn và bấm tải, nên đúng điều khoản của các trang. Trong lúc Tải tay, nút Tải footage (API) tạm khoá.
- Địa chỉ trang tìm của Storyblocks chưa đo trên trang thật: nếu trang không ra kết quả tìm, bấm **Chép từ khoá** rồi dán vào ô tìm của Storyblocks.

## Bản 1.6.5

- **Footage tải mặc định vào thư mục `Videos` của dự án.** Mở file footage khi đang mở dự án nào thì clip lưu vào thư mục Videos của dự án đó — cùng chỗ app đưa video của dự án lên Drive: Google Drive bật (chép vào thư mục Drive trên máy) → `<thư mục Drive>/<Tên dự án>/Videos` (vd `G:\My Drive\Epic_18\Videos`); Drive tắt → `<thư mục lưu video>/<Tên dự án>/Videos`. Chưa có thư mục thì app tự tạo.
- Nút mới **Videos của dự án** cạnh ô Thư mục lưu: đưa thư mục lưu về Videos của dự án đang mở. Tên dự án hiện cạnh tên danh sách.
- Mở lại một file footage đã dùng thì vẫn giữ thư mục đã chọn trước đó.
- Footage vẫn chỉ tải qua API Pixabay (và Pexels nếu có khoá). App không tự bấm tải trên trang Pexels / Storyblocks: điều khoản của họ cấm dùng chương trình / robot để tải.

## Bản 1.6.4

- **Sửa lỗi Footage: cảnh "Đã có" mà file đã bị xoá khỏi thư mục lưu thì không tải lại.** Nay bấm **Tải footage** là app thấy file mất và tải lại **đúng clip đã chọn** (không tìm lại; clip tải từ bản cũ chưa ghi địa chỉ thì tìm lại theo luật mới). Đổi thư mục lưu thì file ở thư mục cũ được chép sang, không tải lại.
- Lọc đồ vật hiện đại bắt thêm: đường nhựa (asphalt), Bitcoin / tiền mã hoá, tài chính, hiệu sách, cửa hàng.
- Cột tranh có `people` thì bỏ thêm clip có người chơi nhạc, nhạc cụ, người nhảy, người chạy, người hành hương…
- Cách lấy lại file đã mất: mục Footage → **Tải footage**.

## Bản 1.6.3

- **Footage chọn clip chặt hơn nữa.** Cụm từ khoá có 1–2 danh từ chính thì clip phải khớp **hết** (trước chỉ cần một nửa: "stone steps" ra clip biển hoàng hôn vì chỉ có thẻ "Stone"; "scales of justice" ra clip lật hồ sơ vì có thẻ "Justice"). Cụm dài hơn vẫn cần khớp ít nhất một nửa.
- Cột **tranh** có `people` / `person` / `man` / `woman` thì bỏ luôn clip có tay, nam, nữ, trẻ em… (Pixabay hay ghi thẻ "Hand", "Male").
- Lọc đồ vật hiện đại bắt thêm: thư viện trường học, lớp học, hồ sơ / tủ hồ sơ, xích đu, ghế băng, nghĩa trang bia chữ, đèn phố nhoè (bokeh), băng từ, đĩa than, máy ảnh Polaroid, bến du thuyền, mandala / yoga.
- **Sửa file footage rồi mở lại**: cảnh bị bỏ khỏi file hoặc đổi từ khoá thì clip app đã tải cho cảnh đó tự chuyển vào `_bo` (trước đó clip cũ vẫn nằm trong thư mục Videos và bị coi là file bạn tự đặt). File bạn tự đặt vào thư mục không bị đụng.
- Cách dùng sau khi sửa từ khoá: mục Footage → **Mở file footage…** (chọn lại đúng file) → **Tải footage**.

## Bản 1.6.2

- **Footage chọn clip đúng cảnh hơn.** Bản trước nhận cả clip chỉ trùng chữ phụ của từ khoá (vd tìm "candle flame close up" ra clip thịt xông khói vì có thẻ "Close Up"; "cinema projector" ra ghế sofa vì có thẻ "Old", "Books"). Nay app chấm khớp theo thẻ của clip: phải khớp **danh từ chính** của từ khoá (ít nhất một nửa), không tính chữ chung như *old, ancient, light, sunset, aerial, close up*. Không có clip khớp → cảnh báo **Lỗi** và cảnh đó dùng ảnh AI, không tải clip lạc đề.
- **Bỏ clip có đồ vật hiện đại** (công tắc mới ở thẻ Khoá API, mặc định bật): bỏ clip có thành phố, nhà cao tầng, xe, đường, máy tính, bàn phím, điện thoại, tua-bin gió, tàu du lịch, sofa, đồ ăn hiện đại… — hợp video lịch sử / Kinh Thánh. Chữ có trong chính từ khoá của cảnh thì không bị bỏ (vd cảnh "roman road" vẫn nhận clip có đường).
- Từ khoá gửi lên Pixabay / Pexels bỏ chữ "close up", "shot", "4k"… (những chữ này làm trang trả clip lạc đề). Cụm từ khoá đứng trước được ưu tiên.
- Nút mới **Tìm lại tất cả**: clip app đã tải chuyển vào thư mục `_bo` (không xoá), rồi tìm và tải lại mọi cảnh theo cách chấm mới. File bạn tự đặt vào thư mục và cảnh đã Bỏ giữ nguyên.
- Dùng cho danh sách đang mở: cập nhật xong → mục Footage → **Tìm lại tất cả**. Cảnh báo Lỗi nghĩa là không có clip đủ khớp — sửa từ khoá trong file hoặc để cảnh dùng ảnh AI.

## Bản 1.6.1

- **Sửa lỗi mục Footage**: bản 1.6.0 gọi sai địa chỉ API (nhật ký ghi "Failed to parse URL from undefined/api/videos/…"), nên mọi cảnh báo "không có clip hợp". Nay gọi đúng `pixabay.com` / `api.pexels.com`.
- Chỉ có khoá **Pixabay** (Pexels đang tạm ngừng cấp khoá mới) vẫn chạy bình thường: app chỉ tìm trên Pixabay.
- Chữ lỗi trong nhật ký và trên dòng cảnh **không còn hiện khoá API** (thay bằng •••).
- Cảnh đang báo Lỗi: cập nhật xong, mở mục Footage, bấm **Tải footage** lần nữa — app chỉ làm lại các cảnh lỗi.

## Bản 1.6.0

- **Mục mới: Footage** (thanh bên trái, dưới *Tạo nhạc*) — tải stock video cho các cảnh của kịch bản, tự động, miễn phí, qua **API chính thức của Pexels và Pixabay**.
  1. Lấy khoá API miễn phí: đăng nhập **pexels.com/api** (Your API Key) và **pixabay.com/api/docs** (khoá nằm ở mục Parameters). Mục *Footage* → dán khoá → **Lưu**. App chỉ hiện 4 ký tự cuối của khoá.
  2. Nhờ skill chia cảnh **tìm footage** để có thêm file `<tên>_footage.xlsx` (cảnh nào dùng footage, từ khoá tiếng Anh, số giây cần, chữ cần tránh). Không yêu cầu thì skill vẫn chia cảnh như cũ.
  3. **Mở file footage…** → **Chọn…** thư mục `Videos` của project CapCut Draft Studio → **Tải footage**. Mỗi cảnh thành `0047.mp4`…, CapCut Draft Studio dùng video đó thay ảnh của cảnh.
- App chọn clip **ngang**, đủ dài cho cảnh (không dài quá nhiều), không chứa chữ cần tránh (vd `people`), **không trùng clip giữa các cảnh**, tải bản gần cỡ chọn (mặc định 1080p). Pexels trước, không có clip hợp hoặc hết lượt (200 lượt tìm / giờ) thì sang Pixabay.
- Trên từng dòng: **Đổi clip** (clip kế tiếp), mở trang gốc của clip, **Bỏ** (file chuyển vào thư mục `_bo`, cảnh dùng lại ảnh AI) / **Lấy lại**. Nút **Chép số** cho dãy số cảnh dùng footage (vd `3, 5, 9-11`) — dán vào *Chọn số* ở trang Tạo video để dừng / xoá video AI của các cảnh đó, đỡ tốn lượt.
- Thư mục lưu có thêm `nguon-footage.txt` (cảnh, nguồn, tác giả, link) để ghi công trong mô tả video.
- **Storyblocks:** app **không** tự tải (điều khoản Storyblocks cấm tải bằng script / bot). Tải tay trên web, hoặc dùng **Storyblocks MCP** trong Claude / ChatGPT, rồi đặt tên `0047.mp4` vào cùng thư mục — bật *Bỏ qua cảnh đã có file* (mặc định bật) thì app không tải đè cảnh đó.
- Mọi thứ khác giữ nguyên như 1.5.5.

## Bản 1.5.5

- **Ảnh Muse tải về đủ cỡ (2048×1152) — đã đo trực tiếp trên Muse thật.** Nguyên nhân thật: khi mở ảnh, trình xem của Muse có **hai ảnh** — ảnh nền mờ (chính là bản xem trước 498×280, nhưng phủ kín màn hình) và ảnh thật 2048×1152 ở giữa. Bản 1.5.3/1.5.4 chọn ảnh "hiện to nhất trên màn hình" nên lấy nhầm ảnh nền. Giờ app chọn ảnh **nhiều điểm ảnh nhất** và chờ tới khi ảnh thật (≥ 1000 px) nạp xong mới tải.
- Ảnh Muse thật là file 2048×1152; nhật ký ghi `✅ Việc #N xong ảnh: … (2048×1152)`.
- Ảnh đã bị nhỏ ở bản trước: chọn các việc đó → *Tạo lại*, hoặc bấm vào việc → *Tab của việc này* → **Tải về** (chat còn trên Muse) để lấy lại bản đủ cỡ.
- Mọi thứ khác giữ nguyên như 1.5.4.

## Bản 1.5.4

- **Ảnh Muse tải về đủ cỡ — sửa tiếp 1.5.3.** Bản 1.5.3 vẫn ra ảnh 498×280 vì Muse **không nhận cú bấm tự động** vào ảnh (giống nút xoá chat trước đây), nên trình xem ảnh không mở. Giờ app **bấm chuột thật** vào ảnh như bạn bấm tay → lấy ảnh cỡ đầy đủ trong trình xem; trình xem vẫn chỉ có ảnh nhỏ thì app bấm **nút tải ↓** ở góc trên bên phải để lấy file gốc; xong thì đóng trình xem (✕ hoặc Esc).
- Nhật ký ghi rõ: `#N ảnh đủ cỡ 1920×1080 (trong chat chỉ 498×280) — lấy ở trình xem ảnh` (hoặc `— lấy bằng nút tải ↓`).
- Nếu vẫn không lấy được, app giữ ảnh cũ, ghi `chưa lấy được ảnh đủ cỡ … đã lưu tệp chẩn đoán …` — tệp nằm ở `Tài liệu\AI Automation Studio\chan-doan-muse`, gửi tệp đó cho người phát triển.
- **Ảnh đã bị nhỏ ở 1.5.3:** chọn các việc đó → *Tạo lại*, hoặc bấm vào việc → *Tab của việc này* → **Tải về** (chat còn trên Muse) để lấy lại bản đủ cỡ, ghi đè file nhỏ.
- Mọi thứ khác giữ nguyên như 1.5.3.

## Bản 1.5.3

- **Ảnh Muse tải về đủ cỡ (full HD), không còn bị nhỏ.** Ảnh hiện trong khung chat của Muse chỉ là bản xem trước thu nhỏ (ví dụ 498×280); trước đây app lấy đúng ảnh đó. Giờ app luôn mở ảnh ra như khi bạn bấm vào ảnh trên Muse, chờ ảnh cỡ đầy đủ nạp xong rồi mới tải (lấy ảnh lớn hơn trong hai ảnh; ảnh có nhiều cỡ thì lấy cỡ lớn nhất). Một tin Muse có nhiều ảnh thì mở đúng ảnh của từng khung.
- Nhật ký ghi cỡ ảnh đã tải, ví dụ `✅ Việc #2 xong ảnh: …\002.png (1920×1080)`. Nếu ảnh vẫn nhỏ hơn 1000 px (Muse chỉ cho bản xem trước), nhật ký cảnh báo `⚠️ … ảnh chỉ 498×280` để bạn biết mà tải lại.
- **Tải lại ảnh đã bị nhỏ:** bấm vào việc → *Tab của việc này* → **Tải về** ở chat của việc (nếu chat còn trên Muse) — app lấy lại ảnh đủ cỡ, ghi đè file cũ, không gửi lại prompt. Chat đã bị xoá thì chỉ còn cách *Tạo lại* việc đó.
- **Nhạc không còn lưu 2 nơi khi bật Google Drive.** Trước đây nhạc luôn tải vào *Thư mục lưu nhạc* (Cài đặt nâng cao) **và** lên Drive `<dự án>/BGM` — thư mục lưu nhạc lại nằm trong Google Drive thì thành 2 bản. Giờ trang Tạo nhạc có công tắc **Tải nhạc về** như ảnh / video:
  - Bật Google Drive → app tự tắt *Tải nhạc về* (cùng lúc với *Tải ảnh về*, *Tải video về*): nhạc chỉ lên Drive `<dự án>/BGM`, giữ một bản trong app để nghe.
  - Bản cũ đã bật Drive sẵn: lên 1.5.3 là tự theo Drive, không cần chỉnh gì.
  - Khi đang tắt, ô *Thư mục lưu nhạc* mờ đi và có dòng *"☁ Đang theo Google Drive: nhạc xong đưa lên `<dự án>/BGM`…"*. Vẫn muốn có thêm một bản ở máy thì bật lại *Tải nhạc về*.
  - Ảnh / video cũng vậy: tắt *Tải … về* thì ô thư mục lưu mờ đi kèm dòng ghi rõ file đi đâu.
- Mọi thứ khác giữ nguyên như 1.5.2.

## Bản 1.5.2

- **Nhạc lên Google Drive:** bật *tự đưa lên Google Drive* (Cài đặt → Google Drive) thì nhạc Flow Music cũng lên Drive, vào thư mục **`<Tên dự án>/BGM`** — cùng thư mục dự án với `images` và `Videos`. Nhạc vẫn tải về máy như cũ. Nút *Lên Drive* (từng việc / hàng loạt) cũng dùng được ở trang Tạo nhạc.
- **Xem lại tab của video đang chạy / đã lỗi:** bấm vào việc → cột *Chi tiết kết quả* có mục mới **Tab của việc này**:
  - **Hiện tab đang chạy** — mở cửa sổ đang làm việc đó để xem trực tiếp (bấm X chỉ ẩn đi, việc vẫn chạy).
  - Mỗi **chat Muse** việc đã chạy — kể cả chat cũ ở tài khoản trước khi bị chuyển vì quá giờ — có **Mở tab** (xem Muse đã tạo được chưa) và **Tải về** (lấy video trong chat đó về, không gửi lại prompt; việc thành Xong, đặt tên và đưa lên Drive như thường). Chat còn đang tạo thì app báo "Muse vẫn đang tạo", bấm lại sau.
- Flow Music chạy 2 bài cùng lúc: trước đây trang của bài sau mở nhanh hơn thì có lúc gửi trước bài trước; giờ luôn **gửi đúng thứ tự prompt** (tên file vốn đã đúng số).
- Mọi thứ khác giữ nguyên như 1.5.1.

## Bản 1.5.1

- **Muse tạo video lâu hơn thời gian chờ không còn bị bỏ ngang.** Trước đây chờ đủ 300 giây mà video chưa xong là app bỏ chat, gửi lại prompt ở tài khoản khác (tốn thêm lượt) và tính tài khoản bị lỗi — lỗi 2 lần là tài khoản phải nghỉ 15 phút, dù Muse vẫn tạo xong video ngay sau đó. Giờ nếu hết giờ chờ mà Muse **vẫn đang tạo**: app giữ nguyên chat đó, cứ 2 phút mở lại kiểm một lần (tối đa 6 lần), xong thì tải về. Không gửi lại, không tính lỗi, tài khoản không bị nghỉ. Nhật ký ghi `⏳ #N Muse vẫn đang tạo sau 300 giây … giữ chat, kiểm lại sau 2 phút`.
- **Không mất dấu chat:** khi chạy nhiều luồng, Muse có lúc chậm đổi địa chỉ chat nên nhật ký ghi `#85 đã gửi → ` (trống). App giờ nhớ địa chỉ chat ngay khi Muse đổi xong, nên vẫn mở lại và kiểm lại được.
- **Ghi đúng lý do khi Muse báo hết lượt video:** tài khoản Muse báo đạt giới hạn tạo video 24 giờ giờ hiện *"Hết lượt tạo video (Muse báo đạt giới hạn) — tài khoản không hỏng, app chỉ dùng nó tạo ảnh tới …"*, thay vì *"Muse chặn tạo video ở khu vực…"* như trước (dễ tưởng tài khoản bị lỗi).
- Mọi thứ khác giữ nguyên như 1.5.0.

## Bản 1.5.0

- **Tạo nhạc chuyển từ Suno sang Google Flow Music (flowmusic.app).** Mọi thứ của Suno đã bỏ khỏi app (tài khoản Suno, thẻ cài đặt Suno, nút Thêm Suno).
  - **Không cần thêm tài khoản mới:** mỗi tài khoản **Google Flow** có sẵn một tài khoản **Flow Music** dùng chung đăng nhập Google (thẻ *Flow Music* ở mục Tài khoản). Lần đầu, nếu thẻ Flow Music báo *Chưa đăng nhập*: bấm **Đăng nhập** trên thẻ đó, ở trang flowmusic.app bấm đăng nhập và chọn tài khoản Google (đã đăng nhập sẵn trong app, không nhập lại mật khẩu), rồi bấm **Xong**. Đăng xuất một bên là đăng xuất cả hai.
  - **Nhập prompt như cũ:** trang *Tạo nhạc* — mỗi dòng (hoặc mỗi đoạn) một prompt, hoặc *Nhập file .txt* / *Nhập nhiều file .txt* (mỗi file một dự án). Prompt gửi **nguyên văn** vào ô chat của Producer — muốn nhạc không lời thì ghi `instrumental` trong prompt.
  - **Theo thứ tự, tên theo số:** app gửi theo đúng thứ tự prompt, mỗi prompt một phiên chat mới. Flow Music ra 2 bài, app tải **MP3 của bài dài hơn** và đặt tên theo số prompt (`001.mp3`, `002.mp3`…). Mỗi tài khoản tạo **2 bài cùng lúc** (gói Free cho 2; đổi ở Cài đặt → *Flow Music — khi chạy*); bài xong lệch nhau thì tên file vẫn đúng số prompt.
  - Producer chỉ hỏi lại mà chưa tạo bài → app nhắn thêm một lần "tạo bài luôn". Tải hỏng → app mở lại đúng phiên và tải lại bài đó (tối đa 3 lần), **không gửi lại prompt** (không tốn thêm credit).
  - Hết credit → bài tạo lại ở tài khoản dự phòng; tài khoản hết credit nghỉ 6 giờ (bấm *Kiểm tra* ở thẻ Flow Music để dùng lại sớm). Tài khoản Google Flow cùng tên vẫn tạo ảnh / video bình thường.
  - Cửa sổ Flow Music chạy ngầm **tắt tiếng** (trang tự phát bài vừa tạo xong).
  - Việc nhạc còn chờ của bản cũ tự chuyển sang Flow Music; số thử lại / nghỉ đã chỉnh cho Suno được giữ cho Flow Music. Việc nhạc đã xong giữ nguyên file.
- Mọi thứ khác giữ nguyên như 1.4.14.

## Bản 1.4.14

- **Xoá dự án là dọn luôn dữ liệu thừa của dự án.** Xoá dự án (⋯ cạnh tên dự án → *Xoá dự án*) thì app xoá luôn trong thư mục dữ liệu (`AppData\Roaming\AIAutomationStudio`): kết quả giữ tạm của dự án (khi tắt *Tải về*), file Flow tải dở của các tab chạy dự án đó, file tạm Suno / Drive của các việc trong dự án. Hộp xác nhận ghi trước sẽ dọn bao nhiêu; file trong thư mục kết quả của bạn và file dự án khác còn dùng thì giữ nguyên. Nhật ký ghi dòng 🗑.
- **Hẹn giờ cho nhiều dự án, nhiều hẹn mỗi chức năng.** Trang *Hẹn giờ*: mỗi thẻ Tạo ảnh / Tạo video / Tạo nhạc có nút **Thêm hẹn giờ** — thêm bao nhiêu hẹn cũng được, mỗi hẹn giờ bắt đầu / dừng riêng và **tick nhiều dự án** (hoặc *Mọi dự án*). Ví dụ: Tạo ảnh 22:00 cho dự án A, Tạo ảnh 02:00 cho dự án B + C. Mỗi hẹn có nút *Dừng lượt đang chạy* / *Xoá hẹn* riêng. Hẹn đã đặt ở bản cũ được giữ nguyên.
- **Chọn việc theo số.** Nút **Chọn số** cạnh ô tìm ở danh sách việc → gõ vd `1, 3, 4, 8, 6, 10-50` → tick đúng các việc mang số đó (trong danh sách đang hiện); số không có trong danh sách được báo lại. Tick *Giữ các việc đang chọn* để chọn thêm.
- **App nhẹ hơn khi hàng đợi dài.** Đo với 8.300 việc, một việc đang chạy: giao diện từ **~50%** một nhân CPU xuống **~12%**.
  - Thanh tiến độ của việc đang chạy bỏ hiệu ứng trượt (vẽ lại liên tục — đây là phần tốn nhất).
  - App chỉ gửi cho giao diện những việc vừa đổi thay vì cả hàng đợi mỗi giây; dòng không đổi không dựng lại.
  - Bỏ vài đoạn code cũ không còn dùng.
- Mọi thứ khác giữ nguyên như 1.4.13.

## Bản 1.4.13

- **Bớt RAM khi chạy Muse.** Vì sao tốn: mỗi *luồng* Muse là một trang muse.ai chạy ngầm (một trình duyệt riêng, thường 0,3–1,5 GB). App giữ trang đó suốt lượt chạy, mỗi việc chỉ chuyển trang trong cùng trình duyệt nên RAM phình dần theo số việc và không được trả lại tới khi hết lượt. Tổng RAM ≈ số tài khoản Muse đang chạy × số luồng mỗi tài khoản (mặc định 3).
  - **Làm mới luồng** (Cài đặt → Muse): luồng chạy xong **10 việc**, hoặc trang Muse của luồng dùng quá **900 MB**, thì app đóng hẳn trang đó và mở trang mới cho việc sau — RAM trả lại hết. Không làm chậm: việc nào cũng nạp lại trang Muse từ đầu như trước. Nhật ký ghi dòng ♻ kèm số RAM trang đang dùng.
  - **RAM tối đa cho app** (Cài đặt → Cả app, mặc định 0 = tự động **75% RAM máy**): RAM cả app chạm mức này thì app tạm chưa giao việc Muse mới, đóng luồng Muse đang rảnh, luồng nào chạy xong thì làm mới — máy không bị đơ vì hết RAM. Còn dưới 90% mức đó thì chạy đủ luồng lại. Nhật ký ghi ⏸ / ▶.
  - Trang Muse xoá bộ đệm hình ảnh của trang trước mỗi lần nạp trang mới.
  - Máy ít RAM (8 GB): nên để *Số luồng mỗi tài khoản Muse* 2 và 1–2 tài khoản vai Chạy.
- Mọi thứ khác giữ nguyên như 1.4.12.

## Bản 1.4.12

- **Tắt app giữa chừng không còn tạo trùng (Muse).** Mở lại app, mọi video / ảnh đã gửi Muse mà chưa lấy được kết quả sẽ được kiểm trước khi chạy tiếp:
  - App mở lại **chat cũ** ở đúng tài khoản cũ (chạy ngầm, không gửi gì). Muse làm xong rồi → **tải về luôn**, việc thành Hoàn tất, không tạo lại.
  - Muse còn đang tạo → giữ chat, khoảng 2 phút sau kiểm lại; trong lúc đó việc không bị gửi sang tài khoản khác.
  - Chat không có gì → việc chạy như thường.
  - Tài khoản cũ đang nghỉ / hết lượt / không dùng nữa → app cũng kiểm chat cũ trước, chỉ khi chat chưa có kết quả mới gửi lại ở tài khoản khác (bản cũ gửi lại ngay → dễ ra hai video).
  - Vừa gửi prompt là app ghi đường dẫn chat ra đĩa ngay, tắt đột ngột (mất điện, tắt ngang) cũng không mất.
- **Nút "Kiểm tra việc dở".** Có việc Muse đã gửi mà chưa lấy kết quả thì trên danh sách việc hiện dòng báo kèm nút **Kiểm tra việc dở**; từng việc: ⋯ → **Kiểm tra chat cũ (tải về nếu đã xong)**. Kết quả ghi ở nhật ký (dòng 🔎).
- **Hết lượt tạo video 24 giờ → sang tài khoản kế tiếp ngay.** Muse báo hết lượt (vd *"đã hết lượt tạo video trong 24 giờ qua"*) thì:
  - việc chuyển **ngay** sang tài khoản Muse kế tiếp, không chờ 2 phút như trước, không tính là lỗi;
  - tài khoản đó thôi nhận video 24 giờ (vẫn tạo ảnh); hết lượt ảnh thì thôi nhận ảnh 6 giờ. Bấm **Kiểm tra** ở thẻ tài khoản để thử lại sớm.
  - Trước đây câu này có thể bị hiểu là "Muse từ chối ảnh" và đẩy việc sang Flow — đã sửa.
- **Dọn dữ liệu thừa** (Cài đặt → *Cả app* → **Dọn dữ liệu thừa…**): xem app đang chiếm bao nhiêu ở `AppData\Roaming\AIAutomationStudio` và dọn:
  - bộ nhớ đệm trang web của các tài khoản (**không đăng xuất** tài khoản nào);
  - dữ liệu của tài khoản đã xoá; file tạm Suno / Flow / Drive (giữ kết quả của các việc trong app); nhật ký cũ; file chẩn đoán lỗi; bộ cài bản cập nhật cũ; báo lỗi cũ.
  - Mỗi mục ghi dung lượng, tick chọn rồi bấm **Dọn**. Nút **Mở thư mục dữ liệu** mở đúng thư mục đó.
- Mọi thứ khác giữ nguyên như 1.4.11.

Lưu ý: chữ báo hết lượt thật của Muse app chưa đo được — app nhận các câu kiểu "hết lượt / đạt giới hạn … 24 giờ / hôm nay" (tiếng Việt và tiếng Anh). Nếu vẫn thấy việc chờ ~2 phút rồi mới đổi tài khoản, gửi giúp ảnh chụp câu Muse báo để bổ sung.

## Bản 1.4.11

- **Lọc danh sách việc theo tài khoản.** Trên danh sách Tạo ảnh / Tạo video (và Tạo nhạc) có thêm ô **Mọi tài khoản**, cạnh ô *Muse + Flow*.
  - Chọn vd **Muse 3** → chỉ hiện các ảnh / video do Muse 3 tạo. Mỗi tài khoản ghi kèm số việc (vd *Muse 3 · 50*); chỉ liệt kê tài khoản có việc trong danh sách đang xem.
  - **Chưa chạy** = việc chưa chạy ở tài khoản nào.
  - Các tab *Tất cả / Hoàn tất / Lỗi…* đếm theo tài khoản đã chọn. **Chọn hết** chỉ chọn việc của tài khoản đó, để tải về, tạo lại, đổi tài khoản… cho riêng các việc ấy.
  - Đang lọc thì ô có viền tím cho khỏi quên. App nhớ lựa chọn khi mở lại. Chọn lại *Mọi tài khoản* để xem hết.
- Thanh lọc gọn hơn ở cửa sổ nhỏ: các ô lọc và nút nằm cùng một hàng, danh sách việc hiện được nhiều dòng hơn.
- Mọi thứ khác giữ nguyên như 1.4.10.

## Bản 1.4.10

- **Tạo video từ thư mục ảnh: số video và prompt theo SỐ trong tên ảnh.** Bản trước đánh số theo vị trí ảnh trong thư mục, nên thư mục thiếu số (001–006 rồi 016, 017…) bị lệch: ảnh 016 thành video số 7 và lấy prompt dòng 7.
  - Giờ ảnh **016.jpg** → video **#016**, dùng **dòng 16** của file prompt animation (.txt), lưu thành **016.mp4** (mẫu tên `{stt}` / `{tenAnh}`). Ảnh nào thiếu số thì bỏ trống số đó, không dồn số.
  - Áp cho cả lần bấm **Tạo / Tạo & chạy**, **Quét thư mục**, và ảnh mới vào khi bật **Theo dõi thư mục**.
  - Sau khi chọn thư mục, dòng dưới nút ghi *"số video + prompt theo tên ảnh (#1–6, 16–18…)"*. Ảnh có số mà file .txt không có dòng đó thì app hỏi trước, rồi dùng prompt dùng chung (trống thì prompt mặc định).
  - Ô *Chạy prompt số* vẫn dùng được: chỉ chạy các số bạn ghi mà có ảnh.
  - Thư mục có ảnh không mang số trong tên (vd *bia.jpg*), hoặc hai ảnh trùng số → ghép theo vị trí như trước.
- Mọi thứ khác giữ nguyên như 1.4.9.

## Bản 1.4.9

- **Sửa lỗi việc treo ở 99% mà không đổi tài khoản.**
  - 99% là tiến độ app ƯỚC theo thời gian. Việc đứng ở đó mãi vì luồng chờ một thứ không bao giờ trả lời: trang Muse chạy ngầm bị đứng / sập, tải file kết quả đứng giữa chừng, hoặc trên Flow việc kẹt ở *"Flow đang tạo 99%"*.
  - **Muse:** mọi bước giờ đều có hạn (mở trang, gửi prompt, hỏi kết quả, tải file ảnh / video). Quá *Chờ tối đa 1 ảnh / 1 video* (Cài đặt → Muse) mà chưa có kết quả, kể cả khi kẹt lúc tải file → việc tự chuyển sang tài khoản kế tiếp. Thêm một lớp canh cuối: một lần chạy quá thời gian chờ tối đa + 10 phút thì app đóng hẳn trang Muse đó, mở trang mới và chạy việc ở tài khoản khác.
  - **Flow:** ô mới **Treo quá … phút thì đổi tài khoản** (Cài đặt → Google Flow → *Tài khoản lỗi*, mặc định 5 phút, 2–60). Một việc đứng ở cùng bước / cùng % quá số phút đó thì bị bỏ và chạy lại ở tài khoản Flow khác; mẻ không còn việc nào thì app nạp lại trang Flow.
  - Treo được tính là một lần lỗi của tài khoản (như "quá … giây chưa thấy kết quả"), nên tài khoản treo liên tiếp sẽ được cho nghỉ như cũ.
- **Nút Đổi tài khoản** (biểu tượng hai người) ở dòng việc đang chạy, hoặc đang chờ lấy tiếp chat dở. Bấm → việc bỏ tài khoản đang chạy (vd Muse 1) và chạy ngay ở tài khoản kế tiếp cùng nền tảng của dự án (Muse 2, rồi Muse 3…, hết thì quay vòng; tài khoản đang nghỉ / chưa đăng nhập được bỏ qua). Prompt được gửi lại ở tài khoản mới.
  - Cũng có ở menu ⋯ của dòng, ô chi tiết bên phải, và thanh chọn nhiều dòng (*Đổi tài khoản*).
  - Đổi tay không tính là lỗi của tài khoản cũ.
  - Dự án chỉ có một tài khoản của nền tảng đó → app báo không có tài khoản khác để đổi.
- **Tạo video từ thư mục ảnh: theo dõi thư mục.** Trang Tạo video → *Tạo video từ thư mục ảnh* có công tắc mới **Theo dõi thư mục — ảnh mới thêm vào tự tạo video** (mặc định tắt; tắt thì quét một lần như cũ).
  - Bật, chọn thư mục rồi bấm **Tạo & chạy**: ảnh đang có thành video như trước. Sau đó app quét lại thư mục khoảng 5 giây một lần; ảnh mới bạn thêm vào (đã ghi xong) tự thành việc video và chạy luôn.
  - Prompt: có file .txt prompt riêng thì ảnh thứ N (xếp theo tên) dùng dòng N; không có dòng thì dùng prompt dùng chung, trống nữa thì dùng prompt mặc định.
  - Dự án đã chạy hết hàng chờ mà có ảnh mới → app tự chạy lại dự án. Bấm **Dừng** dự án thì ảnh mới vẫn được thêm vào hàng chờ nhưng không tự chạy; bấm **Chạy** lại thì chạy tiếp.
  - Dòng trạng thái ghi thư mục đang theo dõi, số video đã thêm, lần quét gần nhất, kèm nút **Dừng theo dõi**. Đóng app mở lại vẫn theo dõi tiếp. Xoá dự án thì thôi theo dõi.
  - Đang theo dõi (tự chạy) thì *Tắt máy khi xong* không tắt máy, nhật ký ghi lý do.
  - Nên đặt tên ảnh tăng dần (001, 002…). Ảnh mới mà tên xếp chen trước ảnh cũ sẽ lệch số thứ tự ↔ dòng prompt riêng.
- Mọi thứ khác giữ nguyên như 1.4.8.

Lưu ý: đã kiểm bằng bài kiểm tự động trên trang Muse / Flow giả (gồm việc treo giả, ảnh thêm dần vào thư mục), chưa chạy trên Muse / Flow thật. Gặp việc treo, bạn gửi giúp nhật ký .txt để xem app đã tự đổi tài khoản sau bao lâu.

## Bản 1.4.8

- **Công tắc mới "Tạo ảnh xong hết rồi mới tạo video"** ở Cài đặt → **Cả app**. Mặc định **bật**, kể cả khi lên từ bản cũ.
  - Bật: còn ảnh đang tạo, hoặc ảnh đang chờ mà có tài khoản chạy được ngay (Muse hay Flow, dự án nào cũng tính), thì video chờ. Hết ảnh, app tự bắt đầu tạo video. Nhật ký ghi một dòng ⏳ lúc video bắt đầu chờ và một dòng ▶ lúc bắt đầu tạo video.
  - Ít trang Muse / Flow chạy cùng lúc hơn nên máy bớt ngốn CPU.
  - Ảnh còn chờ mà mọi tài khoản tạo ảnh đều đang nghỉ thì video vẫn chạy, không đứng chờ hàng giờ.
  - Nhạc Suno không bị ảnh hưởng. Video bạn bấm nút ▶ *Chạy ngay việc này* ở dòng việc vẫn chạy luôn.
  - Muốn ảnh và video chạy song song như trước: Cài đặt → **Cả app** → tắt công tắc này → **Lưu cài đặt**.
- **"Máy mượt" làm nhẹ trang Muse thêm.** Khi bật (Cài đặt → Cả app, mặc định bật), trên các trang Muse chạy ngầm:
  - Hoạt hình trên trang chạy chậm lại, khoảng 5 khung hình mỗi giây.
  - Video / nhạc trên trang bị dừng ngay khi bắt đầu tự phát. Kết quả vẫn tải về bình thường.
  - Trang Flow và Suno giữ như cũ.
- Mọi thứ khác giữ nguyên như 1.4.7.

Lưu ý: đã kiểm bằng bài kiểm tự động trên trang Muse / Flow giả, chưa chạy trên Muse / Flow thật, nên chưa đo được máy bớt CPU bao nhiêu khi chạy thật.

## Bản 1.4.7

- **Công tắc "Cả máy nghỉ Flow"** ở Cài đặt → Flow → *Tài khoản lỗi*, kèm ô **số phút nghỉ** (10–1440, mặc định 120 = 2 giờ).
  - Bật (mặc định, như 1.4.5–1.4.6): 2 tài khoản Flow khác nhau bị báo "hoạt động bất thường" trong 30 phút thì mọi tài khoản Flow nghỉ theo số phút đó.
  - Tắt: chỉ tài khoản bị báo nghỉ; việc của nó chuyển ngay sang tài khoản khác để chạy tiếp.
- **Thẻ đỏ ghi rõ hơn.** Tài khoản nghỉ vì cả máy nghỉ giờ ghi *"Cả máy nghỉ Flow (tài khoản này không bị báo)"*. Trước đây thẻ đọc như chính tài khoản đó bị Google báo.
- **Cảnh báo tài khoản nghi bị Google đánh dấu.**
  - App nhớ các lần Flow báo "hoạt động bất thường" của từng tài khoản (nhớ qua các lần mở app, giữ 7 ngày).
  - Trong 3 ngày mà bị báo từ 3 lần, hoặc 2 lần bị báo khi mới làm xong 5 việc trở xuống → thẻ tài khoản và hộp chọn tài khoản của dự án hiện dòng vàng *"Tài khoản nghi đã bị Google đánh dấu hoạt động bất thường … — không nên dùng"*, nhật ký ghi một dòng ⚠.
  - App chỉ cảnh báo, không tự bỏ tài khoản. Nên để tài khoản đó ở vai **Không dùng** vài ngày. Nút **Bỏ cảnh báo** trên thẻ tài khoản xoá cảnh báo.
  - Lý do (nhật ký 18–26/10): Flow 1 bị báo 2/77 mẻ, Flow 3 2/68, còn Flow 2 24/36, Flow 4 16/22, Flow 5 8/14, Flow 6 7/9. Mấy tài khoản sau cứ chạy là bị báo, có lần chỉ sau 1 ảnh.
- App không có proxy / VPN / giả vân tay trình duyệt, không lách kiểm tra của Google hay Meta; cảnh báo chỉ giúp bạn chọn tài khoản nên dùng.
- Mọi thứ khác giữ nguyên như 1.4.6.

Lưu ý: đã kiểm bằng bài kiểm tự động, chưa chạy trên Flow thật. Không cài đặt nào bảo đảm Google không báo bất thường: đó là Google tự đánh giá.

## Bản 1.4.6

- **Prompt video riêng cho từng ảnh bằng file .txt.** Có ở hai chỗ:
  - Trang Tạo ảnh → *Ảnh xong → tự tạo video*: bấm **Nhập file .txt — prompt riêng từng ảnh**. Ảnh của prompt số 1 dùng dòng 1 của file, prompt số 2 dùng dòng 2… (theo đúng số thứ tự prompt ảnh, kể cả khi chỉ chạy một số prompt như `98, 303`).
  - Trang Tạo video → *Tạo video từ thư mục ảnh*: cùng nút đó. Ảnh trong thư mục xếp theo tên: ảnh 1 dùng dòng 1, ảnh 2 dùng dòng 2…
  - Ảnh nào không có dòng riêng (file ít dòng hơn số ảnh) thì dùng ô *Prompt dùng chung*; ô đó trống thì dùng prompt video mặc định. Số dòng lệch số ảnh thì app hỏi trước khi tạo. Bấm **Bỏ** để quay về dùng chung một prompt.
  - File tách prompt giống ô Prompt (mỗi dòng một prompt, hoặc cách bằng dòng trống tuỳ *Tách prompt theo*). Dòng trống bị bỏ qua, nên đừng để trống dòng nào ở giữa.
- **Trang Cài đặt chia theo nơi chạy:** thẻ **Chung (Muse + Flow)**, **Muse — khi chạy**, **Google Flow — khi chạy**, **Suno — khi chạy**, **Google Drive**, **Cả app**. Tiêu đề mỗi thẻ có nhãn nơi chạy; nhãn cạnh từng mục vẫn cho biết áp cho ảnh / video / nhạc.
- **Cài đặt chạy của Muse và Flow giờ tách riêng:**
  - *Lỗi ở mọi tài khoản thì thử thêm (vòng)* và *Hết lượt → tự chạy lại việc lỗi* có số riêng cho Muse, cho Flow và cho Suno.
  - *Nghỉ giữa 2 lần gửi* giờ chỉ của Muse; Suno có ô nghỉ riêng. Flow vẫn dùng *Chờ giữa 2 prompt* trong thẻ Flow.
  - Lên bản mới, các số Flow / Suno lấy đúng số bạn đang đặt (không đổi cách chạy cho tới khi bạn sửa).
  - *Chạy xong thì tự xoá dự án Flow* chuyển vào thẻ Flow; *Chạy xong thì tự xoá chat Muse*, *Lưu ảnh PNG*, *Mẫu câu lệnh gửi Muse* nằm ở thẻ Muse.
- Sửa: ô *Nghỉ giữa 2 lần gửi* đặt 0 trước đây bị lưu thành 3 giây; giờ lưu đúng 0.
- Mọi thứ khác giữ nguyên như 1.4.5.

Lưu ý: đã kiểm bằng bài kiểm tự động và trên trang Muse / Flow giả, chưa chạy trên Muse / Flow thật.

## Bản 1.4.5

- **Lưu cài đặt lần đầu không còn bị đẩy về số cũ.** Thật ra lần đầu đã lưu được, nhưng trang Cài đặt vẽ lại bằng số cũ nên trông như chưa lưu. Giờ bấm Lưu là thấy ngay số vừa lưu.
- **Nút lưu luôn ở đáy trang Cài đặt**, không phải cuộn lên đầu trang nữa. Có hai nút:
  - **Lưu cài đặt**: lưu cho dự án đang mở, như trước.
  - **Lưu làm cài đặt mặc định**: áp cho mọi dự án đang có và cho dự án tạo sau này. Mỗi dự án vẫn giữ thư mục lưu và mẫu tên file riêng. App hỏi lại trước khi áp.
- **Flow bị báo "hoạt động bất thường" thì nghỉ lâu hơn.**
  - Trước đây tài khoản chỉ nghỉ 15 phút, quay lại là bị báo tiếp, nên cả 6 tài khoản lần lượt dính.
  - Giờ tài khoản bị báo câu này (hoặc "quá nhiều yêu cầu") nghỉ 3 giờ; bị lại thì 6 giờ, tối đa 12 giờ. Lỗi thường vẫn nghỉ theo số phút trong Cài đặt.
  - Nếu 2 tài khoản Flow khác nhau bị báo trong 30 phút, **cả máy nghỉ Flow 2 giờ**. Các tài khoản Flow chạy chung một máy, một mạng, nên chạy tiếp các tài khoản còn lại chỉ làm chúng dính theo. Trong lúc đó ảnh đang chờ sang Muse nếu dự án bật Muse ⇄ Flow và có tài khoản Muse.
  - Bấm *Chạy lại ngay* ở thẻ tài khoản vẫn bỏ được giờ nghỉ, nhưng nên để tài khoản nghỉ đủ.
- **Bỏ các mục cài đặt trùng hoặc không còn tác dụng:**
  - Thẻ *Lưu ảnh & video* ở Cài đặt (trùng phần *Tải về / Thư mục / Tên file* trong *Cài đặt nâng cao* của trang Tạo ảnh / Tạo video; chỉnh ở đó).
  - Ô *Thư mục lưu video tạo từ ảnh* ở Cài đặt (trùng ô *Lưu video của dự án này vào* ở trang Tạo ảnh). Thư mục đã chọn tự chuyển sang ô của trang Tạo ảnh.
  - *Số luồng mỗi tài khoản* ở trang Tạo (đã có ở Cài đặt → Chạy).
  - Công tắc *Ngẫu nhiên thời gian chờ* của Flow: muốn chờ đúng một số giây thì để ô "đến" bằng ô "từ". Ai đang tắt công tắc này thì app tự để "đến" bằng "từ", cách chạy không đổi.
  - Công tắc *Cuộn trang ngẫu nhiên* của Flow: chỉ làm trang Flow vẽ lại, tốn CPU.
  - Hai ô *Model dự phòng khi Lower Priority bị chặn* và *Tránh Lower Priority*: Google đã bỏ model Lower Priority nên hai ô này không còn tác dụng.
  - Ô *Nghỉ giữa 2 lần gửi* ghi rõ là cho Muse / Suno (Flow dùng *Chờ giữa 2 prompt*).
- **Bớt CPU thêm khi chạy lâu:**
  - Chữ tiến độ ("Đang tạo 37%") không còn làm app ghi lại cả file dữ liệu mỗi 1,5 giây.
  - Kho dự án của engine Flow được cắt gọn ngay khi ghi (trước đây phình tới vài MB trong một lượt chạy dài và được chép qua lại mỗi lần engine lưu).
  - Mỗi việc Flow xong không còn kiểm tra lại mọi file kết quả cũ trên ổ đĩa khi không cần.
  - Giao diện app thôi đếm giờ khi cửa sổ đang thu nhỏ.
- Mọi thứ khác giữ nguyên như 1.4.4.

Lưu ý: đã kiểm bằng bài kiểm tự động và trên trang Muse / Flow giả, chưa chạy trên Flow thật. Không cài đặt nào bảo đảm Google không báo bất thường: đó là Google tự đánh giá.

## Bản 1.4.4

- **Bớt ngốn CPU khi chạy.** Phần tốn CPU nhiều nhất là các trang Muse / Flow / Suno chạy ngầm: mỗi luồng / tab là một trang web đầy đủ, và trong mấy phút chờ kết quả trang cứ vẽ liên tục vòng xoay chờ, ánh lấp lánh "đang tạo"… Càng nhiều luồng / tab cùng lúc càng tốn.
  - Khi bật **Máy mượt** (Cài đặt → Chạy, bật sẵn), app tắt các hiệu ứng động đó trên trang chạy ngầm. Trên máy thử, 3 trang đang quay hiệu ứng tốn khoảng 74% một nhân CPU, tắt xong còn gần 0%. Cách bấm, cách đọc kết quả trên trang không đổi.
  - Khi bạn không dùng cửa sổ app (đang mở phần mềm khác), giao diện app chỉ cập nhật 2 giây một lần thay vì liên tục. Quay lại app là cập nhật ngay.
  - Nhật ký có thêm dòng **⚙ CPU app** mỗi 10 phút (cạnh dòng 🧠 RAM app): CPU cả app và từng phần (từng luồng Muse, từng tab Flow, giao diện, GPU). CPU trên 70% thì dòng này thành cảnh báo và gợi ý giảm *Chạy cùng lúc* hoặc số luồng / tab mỗi tài khoản.
- Mọi thứ khác giữ nguyên như 1.4.3.

Lưu ý: đã kiểm bằng bài kiểm tự động và trên trang Muse / Flow / Suno giả, chưa đo trên trang thật. Mức giảm thật tuỳ trang Muse / Flow có bao nhiêu hiệu ứng; xem dòng ⚙ CPU app trong nhật ký để biết.

## Bản 1.4.3

- **Nút *Quét thư mục…* giờ cho chọn thư mục.** Bấm nút, chọn thư mục đang có ảnh / video đánh số làm dở, app quét đúng thư mục đó. Bản 1.4.2 chỉ quét thư mục lưu của dự án, nên khi file làm dở nằm ở chỗ khác thì kết quả sai.
  - App đọc số ngay trong tên file, không cần khớp mẫu tên: `253.jpg`, `0253.png`, `253 (2).jpg`, `anh_253.jpg` đều là số 253. Chỉ xét file nằm ngay trong thư mục, đúng loại (trang Tạo ảnh chỉ xét ảnh, trang Tạo video chỉ xét video).
  - Quét xong hiện: thư mục có bao nhiêu file đánh số, số nào bị sót. Nếu ô prompt đã có prompt thì nói luôn bấm Tạo sẽ làm số nào (bị sót trước, rồi prompt chưa làm), bỏ qua bao nhiêu số, và file mới sẽ lưu ở đâu.
  - Chọn thư mục xong thì file mới **lưu vào cùng thư mục đó** và công tắc *Bỏ qua số đã có file trong thư mục* tự bật. Nếu file có sẵn đặt tên chỉ bằng số (`253.jpg`) mà mẫu tên của dự án đang khác (vd `{duAn}/anh_{stt}`), mẫu tên tự đổi thành `{stt}` để file mới cùng kiểu tên.
  - Dưới nút ghi thư mục đang quét; nút *Bỏ chọn* để quay về quét thư mục lưu của dự án. Đổi thư mục lưu ở Cài đặt cũng tự bỏ chọn.
  - Việc đã xong trong hàng đợi chỉ được tính là "đã có" khi file của nó nằm trong thư mục đang quét.
- Mọi thứ khác giữ nguyên như 1.4.2.

Lưu ý: đã kiểm bằng bài kiểm tự động và trên trang Muse giả (thư mục `001.png, 002.png, 0004.png` → chỉ làm 3 và 5, file mới nằm cùng thư mục), chưa chạy trên trang thật.

## Bản 1.4.2

- **Làm tiếp số còn thiếu, không làm lại file đã có.** Dùng khi một lần chạy bị lỗi hoặc mất lịch sử dự án, thư mục đã có ảnh / video nhưng còn sót số (vd đã tới 261 mà thiếu 253, 254).
  - Ở trang *Tạo ảnh* / *Tạo video* / *Tạo nhạc*, bật công tắc **Bỏ qua số đã có file trong thư mục** (ngay trên *Cài đặt nâng cao*), dán lại toàn bộ prompt rồi bấm **Tạo** như thường.
  - App xem thư mục lưu của dự án: số nào đã có file theo đúng mẫu tên (vd `253.jpg`, cả `253 (2).jpg`, `253_2.jpg`) hoặc đang chờ trong hàng đợi thì bỏ qua. Các số bị sót được làm trước, rồi làm tiếp những prompt chưa làm. Số thứ tự vẫn giữ đúng như prompt.
  - Đang bật *Ảnh xong → tự tạo video*: ảnh có rồi mà thiếu video thì chỉ tạo video từ ảnh đó, không tạo lại ảnh. Video lưu cạnh ảnh đúng tên như trước.
  - Nút **Quét thư mục** cho xem trước: bao nhiêu số đã có, số nào còn thiếu, chưa thêm việc nào. Nhật ký ghi một dòng 🔎 nói rõ số bỏ qua, số bị sót và số làm tiếp.
  - Công tắc tắt sẵn; tắt thì bấm Tạo y như 1.4.1. Khi *Tải về* đang tắt (chỉ đưa lên Drive), app xem thư mục tạm của dự án, không xem Drive.
- **Cài đặt ghi rõ áp dụng cho gì.** Cạnh mỗi mục trong *Cài đặt* có nhãn màu: *Chỉ ảnh*, *Chỉ video*, *Ảnh · Video*, *Chỉ nhạc*, *Ảnh · Video · Nhạc*, *Cả app*. Thẻ mới **Lưu ảnh & video** chia hai cột: cột trái cho việc Tạo ảnh, cột phải cho việc Tạo video (tải về, thư mục, mẫu tên file, ví dụ tên). Sửa ở đây hay ở *Cài đặt nâng cao* của trang Tạo là một. Thẻ cũ đổi tên thành *Video tạo từ ảnh & dọn dẹp*.
- **Giật lag:** đã đo với hàng đợi 3.600 việc. Cập nhật trạng thái khoảng 17 ms, vòng điều phối dưới 2 ms, RAM giao diện vẫn trong ngưỡng, nên không đổi gì. Riêng phần quét mới được làm nhanh: 2.000 prompt so với 20.000 file mất khoảng 0,1 giây.
- Mọi thứ khác giữ nguyên như 1.4.1.

Lưu ý: đã kiểm bằng bài kiểm tự động và trên trang Muse giả (thư mục thiếu số 3, 5 và thiếu video số 1, 4), chưa chạy trên trang thật.

## Bản 1.4.1

- **Chạy nhiều dự án cùng lúc thì ảnh / video lên Google Drive không còn sai tên.**
  - Nguyên nhân: khi tắt *Tải ảnh về* / *Tải video về*, mọi dự án giữ file trong **một** thư mục tạm chung của app. Dự án sau gặp `001.jpg` của dự án trước nên phải lưu thành `001 (2).jpg`, và Drive nhận đúng cái tên sai đó.
  - Giờ mỗi dự án có thư mục tạm **riêng**.
  - Tên đưa lên Drive luôn theo mẫu tên của việc (`001.jpg`). Kể cả khi thư mục trên máy đã có file cùng tên và máy phải lưu thành `001 (2).jpg`, Drive vẫn nhận `001.jpg`. Video tạo từ ảnh trên Drive mang đúng tên ảnh (`001.mp4`). Áp cho cả hai cách đưa lên Drive.
  - File trên máy vẫn không bao giờ bị ghi đè.
- **Bật *Ảnh / video xong thì tự đưa lên Google Drive* thì app tự tắt *Tải ảnh về* và *Tải video về*** của dự án đó, để file không bị lưu lẫn vào thư mục trên máy. Muốn giữ thêm bản trên máy thì bật lại tay; app không tắt lại nữa trừ khi bạn tắt rồi bật lại Drive.
- Mọi thứ khác giữ nguyên như 1.4.0.

Lưu ý: đã kiểm bằng bài kiểm tự động và trên trang Google Drive giả (hai dự án cùng tên file), chưa chạy trên Drive thật.

## Bản 1.4.0

- **Đưa ảnh / video lên Google Drive.** Ảnh xong vào thư mục `<Tên dự án>/images`, video vào `<Tên dự án>/Videos` trên Drive. App tự tạo thư mục, file vẫn giữ ở máy như cũ. Có hai cách, chọn ở *Cài đặt → Google Drive → Cách đưa lên*:
  - **Chép vào thư mục Google Drive trên máy.** Cần cài *Google Drive cho máy tính* và đăng nhập sẵn. Bấm *Tự tìm* (thường là `G:\My Drive`) hoặc *Chọn…*. Drive tự tải lên, mất mạng thì tự tải tiếp.
  - **Tải thẳng lên drive.google.com bằng trình duyệt trong app.** Vào *Tài khoản → thẻ Drive → Thêm Drive → Đăng nhập* (đăng nhập Google một lần; app không giữ mật khẩu). Rồi chọn tài khoản đó ở *Cài đặt → Google Drive*. App mở Drive ở cửa sổ ẩn, bấm *Mới → Thư mục mới* / *Tải tệp lên* như người dùng. Tạo lại một việc thì file trên Drive được **thay thế**; file trùng tên của việc khác thì **giữ cả hai**.
  - Bật *Ảnh / video xong thì tự đưa lên Google Drive* để tự đưa sau mỗi việc. Việc đã xong từ trước: chọn việc → **Lên Drive**. Đưa lên hỏng thì việc vẫn *Xong*; nhật ký ghi dòng ☁ kèm lý do. Với cách 2, app lưu trang Drive vào `Tài liệu/AI Automation Studio/chan-doan-drive`.
- **Đổi prompt hàng loạt.** Tick *Chọn hết* (hoặc chọn vài dòng) → **Đổi prompt**. Có thể thay hẳn bằng prompt mới, hoặc tìm và thay một đoạn chữ. Ở trang Tạo ảnh còn đổi được prompt của video sẽ tự tạo từ ảnh. Việc đang chạy giữ prompt cũ. Việc đã xong / lỗi chỉ tạo lại khi bạn tick ô *tạo lại và chạy ngay*.
- **Đổi ngay sang Muse / Flow.** Nút ⋮ ở mỗi việc (hoặc cột chi tiết) → *Đổi sang Flow / Muse & chạy ngay*. Chọn nhiều việc thì dùng nút **Sang Muse** / **Sang Flow**. Việc đang chạy dừng ở bên cũ rồi chạy ở bên mới; việc đã xong được tạo lại ở bên mới. Bên mới phải có tài khoản đã đăng nhập trong dự án.
- **Đồng hồ dự án.** Cạnh tên dự án có thời gian dự án đã chạy và dự đoán còn bao lâu. Lượt mới chạy thì dự đoán theo thời gian trung bình mỗi việc; chạy được hơn 1 phút thì theo tốc độ thật của lượt đó. Rê chuột lên đồng hồ để xem tổng thời gian, số việc còn lại và giờ dự kiến xong.
- **Chạy lại tài khoản đang nghỉ vì lỗi.** Thẻ tài khoản đỏ có nút **Chạy lại ngay**; đầu mục Tài khoản có **Chạy lại TK đang nghỉ** cho mọi tài khoản đỏ. Dùng khi lỗi đã sửa được (đăng nhập lại, đổi mạng…): tài khoản nhận việc lại luôn, không chờ hết giờ nghỉ. Dự án đã tự tạm dừng vì hết tài khoản thì chạy tiếp.
- **Nhẹ máy hơn.** Các trang Muse / Flow / Suno chạy ngầm được hạ ưu tiên CPU, nên máy còn mượt khi bạn làm việc khác (tắt ở *Cài đặt*, công tắc *Máy mượt*). Nhật ký ghi ra đĩa theo nhịp thay vì từng dòng. Hàng đợi dài thì giao diện cập nhật thưa hơn; cửa sổ thu nhỏ thì thôi vẽ lại. Khung nhật ký gom vẽ lại.
- Mọi quy trình chạy cũ giữ nguyên. Các tính năng mới đều tắt sẵn hoặc chỉ chạy khi bạn bấm (riêng *Máy mượt* bật sẵn).

Lưu ý: đã kiểm bằng bài kiểm tự động và trên các trang Muse / Flow / Suno / Google Drive giả, chưa chạy trên các trang thật. Với cách tải thẳng lên Drive, nhật ký nên có dòng *"☁ #… đã đưa lên Google Drive: Drive: <Tên dự án>/images/…"*. Nếu hỏng, gửi tệp trong `chan-doan-drive` kèm nhật ký.

## Bản 1.3.8

- **Tài khoản lỗi ghi rõ lỗi gì.** Thẻ tài khoản màu đỏ (mục *Tài khoản*) và hộp chọn tài khoản của dự án giờ ghi nguyên câu mà Muse / Flow báo, không còn ghi chung chung. Ví dụ theo nhật ký 19/10/2026 của bạn:
  - Muse 1: *"Đang nghỉ: lỗi 8 việc liên tiếp, lần gần nhất: Muse trả lời chữ, không có video: "Lượt tạo video hôm nay đã hết…""*. Trước đây chỉ ghi *"lỗi 8 việc liên tiếp"*.
  - Flow 3: *"Đang nghỉ: Flow lỗi: Trang Flow đang hiện thông báo hoạt động bất thường / hết lượt — Flow ghi: "Chúng tôi nhận thấy có hoạt động bất thường nào đó…""*.
  - Dòng ⚠ / 🛑 trong nhật ký và dòng ⏸ (khi hàng chờ tạm dừng vì hết tài khoản) cũng ghi đúng câu đó cho từng tài khoản.
  - Trong hộp chọn tài khoản của dự án, tài khoản đỏ có dòng lý do ngay dưới tên, không phải rê chuột mới thấy. Lỗi dài được cắt còn một dòng khoảng 200 ký tự.

Lưu ý: đã kiểm bằng bài kiểm với đúng các câu trong nhật ký của bạn và trên trang giả, chưa chạy trên Muse / Flow thật.

## Bản 1.3.7

- **Ảnh Flow tạo xong mà không tải về được ("Chờ 120s mà Google chưa xuất file").** Nguyên nhân (nhật ký 19/10/2026 02:04–02:21 và file chẩn đoán): app tải ảnh Flow ở chất lượng **2K**. 2K không phải file gốc, mà là Flow **tăng độ phân giải**, việc này tốn tín dụng AI của tài khoản. Khi Flow không tăng được (thường do hết tín dụng), nó hiện thông báo đỏ *"Không tăng được độ phân giải!"* và không xuất file nào. Engine vẫn chờ đủ 120 giây, rồi thử lại đúng mục 2K đó, nên sau 5 phút việc bị tính lỗi và tài khoản bị tính lỗi oan. Giờ:
  - Ảnh Flow tải mặc định **1K (Kích thước gốc)**: file có ngay, không tốn tín dụng. Ai đang để 2K mặc định được chuyển sang 1K. Muốn 2K / 4K vẫn chọn được ở *Cài đặt → Google Flow → Chất lượng ảnh tải về*.
  - Nếu vẫn chọn 2K / 4K (hoặc video 1080p / 4K) mà Flow báo *"Không tăng được độ phân giải!"*, app tự tải lại bản **Kích thước gốc** (1K cho ảnh, 720p cho video) ngay, không chờ 120 giây. Trong 30 phút sau đó, tab đó tải thẳng Kích thước gốc. Nhật ký ghi dòng 🔁.
  - Việc bị bỏ vì quá 5 phút chưa tải về: app **nạp lại trang Flow** của tab đó, để mẻ sau không phải đứng chờ thêm 2 phút sau lần chờ cũ của engine (nhật ký ghi dòng 🔄).
- **Tài khoản đỏ / xanh.** Ở mục *Tài khoản*, thẻ tài khoản có viền và chấm màu:
  - **Xanh**: chạy được (việc gần nhất xong, đang chạy, hoặc đã đăng nhập mà chưa lỗi).
  - **Đỏ**: việc gần nhất lỗi, đang nghỉ (ghi lý do và giờ chạy lại, vd *"Đang nghỉ: Google báo hoạt động bất thường · chạy lại lúc 03:15"*), hết lượt, bị Muse chặn video, hoặc chưa đăng nhập.
  - **Xám**: chưa kiểm.
  - Thẻ Muse / Flow / Suno ở đầu mục ghi thêm số tài khoản đang lỗi. Hộp chọn tài khoản của dự án cũng có chấm màu cạnh từng tài khoản.
- **Tài khoản riêng cho ảnh và video.** Bấm nút tài khoản cạnh tên dự án: mỗi tài khoản Muse / Flow có thêm hai ô **Ảnh** và **Video** (bật sẵn). Bỏ dấu ô nào thì tài khoản đó không chạy loại việc đó. Ví dụ để Flow 1 chỉ tạo ảnh: bỏ dấu ô *Video* ở Flow 1. Video nối từ ảnh khi đó chạy ở tài khoản khác: app tự tải ảnh lên tài khoản đó. Vai *Chạy / Dự phòng / Không dùng* vẫn như cũ; số tài khoản chạy cùng lúc tính theo từng loại. Nếu bỏ hết mọi tài khoản của một loại, app nhắc ngay khi lưu.

Không sửa được trong app, và app sẽ không lách:
- Google báo *"hoạt động bất thường"* ở một số tài khoản Flow: tài khoản đó tự nghỉ rồi chạy lại.
- Flow từ chối prompt có người nổi tiếng.
- Muse hết lượt video trong ngày.

Lưu ý: đã kiểm trên trang Flow giả, có thông báo *"Không tăng được độ phân giải!"* chép đúng cấu trúc từ file chẩn đoán của bạn. Chưa chạy trên Flow thật. Sau khi cài, nhật ký nên có dòng *"⬇️ Đã tải"* cho ảnh, hoặc dòng 🔁 nếu bạn vẫn để 2K.

## Bản 1.3.6

- **Hẹn giờ chạy, riêng cho từng chức năng.** Mục mới **Hẹn giờ** ở thanh bên trái có ba thẻ: **Tạo ảnh**, **Tạo video**, **Tạo nhạc**. Mỗi thẻ đặt riêng:
  - **Giờ bắt đầu**: tới giờ, app tự chạy mọi việc **đang chờ** của chức năng đó (giống bấm Chạy, nhưng chỉ chạy loại việc đó). Ví dụ hẹn Tạo ảnh 22:00 thì chỉ ảnh chạy; video và nhạc vẫn chờ hẹn của chúng.
  - **Giờ dừng** (tuỳ chọn): tới giờ thì app dừng, việc đang dở về hàng chờ. Để trống thì chạy tới hết hàng chờ. Khung giờ qua đêm được (vd 22:00 → 06:00).
  - **Lặp lại**: mỗi ngày, hoặc chỉ một lần (chạy xong thì hẹn tự tắt).
  - **Chạy việc của**: mọi dự án, hoặc một dự án.
  - Ảnh có bật *Ảnh xong → tự tạo video* thì video nối từ ảnh chạy tiếp ngay trong lượt hẹn của Tạo ảnh.
  - Thẻ hiện *Lần tới: 22:00 hôm nay* hoặc *Đang chạy theo hẹn · dừng 06:00*, có nút **Dừng lượt đang chạy**. Thanh trên cùng có chip ⏰ cho biết hẹn sắp tới; bấm vào để mở mục Hẹn giờ.
  - Nhật ký ghi lúc bắt đầu / dừng / chạy hết theo hẹn (dòng ⏰).
- Cách dùng: thêm việc bằng **Tạo & chạy → Chỉ thêm vào hàng đợi (chưa chạy)**, rồi đặt hẹn ở mục Hẹn giờ. App phải **đang mở** (thu nhỏ được) và máy **đang bật**. Khi có hẹn đang bật, app giữ máy không tự ngủ (màn hình vẫn tắt bình thường). Nếu máy ngủ / app mở lại trễ quá 10 phút sau giờ hẹn mà không đặt giờ dừng, lần đó được bỏ qua để app không tự chạy bất ngờ; có giờ dừng thì app mở lại trong khung giờ vẫn chạy.
- Các phần khác giữ nguyên: nút Chạy / Dừng dự án, chạy từng việc, cài đặt từng dự án vẫn như cũ. Bấm *Dừng dự án* trong lúc đang chạy theo hẹn thì dự án đó thôi chạy ở lượt hẹn này.

Lưu ý: đã kiểm bằng đồng hồ giả (ảnh / video / nhạc, Muse / Flow / Suno giả, hai dự án, giờ dừng, qua nửa đêm), chưa chạy hẹn giờ trên máy Windows thật.

## Bản 1.3.5

- **Tải video Flow chỉ tải đúng video của việc đó** (nhật ký 18/10/2026 18:09–18:11: *"[flow7] [1] 🔗 Đã bốc 11 thẻ từ bộ lọc Search"* rồi tải lần lượt `v964_1` … `v964_8`, mỗi file khoảng 10 giây). Công tắc *Thêm số thứ tự vào đầu câu lệnh gửi Flow* vẫn chạy, nhưng số đó là số thứ tự trong **mẻ**. App giao Flow mỗi mẻ 1 prompt, nên mọi prompt đều mang số **"1."**. Video làm từ ảnh lại dùng chung một prompt, nên khi tải, ô Tìm kiếm của Flow với chữ *"1. Animate this cartoon image…"* bắt cả mọi video cũ trong dự án. Giờ app gắn **số của việc** vào đầu prompt, ví dụ *"#964. Animate this cartoon image…"*, và khi tải, Flow chỉ tìm đúng *"#964. …"*, nên ra đúng thẻ của việc đó. Dấu **#** để số không lẫn nhau (*"#64."* không nằm trong *"#964."*). Số này cũng là số trong tên trên Flow (`…_v964`) và cột **#** trong hàng đợi của app.
  - Công tắc nằm ở *Cài đặt → Google Flow → Thêm số thứ tự vào đầu câu lệnh gửi Flow* (bật sẵn). Tắt thì app không gắn số.
  - Video cũ đã có trong dự án Flow vẫn mang *"1."*, nên không bị bốc nữa. Việc mới mang số riêng.

Lưu ý: đã kiểm bằng hàm tìm thẻ thật của engine trên trang Flow giả: 9 video cũ cùng prompt + 1 video mới → chỉ bốc 1 thẻ, còn cách đánh số cũ bốc cả 10. Chưa chạy trên Flow thật.

## Bản 1.3.4

- **App hết phình RAM và giật khi hàng đợi có nhiều video** (ảnh Task Manager 18/10/2026: app 7,7 GB, một tiến trình 2,1 GB). Ở trang Tạo video và Thư viện, mỗi video đã xong là một trình phát video sống (200 video = 200 trình phát, mỗi cái giữ bộ giải mã và khung hình). Mỗi lần một việc đổi trạng thái (khi đang chạy là vài lần mỗi giây), cả danh sách bị vẽ lại và mọi trình phát bị tạo lại. Đo trên máy kiểm với 200 video: riêng giao diện tăng từ 1,8 GB lên 3,4 GB sau 10 giây đang chạy. Giờ:
  - Mỗi video chỉ được mở **một lần** để chụp một ảnh nhỏ, rồi đóng ngay. Danh sách và Thư viện hiện ảnh nhỏ đó. App chỉ chụp video đang hiện trên màn hình, lần lượt từng cái. Bấm đúp hoặc mở Chi tiết vẫn xem được video như cũ.
  - Việc đổi trạng thái thì chỉ dòng của việc đó được vẽ lại, các dòng khác giữ nguyên.
  - Cùng 200 video, giao diện giờ chiếm khoảng 0,35–0,4 GB và không tăng khi đang chạy.
- Nhật ký ghi **RAM của app theo từng phần** mỗi 10 phút khi đang chạy, ví dụ *"🧠 RAM app: 4,1 GB — Muse 1 · L1 1,2 · Muse 1 · L2 1,1 · giao diện 0,4 · …"*. Mỗi luồng Muse / tab Flow là một trang web thật, thường chiếm 1–1,5 GB. Nếu tổng quá 6 GB, nhật ký nhắc giảm số luồng / tab mỗi tài khoản khi máy chậm.
- Khi lấy xong video, luồng Muse dừng video trên trang (trước đây video kết quả cứ phát lặp trong cửa sổ ẩn lúc luồng chờ việc kế tiếp).
- File dữ liệu (`du-lieu.json`, khoảng 2 MB với vài trăm việc) được ghi gom 1,5 giây một lần thay vì 0,25 giây, nên app bớt khựng và bớt ghi đĩa. Tắt app vẫn ghi nốt.
- `nhat-ky.txt` quá 20 MB thì được đổi tên thành `nhat-ky-cu.txt` và app ghi file mới.

Lưu ý: đã đo trên máy kiểm (Linux, video mẫu), chưa đo trên máy Windows của bạn. Sau khi cài, chạy như thường 20–30 phút rồi gửi nhật ký, dòng 🧠 sẽ cho biết phần nào còn chiếm RAM.

## Bản 1.3.3

- **Tải video Flow nhanh hơn: chỉ tải đúng video vừa tạo** (nhật ký 18/10/2026 10:31–11:24). Mỗi video càng về sau càng lâu: #355 tải 3 file, #357 tải 5 file, từ #362 tải 11 file cho một prompt, mỗi việc mất khoảng 4,5 phút trong khi Flow tạo chỉ khoảng 1 phút. Video làm từ ảnh dùng chung một prompt, nên khi engine lọc bằng ô Tìm kiếm của Flow để tìm video vừa tạo, Flow trả về cả mọi video cũ cùng prompt trong dự án, và engine tải lại hết từng cái rồi app mới bỏ file thừa. Giờ app nhớ thẻ của lần tạo này và ẩn các thẻ cũ trong lúc engine lọc, nên engine chỉ tải 1 file. Nhật ký ghi *"🎯 Ô Tìm kiếm của Flow bắt N thẻ cùng prompt — chỉ để lại 1 thẻ của lần tạo này, ẩn … thẻ cũ"*. Nếu app không nhận ra thẻ mới, nó không ẩn gì và vẫn bỏ file thừa như bản cũ.
- **Sửa lỗi tự xoá dự án Flow** (nhật ký 10:29, cả 5 tài khoản: *"không thấy nút tuỳ chọn trong thẻ dự án"*). Thẻ dự án trên trang chủ Flow giờ không còn nút ⋮ mà có sẵn hai nút **edit** (đổi tên) và **delete** (xoá). App bấm thẳng nút xoá rồi xác nhận, không bao giờ bấm nút đổi tên.

Lưu ý: đã kiểm trên trang Flow giả, chạy đúng hàm lọc thẻ của engine thật, chưa chạy trên Flow thật.

## Bản 1.3.2

- **Sửa lỗi Flow không nhận ảnh tải lên ở một số tài khoản** (nhật ký 17/10/2026 21:49: *"Không đưa được ảnh lên kho Flow"* ở Flow 2, 3, 4, 5). Bốn tệp chẩn đoán bạn gửi cho thấy: ở tài khoản chưa từng tải ảnh lên, Flow mở hộp **"Quyền sử dụng hình ảnh này"** (Huỷ / Tôi đồng ý), và ảnh chỉ vào kho khi bấm **Tôi đồng ý**. App không bấm nên ảnh không bao giờ vào kho. Theo lựa chọn của bạn, giờ app tự bấm **Tôi đồng ý** và nhật ký ghi lại mỗi lần bấm. Công tắc nằm ở *Cài đặt → Google Flow → Tự bấm "Tôi đồng ý"…* (bật sẵn). Nếu tắt công tắc, app báo ngay tài khoản nào cần bạn tự bấm một lần, không chờ 60 giây vô ích.
- **Muse ⇄ Flow: luôn đủ số tài khoản chạy cùng lúc** (lần chạy 18/10/2026 00:17–00:42). Dự án chạy 5 tài khoản Flow cùng lúc, 3 dự phòng. 7 tài khoản Flow lần lượt hết credit hoặc bị *"hoạt động bất thường"*, nên suốt 7 phút chỉ còn đúng 1 tài khoản Flow chạy, Muse ngồi không. Bản cũ chỉ chuyển sang Muse khi **mọi** tài khoản Flow đều nghỉ, và lúc đó chuyển **cả hàng chờ** (321 video) sang Muse, Flow nghỉ xong cũng không lấy lại. Giờ:
  - Tài khoản lỗi thì tài khoản **Dự phòng** cùng bên vào thay trước. Hết dự phòng mà còn thiếu (vd chạy 5 Flow, chỉ còn 1 Flow chạy được) thì Muse **chạy thêm 4 tài khoản** cho đủ 5 và chỉ nhận vừa đủ việc cho 4 tài khoản đó (4 × số luồng mỗi tài khoản), không nhận cả hàng chờ. Nhật ký ghi *"🔀 Flow → Muse: … chỉ còn 1 tài khoản chạy được video — Muse chạy thêm 4 tài khoản, nhận … video"*.
  - Flow hết giờ nghỉ, có lại tài khoản: video đã chuyển mà **chưa chạy** quay về Flow (*"🔀 Flow đã có lại tài khoản chạy được … quay về Flow"*). Video đang chạy ở Muse thì chạy tiếp.
  - Chiều ngược lại cũng vậy: Muse thiếu tài khoản (vd bị chặn video theo khu vực) thì Flow chạy thêm cho đủ.
- **Sửa lỗi Flow vẫn không nhận ảnh sau khi app bấm "Tôi đồng ý"** (lần thử 17/10/2026 23:26–23:29). Cả 4 lần app bấm *Tôi đồng ý* (Flow 2, 3, 4, 5), ảnh đều không vào kho. Lần tải sau ở cùng tài khoản thì Flow không hỏi nữa và ảnh vào ngay. Nghĩa là khi hỏi quyền, Flow bỏ luôn ảnh đang chờ. Giờ bấm *Tôi đồng ý* xong, app kiểm kho và tải lại ảnh còn thiếu (nhật ký ghi *"Bấm "Tôi đồng ý" xong Flow chưa giữ ảnh — tải lại…"*), không mất 60 giây rồi chuyển tài khoản nữa.
- **Tài khoản Flow hết credit giờ được nhận ra ngay** (Flow 1, nhật ký 23:27–23:29: *"Create button not found"* 3 lần). Tệp chẩn đoán cho thấy chỗ nút Tạo, Flow đặt nút **"Cảnh báo về việc không đủ tín dụng"**, tức là tài khoản không đủ credit cho model đang chọn (Veo 3.1 - Lite, 10 credit mỗi lần). Giờ app nhận ra nút đó, ghi *"💳 … không đủ credit"*, cho tài khoản nghỉ 3 giờ và chuyển việc sang tài khoản khác ngay, không thử lại 3 lần nữa. Bấm **Chạy** lại thì mọi tài khoản được thử lại từ đầu.
- **Sửa lỗi bấm Tạo mà Flow không nhận khi làm video từ ảnh** (nhật ký 21:48: *"Đã thử cả bốn kiểu bấm … mà Flow không nhận"*). Ngay sau khi gắn ảnh vào ô nhập, engine bỏ qua bước dán prompt mà không báo gì, rồi bấm Tạo với ô nhập trống. Giờ app nhận ra trường hợp này, chờ ô nhập gõ được, dán đúng prompt rồi mới bấm Tạo (nhật ký ghi *"🩹 Engine bỏ qua bước dán prompt … app tự dán"*).
- **Sửa lỗi Flow kẹt ở trang 404 khi dự án Flow cũ đã bị xoá** (nhật ký 18/10/2026 01:34, Flow OCHO: *"Chưa vào được dự án Flow — tab đang ở flow.google.com/404?reason=project"*, rồi tài khoản bị cho nghỉ 15 phút). Mỗi dự án của tool nhớ một dự án Flow riêng trên từng tài khoản. Dự án Flow đó đã bị xoá bên Flow, nên Flow mở trang 404, và app cứ chờ ở đó 120 giây. Giờ gặp trang 404, app quên dự án Flow cũ (ảnh đã tải lên dự án đó cũng được tải lại khi cần), về trang chủ Flow và tự bấm **"+ Dự án mới"**. Nhật ký ghi *"🗑 … Dự án Flow đã lưu không còn nữa (Flow báo 404)"*. Bạn không cần tự mở dự án trong khung Đăng nhập: app luôn tự tạo dự án Flow mới cho mỗi dự án của tool.
- **Sửa lỗi xoá chat Muse báo "xoa-xong-nhung-danh-sach-khong-doi"** (tệp chẩn đoán 18/10/2026 01:00). HTML bạn gửi cho thấy danh sách chat phụ của Muse nạp dần: xoá một chat thì chat kế tiếp được nạp bù, nên số hàng vẫn là 26. Hàng chat thật cũng không có đường dẫn hay mã chat, nên bản cũ (đếm số hàng) luôn tưởng chưa xoá được. Giờ app nhận ra từng hàng bằng mã của nút ⋯, nên biết chính xác chat đó đã mất khỏi danh sách hay chưa. Nếu Muse không nhận cú bấm tự động (chat vẫn còn sau khi bấm Delete và xác nhận), app tự chuyển sang **bấm chuột thật**: rê chuột vào hàng cho nút ⋯ hiện ra, bấm ⋯ → Delete → xác nhận. Nhật ký ghi *"🖱 … chuyển sang bấm chuột thật"*. Nếu vẫn không xoá được, tệp chẩn đoán giờ lưu thêm hộp xác nhận lúc bấm và thông báo Muse hiện ra.
- Sau khi gắn ảnh, nếu bảng ảnh của Flow còn để lại lớp nền tối che nút Tạo, app đóng nó trước khi bấm.
- Nếu ô tìm kiếm của bảng [+] chưa tìm ra ảnh vừa tải nhưng ảnh đã hiện trong lưới dự án Flow, app vẫn giao việc thay vì báo thiếu ảnh. Nếu Flow hiện hộp thoại lạ ngay sau khi nhận ảnh, nhật ký ghi lại chữ và các nút của hộp đó.

Lưu ý: đã kiểm trên trang Flow giả dựng theo HTML thật bạn gửi (hộp "Quyền sử dụng hình ảnh này", bảng ảnh [+], nút cảnh báo hết credit) và trang Muse giả dựng theo HTML danh sách chat thật, chưa chạy trên Flow / Muse thật. Thẻ *"hoạt động bất thường"* (Flow 4, 6, 7 lần thử 23:27) là Google tự chặn. App chỉ cho các tài khoản đó nghỉ.

## Bản 1.3.1

- **Sửa lỗi Flow không tạo được dự án mới** (nhật ký 17/10/2026 18:00: cả 7 tài khoản Flow báo *"Không vào được trang dự án Flow sau 120 giây"*, tab nằm ở trang chủ Flow, rồi mọi ảnh chuyển sang Muse). Từ bản 1.3.0, mỗi dự án của tool chạy trên một dự án Flow mới, nên app phải tự bấm nút **"+ Dự án mới"** ở trang chủ Flow. Nút này nổi giữa đáy trang, mà cách app kiểm "nút có đang hiện không" lại bỏ qua mọi phần tử nổi kiểu đó, nên app không bao giờ thấy nút. Giờ app kiểm theo kích thước thật trên màn hình và bấm được nút.
- Nếu Flow tự mở lại một dự án cũ khi tab vào trang chủ, app tự về trang chủ (như bấm nút ngôi nhà) rồi bấm **"+ Dự án mới"**, không dùng dự án cũ.
- Nếu vẫn không vào được dự án, nhật ký ghi tới 30 nút đang thấy trên trang (trước đây chỉ 12) để dễ tìm lỗi.

Lưu ý: đã kiểm trên trang Flow giả dựng theo ảnh trang chủ Flow thật của bạn (nút nổi giữa đáy), chưa chạy trên Flow thật.

## Bản 1.3.0

Bản này chỉ phát hành cho **Windows**. Máy Mac giữ bản cũ (app báo *"chưa có file cho máy này"*) cho tới khi có bản macOS.

- **Nhiều dự án chạy song song, mỗi dự án một bộ cài đặt.** Trước đây dự án 1 đang chạy thì dự án 2 nằm trong hàng chờ, kể cả khi dùng tài khoản khác. Giờ mỗi dự án có luồng riêng: bấm **Chạy dự án** ở dự án 1, chuyển sang dự án 2 bấm **Chạy dự án** nữa, hai dự án chạy cùng lúc (dùng chung tài khoản cũng được). Nút **Dừng dự án** chỉ dừng dự án đang mở. Menu dự án (nút ⋮) có *Chạy tất cả dự án* / *Dừng tất cả dự án*.
  - Trang **Cài đặt** giờ là cài đặt của **dự án đang mở** (tiêu đề ghi tên dự án). Dự án mới chép cài đặt của dự án đang mở lúc tạo, và lưu kết quả vào thư mục con mang tên dự án trong `Tài liệu/AI Automation Studio/`, để file của các dự án chạy song song không lẫn nhau. *Tắt máy khi chạy hết hàng chờ* vẫn là cài đặt chung: chỉ tắt khi mọi dự án đang chạy đều xong.
- **Số thứ tự ảnh và video đếm riêng.** Tạo 350 ảnh thì video nối từ ảnh cũng đánh số 1–350 (video mang đúng số của ảnh nguồn), không cộng dồn sau số ảnh nữa. Việc đã có giữ nguyên số cũ.
- **Chọn đích danh tài khoản chạy.** Hộp tài khoản của dự án (nút cạnh tên dự án) giờ cho mỗi tài khoản chọn một trong ba: **Chạy** (các tài khoản chạy cùng lúc, chọn bao nhiêu cũng được), **Dự phòng** (vào thay khi tài khoản đang chạy lỗi / nghỉ) hoặc **Không dùng**.
- **Dừng / chạy từng ảnh, từng video.** Mỗi dòng đang chạy trong hàng đợi có nút **Dừng** riêng: dừng ảnh số 3 thì 9 ảnh kia vẫn chạy. Việc đã dừng có nút **Chạy** (chạy ngay, kể cả khi dự án đang dừng). Chọn nhiều dòng rồi bấm *Chạy* / *Dừng* / *Tạo lại* ở thanh chọn. *Tạo lại* giờ chạy ngay việc đó.
- **Chạy prompt theo số cụ thể.** *Cài đặt nâng cao → Chỉ chạy prompt số*: ghi ví dụ `98, 303, 305-350` (để trống = chạy hết). `305-` = từ 305 tới cuối. App báo trước sẽ chạy bao nhiêu prompt, số nào không có.
- **Xoá chat Muse ở mục Tài khoản.** Đã dựng lại cách xoá theo ảnh chụp menu *Side chats* của bạn (⋯ → Pin / Rename / Archive / **Delete** → xác nhận). App rê chuột vào từng chat để hiện nút ⋯, tìm mục *Delete* theo chữ, rồi bấm nút xác nhận. Nếu vẫn không xoá được, app lưu tệp chẩn đoán vào `Tài liệu/AI Automation Studio/chan-doan-muse` và nhật ký ghi đường dẫn tệp. Gửi tệp đó cho mình là sửa được đúng chỗ.
- **Mỗi dự án của tool chạy trên một dự án Flow MỚI.** Lần đầu một dự án của tool chạy trên một tài khoản Flow, app mở dự án Flow mới cho riêng nó (nhật ký ghi *"Dự án … chạy trên dự án Flow riêng"*), không dùng dự án Flow cũ của tài khoản. Hai dự án của tool chạy cùng tài khoản Flow thì mỗi dự án một tab, một dự án Flow. Video Flow mang tên `<dự án>_v001` trên Flow để không trùng tên ảnh.

Lưu ý: đã kiểm trên trang Muse / Flow / Suno giả, chưa chạy trên trang thật. Phần xoá chat Muse dựng theo ảnh chụp, chưa thử trên Muse thật.

## Bản 1.2.10

- **Sửa lỗi video Flow bị tải về thừa, thành nhiều file trùng tên `_2`, `_3`…** (lần chạy 17/10/2026, từ video `280` trở đi: `280_2.mp4`, `280_3.mp4`, `298_6.mp4`, `304_9.mp4`…). App **không nhập sai số prompt**, tên `280.mp4` vẫn là video tạo từ ảnh `280.png`. Lỗi nằm ở bước tải về của Flow: để tìm video vừa tạo, Flow lọc bằng ô *Tìm kiếm* theo đầu câu prompt. Mọi video tạo từ ảnh dùng chung một câu prompt, nên ô tìm kiếm trả về cả các video cũ đã tạo trước đó trong cùng dự án Flow của tài khoản, và app tải hết về, đặt tên `_2`, `_3`… Càng về sau dự án Flow càng có nhiều video cũ nên số file thừa tăng dần. Lỗi chỉ xảy ra với video **chạy ở Flow** (từ khoảng 280, khi Muse lỗi và video chuyển sang Flow); video chạy ở Muse không bị.
  - Giờ khi Flow tải về nhiều file hơn số bản mỗi prompt, app bỏ các file trùng hệt kết quả đã có, chỉ giữ video mới (video mới nhất luôn được tải về đầu tiên), xoá file thừa và ghi vào nhật ký *"bỏ N file thừa"*. Nếu chỉ tải được video cũ, việc báo lỗi và chạy lại chứ không nhận nhầm.
  - Các file `_2`, `_3`… đã có trong thư mục Videos là bản sao của video khác, app không tự xoá.

Lưu ý: đã kiểm bằng bài kiểm mô phỏng đúng thứ tự file trong nhật ký của bạn và trang Flow giả, chưa chạy trên Flow thật. Lần chạy tới hãy để ý nhật ký có dòng *"bỏ … file thừa"* và thư mục Videos không còn file `_2`.

## Bản 1.2.9

- **Mỗi dự án có thư mục lưu video riêng.** Ở trang **Tạo ảnh**, bật *Ảnh xong → tự tạo video*, mục mới **Lưu video của dự án này vào** → *Chọn thư mục*. Video tạo từ ảnh của dự án đó lưu vào đúng thư mục này (vẫn cùng tên ảnh, `049.jpg` → `049.mp4`). Mỗi dự án chọn riêng, không ảnh hưởng dự án khác. Bấm *Bỏ* thì dự án về theo Cài đặt chung (mặc định: lưu cạnh ảnh nguồn).
- **Muse chặn tạo video theo khu vực**: tài khoản Muse nào báo *chặn khu vực / lỗi 403* khi tạo video thì app **nhớ 24 giờ** (kể cả khi tắt app, bấm Chạy lại), không gửi video vào tài khoản đó nữa mà chỉ dùng nó tạo **ảnh**. Video chuyển sang tài khoản Muse khác còn tạo được, hết tài khoản Muse thì sang Flow (khi bật *Muse ⇄ Flow* trong Cài đặt → Chạy). Thẻ tài khoản ở mục Tài khoản hiện dòng đỏ *"Muse chặn tạo video ở khu vực của tài khoản này"*. Bấm **Kiểm tra** ở tài khoản để thử tạo video lại sớm. Trước đây mỗi lần bấm Chạy app lại gửi thử video vào từng tài khoản bị chặn, phí thời gian.

## Bản 1.2.8

- **Sửa lỗi Flow bị báo lỗi và cho nghỉ oan trong khi Flow vẫn tạo bình thường** (nhật ký 17/10/2026 12:03). Có hai chỗ hỏng:
  - **Đổi Video ⇄ Hình ảnh bấm nhầm thanh bên của Flow.** Khi dự án Flow đã có cả ảnh lẫn video, thanh bên trái của Flow hiện hai mục lọc *Hình ảnh* và *Video*. App tưởng đó là bảng chọn chế độ nên bấm vào mục lọc, không mở bảng cài đặt thật. Flow vẫn ở chế độ Video, app báo *"Đã bấm nút image 3 lần nhưng giao diện Flow không đổi"* rồi cho tài khoản nghỉ 15 phút (Flow 1, Flow 6 ULTRA, Flow 7 Ultra). Lưới dự án còn bị lọc theo loại. Giờ app không bao giờ bấm thanh bên hay bảng kho [+] khi đổi chế độ, chỉ bấm trong bảng cài đặt cạnh ô nhập.
  - **Nút Tạo bị một menu còn mở che.** Nhật ký ghi *"Tâm nút Tạo đang bị lớp khác che"* rồi *"Flow không nhận"*, sau 60 giây thì báo *"Google Flow không đẻ ra thẻ nào"* và cho tài khoản nghỉ (Flow 2, 3, 5). Giờ nếu một menu / bảng nổi của Flow còn mở đè lên nút Tạo, app đóng nó trước rồi mới bấm. Nhật ký ghi tên lớp đã che để dễ kiểm tra tiếp.
- Hai lỗi trên làm mọi tài khoản Flow lần lượt bị cho nghỉ, nên app chuyển các ảnh còn lại sang Muse (*"Flow → Muse: mọi tài khoản Flow của dự án đều đang lỗi / nghỉ"*). Những ảnh đã chuyển sang Muse trong lần chạy đó vẫn ở Muse.
- Lưu ý: thẻ lỗi *"Chúng tôi nhận thấy có hoạt động bất thường…"* trên Flow 4 là cảnh báo của chính Google, không phải lỗi app. App vẫn cho tài khoản đó nghỉ như cũ.

Lưu ý: đã kiểm trên trang Flow giả dựng lại thanh bên theo HTML trang thật của bạn, chưa chạy trên Flow thật. Lần đầu hãy chạy vài ảnh và vài video lẫn nhau rồi gửi lại Nhật ký.

## Bản 1.2.7

- **Sửa lỗi Flow tạo ảnh xong mà không tải về được** (nhật ký 17/10/2026: *"Media 1/1 lỗi: Không chọn được chất lượng tải xuống"* ở mọi lần thử, cả Flow 1, 2, 3). Lỗi do bản **1.2.3** gây ra: để bỏ qua mục 1080p / 4K bị khoá, bản đó ẩn **mọi mục đang mờ** trong menu *Tải xuống* và không bao giờ hiện lại. Menu tải ảnh của Flow lúc mới mở có các mục còn mờ một lúc (Flow đang chuẩn bị file), nên cả **1K, 2K, 4K đều bị ẩn**, app không còn mục nào để bấm. Giờ:
  - Mục chỉ bị coi là khoá khi có chữ / nút **Nâng cấp**, hoặc còn mờ trong lúc mục khác đã sáng. Mờ hết = Flow đang chuẩn bị, app không ẩn gì.
  - Mục **Kích thước gốc** không bao giờ bị ẩn, và app không bao giờ ẩn hết mọi mục. Mục hết mờ thì hiện lại.
  - Nếu app lỡ bấm trúng mục bị khoá (vì lúc đọc menu nó chưa hiện chữ *Nâng cấp*), app bấm ngay mục cao nhất còn mở (ảnh: 1K, video: 720p). Nhật ký ghi *Mục 2K bị khoá (cần nâng cấp) — tải 1K thay.*
  - Nhật ký ghi mục nào bị bỏ qua: *🔒 Menu Tải xuống: bỏ qua mục bị khoá (cần nâng cấp) 2K, 4K — chọn trong: 1K*.
  - Nếu vẫn gặp *"Không chọn được chất lượng tải xuống"*, app tự lưu tệp chẩn đoán (kèm menu *Tải xuống*) vào `Tài liệu/AI Automation Studio/chan-doan-flow`. Gửi tệp đó cho mình là sửa được đúng chỗ.
- **Muse**: đã rà lại quy trình Muse và nối *ảnh Flow → video Muse*, chạy lại toàn bộ bài kiểm tra Muse, không thấy lỗi. Trong nhật ký 17/10 các tài khoản Muse đều đăng nhập bình thường; video Muse chưa chạy vì ảnh Flow chưa tải về được.

Lưu ý: đã kiểm trên trang Flow giả (menu ảnh 1K / 2K / 4K, mục mờ lúc mở, chạy đúng đoạn chọn chất lượng của engine Flow), chưa chạy trên Flow thật. Lần đầu hãy chạy 2–3 ảnh và gửi lại Nhật ký.

## Bản 1.2.6

- **Hộp "Tài khoản chạy dự án" gọn hơn và cuộn được.** Trước đây hộp dài quá màn hình khi có nhiều tài khoản, phần Suno và nút *Lưu* bị che mà không cuộn xuống được. Giờ *Tài khoản chính* và *Chạy cùng lúc* nằm cùng một hàng, các tài khoản dự phòng xếp thành nhiều cột, và hộp tự cuộn khi vẫn dài; nút *Huỷ* / *Lưu* luôn hiện ở dưới cùng. Các hộp thoại khác của app cũng cuộn được như vậy.

## Bản 1.2.5

- **Sửa lỗi Suno vẫn không tải được** (nhật ký 16/10/2026 tối: *"Không bấm được Download của Suno (nut-download-bi-tat …)"* ở mọi bài). Theo video bạn quay:
  - Hộp *Download* vừa mở thì nút **Unlock & Download** còn **mờ** vài giây (Suno đang nạp số lượt tải, ô *Downloads* chưa có số). Bản 1.2.4 bấm ngay lúc nút còn mờ nên báo lỗi. Giờ app **chờ nút sáng** (tối đa 30 giây) rồi mới bấm.
  - Bấm xong, nút đổi thành **"Preparing..."** khoảng 40 giây rồi Suno mới tự tải file MP3 và đóng hộp. Giờ app chờ tới **4 phút** cho file về (trước 1 phút). Nhật ký ghi *Suno đang chuẩn bị file (Preparing…), chờ tải về*.
- **Suno hết credit trong ngày**: nút Create đổi thành *"Create again in 9:44:35"* (nhật ký cũ: *"Bấm Create nhưng Suno không tạo bài nào"* ×3). Giờ app nhận ra ngay, **không bấm Create**, cho tài khoản đó nghỉ **đúng tới giờ Suno ghi** rồi tạo bài ở tài khoản Suno dự phòng; hết tài khoản thì tạm dừng hàng chờ. Bài đã tạo xong mà chưa tải vẫn tải tiếp được ở tài khoản đó.

Lưu ý: đã kiểm trên trang Suno giả dựng lại theo video của bạn, chưa chạy trên suno.com thật. Mỗi lần *Unlock* vẫn trừ 1 lượt tải của tài khoản.

## Bản 1.2.4

- **Sửa lỗi Suno gửi nhiều prompt một lúc mà không tải được bài nào** (nhật ký 16/10/2026: *"Không bấm được Download của Suno (hop-khong-co-nut-download … Unlock & Download …)"* rồi *"Suno đang tạo 14 bài"*). Có ba chỗ hỏng:
  - Hộp *Download* của Suno đã đổi nút to thành **"Unlock & Download"** (kèm chân hộp *Plan Free · Downloads 7*). Bản 1.2.3 chỉ nhận nút tên đúng "Download" nên báo không có nút. Giờ app bấm được **Unlock & Download**; nếu Suno mở khoá xong lại hiện nút *Download "<tên bài>"* thì app bấm tiếp nút đó. Lưu ý: mỗi lần Unlock trừ **1 lượt tải** của tài khoản Suno (tài khoản free trong ảnh còn 7).
  - Tải hỏng thì bản cũ **chạy lại cả việc** — tức là bấm Create gửi lại prompt, Suno đẻ thêm bài mới. Đó là lý do bạn thấy như gửi nhiều prompt cùng lúc. Giờ tải hỏng thì app **tải lại đúng bài vừa tạo** (tối đa 3 lần, nhật ký ghi *tải lại bài này (lần 2/3), không gửi lại prompt*). Hỏng cả 3 lần mà việc được thử lại ở cùng tài khoản thì app vẫn dùng lại bài đã tạo, không bấm Create nữa. Bấm **Tạo lại** ở việc thì mới tạo bài mới.
  - Danh sách bài của Suno nạp chậm hơn ô nhập, nên app tưởng các bài cũ là bài mới (*"đang tạo 14 bài"*). Giờ app chờ danh sách bài nạp xong mới bấm Create, và chỉ lấy đúng 2 bài vừa tạo.
- Mỗi tài khoản Suno vẫn làm **từng prompt một**: gửi prompt → chờ bài tạo xong → ⋯ → *Download* → MP3 → *Unlock & Download* → tải xong mới gửi prompt kế tiếp. Nhiều tài khoản Suno chỉ chạy cùng lúc khi bạn đặt *Chạy cùng lúc* của dự án lớn hơn 1.

Lưu ý: đã kiểm trên trang Suno giả dựng theo ảnh menu, ảnh hộp Download và file HTML bạn gửi, chưa chạy trên suno.com thật. Lần đầu hãy chạy 2–3 prompt và gửi lại Nhật ký (*Xuất .txt*).

## Bản 1.2.3

- **Sửa lỗi Flow tạo video xong mà không tải về được** (nhật ký 16/10/2026: *"Chờ 120s mà Google chưa xuất file"* lặp 3 lần rồi *"5 phút chưa tải về được"*). Đúng như bạn đoán: menu *Tải xuống* của Flow vẫn hiện **1080p** và **4K** nhưng tài khoản thường bị khoá (mờ, kèm nút *Nâng cấp*). App thấy chữ "1080p" là bấm, mục khoá nên bấm không ra gì. Giờ app bỏ qua mục bị khoá và **tự hạ xuống 720p** (Kích thước gốc); nhật ký ghi *Không có 1080p, dùng "720p" thay thế.* Tài khoản được tải 1080p thì vẫn tải 1080p như cũ. Ảnh cũng vậy: 2K / 4K bị khoá thì tải cỡ gốc.
- **Sửa lỗi "Không lưu được tệp chẩn đoán Flow: Script failed to execute"**: trang Flow chặn một cách ghi HTML mà bản 1.2.2 dùng khi chụp. Giờ tệp chẩn đoán lưu được. Khi tải về quá hạn, tệp này còn kèm menu *Tải xuống* gần nhất.

Lưu ý: đã kiểm trên trang Flow giả dựng theo ảnh menu bạn gửi (chạy đúng đoạn chọn chất lượng của engine Flow), chưa chạy trên Flow thật. Lần đầu hãy chạy 2–3 video và gửi lại Nhật ký.

## Bản 1.2.2

- **Sửa lỗi Flow vẫn không tải ảnh lên được** (nhật ký 16/10/2026: *"Không đưa được ảnh lên kho Flow (371_68b883)"* ở mọi tài khoản). Dựa trên file HTML trang dự án và ảnh chụp bạn gửi, có ba chỗ hỏng:
  - Trong bảng [+] mới, bản 1.2.1 bấm nhầm mục lọc **"Tệp tải lên"** (danh sách bên trái) thay vì nút **"Tải nội dung nghe nhìn lên"** ở dưới cùng → không có hộp chọn file nào mở ra, app phải kéo-thả và Flow không nhận. Giờ app chỉ bấm nút có chữ bắt đầu bằng *Tải … lên* / *Upload*, bỏ qua các mục lọc.
  - Ảnh đã lên kho mà engine vẫn báo thiếu: bảng kho mới không còn đúng các dấu mà engine Flow (giống tool Flow cũ) dùng để tìm ảnh theo tên → app thêm một lớp "nắn" bảng kho để engine thấy đúng ảnh *371_68b883.png*, rồi gắn được ảnh vào prompt bằng nút **Thêm vào câu lệnh**.
  - Nếu Flow lại đổi giao diện mà vẫn hỏng, app lưu HTML của bảng ảnh (đã bỏ hình, không có mật khẩu) vào **Tài liệu/AI Automation Studio/chan-doan-flow** và ghi đường dẫn vào nhật ký — gửi tệp đó để sửa tiếp nhanh.
- **Tự chuyển mục Hình ảnh / Video trên Flow.** Việc tạo ảnh → app tự mở bảng cài đặt (nút *🍌 Nano Banana… x1*) và chọn **Hình ảnh**; việc tạo video → chọn **Video**; video từ ảnh (ảnh gắn @tên) → chọn thêm **Thành phần** (ảnh khung đầu/cuối → **Khung hình**). Nhật ký ghi *🎛 Đã tự đổi Flow sang mục Video* / *Đã chọn "Thành phần" trong mục Video*.

Lưu ý: đã kiểm trên trang Flow giả dựng lại từ HTML và ảnh chụp bạn gửi (chạy đúng engine Flow thật của app), chưa chạy trên Flow thật. Lần đầu hãy chạy 2–3 video từ ảnh và 2–3 ảnh ở Flow, gửi lại Nhật ký (*Xuất .txt*); nếu vẫn lỗi, gửi kèm tệp trong thư mục *chan-doan-flow*.

## Bản 1.2.1

- **Muse từ chối tạo video từ ảnh → riêng ảnh đó tự sang Google Flow.** Muse trả lời kiểu *"Mình không thể tạo video từ ảnh này."* → app nhận ra ngay (không chờ hết giờ), chuyển **chỉ việc đó** sang tài khoản Flow của bạn để tạo video từ đúng ảnh đó; các ảnh khác vẫn tạo ở Muse như thường. Tài khoản Muse không bị tính lỗi. Nhật ký ghi *🔀 Muse → Flow: #… Muse từ chối tạo video: "…"*.
- **Muse ⇄ Flow: bên nào lỗi thì tự đổi sang bên kia.** Mọi tài khoản Muse của dự án đều lỗi / nghỉ → việc Muse còn lại sang Flow; mọi tài khoản Flow đều lỗi → việc Flow (ảnh **và** video) sang Muse; một việc hỏng ở mọi tài khoản một bên → thử ở bên kia trước khi báo Lỗi. Mỗi việc chỉ đổi bên **một lần** (hỏng cả hai bên thì báo Lỗi, không đẩy qua lại mãi). Bên kia cần có tài khoản đã đăng nhập (hoặc được chọn trong dự án) — "Flow 1" có sẵn mà bạn chưa đăng nhập thì không nhận việc. Công tắc chung ở **Cài đặt → Chạy → Muse ⇄ Flow** (thay công tắc *Flow hỏng hết → Muse* cũ ở mục Google Flow; nếu bạn đã tắt công tắc cũ thì công tắc mới cũng tắt).
- **Sửa lỗi "Tải ảnh lên Flow hỏng: Không tìm thấy ô tải ảnh lên của Flow"** (nhật ký 16/10/2026). Nguyên nhân: cách tải ảnh lên của engine Flow (giống hệt tool Flow cũ 2.8.9) là bấm [+] rồi chờ một ô chọn file nằm sẵn trong trang — giao diện Flow mới không còn ô đó, nên tool cũ cũng sẽ hỏng y như vậy. Giờ engine hỏng thì app tự làm như người: bấm [+] / *Thêm* → tab *Hình ảnh* → *Tải lên*, đưa đúng file ảnh vào hộp chọn file (hộp này không hiện lên màn hình); không có nút đó thì kéo-thả ảnh vào ô nhập prompt. Sau đó app kiểm lại kho Flow; vẫn hỏng thì nhật ký ghi danh sách nút quanh ô nhập (*🔎 Quanh ô nhập Flow: …*) để sửa tiếp, và việc chuyển tài khoản / sang Muse như thường.

Lưu ý: phần mới được kiểm trên trang Muse / Flow giả (dựng theo ảnh bạn gửi), chưa chạy trên muse.ai / Flow thật. Lần đầu hãy chạy 2–3 video từ ảnh ở Flow và gửi lại Nhật ký (*Xuất .txt*); nếu vẫn lỗi tải ảnh, chụp giúp menu [+] của Flow.

## Bản 1.2.0

- **Mỗi dự án chạy được nhiều tài khoản cùng lúc** (Muse, Google Flow, Suno). Bấm nút tài khoản cạnh tên dự án → ô **Chạy cùng lúc** → chọn 2, 3… tài khoản. Tài khoản chính + các tài khoản đầu danh sách dự phòng chạy **song song**, việc chia đều cho nhau (mẻ Flow cũng chia đôi, chia ba). Tài khoản nào lỗi thì nghỉ, tài khoản dự phòng kế tiếp vào thay. Để 1 = như cũ (chỉ tài khoản chính chạy, lỗi mới đổi).
- **Flow hỏng hết tài khoản khi tạo ảnh → tự chuyển sang Muse.** Mọi tài khoản Flow của dự án đều lỗi → dừng Flow cho dự án đó, các ảnh còn lại tự tạo tiếp ở tài khoản Muse của dự án; nhật ký ghi dòng *🔀 Flow: … chuyển … sang Muse*. (Từ 1.2.1 thành công tắc chung *Muse ⇄ Flow* ở Cài đặt → Chạy.)
- **Nhận ra tài khoản Flow lỗi nhanh hơn** (thay cho "Chế độ an toàn", giờ luôn bật):
  - Flow báo "hoạt động bất thường" / "quá nhiều yêu cầu" / hết tín dụng (đọc cả chữ trên thẻ lỗi) → đổi tài khoản **ngay từ lỗi đầu tiên**.
  - Không thấy câu đó: **2 prompt khác nhau hỏng liền nhau** → đổi tài khoản (trước đây phải đủ 3 lỗi trong 5 phút, và khi tắt chế độ an toàn thì phải đợi 2 việc hỏng hết lượt thử lại). Một prompt bị thử lại nhiều lần vẫn tính là một, nên prompt vi phạm chính sách không làm "oan" tài khoản.
  - Tài khoản lỗi nghỉ 15 phút (bị lại thì gấp đôi, tối đa 60 phút), việc của nó chuyển ngay sang tài khoản khác.
  - *Thử lại cùng tài khoản* mặc định còn 1 lần (trước 2) — lỗi là sang tài khoản khác thay vì gõ mãi một tài khoản. Nếu bạn đã tự đặt số khác, app giữ nguyên số của bạn.
- **Bỏ khỏi Cài đặt → Google Flow** (không còn hợp kiểu chạy mới): công tắc *Bật chế độ an toàn* (giờ luôn bật), *trong (phút)*, *Nghỉ tối đa*, *Bị chặn lại thì nghỉ gấp đôi* (giờ tự động), *Giải lao sau mỗi … prompt* và *Giải lao (phút)* (nghỉ giải lao giữ việc đứng chờ trong khi tài khoản khác chạy được).

- **Mục Tài khoản tách riêng Muse / Flow / Suno**: ba thẻ ở đầu danh sách (kèm số tài khoản mỗi nơi), mỗi thẻ chỉ hiện tài khoản và nút *Thêm* của nơi đó; app nhớ thẻ bạn mở lần trước.
- **Sửa theo nhật ký 16/10/2026:**
  - Flow tạo xong mà **tải về bị kẹt** ("Chờ 120s mà Google chưa xuất file" lặp ~16 phút ở cùng một tài khoản): giờ quá **5 phút** chưa tải được là app bỏ, việc chạy lại ở tài khoản khác, và tính là một lỗi của tài khoản đó.
  - Thẻ lỗi Flow ghi "hoạt động bất thường" (Flow 4 trong nhật ký) → đổi tài khoản ngay, không thử lại 3 lần như trước.
  - Muse trả lời **"lỗi 403 / tạo video không khả dụng tại khu vực này"** (Muse 3 trong nhật ký): app nhận ra ngay (không chờ 2 phút), tài khoản đó thôi nhận **video** 60 phút (ảnh vẫn chạy), video chuyển ngay sang tài khoản Muse khác.

Lưu ý: phần mới được kiểm trên trang Muse / Flow giả. Lần đầu hãy chạy vài prompt với 2 tài khoản cùng lúc và xem Nhật ký.

## Bản 1.1.3

- **Sửa lỗi đăng nhập Suno bằng Google** ("Couldn't sign you in — This browser or app may not be secure"): khung đăng nhập Suno giờ dùng cùng kiểu trình duyệt với khung đăng nhập Google Flow (vốn đăng nhập Google được trong app). Nếu Google vẫn từ chối, gửi lại ảnh chụp cho người phát triển.
- **Sửa lỗi khung đăng nhập "treo" đè lên các mục khác**: bấm *Xong, đóng lại*, chuyển sang mục khác hoặc xoá tài khoản thì khung đăng nhập đóng **ngay**; bước kiểm tài khoản chạy ngầm sau đó (trước đây khung nằm đè lên màn hình tới khi kiểm xong, có khi ~25 giây).

## Bản 1.1.2

- **Nhận đúng hộp "Out of Downloads" của Suno** (theo ảnh bạn gửi): tài khoản hết lượt tải thì bấm Download hiện hộp này → app nhận ra ngay, cho tài khoản đó nghỉ 6 giờ và **tạo lại + tải bài ở tài khoản Suno dự phòng**. Nhật ký ghi: *Suno hết lượt tải về: "Out of Downloads — You don't have any downloads left…"*.

## Bản 1.1.1

- **Tải nhạc Suno theo đúng menu thật** (theo ảnh bạn gửi): ⋯ → **Download** → hộp "Download '<tên bài>'" → app tự chọn **MP3** (kể cả khi Suno đang chọn sẵn M4A / WAV) → bấm nút **Download**.
- Hộp Download báo hết lượt tải (nút Download bị khoá, có chữ "limit / upgrade…") → bài được tạo lại ở tài khoản Suno dự phòng; nhật ký chỉ ghi đúng câu Suno báo.

## Bản 1.1.0

- **Mục mới: Tạo nhạc (Suno).** Nút **Tạo nhạc** ở thanh trái, chạy song song với Tạo ảnh / Tạo video trong cùng hàng đợi.
  - Mỗi dòng một prompt mô tả phong cách (vd `lofi chill piano, tiếng mưa nhẹ, 80 bpm`). App mở trang Create của Suno ở chế độ **Advanced**, điền prompt vào ô **Styles**, để trống lời (nhạc không lời), bấm Create.
  - Suno free ra 4 bài mỗi lần: app chỉ xét **2 bài đầu** và tải bản **MP3** của bài **dài hơn**, bằng nút Download của chính Suno.
  - File lưu vào thư mục bạn chọn: trang Tạo nhạc → **Cài đặt nâng cao** → **Thư mục lưu nhạc**. Tên mặc định `{stt}` → `001.mp3`, trùng tên thì thêm (2), không ghi đè.
- **Nhiều tài khoản Suno.** Tài khoản → **Thêm Suno** → **Đăng nhập** (bạn tự đăng nhập suno.com trong app; app không hỏi, không lưu mật khẩu). Có sẵn "Suno 1".
  - Tài khoản báo **hết lượt tải** (hoặc hết credit tạo bài) → bài đó được **tạo lại và tải ở tài khoản Suno dự phòng**. Tài khoản hết lượt nghỉ 6 giờ (nhớ cả khi tắt app); bấm **Kiểm tra** ở tài khoản đó để cho chạy lại sớm.
  - Hết mọi tài khoản Suno còn lượt → hàng chờ tạm dừng, việc về Chờ.
  - Suno hỏi captcha → cửa sổ Suno hiện lên để bạn tự giải (app không giải hộ).
- Cài đặt → Chạy: thêm ô **Chờ tối đa 1 lần tạo nhạc Suno** (mặc định 600 giây).

Lưu ý: phần Suno được kiểm trên trang Suno giả chép theo trang Create và menu Download bạn gửi. Lần đầu hãy chạy 1–2 prompt và xem Nhật ký.
