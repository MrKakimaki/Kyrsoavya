import React, { useState, useEffect, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import './css/LoginPage.css';

/**
 * Страница аутентификации и управления текущей пользовательской сессией.
 */
export default function LoginPage() {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');

    const [authInfo, setAuthInfo] = useState(null);
    const [loading, setLoading] = useState(true);

    const location = useLocation();
    const navigate = useNavigate();

    const syncAuthStatus = useCallback(() => {
        setLoading(true);
        api.get('check-auth/')
            .then((res) => {
                if (res.data?.is_authenticated) {
                    setAuthInfo({
                        login: res.data.login || '',
                        role: res.data.role || '',
                    });
                } else {
                    setAuthInfo(null);
                }
            })
            .catch(() => {
                setAuthInfo(null);
            })
            .finally(() => {
                setLoading(false);
            });
    }, []);

    useEffect(() => {
        syncAuthStatus();

        const onAuthChanged = () => {
            syncAuthStatus();
        };

        window.addEventListener('auth-changed', onAuthChanged);
        return () => {
            window.removeEventListener('auth-changed', onAuthChanged);
        };
    }, [syncAuthStatus, location.pathname, location.key]);

    const handleLogin = async (e) => {
        e.preventDefault();
        setError('');

        const cleanUsername = username.trim();
        if (!cleanUsername || !password.trim()) {
            setError('Заполните логин и пароль');
            return;
        }

        try {
            const response = await api.post('login/', {
                username: cleanUsername,
                password,
            });
            const role = response.data.role;
            window.dispatchEvent(new Event('auth-changed'));

            if (role === 'Администратор') {
                navigate('/admin');
            } else if (role === 'Преподаватель') {
                navigate('/teacher/disciplines');
            } else {
                setError('Неизвестная роль пользователя');
            }
        } catch (err) {
            console.error(err);
            if (err.response && err.response.data && err.response.data.error) {
                setError(err.response.data.error);
            } else {
                setError('Неверный логин или пароль');
            }
        }
    };

    const handleLogout = async () => {
        setError('');
        try {
            await api.post('logout/');
            setAuthInfo(null);
            setUsername('');
            setPassword('');
            window.dispatchEvent(new Event('auth-changed'));
        } catch (err) {
            console.error('Ошибка при выходе:', err);
            setError('Не удалось выйти из системы');
        }
    };

    if (loading) {
        return (
            <div className="login-container">
                <div className="status-message">Загрузка...</div>
            </div>
        );
    }

    return (
        <div className="login-container">
            {authInfo ? (
                <div className="login-form">
                    <h2>Вы уже вошли в систему</h2>
                    <p className="login-subtitle">
                        Авторизованы как: <strong>{authInfo.login}</strong>
                    </p>
                    <p className="login-subtitle">
                        Роль: <strong>{authInfo.role}</strong>
                    </p>

                    {error && <div className="error-message">{error}</div>}

                    <button
                        type="button"
                        className="login-button"
                        onClick={() => {
                            if (authInfo.role === 'Администратор') navigate('/admin');
                            else navigate('/teacher/disciplines');
                        }}
                        style={{ marginBottom: '10px', backgroundColor: '#28a745', color: '#ffffff' }}
                    >
                        Перейти в панель управления
                    </button>

                    <button
                        type="button"
                        className="login-button"
                        onClick={handleLogout}
                        style={{ backgroundColor: '#dc3545', color: '#ffffff' }}
                    >
                        Выйти из аккаунта
                    </button>
                </div>
            ) : (
                <form onSubmit={handleLogin} className="login-form">
                    <h2>Вход в систему</h2>
                    <p className="login-subtitle">Электронный журнал успеваемости</p>

                    {error && <div className="error-message">{error}</div>}

                    <div className="form-group">
                        <label>Логин</label>
                        <input
                            type="text"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label>Пароль</label>
                        <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                        />
                    </div>

                    <button type="submit" className="login-button">
                        Войти
                    </button>
                </form>
            )}
        </div>
    );
}