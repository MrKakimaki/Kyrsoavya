import json
from django.core.exceptions import ValidationError
from django.db import transaction
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from ..models import (
    Student,
    Group,
    PhysicalPerson,
    Account,
    Teacher,
    Discipline,
    Note,
    TeacherAssignment,
    Lesson,
)
from ..utils.formatters import format_fio, format_group_display
from ..utils.helpers import build_student_records_for_teacher, teacher_can_access_student


@csrf_exempt
def create_student_api(request):
    """Добавление карточки студента с привязкой к группе (только для администратора)."""
    if request.method != 'POST':
        return JsonResponse({'error': 'Метод не поддерживается'}, status=405)
    if not request.session.get('account_uuid'):
        return JsonResponse({'error': 'Пользователь не авторизован'}, status=401)
    if request.session.get('role') != 'Администратор':
        return JsonResponse({'error': 'Доступ запрещен'}, status=403)

    try:
        data = json.loads(request.body)
        last_name = (data.get('last_name') or '').strip()
        first_name = (data.get('first_name') or '').strip()
        middle_name = (data.get('middle_name') or '').strip()
        record_book_number = (data.get('record_book_number') or '').strip()
        group_uuid = data.get('group_uuid')

        if not all([last_name, first_name, record_book_number, group_uuid]):
            return JsonResponse({'error': 'Заполнены не все обязательные поля'}, status=400)
        if Student.objects.filter(record_book_number=record_book_number).exists():
            return JsonResponse(
                {'error': 'Студент с таким номером зачетной книжки уже существует'},
                status=400,
            )

        try:
            group = Group.objects.get(uuid=group_uuid)
        except (Group.DoesNotExist, ValueError, ValidationError):
            return JsonResponse({'error': 'Указанная группа не найдена'}, status=404)

        with transaction.atomic():
            person = PhysicalPerson.objects.create(
                last_name=last_name,
                first_name=first_name,
                middle_name=middle_name if middle_name else None,
            )
            student = Student.objects.create(
                physical_person=person,
                group=group,
                record_book_number=record_book_number,
            )

        return JsonResponse(
            {'message': 'Студент успешно добавлен!', 'student_uuid': str(student.uuid)},
            status=201,
        )
    except json.JSONDecodeError:
        return JsonResponse({'error': 'Некорректный JSON'}, status=400)
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)


def teacher_student_detail_api(request, student_uuid):
    """Получение данных карточки студента, успеваемости и заметок преподавателя."""
    if request.method != 'GET':
        return JsonResponse({'error': 'Метод не поддерживается'}, status=405)
    account_uuid = request.session.get('account_uuid')
    if not account_uuid:
        return JsonResponse({'error': 'Пользователь не авторизован'}, status=401)
    if request.session.get('role') != 'Преподаватель':
        return JsonResponse({'error': 'Доступ запрещен'}, status=403)

    try:
        account = Account.objects.get(uuid=account_uuid, is_active=True)
        teacher = Teacher.objects.get(account=account)
    except (Account.DoesNotExist, Teacher.DoesNotExist):
        return JsonResponse({'error': 'Профиль преподавателя не найден'}, status=404)

    try:
        student = Student.objects.select_related(
            'group', 'group__department', 'physical_person'
        ).get(uuid=student_uuid)
    except (Student.DoesNotExist, ValueError, ValidationError):
        return JsonResponse({'error': 'Студент не найден'}, status=404)

    discipline_uuid = (request.GET.get('discipline_uuid') or '').strip() or None

    try:
        if not teacher_can_access_student(teacher, student, discipline_uuid):
            return JsonResponse({'error': 'Доступ запрещен'}, status=403)
    except (ValueError, ValidationError):
        return JsonResponse({'error': 'Некорректный UUID дисциплины'}, status=400)

    records = build_student_records_for_teacher(teacher, student, discipline_uuid)

    notes_qs = (
        Note.objects
        .filter(student=student, teacher=teacher)
        .select_related('discipline')
        .order_by('-created_at')
    )
    if discipline_uuid:
        notes_qs = notes_qs.filter(discipline__uuid=discipline_uuid)

    notes = [
        {
            'uuid': str(n.uuid),
            'discipline_uuid': str(n.discipline.uuid) if n.discipline_id else None,
            'discipline_name': n.discipline.name if getattr(n, 'discipline', None) else '',
            'text': n.text,
            'created_at': n.created_at.isoformat() if n.created_at else None,
        }
        for n in notes_qs
    ]

    return JsonResponse({
        'student_uuid': str(student.uuid),
        'fio': format_fio(student.physical_person),
        'record_book_number': student.record_book_number,
        'group_uuid': str(student.group.uuid) if student.group else None,
        'group_number': student.group.group_number if student.group else '',
        'group_display': format_group_display(student.group),
        'semester_number': student.group.semester_number if student.group else '',
        'records': records,
        'notes': notes,
    }, status=200)


@csrf_exempt
def create_student_note_api(request, student_uuid):
    """Сохранение новой педагогической заметки преподавателя о студенте."""
    if request.method != 'POST':
        return JsonResponse({'error': 'Метод не поддерживается'}, status=405)

    account_uuid = request.session.get('account_uuid')
    if not account_uuid:
        return JsonResponse({'error': 'Пользователь не авторизован'}, status=401)

    if request.session.get('role') != 'Преподаватель':
        return JsonResponse(
            {'error': 'Доступ запрещен. Доступно только для преподавателей.'},
            status=403,
        )

    try:
        account = Account.objects.get(uuid=account_uuid, is_active=True)
        teacher = Teacher.objects.get(account=account)
    except (Account.DoesNotExist, Teacher.DoesNotExist):
        return JsonResponse({'error': 'Профиль преподавателя не найден'}, status=404)

    try:
        data = json.loads(request.body)
        text = (data.get('text') or '').strip()
        discipline_uuid = data.get('discipline_uuid')

        if not text:
            return JsonResponse({'error': 'Текст заметки не может быть пустым'}, status=400)
        if not discipline_uuid:
            return JsonResponse({'error': 'Не указана дисциплина для заметки'}, status=400)

        student = Student.objects.get(uuid=student_uuid)
        discipline = Discipline.objects.get(uuid=discipline_uuid)

        if not teacher_can_access_student(teacher, student):
            return JsonResponse({'error': 'Доступ запрещен'}, status=403)

        teaches_discipline = (
            TeacherAssignment.objects.filter(teacher=teacher, discipline=discipline).exists()
            or Lesson.objects.filter(teacher=teacher, discipline=discipline).exists()
        )
        if not teaches_discipline:
            return JsonResponse({'error': 'Дисциплина не закреплена за преподавателем'}, status=403)

        note = Note.objects.create(
            student=student,
            teacher=teacher,
            discipline=discipline,
            text=text,
            created_at=timezone.now(),
        )

        return JsonResponse({
            'uuid': str(note.uuid),
            'discipline_uuid': str(discipline.uuid),
            'discipline_name': discipline.name,
            'text': note.text,
            'created_at': note.created_at.isoformat(),
        }, status=201)

    except (Student.DoesNotExist, Discipline.DoesNotExist, ValueError, ValidationError):
        return JsonResponse({'error': 'Студент или дисциплина не найдены'}, status=404)
    except json.JSONDecodeError:
        return JsonResponse({'error': 'Некорректный JSON'}, status=400)
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)


@csrf_exempt
def delete_student_note_api(request, note_uuid):
    """Удаление заметки, созданной текущим преподавателем."""
    if request.method != 'DELETE':
        return JsonResponse({'error': 'Метод не поддерживается'}, status=405)

    account_uuid = request.session.get('account_uuid')
    if not account_uuid:
        return JsonResponse({'error': 'Пользователь не авторизован'}, status=401)

    if request.session.get('role') != 'Преподаватель':
        return JsonResponse({'error': 'Доступ запрещен'}, status=403)

    try:
        account = Account.objects.get(uuid=account_uuid, is_active=True)
        teacher = Teacher.objects.get(account=account)
        note = Note.objects.get(uuid=note_uuid, teacher=teacher)
        note.delete()
        return JsonResponse({'status': 'deleted'}, status=200)
    except (Account.DoesNotExist, Teacher.DoesNotExist):
        return JsonResponse({'error': 'Профиль преподавателя не найден'}, status=404)
    except (Note.DoesNotExist, ValueError, ValidationError):
        return JsonResponse({'error': 'Заметка не найдена'}, status=404)