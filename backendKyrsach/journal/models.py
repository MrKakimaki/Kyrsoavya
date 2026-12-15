import uuid
from django.db import models


class PhysicalPerson(models.Model):
    """Персональные данные физического лица."""

    uuid = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    last_name = models.TextField(db_column='фамилия')
    first_name = models.TextField(db_column='имя')
    middle_name = models.TextField(db_column='отчество', blank=True, null=True)

    class Meta:
        managed = False
        db_table = 'Физическое_лицо'


class Account(models.Model):
    """Учетная запись пользователя для аутентификации и разграничения прав."""

    uuid = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    login = models.CharField(db_column='логин')
    password_hash = models.CharField(db_column='хеш_пароля')
    role = models.CharField(db_column='роль_записи')
    is_active = models.BooleanField(db_column='статус_записи')

    class Meta:
        managed = False
        db_table = 'Учетная_запись'


class Administrator(models.Model):
    """Профиль администратора системы."""

    uuid = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    physical_person = models.ForeignKey(
        PhysicalPerson, on_delete=models.DO_NOTHING, db_column='uuid_физического_лица'
    )
    account = models.ForeignKey(
        Account, on_delete=models.DO_NOTHING, db_column='uuid_учетной_записи'
    )

    class Meta:
        managed = False
        db_table = 'Администратор'


class Department(models.Model):
    """Кафедра учебного заведения."""

    uuid = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.TextField(db_column='название')
    faculty = models.TextField(db_column='факультет')
    head_fio = models.TextField(db_column='ФИО_заведующего_кафедрой')

    class Meta:
        managed = False
        db_table = 'Кафедра'


class Group(models.Model):
    """Академическая учебная группа."""

    uuid = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    group_number = models.SmallIntegerField(db_column='номер_группы')
    department = models.ForeignKey(
        Department, on_delete=models.DO_NOTHING, db_column='uuid_кафедры'
    )
    semester_number = models.SmallIntegerField(db_column='номер_семестра')

    class Meta:
        managed = False
        db_table = 'Группа'


class Student(models.Model):
    """Карточка студента (объект учета успеваемости и посещаемости)."""

    uuid = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    physical_person = models.ForeignKey(
        PhysicalPerson, on_delete=models.DO_NOTHING, db_column='uuid_физического_лица'
    )
    group = models.ForeignKey(
        Group, on_delete=models.DO_NOTHING, db_column='uuid_группы'
    )
    record_book_number = models.TextField(db_column='номер_зачетной_книжки')

    class Meta:
        managed = False
        db_table = 'Студент'


class Teacher(models.Model):
    """Профиль преподавателя кафедры."""

    uuid = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    physical_person = models.ForeignKey(
        PhysicalPerson, on_delete=models.DO_NOTHING, db_column='uuid_физического_лица'
    )
    academic_degree = models.TextField(db_column='научная_степень')
    department = models.ForeignKey(
        Department, on_delete=models.DO_NOTHING, db_column='uuid_кафедры'
    )
    account = models.ForeignKey(
        Account, on_delete=models.DO_NOTHING, db_column='uuid_учетной_записи'
    )

    class Meta:
        managed = False
        db_table = 'Преподаватель'


class Discipline(models.Model):
    """Учебная дисциплина, закрепленная за кафедрой."""

    uuid = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.TextField(db_column='название')
    department = models.ForeignKey(
        Department, on_delete=models.DO_NOTHING, db_column='uuid_кафедры'
    )

    class Meta:
        managed = False
        db_table = 'Дисциплина'


class TeacherAssignment(models.Model):
    """Назначение преподавателя на дисциплину для конкретной группы."""

    uuid = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    teacher = models.ForeignKey(
        Teacher, on_delete=models.DO_NOTHING, db_column='uuid_преподавателя'
    )
    group = models.ForeignKey(
        Group, on_delete=models.DO_NOTHING, db_column='uuid_группы'
    )
    discipline = models.ForeignKey(
        Discipline, on_delete=models.DO_NOTHING, db_column='uuid_дисциплины'
    )

    class Meta:
        managed = False
        db_table = 'Назначение_преподавателей'


class Lesson(models.Model):
    """Учебное занятие или контрольное мероприятие в расписании."""

    uuid = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    discipline = models.ForeignKey(
        Discipline, on_delete=models.DO_NOTHING, db_column='uuid_дисциплины'
    )
    group = models.ForeignKey(
        Group, on_delete=models.DO_NOTHING, db_column='uuid_группы'
    )
    teacher = models.ForeignKey(
        Teacher, on_delete=models.DO_NOTHING, db_column='uuid_преподавателя'
    )
    date_lesson = models.DateTimeField(db_column='дата_занятия')
    control_type = models.TextField(db_column='вид_контроля')
    topic = models.TextField(db_column='тема', blank=True, null=True)

    class Meta:
        managed = False
        db_table = 'Занятие'


class Attendance(models.Model):
    """Отметка посещаемости или результат текущего контроля на занятии."""

    uuid = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    lesson = models.ForeignKey(
        Lesson, on_delete=models.DO_NOTHING, db_column='uuid_занятия'
    )
    student = models.ForeignKey(
        Student, on_delete=models.DO_NOTHING, db_column='uuid_студента'
    )
    status = models.TextField(db_column='статус_посещения', blank=True, null=True)

    class Meta:
        managed = False
        db_table = 'Посещение'


class Grade(models.Model):
    """Итоговая или рубежная аттестационная оценка студента по дисциплине."""

    uuid = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    student = models.ForeignKey(
        Student, on_delete=models.DO_NOTHING, db_column='uuid_студента'
    )
    control_type = models.TextField(db_column='вид_контроля')
    date_assigned = models.DateField(db_column='дата_выставления')
    value = models.TextField(db_column='значение')
    discipline = models.ForeignKey(
        Discipline, on_delete=models.DO_NOTHING, db_column='uuid_дисциплины'
    )
    teacher = models.ForeignKey(
        Teacher, on_delete=models.DO_NOTHING, db_column='uuid_преподавателя'
    )

    class Meta:
        managed = False
        db_table = 'Оценка'


class Note(models.Model):
    """Персональная заметка преподавателя о студенте по дисциплине."""

    uuid = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    student = models.ForeignKey(
        Student, on_delete=models.DO_NOTHING, db_column='uuid_студента'
    )
    teacher = models.ForeignKey(
        Teacher, on_delete=models.DO_NOTHING, db_column='uuid_преподавателя'
    )
    discipline = models.ForeignKey(
        Discipline, on_delete=models.DO_NOTHING, db_column='uuid_дисциплины'
    )
    text = models.TextField(db_column='текст')
    created_at = models.DateTimeField(db_column='дата_создания')

    class Meta:
        managed = False
        db_table = 'Заметка'