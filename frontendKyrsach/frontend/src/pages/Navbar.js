import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import './css/Navbar.css';

const ADMIN_NAV_ITEMS = [
    { to: '/admin', label: 'Панель', end: true },
];

const TEACHER_NAV_ITEMS = [
    { to: '/teacher/disciplines', label: 'Мои дисциплины' },
];

export default function Navbar() {
    const location = useLocation();
    const navigate = useNavigate();

    const [auth, setAuth] = useState({
        loading: true,
        isAuthenticated: false,
        login: '',
        role: '',
    });
    const [loggingOut, setLoggingOut] = useState(false);

    useEffect(() => {
        let active = true;
        api.get('check-auth/')
            .then((res) => {
                if (!active) return;
                if (res.data?.is_authenticated) {
                    setAuth({
                        loading: false,
                        isAuthenticated: true,
                        login: res.data.login || '',
                        role: res.data.role || '',
                    });
                } else {
                    setAuth({
                        loading: false,
                        isAuthenticated: false,
                        login: '',
                        role: '',
                    });
                }
            })
            .catch(() => {
                if (!active) return;
                setAuth({
                    loading: false,
                    isAuthenticated: false,
                    login: '',
                    role: '',
                });
            });

        return () => {
            active = false;
        };
    }, [location.pathname]);

    const handleLogout = async () => {
        setLoggingOut(true);
        try {
            await api.post('logout/');
        } catch (err) {
            console.error('Ошибка выхода из системы', err);
        } finally {
            setAuth({
                loading: false,
                isAuthenticated: false,
                login: '',
                role: '',
            });
            setLoggingOut(false);
            window.dispatchEvent(new Event('auth-changed'));
            navigate('/login', { replace: true });
        }
    };

    const navItems =
        auth.role === 'Администратор'
            ? ADMIN_NAV_ITEMS
            : auth.role === 'Преподаватель'
              ? TEACHER_NAV_ITEMS
              : [];

    const homePath =
        auth.role === 'Администратор'
            ? '/admin'
            : auth.role === 'Преподаватель'
              ? '/teacher/disciplines'
              : '/';

    return (
        <header className="app-navbar">
            <div className="app-navbar__inner">
                <div className="app-navbar__left">
                    <Link to={homePath} className="app-brand">
                        <span className="app-brand__dot" />
                        <span className="app-brand__text">Учебный портал</span>
                    </Link>

                    {navItems.length > 0 && (
                        <nav className="app-nav" aria-label="Основная навигация">
                            {navItems.map((item) => (
                                <NavLink
                                    key={item.to}
                                    to={item.to}
                                    end={item.end}
                                    className={({ isActive }) =>
                                        `app-nav__link ${isActive ? 'app-nav__link--active' : ''}`
                                    }
                                >
                                    {item.label}
                                </NavLink>
                            ))}
                        </nav>
                    )}
                </div>

                <div className="app-navbar__right">
                    {auth.loading ? (
                        <span className="app-account__badge">...</span>
                    ) : auth.isAuthenticated ? (
                        <div className="app-account">
                            <div className="app-account__meta" title={auth.login}>
                                <span className="app-account__role">{auth.role || 'Аккаунт'}</span>
                                {auth.login && (
                                    <span className="app-account__login">{auth.login}</span>
                                )}
                            </div>
                            <button
                                type="button"
                                className="app-btn app-btn--ghost"
                                onClick={handleLogout}
                                disabled={loggingOut}
                            >
                                {loggingOut ? 'Выход...' : 'Выйти'}
                            </button>
                        </div>
                    ) : (
                        <Link to="/login" className="app-btn app-btn--primary">
                            Войти
                        </Link>
                    )}
                </div>
            </div>
        </header>
    );
}