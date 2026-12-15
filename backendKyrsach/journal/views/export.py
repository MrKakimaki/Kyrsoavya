from django.core.exceptions import ValidationError
from django.http import HttpResponse, JsonResponse
from django.views.decorators.csrf import csrf_exempt
from ..models import Account, Student, Teacher
from ..services.export_service import generate_student_report
from ..utils.helpers import teacher_can_access_student


@csrf_exempt
def teacher_student_export_excel_api(request, student_uuid):
    """Выгрузка индивидуального отчета об успеваемости студента в формате .xlsx."""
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

    try:
        excel_bytes, encoded_filename = generate_student_report(
            teacher=teacher,
            student_uuid=student_uuid,
            discipline_uuid=discipline_uuid,
            student=student,
        )

        response = HttpResponse(
            excel_bytes,
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        )
        response['Content-Disposition'] = f"attachment; filename*=UTF-8''{encoded_filename}"
        return response
    except LookupError as e:
        return JsonResponse({'error': str(e)}, status=404)
    except Exception as e:
        return JsonResponse({'error': str(e)}, status=400)