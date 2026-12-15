import React, { useState, useEffect } from 'react';
import { Link, Navigate } from 'react-router-dom';
import api from '../api/axios';
import './css/CreateTeacherForm.css';

/**
 * Форма регистрации новой учетной записи и профиля преподавателя.
 */
export default function CreateTeacherForm() {
    const [authLoading, setAuthLoading] = useState(true);
    const [isAdmin, setIsAdmin] = useState(false);
    const [departments, setDepartments] = useState([]);
    const [formData, setFormData] = useState({
        last_name: '',
        first_name: '',
        middle_name: '',
        login: '',
        password: '',
        department_uuid: '',
        academic_degree: '',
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
                console.error('Ошибка инициализации формы создания преподавателя', err);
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
            login: formData.login.trim(),
            password: formData.password,
            department_uuid: formData.department_uuid,
            academic_degree: formData.academic_degree.trim(),
        };

        if (
            !payload.last_name ||
            !payload.first_name ||
            !payload.login ||
            !payload.password.trim() ||
            !payload.department_uuid ||
            !payload.academic_degree
        ) {
            setError('Заполните все обязательные поля');
            return;
        }

        try {
            await api.post('teachers/create/', payload);
            setMessage('Преподаватель успешно зарегистрирован в системе!');
            setFormData({
                last_name: '',
                first_name: '',
                middle_name: '',
                login: '',
                password: '',
                department_uuid: '',
                academic_degree: '',
            });
        } catch (err) {
            setError(err.response?.data?.error || 'Произошла ошибка при создании преподавателя');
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
                <h2>Добавление нового преподавателя</h2>
                <Link to="/admin" className="back-panel-link">
                    ← Назад в панель
                </Link>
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
                    name="login"
                    placeholder="Логин для входа *"
                    value={formData.login}
                    onChange={handleChange}
                    required
                />
                <input
                    type="password"
                    name="password"
                    placeholder="Пароль *"
                    value={formData.password}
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

                <input
                    type="text"
                    name="academic_degree"
                    placeholder="Ученая степень (например, доцент, к.т.н.) *"
                    value={formData.academic_degree}
                    onChange={handleChange}
                    required
                />

                <button type="submit" className="submit-btn">
                    Создать преподавателя
                </button>
            </form>
        </div>
    );
}