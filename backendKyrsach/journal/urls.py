from django.urls import path
from .views import auth, teachers, students, academic, lessons, grading, export

urlpatterns = [
    # Аутентификация
    path('api/login/', auth.login_api, name='login_api'),
    path('api/logout/', auth.logout_api, name='logout_api'),
    path('api/check-auth/', auth.check_auth_api, name='check_auth_api'),

    # Преподаватели
    path('api/teachers/', teachers.get_teachers_api, name='get_teachers_api'),
    path('api/teachers/create/', teachers.create_teacher_api, name='create_teacher_api'),

    # Студенты
    path('api/students/create/', students.create_student_api, name='create_student_api'),
    path('api/students/<uuid:student_uuid>/', students.teacher_student_detail_api, name='teacher_student_detail_api'),
    path('api/students/<uuid:student_uuid>/notes/', students.create_student_note_api, name='create_student_note_api'),
    path('api/students/notes/<uuid:note_uuid>/delete/', students.delete_student_note_api, name='delete_student_note_api'),
    path('api/students/<uuid:student_uuid>/export/', export.teacher_student_export_excel_api, name='teacher_student_export_excel_api'),
    
    # Учебная структура
    path('api/departments/', academic.get_departments_api, name='get_departments_api'),
    path('api/groups/', academic.get_groups_api, name='get_groups_api'),
    path('api/groups/create/', academic.create_group_api, name='create_group_api'),
    path('api/disciplines/', academic.get_disciplines_api, name='get_disciplines_api'),
    path('api/disciplines/create/', academic.create_discipline_api, name='create_discipline_api'),

    # Занятия
    path('api/lessons/create/', lessons.create_lesson_api, name='create_lesson_api'),
    path('api/teacher/disciplines/', lessons.teacher_disciplines_api, name='teacher_disciplines_api'),
    path('api/teacher/disciplines/<uuid:discipline_uuid>/groups/', lessons.teacher_discipline_groups_api, name='teacher_discipline_groups_api'),

    # Оценивание
    path('api/teacher/gradebook/<uuid:discipline_uuid>/<uuid:group_uuid>/', grading.teacher_group_gradebook_api, name='teacher_group_gradebook_api'),
    path('api/grades/save/', grading.save_grade_api, name='save_grade_api'),
]