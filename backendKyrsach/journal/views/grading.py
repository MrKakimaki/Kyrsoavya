import json
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from ..models import Account, Teacher
from ..services.grading_service import get_group_gradebook, save_student_grade


def teacher_group_gradebook_api(request, discipline_uuid, group_uuid):
    """Получение матрицы успеваемости и посещаемости группы."""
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
        data = get_group_gradebook(teacher, discipline_uuid, group_uuid)
        return JsonResponse(data, status=200)
    except LookupError as e:
        return JsonResponse({'error': str(e)}, status=404)
    except ValueError as e:
        return JsonResponse({'error': str(e)}, status=400)
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)


@csrf_exempt
def save_grade_api(request):
    """Сохранение отметки посещаемости, текущего контроля или итоговой оценки."""
    if request.method != 'POST':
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
        data = json.loads(request.body)
        student_uuid = data.get('student_uuid')
        lesson_uuid = data.get('lesson_uuid')
        value = (data.get('value') or '').strip()

        if not all([student_uuid, lesson_uuid]):
            return JsonResponse({'error': 'Не указаны студент или занятие'}, status=400)

        result = save_student_grade(teacher, student_uuid, lesson_uuid, value)
        return JsonResponse(result, status=200)
    except LookupError as e:
        return JsonResponse({'error': str(e)}, status=404)
    except ValueError as e:
        return JsonResponse({'error': str(e)}, status=400)
    except json.JSONDecodeError:
        return JsonResponse({'error': 'Некорректный JSON'}, status=400)
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)