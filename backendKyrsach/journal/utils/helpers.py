from ..models import Lesson, Attendance, Grade, TeacherAssignment

FINAL_GRADE_CANONICAL_MAP = {
    'зачет': 'Зачет',
    'экзамен': 'Экзамен',
    'курсовая работа': 'Курсовая работа',
    'распределенный экзамен': 'Распределенный экзамен',
    'распределенный зачет': 'Распределенный зачет',
}

ALLOWED_FINAL_GRADES = {
    'неудовлетворительно': 'Неудовлетворительно',
    'удовлетворительно': 'Удовлетворительно',
    'хорошо': 'Хорошо',
    'отлично': 'Отлично',
    'зачтено': 'Зачтено',
    'незачтено': 'Незачтено',
    'неаттестован': 'Неаттестован',
}

ALLOWED_SEMINAR_STATUSES = {
    'посещено': 'Посещено',
    'не посещено': 'Не посещено',
}


def normalize_control_type_key(control_type):
    """Нормализация вида контроля для сопоставления (регистр, пробелы, е/ё)."""
    return (control_type or '').strip().lower().replace('ё', 'е')


def is_final_grade_type(control_type):
    """Проверка, относится ли вид контроля к итоговой/аттестационной оценке."""
    return normalize_control_type_key(control_type) in FINAL_GRADE_CANONICAL_MAP


def get_canonical_final_control_type(control_type):
    """Получение канонического названия итогового контроля для таблицы Оценка."""
    return FINAL_GRADE_CANONICAL_MAP.get(normalize_control_type_key(control_type))


def is_seminar_type(control_type):
    """Проверка, является ли занятие семинаром."""
    return normalize_control_type_key(control_type) in ('семинар', 'seminar')


def clean_status_value(raw_status):
    """Очистка значения статуса посещаемости/оценки."""
    if raw_status is None:
        return ''
    text = str(raw_status).strip()
    if not text or text.upper() == 'NULL':
        return ''
    return text


def teacher_can_access_student(teacher, student, discipline_uuid=None):
    """Проверка, закреплен ли преподаватель за группой студента (и дисциплиной)."""
    if not student.group_id:
        return False

    assignment_qs = TeacherAssignment.objects.filter(
        teacher=teacher,
        group=student.group,
    )
    lesson_qs = Lesson.objects.filter(
        teacher=teacher,
        group=student.group,
    )

    if discipline_uuid:
        assignment_qs = assignment_qs.filter(discipline__uuid=discipline_uuid)
        lesson_qs = lesson_qs.filter(discipline__uuid=discipline_uuid)

    return assignment_qs.exists() or lesson_qs.exists()


def build_student_records_for_teacher(teacher, student, discipline_uuid=None):
    """Построение хронологического списка записей успеваемости и посещаемости студента."""
    lessons_qs = Lesson.objects.filter(teacher=teacher)

    if student.group_id:
        lessons_qs = lessons_qs.filter(group=student.group)

    if discipline_uuid:
        lessons_qs = lessons_qs.filter(discipline__uuid=discipline_uuid)

    lessons_qs = lessons_qs.select_related('discipline').order_by('date_lesson')
    lessons_list = list(lessons_qs)

    att_by_lesson = {}
    lesson_ids = [l.uuid for l in lessons_list]

    if lesson_ids:
        attendances = Attendance.objects.filter(
            student=student,
            lesson__uuid__in=lesson_ids,
        )
        for att in attendances:
            clean_val = clean_status_value(att.status)
            if clean_val:
                att_by_lesson[str(att.lesson_id).lower()] = clean_val

    grades_by_key = {}
    if any(is_final_grade_type(l.control_type) for l in lessons_list):
        grades_qs = Grade.objects.filter(student=student, teacher=teacher)
        if discipline_uuid:
            grades_qs = grades_qs.filter(discipline__uuid=discipline_uuid)
        for g in grades_qs:
            clean_val = clean_status_value(g.value)
            if clean_val:
                key = (
                    str(g.discipline_id).lower(),
                    normalize_control_type_key(g.control_type),
                )
                grades_by_key[key] = clean_val

    records = []
    for l in lessons_list:
        raw_dt = (
            getattr(l, 'date_lesson', None)
            or getattr(l, 'lesson_date', None)
            or getattr(l, 'date', None)
        )
        if is_final_grade_type(l.control_type):
            val = grades_by_key.get(
                (
                    str(l.discipline_id).lower(),
                    normalize_control_type_key(l.control_type),
                ),
                '',
            )
        else:
            val = att_by_lesson.get(str(l.uuid).lower(), '')

        records.append({
            'lesson_uuid': str(l.uuid),
            'discipline_name': l.discipline.name if getattr(l, 'discipline', None) else '',
            'control_type': l.control_type,
            'topic': l.topic or '',
            'lesson_date': raw_dt,
            'value': val,
        })

    return records