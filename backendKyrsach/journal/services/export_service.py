from io import BytesIO
from urllib.parse import quote
from django.core.exceptions import ValidationError
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side

from ..models import Discipline, Student
from ..utils.formatters import format_fio, format_group_display
from ..utils.helpers import build_student_records_for_teacher, is_seminar_type


def generate_student_report(teacher, student_uuid, discipline_uuid=None, student=None):
    """Генерация индивидуального Excel-отчета (.xlsx) об успеваемости студента."""
    if student is None:
        try:
            student = Student.objects.select_related(
                'group', 'group__department', 'physical_person'
            ).get(uuid=student_uuid)
        except (Student.DoesNotExist, ValueError, ValidationError):
            raise LookupError("Студент не найден")

    records = build_student_records_for_teacher(teacher, student, discipline_uuid)

    seminar_records = [r for r in records if is_seminar_type(r.get('control_type'))]
    if seminar_records:
        attended_count = sum(
            1
            for r in seminar_records
            if (r.get('value') or '').strip().lower() in ('посещено', '1', 'true', 'да', '+')
        )
        attendance_pct = round((attended_count / len(seminar_records)) * 100, 1)
        attendance_str = f'{attendance_pct}% ({attended_count} из {len(seminar_records)})'
    else:
        attendance_str = '—'

    fio = format_fio(student.physical_person) or 'Студент'
    record_book = student.record_book_number or '—'
    group_display = format_group_display(student.group) or '—'

    wb = Workbook()
    ws = wb.active
    ws.title = 'Успеваемость'

    title_font = Font(name='Calibri', size=14, bold=True)
    meta_label_font = Font(name='Calibri', size=11, bold=True)
    meta_val_font = Font(name='Calibri', size=11)
    header_font = Font(name='Calibri', size=11, bold=True, color='FFFFFF')
    header_fill = PatternFill(start_color='2F5597', end_color='2F5597', fill_type='solid')
    cell_font = Font(name='Calibri', size=11)
    thin_side = Side(style='thin', color='D9D9D9')
    border = Border(left=thin_side, right=thin_side, top=thin_side, bottom=thin_side)

    ws['A1'] = 'Выписка об успеваемости студента'
    ws['A1'].font = title_font
    ws.merge_cells('A1:E1')

    meta_rows = [
        ('Студент:', fio),
        ('№ зачетной книжки:', str(record_book)),
        ('Группа:', group_display),
    ]
    if discipline_uuid:
        disc_name = (
            records[0]['discipline_name']
            if records and records[0]['discipline_name']
            else (
                Discipline.objects.filter(uuid=discipline_uuid)
                .values_list('name', flat=True)
                .first()
                or ''
            )
        )
        if disc_name:
            meta_rows.append(('Дисциплина:', disc_name))
    meta_rows.append(('Посещаемость семинаров:', attendance_str))

    current_row = 3
    for label, val in meta_rows:
        ws.cell(row=current_row, column=1, value=label).font = meta_label_font
        ws.cell(row=current_row, column=2, value=val).font = meta_val_font
        current_row += 1

    table_start_row = current_row + 1
    headers = ['№', 'Дисциплина', 'Контрольное мероприятие', 'Дата проведения', 'Оценка / статус']

    for col_idx, header_text in enumerate(headers, start=1):
        cell = ws.cell(row=table_start_row, column=col_idx, value=header_text)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
        cell.border = border
    ws.row_dimensions[table_start_row].height = 24

    if not records:
        empty_cell = ws.cell(row=table_start_row + 1, column=1, value='Нет записей')
        empty_cell.font = cell_font
        ws.merge_cells(
            start_row=table_start_row + 1,
            start_column=1,
            end_row=table_start_row + 1,
            end_column=5,
        )
    else:
        for idx, rec in enumerate(records, start=1):
            row_num = table_start_row + idx
            event_title = (
                f"{rec['control_type']} — {rec['topic']}"
                if rec['topic']
                else rec['control_type']
            )
            date_str = rec['lesson_date'].strftime('%d.%m.%Y') if rec['lesson_date'] else '—'
            grade_str = rec['value'] if rec['value'] else 'Не выставлено'

            row_values = [idx, rec['discipline_name'] or '—', event_title, date_str, grade_str]
            for col_idx, value in enumerate(row_values, start=1):
                c = ws.cell(row=row_num, column=col_idx, value=value)
                c.font = cell_font
                c.border = border
                c.alignment = Alignment(
                    horizontal='center' if col_idx in (1, 4, 5) else 'left',
                    vertical='center',
                    wrap_text=True,
                )

    for col_letter, width in {'A': 24, 'B': 32, 'C': 38, 'D': 18, 'E': 20}.items():
        ws.column_dimensions[col_letter].width = width

    output = BytesIO()
    wb.save(output)
    output.seek(0)

    safe_filename = f"Успеваемость_{fio.replace(' ', '_')}.xlsx"
    encoded_filename = quote(safe_filename)

    return output.getvalue(), encoded_filename