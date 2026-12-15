import re

def format_fio(person):
    """Форматирование ФИО физического лица."""
    if not person:
        return ''
    return ' '.join(
        part for part in [
            getattr(person, 'last_name', ''),
            getattr(person, 'first_name', ''),
            getattr(person, 'middle_name', ''),
        ] if part
    )

def department_initials(raw_name):
    """Получение инициалов кафедры."""
    if not raw_name:
        return ''
    words = re.findall(r'[А-Яа-яЁёA-Za-z0-9]+', str(raw_name).strip())
    if not words:
        return ''
    if len(words) == 1 and words[0].isupper() and len(words[0]) <= 10:
        return words[0]
    return ''.join(w[0].upper() for w in words)

def format_group_display(group):
    """Форматирование отображения группы (например, ИТ-101)."""
    if not group:
        return ''
    group_number = str(getattr(group, 'group_number', '') or '').strip()
    dept = (
        getattr(group, 'department', None)
        or getattr(group, 'chair', None)
        or getattr(group, 'faculty', None)
    )
    dept_name = (
        getattr(dept, 'name', None)
        or getattr(dept, 'title', None)
        or getattr(dept, 'department_name', None)
        or (dept if isinstance(dept, str) else '')
    )
    initials = department_initials(dept_name)

    if initials and group_number:
        return f'{initials}-{group_number}'
    if initials:
        return initials
    if group_number:
        return f'№ {group_number}'
    return ''