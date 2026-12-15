import json
from django.core.exceptions import ValidationError
from django.db import transaction
from django.http import JsonResponse
from django.contrib.auth.hashers import make_password
from django.views.decorators.csrf import csrf_exempt
from ..models import Account, PhysicalPerson, Teacher, Department
from ..utils.formatters import format_fio


@csrf_exempt
def create_teacher_api(request):
    """Регистрация нового преподавателя (только для администратора)."""
    if request.method != 'POST':
        return JsonResponse({'error': 'Метод не поддерживается'}, status=405)
    if not request.session.get('account_uuid'):
        return JsonResponse({'error': 'Пользователь не авторизован'}, status=401)
    if request.session.get('role') != 'Администратор':
        return JsonResponse({'error': 'Доступ запрещен'}, status=403)

    try:
        data = json.loads(request.body)
    except json.JSONDecodeError:
        return JsonResponse({'error': 'Некорректный JSON'}, status=400)

    last_name = (data.get('last_name') or '').strip()
    first_name = (data.get('first_name') or '').strip()
    middle_name = (data.get('middle_name') or '').strip()
    login = (data.get('login') or '').strip()
    password = data.get('password') or ''
    department_uuid = data.get('department_uuid')
    academic_degree = (data.get('academic_degree') or '').strip()

    if not all([last_name, first_name, login, password.strip(), department_uuid]):
        return JsonResponse({'error': 'Заполнены не все обязательные поля'}, status=400)

    if Account.objects.filter(login=login).exists():
        return JsonResponse({'error': 'Пользователь с таким логином уже существует'}, status=400)

    try:
        department = Department.objects.get(uuid=department_uuid)
    except (Department.DoesNotExist, ValueError, ValidationError):
        return JsonResponse({'error': 'Указанная кафедра не найдена'}, status=404)

    try:
        with transaction.atomic():
            person = PhysicalPerson.objects.create(
                last_name=last_name,
                first_name=first_name,
                middle_name=middle_name if middle_name else None,
            )
            account = Account.objects.create(
                login=login,
                password_hash=make_password(password),
                role='Преподаватель',
                is_active=True,
            )
            teacher = Teacher.objects.create(
                physical_person=person,
                department=department,
                account=account,
                academic_degree=academic_degree if academic_degree else None,
            )
        return JsonResponse(
            {'message': 'Преподаватель успешно создан', 'teacher_uuid': str(teacher.uuid)},
            status=201,
        )
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)


def get_teachers_api(request):
    """Получение списка преподавателей для административных форм."""
    if request.method != 'GET':
        return JsonResponse({'error': 'Метод не поддерживается'}, status=405)
    if not request.session.get('account_uuid'):
        return JsonResponse({'error': 'Пользователь не авторизован'}, status=401)
    if request.session.get('role') != 'Администратор':
        return JsonResponse({'error': 'Доступ запрещен'}, status=403)

    teachers = Teacher.objects.select_related('physical_person', 'department')
    result = []
    for t in teachers:
        result.append({
            'uuid': str(t.uuid),
            'fio': format_fio(t.physical_person),
            'academic_degree': getattr(t, 'academic_degree', ''),
            'department_name': getattr(t.department, 'name', '') if getattr(t, 'department', None) else '',
        })
    return JsonResponse(result, safe=False, status=200)