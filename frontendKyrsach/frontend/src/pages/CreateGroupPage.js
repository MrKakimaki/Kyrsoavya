import React, { useState, useEffect } from 'react';
import { Link, Navigate } from 'react-router-dom';
import api from '../api/axios';
import './css/CreateTeacherForm.css';

/**
 * Форма создания академической учебной группы.
 */
export default function CreateGroupPage() {
    const [authLoading, setAuthLoading] = useState(true);
    const [isAdmin, setIsAdmin] = useState(false);
    const [departments, setDepartments] = useState([]);
    const [formData, setFormData] = useState({
        group_number: '',
        department_uuid: '',
        semester_number: '',
    });
    const [message, setMessage] = useState(null);
    const [error, setError] = useState(null);

    useEffect(() => {
        api.get('check-auth/')
            .then((res) => {
                if (res.data?.is_authenticated && res.data?.role === 'Администратор') {
                    setIsAdmin(true);
                    return api.get('departments/');
                }
                setIsAdmin(false);
                return null;
            })
            .then((res) => {
                if (res?.data) {
                    setDepartments(res.data);
                }
            })
            .catch((err) => {
                console.error('Ошибка инициализации страницы создания группы', err);
            })
            .finally(() => {
                setAuthLoading(false);
            });
    }, []);

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError(null);
        setMessage(null);

        const groupNumber = Number(formData.group_number);
        const semesterNumber = Number(formData.semester_number);

        if (!Number.isInteger(groupNumber) || groupNumber <= 0) {
            setError('Номер группы должен быть положительным целым числом');
            return;
        }

        if (!Number.isInteger(semesterNumber) || semesterNumber < 1 || semesterNumber > 12) {
            setError('Номер семестра должен быть от 1 до 12');
            return;
        }

        try {
            await api.post('groups/create/', {
                group_number: groupNumber,
                department_uuid: formData.department_uuid,
                semester_number: semesterNumber,
            });
            setMessage('Учебная группа успешно создана!');
            setFormData({
                group_number: '',
                department_uuid: '',
                semester_number: '',
            });
        } catch (err) {
            setError(err.response?.data?.error || 'Произошла ошибка при создании группы');
            console.log(err);
        }
    };

    if (authLoading) {
        return <div className="teacher-form-container">Проверка прав доступа...</div>;
    }

    if (!isAdmin) {
        return <Navigate to="/login" replace />;
    }

    return (
        <div className="teacher-form-container">
            <div className="form-header-row">
                <h2>Создание новой группы</h2>
                <Link to="/admin">← Назад в панель</Link>
            </div>

            {message && <div className="alert success">{message}</div>}
            {error && <div className="alert error">{error}</div>}

            <form onSubmit={handleSubmit} className="teacher-form">
                <input
                    type="number"
                    min="1"
                    step="1"
                    name="group_number"
                    placeholder="Номер группы *"
                    value={formData.group_number}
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
                    name="semester_number"
                    value={formData.semester_number}
                    onChange={handleChange}
                    required
                >
                    <option value="">Выберите номер семестра *</option>
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((sem) => (
                        <option key={sem} value={sem}>
                            {sem} семестр
                        </option>
                    ))}
                </select>

                <button type="submit" className="submit-btn">
                    Создать группу
                </button>
            </form>
        </div>
    );
}