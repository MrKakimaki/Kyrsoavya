import React, { useState, useEffect } from 'react';
import { Link, Navigate } from 'react-router-dom';
import api from '../api/axios';
import './css/CreateTeacherForm.css';

const ACTIVITY_TYPES = [
    'РК',
    'ЛР',
    'Семинар',
    'Практическая работа',
    'Контрольная работа',
    'Курсовая работа',
    'Зачет',
    'Экзамен',
    'Распределенный зачет',
    'Распределенный экзамен',
];

export default function CreateLessonPage() {
    const [loading, setLoading] = useState(true);
    const [loadingDisciplines, setLoadingDisciplines] = useState(false);
    const [isAdmin, setIsAdmin] = useState(false);
    const [disciplines, setDisciplines] = useState([]);
    const [groups, setGroups] = useState([]);
    const [teachers, setTeachers] = useState([]);
    const [formData, setFormData] = useState({
        discipline_uuid: '',
        group_uuid: '',
        teacher_uuid: '',
        lesson_date: '',
        control_type: '',
        custom_control_type: '',
        topic: '',
    });
    const [message, setMessage] = useState(null);
    const [error, setError] = useState(null);

    useEffect(() => {
        api.get('check-auth/')
            .then((res) => {
                if (res.data?.is_authenticated && res.data?.role === 'Администратор') {
                    setIsAdmin(true);
                    return Promise.all([
                        api.get('groups/'),
                        api.get('teachers/'),
                    ]);
                }
                setIsAdmin(false);
                return null;
            })
            .then((responses) => {
                if (responses) {
                    setGroups(responses[0].data || []);
                    setTeachers(responses[1].data || []);
                }
            })
            .catch((err) => {
                console.error('Ошибка загрузки данных для создания мероприятия', err);
            })
            .finally(() => {
                setLoading(false);
            });
    }, []);

    const handleGroupChange = async (e) => {
        const selectedGroupUuid = e.target.value;
        setFormData((prev) => ({
            ...prev,
            group_uuid: selectedGroupUuid,
            discipline_uuid: '',
        }));
        setDisciplines([]);

        if (!selectedGroupUuid) {
            return;
        }

        setLoadingDisciplines(true);
        setError(null);
        try {
            const res = await api.get('disciplines/', {
                params: { group_uuid: selectedGroupUuid },
            });
            setDisciplines(res.data || []);
        } catch (err) {
            console.error('Ошибка загрузки дисциплин для группы', err);
            setError('Не удалось загрузить дисциплины для выбранной группы');
        } finally {
            setLoadingDisciplines(false);
        }
    };

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError(null);
        setMessage(null);

        const resolvedControlType =
            formData.control_type === '__custom__'
                ? formData.custom_control_type.trim()
                : formData.control_type;

        if (!resolvedControlType) {
            setError('Укажите тип контрольного мероприятия (РК, ЛР, Семинар, Экзамен, Зачет и т.д.)');
            return;
        }

        try {
            await api.post('lessons/create/', {
                discipline_uuid: formData.discipline_uuid,
                group_uuid: formData.group_uuid,
                teacher_uuid: formData.teacher_uuid,
                lesson_date: formData.lesson_date,
                control_type: resolvedControlType,
                topic: formData.topic,
            });
            setMessage('Мероприятие успешно добавлено!');
            setDisciplines([]);
            setFormData({
                discipline_uuid: '',
                group_uuid: '',
                teacher_uuid: '',
                lesson_date: '',
                control_type: '',
                custom_control_type: '',
                topic: '',
            });
        } catch (err) {
            setError(err.response?.data?.error || 'Произошла ошибка при создании мероприятия');
            console.log(err);
        }
    };

    if (loading) {
        return <div className="teacher-form-container">Проверка прав доступа...</div>;
    }

    if (!isAdmin) {
        return <Navigate to="/login" replace />;
    }

    return (
        <div className="teacher-form-container">
            <div className="form-header-row">
                <h2>Добавление мероприятия</h2>
                <Link to="/admin">← Назад в панель</Link>
            </div>

            {message && <div className="alert success">{message}</div>}
            {error && <div className="alert error">{error}</div>}

            <form onSubmit={handleSubmit} className="teacher-form">
                <select
                    name="group_uuid"
                    value={formData.group_uuid}
                    onChange={handleGroupChange}
                    required
                >
                    <option value="">Выберите группу *</option>
                    {groups.map((g) => (
                        <option key={g.uuid} value={g.uuid}>
                            {g.group_number} (семестр {g.semester_number})
                        </option>
                    ))}
                </select>

                <select
                    name="discipline_uuid"
                    value={formData.discipline_uuid}
                    onChange={handleChange}
                    disabled={!formData.group_uuid || loadingDisciplines}
                    required
                >
                    <option value="">
                        {!formData.group_uuid
                            ? 'Сначала выберите группу *'
                            : loadingDisciplines
                            ? 'Загрузка дисциплин...'
                            : disciplines.length === 0
                            ? 'Для этой группы нет дисциплин'
                            : 'Выберите дисциплину *'}
                    </option>
                    {disciplines.map((d) => (
                        <option key={d.uuid} value={d.uuid}>
                            {d.name}
                        </option>
                    ))}
                </select>

                <select
                    name="teacher_uuid"
                    value={formData.teacher_uuid}
                    onChange={handleChange}
                    required
                >
                    <option value="">Выберите преподавателя *</option>
                    {teachers.map((t) => (
                        <option key={t.uuid} value={t.uuid}>
                            {t.fio}{t.academic_degree ? `, ${t.academic_degree}` : ''}
                        </option>
                    ))}
                </select>

                <input
                    type="datetime-local"
                    name="lesson_date"
                    value={formData.lesson_date}
                    onChange={handleChange}
                    required
                />

                <select
                    name="control_type"
                    value={formData.control_type}
                    onChange={handleChange}
                    required
                >
                    <option value="">Тип мероприятия (РК, ЛР, Семинар, Экзамен, Зачет...) *</option>
                    {ACTIVITY_TYPES.map((type) => (
                        <option key={type} value={type}>
                            {type}
                        </option>
                    ))}
                    <option value="__custom__">Другой тип...</option>
                </select>

                {formData.control_type === '__custom__' && (
                    <input
                        type="text"
                        name="custom_control_type"
                        placeholder="Введите свой тип мероприятия *"
                        value={formData.custom_control_type}
                        onChange={handleChange}
                        required
                    />
                )}

                <input
                    type="text"
                    name="topic"
                    placeholder="Название / тема (например: Семинар №1, Экзамен)"
                    value={formData.topic}
                    onChange={handleChange}
                />

                <button type="submit" className="submit-btn">
                    Добавить мероприятие
                </button>
            </form>
        </div>
    );
}