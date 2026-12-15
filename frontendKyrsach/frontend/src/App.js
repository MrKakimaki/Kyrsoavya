import React, { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import api from './api/axios';
import Navbar from './pages/Navbar';
import LoginPage from './pages/LoginPage';
import AdminPanel from './pages/AdminPanel';
import CreateTeacherForm from './pages/CreateTeacherForm';
import CreateStudentPage from './pages/CreateStudentPage';
import CreateGroupPage from './pages/CreateGroupPage';
import CreateDisciplinePage from './pages/CreateDisciplinePage';
import CreateLessonPage from './pages/CreateLessonPage';
import TeacherDisciplinesPage from './pages/TeacherDisciplinesPage';
import TeacherDisciplineGroupsPage from './pages/TeacherDisciplineGroupsPage';
import TeacherGroupSchedulePage from './pages/TeacherGroupSchedulePage';
import TeacherStudentPage from './pages/TeacherStudentPage';
import './pages/css/theme.css';

/**
 * Перенаправление с корневого маршрута в зависимости от активной сессии и роли.
 */
function RootRedirect() {
    const [target, setTarget] = useState(null);

    useEffect(() => {
        let active = true;
        api.get('check-auth/')
            .then((res) => {
                if (!active) return;
                if (res.data?.is_authenticated) {
                    if (res.data.role === 'Администратор') {
                        setTarget('/admin');
                    } else if (res.data.role === 'Преподаватель') {
                        setTarget('/teacher/disciplines');
                    } else {
                        setTarget('/login');
                    }
                } else {
                    setTarget('/login');
                }
            })
            .catch(() => {
                if (active) setTarget('/login');
            });

        return () => {
            active = false;
        };
    }, []);

    if (!target) {
        return <div className="teacher-form-container">Загрузка...</div>;
    }

    return <Navigate to={target} replace />;
}

/**
 * Корневой компонент маршрутизации и общей разметки приложения.
 */
function App() {
    return (
        <Router>
            <Navbar />
            <main className="app-main">
                <Routes>
                    <Route path="/" element={<RootRedirect />} />
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/admin" element={<AdminPanel />} />
                    <Route path="/admin/teachers/create" element={<CreateTeacherForm />} />
                    <Route path="/admin/students/create" element={<CreateStudentPage />} />
                    <Route path="/admin/groups/create" element={<CreateGroupPage />} />
                    <Route path="/admin/disciplines/create" element={<CreateDisciplinePage />} />
                    <Route path="/admin/lessons/create" element={<CreateLessonPage />} />
                    <Route path="/teacher/disciplines" element={<TeacherDisciplinesPage />} />
                    <Route
                        path="/teacher/disciplines/:disciplineUuid/groups"
                        element={<TeacherDisciplineGroupsPage />}
                    />
                    <Route
                        path="/teacher/disciplines/:disciplineUuid/groups/:groupUuid/schedule"
                        element={<TeacherGroupSchedulePage />}
                    />
                    <Route
                        path="/teacher/students/:studentUuid"
                        element={<TeacherStudentPage />}
                    />
                    <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
            </main>
        </Router>
    );
}

export default App;