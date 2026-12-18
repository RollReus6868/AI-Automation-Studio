# Tạo tests/fixture-am-thanh.xlsx giống file skill chia cảnh xuất ở chế độ chỉ ảnh (openpyxl): sheet HUONG DAN đứng ĐẦU
# (app phải tìm đúng sheet AM THANH theo tên), dòng nối / ngắt nhạc, dòng chỉ đích danh file, dòng lỗi, loại viết thường / có dấu,
# hai dòng cùng cụm từ khoá đầu (gom thành một tiếng), số cảnh dạng số.
#   python3 tests/tao-fixture-am-thanh.py
from pathlib import Path
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill

wb = Workbook()
hd = wb.active
hd.title = 'HUONG DAN'
hd.append(['Cột', 'Ý nghĩa'])
hd.append(['loai', 'CHUYEN / NHAN / DAN / SFX / NEN / NOI_NHAC / LANG_NHAC / NGAT_NHAC'])
ws = wb.create_sheet('AM THANH')
ws.append(['scene', 'until', 'vi_tri', 'loai', 'am_thanh', 'tu_khoa', 'muc', 'nghi', 'ghi_chu', 'file'])
for c in ws[1]:
    c.font = Font(bold=True, color='FFFFFF')
    c.fill = PatternFill('solid', fgColor='10B981')
ws.append(['0001', '0005', 'dau', 'NEN', 'Gió nhẹ qua đồng lúa', 'wheat field wind ambience; light breeze field', 'nhe', None, 'Mở đầu', None])
ws.append(['0003', None, 'dau', 'NHAN', 'Boom trầm', 'deep cinematic boom', 'vua', 'long', None, None])
ws.append(['0004', None, 'dau', 'NOI_NHAC', 'Crossfade', None, 'vua', None, 'Ranh giới chặng nhạc', None])
ws.append(['0004', None, 'dau', 'CHUYEN', 'Whoosh nhẹ', 'soft whoosh transition', 'nhe', None, None, None])
ws.append(['0009', None, 'dau', 'chuyen', 'Whoosh nhẹ lần hai', 'soft whoosh transition; swoosh', 'nhe', None, None, None])
ws.append(['0010', None, 'cuoi', 'DAN', 'Riser ngắn', 'short riser', 'nhe', None, None, None])
ws.append(['0012', None, 'dau', 'SFX', 'Cửa gỗ kêu', 'wooden door creak', 'nhe', None, None, None])
ws.append(['0013', None, 'dau', 'SFX', 'Lật trang', 'old book page turn', 'nhe', None, None, 'trang sach cua toi.mp3'])
ws.append(['abc', None, 'dau', 'SFX', 'lỗi số cảnh', 'clock', 'nhe', None, None, None])
ws.append(['0014', None, 'dau', 'BAY', 'loại lạ', 'clock', 'nhe', None, None, None])
ws.append(['0015', None, 'dau', 'SFX', 'thiếu từ khoá', None, 'nhe', None, None, None])
ws.append([16, None, 'dau', 'NHẤN', 'Boom lần hai', 'deep cinematic boom', 'ro', None, None, None])
ws.append(['0020', None, 'dau', 'SFX', 'Quạ kêu xa', 'raven caw distant', 'nhe', None, None, None])
ws.append(['0021', None, 'dau', 'NGAT_NHAC', 'Ngắt nhạc', None, 'vua', 'long', None, None])
out = Path(__file__).with_name('fixture-am-thanh.xlsx')
wb.save(out)
print(out)
