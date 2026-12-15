import json
from django.http import JsonResponse
from django.contrib.auth.hashers import check_password
from django.views.decorators.csrf import csrf_exempt
from ..models import Account


@csrf_exempt
def login_api(request):
    """Аутентификация пользователя и создание серверной сессии."""
    if request.method != 'POST':
        return JsonResponse({'error': 'Метод не поддерживается'}, status=405)

    try:
        data = json.loads(request.body)
    except json.JSONDecodeError:
        return JsonResponse({'error': 'Некорректный JSON'}, status=400)

    username = (data.get('username') or '').strip()
    password = data.get('password') or ''

    if not username or not password.strip():
        return JsonResponse({'error': 'Заполнены не все обязательные поля'}, status=400)

    account = Account.objects.filter(login=username).first()
    if not account:
        return JsonResponse({'error': 'Пользователь не найден'}, status=400)
    if not account.is_active:
        return JsonResponse({'error': 'Учетная запись заблокирована'}, status=403)
    if not check_password(password, account.password_hash):
        return JsonResponse({'error': 'Неверный пароль'}, status=400)

    request.session['account_uuid'] = str(account.uuid)
    request.session['role'] = account.role

    return JsonResponse({'message': 'Успешная авторизация', 'role': account.role}, status=200)


@csrf_exempt
def logout_api(request):
    """Завершение текущей сессии пользователя."""
    if request.method == 'POST':
        request.session.flush()
        return JsonResponse({'message': 'Успешный выход из системы'}, status=200)
    return JsonResponse({'error': 'Метод не поддерживается'}, status=405)


def check_auth_api(request):
    """Проверка активности и статуса текущей сессии пользователя."""
    if request.method != 'GET':
        return JsonResponse({'error': 'Метод не поддерживается'}, status=405)

    account_uuid = request.session.get('account_uuid')
    if not account_uuid:
        return JsonResponse({'is_authenticated': False}, status=200)

    try:
        account = Account.objects.get(uuid=account_uuid, is_active=True)
        return JsonResponse(
            {'is_authenticated': True, 'login': account.login, 'role': account.role},
            status=200,
        )
    except Account.DoesNotExist:
        request.session.flush()
        return JsonResponse({'is_authenticated': False}, status=200)