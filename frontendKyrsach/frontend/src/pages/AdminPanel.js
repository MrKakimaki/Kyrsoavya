import React, { useState, useEffect } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import './css/AdminPanel.css';

export default function AdminPanel() {
    const [loading, setLoading] = useState(true);
    const [isAdmin, setIsAdmin] = useState(false);
    const [login, setLogin] = useState('');

    useEffect(() => {
        api.get('check-auth/')
            .then((res) => {
                if (res.data?.is_authenticated && res.data?.role === 'Администратор') {
                    setIsAdmin(true);
                    setLogin(res.data.login || '');
                } else {
                    setIsAdmin(false);
                }
            })
            .catch(() => {
                setIsAdmin(false);
            })
            .finally(() => {
                setLoading(false);
            });
    }, []);

    if (loading) {
        return <div className="admin-panel-status">Проверка прав доступа...</div>;
    }

    if (!isAdmin) {
        return <Navigate to="/login" replace />;
    }

    return (
        <div className="admin-panel-container">
            <header className="admin-panel-header">
                <div>
                    <h2>Панель администратора</h2>
                    {login && <span className="admin-panel-login">Пользователь: {login}</span>}
                </div>
            </header>

            <nav className="admin-panel-links">
                <Link to="/admin/teachers/create" className="admin-panel-link">
                    Создание преподавателя
                </Link>

                <Link to="/admin/students/create" className="admin-panel-link">
                    Создание студента
                </Link>

                <Link to="/admin/groups/create" className="admin-panel-link">
                    Создание группы
                </Link>

                <Link to="/admin/disciplines/create" className="admin-panel-link">
                    Создание дисциплины
                </Link>

                <Link to="/admin/lessons/create" className="admin-panel-link">
                    Создание мероприятия
                </Link>
            </nav>
        </div>
    );
}