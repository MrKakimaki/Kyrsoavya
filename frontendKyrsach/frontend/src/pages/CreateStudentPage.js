import React, { useState, useEffect } from 'react';
import { Link, Navigate } from 'react-router-dom';
import api from '../api/axios';
import './css/CreateTeacherForm.css';

/**
 * Форма добавления карточки студента и привязки к учебной группе.
 */
export default function CreateStudentPage() {
    const [authLoading, setAuthLoading] = useState(true);
    const [isAdmin, setIsAdmin] = useState(false);
    const [groups, setGroups] = useState([]);
    const [formData, setFormData] = useState({
        last_name: '',
        first_name: '',
        middle_name: '',
        record_book_number: '',
        group_uuid: '',
    });
    const [message, setMessage] = useState(null);
    const [error, setError] = useState(null);

    useEffect(() => {
        api.get('check-auth/')
            .then((res) => {
                if (res.data?.is_authenticated && res.data?.role === 'Администратор') {
                    setIsAdmin(true);
                    return api.get('groups/');
                }
                setIsAdmin(false);
                return null;
            })
            .then((res) => {
                if (res?.data) {
                    setGroups(res.data);
                }
            })
            .catch((err) => {
                console.error('Ошибка инициализации страницы создания студента', err);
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

        const payload = {
            last_name: formData.last_name.trim(),
            first_name: formData.first_name.trim(),
            middle_name: formData.middle_name.trim(),
            record_book_number: formData.record_book_number.trim(),
            group_uuid: formData.group_uuid,
        };

        if (
            !payload.last_name ||
            !payload.first_name ||
            !payload.record_book_number ||
            !payload.group_uuid
        ) {
            setError('Заполните все обязательные поля');
            return;
        }

        try {
            await api.post('students/create/', payload);
            setMessage('Студент успешно добавлен в систему!');
            setFormData({
                last_name: '',
                first_name: '',
                middle_name: '',
                record_book_number: '',
                group_uuid: '',
            });
        } catch (err) {
            setError(err.response?.data?.error || 'Произошла ошибка при создании студента');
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
                <h2>Добавление нового студента</h2>
                <Link to="/admin">← Назад в панель</Link>
            </div>

            {message && <div className="alert success">{message}</div>}
            {error && <div className="alert error">{error}</div>}

            <form onSubmit={handleSubmit} className="teacher-form">
                <input
                    type="text"
                    name="last_name"
                    placeholder="Фамилия *"
                    value={formData.last_name}
                    onChange={handleChange}
                    required
                />
                <input
                    type="text"
                    name="first_name"
                    placeholder="Имя *"
                    value={formData.first_name}
                    onChange={handleChange}
                    required
                />
                <input
                    type="text"
                    name="middle_name"
                    placeholder="Отчество"
                    value={formData.middle_name}
                    onChange={handleChange}
                />
                <input
                    type="text"
                    name="record_book_number"
                    placeholder="Номер зачетной книжки *"
                    value={formData.record_book_number}
                    onChange={handleChange}
                    required
                />

                <select
                    name="group_uuid"
                    value={formData.group_uuid}
                    onChange={handleChange}
                    required
                >
                    <option value="">Выберите группу *</option>
                    {groups.map((group) => (
                        <option key={group.uuid} value={group.uuid}>
                            {group.group_number} (семестр {group.semester_number})
                        </option>
                    ))}
                </select>

                <button type="submit" className="submit-btn">
                    Создать студента
                </button>
            </form>
        </div>
    );
}