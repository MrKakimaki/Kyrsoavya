import json
from django.core.exceptions import ValidationError
from django.db import transaction
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from ..models import Department, Group, Discipline, Teacher, TeacherAssignment


def get_departments_api(request):
    """Получение списка кафедр для авторизованных пользователей."""
    if request.method != 'GET':
        return JsonResponse({'error': 'Метод не поддерживается'}, status=405)
    if not request.session.get('account_uuid'):
        return JsonResponse({'error': 'Пользователь не авторизован'}, status=401)

    departments = Department.objects.all().values('uuid', 'name', 'faculty')
    return JsonResponse(list(departments), safe=False, status=200)


def get_groups_api(request):
    """Получение списка учебных групп."""
    if request.method != 'GET':
        return JsonResponse({'error': 'Метод не поддерживается'}, status=405)
    if not request.session.get('account_uuid'):
        return JsonResponse({'error': 'Пользователь не авторизован'}, status=401)

    groups = Group.objects.all().values('uuid', 'group_number', 'semester_number')
    return JsonResponse(list(groups), safe=False, status=200)


@csrf_exempt
def create_group_api(request):
    """Создание учебной группы (только для администратора)."""
    if request.method != 'POST':
        return JsonResponse({'error': 'Метод не поддерживается'}, status=405)
    if not request.session.get('account_uuid'):
        return JsonResponse({'error': 'Пользователь не авторизован'}, status=401)
    if request.session.get('role') != 'Администратор':
        return JsonResponse({'error': 'Доступ запрещен'}, status=403)

    try:
        data = json.loads(request.body)
        group_number = data.get('group_number')
        department_uuid = data.get('department_uuid')
        semester_number = data.get('semester_number')

        if group_number in (None, '') or not department_uuid or semester_number in (None, ''):
            return JsonResponse({'error': 'Заполнены не все обязательные поля'}, status=400)

        group_number = int(group_number)
        semester_number = int(semester_number)

        if group_number <= 0:
            return JsonResponse({'error': 'Номер группы должен быть положительным числом'}, status=400)
        if semester_number not in range(1, 13):
            return JsonResponse({'error': 'Номер семестра должен быть от 1 до 12'}, status=400)
        if Group.objects.filter(group_number=group_number).exists():
            return JsonResponse({'error': 'Группа с таким номером уже существует'}, status=400)

        try:
            department = Department.objects.get(uuid=department_uuid)
        except (Department.DoesNotExist, ValueError, ValidationError):
            return JsonResponse({'error': 'Указанная кафедра не найдена'}, status=404)

        group = Group.objects.create(
            group_number=group_number,
            department=department,
            semester_number=semester_number,
        )
        return JsonResponse(
            {'message': 'Учебная группа успешно создана!', 'group_uuid': str(group.uuid)},
            status=201,
        )
    except (json.JSONDecodeError, TypeError, ValueError):
        return JsonResponse({'error': 'Некорректные данные запроса'}, status=400)
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)


def get_disciplines_api(request):
    """Получение списка дисциплин (опционально с фильтром по группе)."""
    if request.method != 'GET':
        return JsonResponse({'error': 'Метод не поддерживается'}, status=405)
    if not request.session.get('account_uuid'):
        return JsonResponse({'error': 'Пользователь не авторизован'}, status=401)
    if request.session.get('role') != 'Администратор':
        return JsonResponse({'error': 'Доступ запрещен. Требуются права администратора.'}, status=403)

    group_uuid = (request.GET.get('group_uuid') or '').strip()

    if group_uuid:
        try:
            discipline_ids = (
                TeacherAssignment.objects
                .filter(group__uuid=group_uuid)
                .values_list('discipline_id', flat=True)
            )
            disciplines_qs = Discipline.objects.filter(uuid__in=discipline_ids)
        except (ValueError, ValidationError):
            return JsonResponse({'error': 'Некорректный UUID группы'}, status=400)
    else:
        disciplines_qs = Discipline.objects.all()

    disciplines = list(disciplines_qs.values('uuid', 'name'))
    for d in disciplines:
        d['uuid'] = str(d['uuid'])

    return JsonResponse(disciplines, safe=False, status=200)


@csrf_exempt
def create_discipline_api(request):
    """Создание дисциплины с назначением преподавателя и группы."""
    if request.method != 'POST':
        return JsonResponse({'error': 'Метод не поддерживается'}, status=405)
    if not request.session.get('account_uuid'):
        return JsonResponse({'error': 'Пользователь не авторизован'}, status=401)
    if request.session.get('role') != 'Администратор':
        return JsonResponse({'error': 'Доступ запрещен'}, status=403)

    try:
        data = json.loads(request.body)
        name = (data.get('name') or '').strip()
        department_uuid = data.get('department_uuid')
        teacher_uuid = data.get('teacher_uuid')
        group_uuid = data.get('group_uuid')

        if not name or not department_uuid or not teacher_uuid or not group_uuid:
            return JsonResponse(
                {'error': 'Укажите название дисциплины, кафедру, преподавателя и группу'},
                status=400,
            )

        try:
            department = Department.objects.get(uuid=department_uuid)
        except (Department.DoesNotExist, ValueError, ValidationError):
            return JsonResponse({'error': 'Кафедра не найдена'}, status=404)

        try:
            teacher = Teacher.objects.get(uuid=teacher_uuid)
        except (Teacher.DoesNotExist, ValueError, ValidationError):
            return JsonResponse({'error': 'Преподаватель не найден'}, status=404)

        try:
            group = Group.objects.get(uuid=group_uuid)
        except (Group.DoesNotExist, ValueError, ValidationError):
            return JsonResponse({'error': 'Группа не найдена'}, status=404)

        with transaction.atomic():
            discipline = Discipline.objects.create(name=name, department=department)
            TeacherAssignment.objects.create(
                teacher=teacher,
                discipline=discipline,
                group=group,
            )

        return JsonResponse(
            {
                'message': 'Дисциплина создана и закреплена за группой и преподавателем!',
                'discipline_uuid': str(discipline.uuid),
            },
            status=201,
        )
    except json.JSONDecodeError:
        return JsonResponse({'error': 'Некорректный JSON'}, status=400)
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)