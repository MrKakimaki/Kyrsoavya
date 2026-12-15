import React, { useState, useEffect } from 'react';
import { Link, Navigate } from 'react-router-dom';
import api from '../api/axios';
import './css/CreateTeacherForm.css';

/**
 * Форма создания учебной дисциплины с назначением преподавателя и группы.
 */
export default function CreateDisciplinePage() {
    const [loading, setLoading] = useState(true);
    const [isAdmin, setIsAdmin] = useState(false);
    const [departments, setDepartments] = useState([]);
    const [teachers, setTeachers] = useState([]);
    const [groups, setGroups] = useState([]);
    const [formData, setFormData] = useState({
        name: '',
        department_uuid: '',
        teacher_uuid: '',
        group_uuid: '',
    });
    const [message, setMessage] = useState(null);
    const [error, setError] = useState(null);

    useEffect(() => {
        api.get('check-auth/')
            .then((res) => {
                if (res.data?.is_authenticated && res.data?.role === 'Администратор') {
                    setIsAdmin(true);
                    return Promise.all([
                        api.get('departments/'),
                        api.get('teachers/'),
                        api.get('groups/'),
                    ]);
                }
                setIsAdmin(false);
                return null;
            })
            .then((responses) => {
                if (responses) {
                    setDepartments(responses[0].data || []);
                    setTeachers(responses[1].data || []);
                    setGroups(responses[2].data || []);
                }
            })
            .catch((err) => {
                console.error('Ошибка загрузки данных формы дисциплины', err);
            })
            .finally(() => {
                setLoading(false);
            });
    }, []);

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError(null);
        setMessage(null);

        const cleanName = formData.name.trim();
        if (!cleanName || !formData.department_uuid || !formData.teacher_uuid || !formData.group_uuid) {
            setError('Укажите название дисциплины, кафедру, преподавателя и группу');
            return;
        }

        try {
            await api.post('disciplines/create/', {
                name: cleanName,
                department_uuid: formData.department_uuid,
                teacher_uuid: formData.teacher_uuid,
                group_uuid: formData.group_uuid,
            });
            setMessage('Дисциплина создана и закреплена за преподавателем!');
            setFormData({
                name: '',
                department_uuid: '',
                teacher_uuid: '',
                group_uuid: '',
            });
        } catch (err) {
            setError(err.response?.data?.error || 'Произошла ошибка при создании дисциплины');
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
                <h2>Создание дисциплины и назначение преподавателя</h2>
                <Link to="/admin">← Назад в панель</Link>
            </div>

            {message && <div className="alert success">{message}</div>}
            {error && <div className="alert error">{error}</div>}

            <form onSubmit={handleSubmit} className="teacher-form">
                <input
                    type="text"
                    name="name"
                    placeholder="Название дисциплины *"
                    value={formData.name}
                    onChange={handleChange}
                    required
                />

                <select
                    name="department_uuid"
                    value={formData.department_uuid}
                    onChange={handleChange}
                    required
                >
                    <option value="">Выберите кафедру *</option>
                    {departments.map((dept) => (
                        <option key={dept.uuid} value={dept.uuid}>
                            {dept.name}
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

                <select
                    name="group_uuid"
                    value={formData.group_uuid}
                    onChange={handleChange}
                    required
                >
                    <option value="">Выберите группу *</option>
                    {groups.map((g) => (
                        <option key={g.uuid} value={g.uuid}>
                            {g.group_number} (семестр {g.semester_number})
                        </option>
                    ))}
                </select>

                <button type="submit" className="submit-btn">
                    Создать и закрепить
                </button>
            </form>
        </div>
    );
}