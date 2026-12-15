from django.core.management.base import BaseCommand
from django.contrib.auth.hashers import make_password
from journal.models import PhysicalPerson, Account, Administrator

class Command(BaseCommand):
    help = 'Создает учетную запись администратора с привязанным физическим лицом'

    def add_arguments(self, parser):
        parser.add_argument('--login', type=str, required=True, help='Логин администратора')
        parser.add_argument('--password', type=str, required=True, help='Пароль администратора')
        parser.add_argument('--lastname', type=str, required=True, help='Фамилия')
        parser.add_argument('--firstname', type=str, required=True, help='Имя')
        parser.add_argument('--middlename', type=str, default='', help='Отчество (опционально)')

    def handle(self, *args, **options):
        login = options['login']
        password = options['password']

        if Account.objects.filter(login=login).exists():
            self.stdout.write(self.style.ERROR(f"Ошибка: Пользователь с логином '{login}' уже существует!"))
            return

        try:
            person = PhysicalPerson.objects.create(
                last_name=options['lastname'],
                first_name=options['firstname'],
                middle_name=options['middlename'] if options['middlename'] else None
            )

            account = Account.objects.create(
                login=login,
                password_hash=make_password(password),
                role='Администратор',
                is_active=True
            )

            Administrator.objects.create(
                physical_person=person,
                account=account
            )

            self.stdout.write(self.style.SUCCESS(
                f"Успешно создан администратор!\nЛогин: {login}\nПароль: {password}"
            ))

        except Exception as e:
            self.stdout.write(self.style.ERROR(f"Произошла ошибка при создании администратора: {str(e)}"))