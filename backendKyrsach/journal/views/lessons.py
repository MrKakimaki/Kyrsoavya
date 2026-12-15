import json
from datetime import datetime
from django.conf import settings
from django.core.exceptions import ValidationError
from django.http import JsonResponse
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from django.views.decorators.csrf import csrf_exempt
from ..models import Account, Teacher, Discipline, Group, Lesson, TeacherAssignment


def teacher_disciplines_api(request):
    """Получение перечня дисциплин и закрепленных групп текущего преподавателя."""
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

    assignments = (
        TeacherAssignment.objects
        .filter(teacher=teacher)
        .select_related('discipline', 'discipline__department', 'group')
    )
    disciplines_map = {}
    for item in assignments:
        disc = item.discipline
        disc_id = str(disc.uuid)
        if disc_id not in disciplines_map:
            disciplines_map[disc_id] = {
                'uuid': disc_id,
                'name': disc.name,
                'department_name': disc.department.name if getattr(disc, 'department', None) else None,
                'groups': [],
            }
        if getattr(item, 'group', None):
            disciplines_map[disc_id]['groups'].append({
                'uuid': str(item.group.uuid),
                'group_number': item.group.group_number,
                'semester_number': item.group.semester_number,
            })
    return JsonResponse(list(disciplines_map.values()), safe=False, status=200)


@csrf_exempt
def create_lesson_api(request):
    """Создание учебного занятия или контрольного мероприятия (только для администратора)."""
    if request.method != 'POST':
        return JsonResponse({'error': 'Метод не поддерживается'}, status=405)
    if not request.session.get('account_uuid'):
        return JsonResponse({'error': 'Пользователь не авторизован'}, status=401)
    if request.session.get('role') != 'Администратор':
        return JsonResponse({'error': 'Доступ запрещен'}, status=403)

    try:
        data = json.loads(request.body)
        discipline_uuid = data.get('discipline_uuid')
        group_uuid = data.get('group_uuid')
        teacher_uuid = data.get('teacher_uuid')
        raw_date = data.get('date_lesson') or data.get('lesson_date') or ''
        date_lesson_raw = str(raw_date).strip()
        control_type = (data.get('control_type') or '').strip()
        topic = (data.get('topic') or '').strip()

        if not all([discipline_uuid, group_uuid, teacher_uuid, date_lesson_raw, control_type]):
            return JsonResponse({'error': 'Заполнены не все обязательные поля'}, status=400)

        try:
            discipline = Discipline.objects.get(uuid=discipline_uuid)
        except (Discipline.DoesNotExist, ValueError, ValidationError):
            return JsonResponse({'error': 'Дисциплина не найдена'}, status=404)
        try:
            group = Group.objects.get(uuid=group_uuid)
        except (Group.DoesNotExist, ValueError, ValidationError):
            return JsonResponse({'error': 'Группа не найдена'}, status=404)
        try:
            teacher = Teacher.objects.get(uuid=teacher_uuid)
        except (Teacher.DoesNotExist, ValueError, ValidationError):
            return JsonResponse({'error': 'Преподаватель не найден'}, status=404)

        lesson_dt = parse_datetime(date_lesson_raw)
        if lesson_dt is None:
            try:
                lesson_dt = datetime.fromisoformat(date_lesson_raw)
            except ValueError:
                return JsonResponse({'error': 'Некорректный формат даты'}, status=400)

        if getattr(settings, 'USE_TZ', False) and timezone.is_naive(lesson_dt):
            lesson_dt = timezone.make_aware(lesson_dt, timezone.get_current_timezone())

        lesson = Lesson.objects.create(
            discipline=discipline,
            group=group,
            teacher=teacher,
            date_lesson=lesson_dt,
            control_type=control_type,
            topic=topic if topic else None,
        )
        return JsonResponse(
            {'message': 'Занятие успешно создано!', 'lesson_uuid': str(lesson.uuid)},
            status=201,
        )
    except json.JSONDecodeError:
        return JsonResponse({'error': 'Некорректный JSON'}, status=400)
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)


def teacher_discipline_groups_api(request, discipline_uuid):
    """Получение списка групп преподавателя по выбранной дисциплине."""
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

    assignments = (
        TeacherAssignment.objects
        .filter(teacher=teacher, discipline__uuid=discipline_uuid)
        .select_related('group', 'discipline')
    )
    first = assignments.first()
    discipline_name = first.discipline.name if first and getattr(first, 'discipline', None) else ''

    groups_map = {}
    for item in assignments:
        grp = getattr(item, 'group', None)
        if grp:
            grp_id = str(grp.uuid)
            if grp_id not in groups_map:
                groups_map[grp_id] = {
                    'uuid': grp_id,
                    'group_number': grp.group_number,
                    'semester_number': grp.semester_number,
                }

    return JsonResponse(
        {
            'discipline_uuid': str(discipline_uuid),
            'discipline_name': discipline_name,
            'groups': list(groups_map.values()),
        },
        status=200,
    )