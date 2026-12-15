from django.core.exceptions import ValidationError
from django.utils import timezone
from ..models import Group, Student, Lesson, Attendance, Grade, Discipline
from ..utils.formatters import format_fio
from ..utils.helpers import (
    ALLOWED_FINAL_GRADES,
    ALLOWED_SEMINAR_STATUSES,
    clean_status_value,
    get_canonical_final_control_type,
    is_final_grade_type,
    is_seminar_type,
    normalize_control_type_key,
)


def get_group_gradebook(teacher, discipline_uuid, group_uuid):
    """Сбор и подготовка данных сводной ведомости учебной группы."""
    try:
        group = Group.objects.get(uuid=group_uuid)
    except (Group.DoesNotExist, ValueError, ValidationError):
        raise LookupError("Группа не найдена")

    students_qs = (
        Student.objects.filter(group=group)
        .select_related('physical_person')
        .order_by('physical_person__last_name', 'physical_person__first_name')
    )
    students = [
        {
            'uuid': str(s.uuid),
            'fio': format_fio(s.physical_person),
            'record_book_number': s.record_book_number,
        }
        for s in students_qs
    ]

    try:
        lessons_qs = (
            Lesson.objects.filter(
                discipline__uuid=discipline_uuid,
                group=group,
                teacher=teacher,
            )
            .select_related('discipline')
            .order_by('date_lesson')
        )
        lessons_list = list(lessons_qs)
    except (ValueError, ValidationError):
        raise LookupError("Дисциплина не найдена")

    first_lesson = lessons_list[0] if lessons_list else None
    if first_lesson and getattr(first_lesson, 'discipline', None):
        discipline_name = first_lesson.discipline.name
    else:
        discipline_name = (
            Discipline.objects.filter(uuid=discipline_uuid)
            .values_list('name', flat=True)
            .first()
            or ''
        )

    lessons = []
    for l in lessons_list:
        raw_dt = (
            getattr(l, 'date_lesson', None)
            or getattr(l, 'lesson_date', None)
            or getattr(l, 'date', None)
        )
        lessons.append({
            'uuid': str(l.uuid),
            'control_type': l.control_type,
            'topic': l.topic or '',
            'lesson_date': raw_dt.isoformat() if raw_dt else None,
        })

    student_ids = [s.uuid for s in students_qs]
    lesson_ids = [l.uuid for l in lessons_list]
    grades_map = {str(sid).lower(): {} for sid in student_ids}

    if student_ids and lesson_ids:
        for att in Attendance.objects.filter(
            student__uuid__in=student_ids,
            lesson__uuid__in=lesson_ids,
        ):
            clean_status = clean_status_value(att.status)
            if clean_status:
                grades_map.setdefault(str(att.student_id).lower(), {})[
                    str(att.lesson_id).lower()
                ] = clean_status

        final_lessons = [l for l in lessons_list if is_final_grade_type(l.control_type)]
        if final_lessons:
            grades_qs = Grade.objects.filter(
                student__uuid__in=student_ids,
                discipline__uuid=discipline_uuid,
                teacher=teacher,
            )
            grades_by_key = {}
            for g in grades_qs:
                clean_val = clean_status_value(g.value)
                if clean_val:
                    grades_by_key[
                        (str(g.student_id).lower(), normalize_control_type_key(g.control_type))
                    ] = clean_val

            for s in students_qs:
                s_key = str(s.uuid).lower()
                for l in final_lessons:
                    val = grades_by_key.get(
                        (s_key, normalize_control_type_key(l.control_type))
                    )
                    if val:
                        grades_map.setdefault(s_key, {})[str(l.uuid).lower()] = val

    return {
        'discipline_uuid': str(discipline_uuid),
        'discipline_name': discipline_name,
        'group_uuid': str(group.uuid),
        'group_number': group.group_number,
        'semester_number': group.semester_number,
        'students': students,
        'lessons': lessons,
        'grades': grades_map,
    }


def save_student_grade(teacher, student_uuid, lesson_uuid, value):
    """Валидация и сохранение оценки в 'Оценка' или статуса в 'Посещение'."""
    try:
        student = Student.objects.get(uuid=student_uuid)
        lesson = Lesson.objects.select_related('discipline').get(
            uuid=lesson_uuid,
            teacher=teacher,
        )
    except (Student.DoesNotExist, Lesson.DoesNotExist, ValueError, ValidationError):
        raise LookupError("Студент или занятие не найдены")

    if student.group_id != lesson.group_id:
        raise ValueError("Студент не относится к группе выбранного занятия")

    cleaned_value = (value or '').strip()
    stored_value = cleaned_value if cleaned_value else None

    if is_final_grade_type(lesson.control_type):
        canonical_control_type = get_canonical_final_control_type(lesson.control_type)
        control_types_to_match = {canonical_control_type, lesson.control_type}

        if not stored_value:
            Grade.objects.filter(
                student=student,
                discipline=lesson.discipline,
                control_type__in=control_types_to_match,
            ).delete()
            return {
                'status': 'saved',
                'target': 'Оценка',
                'value': '',
            }

        canonical_grade = ALLOWED_FINAL_GRADES.get(stored_value.lower())
        if not canonical_grade:
            raise ValueError(
                "Недопустимое значение итоговой оценки. Допустимые значения: "
                "Отлично, Хорошо, Удовлетворительно, Неудовлетворительно, "
                "Зачтено, Незачтено, Неаттестован."
            )

        grade_obj = Grade.objects.filter(
            student=student,
            discipline=lesson.discipline,
            control_type__in=control_types_to_match,
        ).first()

        if grade_obj is None:
            grade_obj = Grade.objects.create(
                student=student,
                discipline=lesson.discipline,
                control_type=canonical_control_type,
                teacher=teacher,
                date_assigned=timezone.localdate(),
                value=canonical_grade,
            )
        else:
            grade_obj.control_type = canonical_control_type
            grade_obj.teacher = teacher
            grade_obj.date_assigned = timezone.localdate()
            grade_obj.value = canonical_grade
            grade_obj.save(
                update_fields=['control_type', 'teacher', 'date_assigned', 'value']
            )

        return {
            'status': 'saved',
            'target': 'Оценка',
            'grade_uuid': str(grade_obj.uuid),
            'value': grade_obj.value,
        }

    if is_seminar_type(lesson.control_type) and stored_value is not None:
        canonical_status = ALLOWED_SEMINAR_STATUSES.get(stored_value.lower())
        if not canonical_status:
            raise ValueError(
                "Недопустимый статус посещаемости семинара. "
                "Допустимые значения: Посещено, Не посещено."
            )
        stored_value = canonical_status

    att, created = Attendance.objects.get_or_create(
        student=student,
        lesson=lesson,
        defaults={'status': stored_value},
    )

    if not created:
        att.status = stored_value
        att.save(update_fields=['status'])

    return {
        'status': 'saved',
        'target': 'Посещение',
        'attendance_uuid': str(att.uuid),
        'value': att.status or '',
    }