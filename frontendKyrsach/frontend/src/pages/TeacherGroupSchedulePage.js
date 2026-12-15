import React, { useState, useEffect } from 'react';
import { Link, Navigate, useParams, useLocation } from 'react-router-dom';
import api from '../api/axios';
import './css/CreateTeacherForm.css';

const FINAL_GRADE_TYPES = new Set([
    'зачет',
    'зачёт',
    'экзамен',
    'курсовая работа',
    'распределенный экзамен',
    'распределённый экзамен',
    'распределенный зачет',
    'распределённый зачёт',
]);

const GRADE_OPTIONS = [
    'Отлично',
    'Хорошо',
    'Удовлетворительно',
    'Неудовлетворительно',
    'Зачтено',
    'Незачтено',
    'Неаттестован',
];

/**
 * Страница интерактивной ведомости успеваемости и посещаемости учебной группы.
 */
export default function TeacherGroupSchedulePage() {
    const { disciplineUuid, groupUuid } = useParams();
    const location = useLocation();

    const [loading, setLoading] = useState(true);
    const [isTeacher, setIsTeacher] = useState(false);

    const [disciplineName, setDisciplineName] = useState(location.state?.disciplineName || '');
    const [groupNumber, setGroupNumber] = useState(location.state?.groupNumber || '');
    const [students, setStudents] = useState([]);
    const [lessons, setLessons] = useState([]);
    const [grades, setGrades] = useState({});
    const [savedGrades, setSavedGrades] = useState({});
    const [error, setError] = useState(null);
    const [savingKey, setSavingKey] = useState(null);

    useEffect(() => {
        let isMounted = true;

        api.get('check-auth/')
            .then((res) => {
                if (res.data?.is_authenticated && res.data?.role === 'Преподаватель') {
                    if (isMounted) setIsTeacher(true);
                    return api.get(`teacher/gradebook/${disciplineUuid}/${groupUuid}/`);
                }
                if (isMounted) setIsTeacher(false);
                return null;
            })
            .then((res) => {
                if (!res?.data || !isMounted) return;

                if (res.data.discipline_name) setDisciplineName(res.data.discipline_name);
                if (res.data.group_number) setGroupNumber(res.data.group_number);
                setStudents(res.data.students || []);
                setLessons(res.data.lessons || []);

                const normalizedGrades = {};
                const rawGrades = res.data.grades || {};
                Object.entries(rawGrades).forEach(([sKey, lessonMap]) => {
                    const sId = String(sKey).toLowerCase();
                    normalizedGrades[sId] = {};
                    if (lessonMap && typeof lessonMap === 'object') {
                        Object.entries(lessonMap).forEach(([lKey, val]) => {
                            normalizedGrades[sId][String(lKey).toLowerCase()] = val ?? '';
                        });
                    }
                });
                setGrades(normalizedGrades);
                setSavedGrades(normalizedGrades);
            })
            .catch((err) => {
                if (isMounted) {
                    setError(err.response?.data?.error || 'Ошибка загрузки таблицы успеваемости');
                }
                console.error('Ошибка загрузки ведомости группы', err);
            })
            .finally(() => {
                if (isMounted) setLoading(false);
            });

        return () => {
            isMounted = false;
        };
    }, [disciplineUuid, groupUuid]);

    const handleCellChange = (studentUuid, lessonUuid, value) => {
        const sId = String(studentUuid).toLowerCase();
        const lId = String(lessonUuid).toLowerCase();
        setGrades((prev) => ({
            ...prev,
            [sId]: {
                ...(prev[sId] || {}),
                [lId]: value,
            },
        }));
    };

    const saveCellValue = async (studentUuid, lesson, valueToSave) => {
        const lessonUuid = lesson.uuid;
        const sId = String(studentUuid).toLowerCase();
        const lId = String(lessonUuid).toLowerCase();
        const cellKey = `${sId}:${lId}`;
        const rollbackValue = savedGrades?.[sId]?.[lId] ?? '';

        const normalizedType = String(lesson.control_type || '').trim().toLowerCase();
        const isFinalGrade = FINAL_GRADE_TYPES.has(normalizedType);

        setGrades((prev) => ({
            ...prev,
            [sId]: {
                ...(prev[sId] || {}),
                [lId]: valueToSave,
            },
        }));
        setSavingKey(cellKey);
        setError(null);

        try {
            const res = await api.post('grades/save/', {
                student_uuid: studentUuid,
                lesson_uuid: lessonUuid,
                discipline_uuid: disciplineUuid,
                control_type: lesson.control_type,
                target_table: isFinalGrade ? 'Оценка' : 'Посещение',
                value: valueToSave,
            });
            const savedVal = res.data?.value ?? valueToSave;
            setGrades((prev) => ({
                ...prev,
                [sId]: {
                    ...(prev[sId] || {}),
                    [lId]: savedVal,
                },
            }));
            setSavedGrades((prev) => ({
                ...prev,
                [sId]: {
                    ...(prev[sId] || {}),
                    [lId]: savedVal,
                },
            }));
        } catch (err) {
            setGrades((prev) => ({
                ...prev,
                [sId]: {
                    ...(prev[sId] || {}),
                    [lId]: rollbackValue,
                },
            }));
            setError(err.response?.data?.error || 'Не удалось сохранить значение');
        } finally {
            setSavingKey(null);
        }
    };

    const handleCellSave = (studentUuid, lesson) => {
        const sId = String(studentUuid).toLowerCase();
        const lId = String(lesson.uuid).toLowerCase();
        const value = grades?.[sId]?.[lId] ?? '';
        const savedValue = savedGrades?.[sId]?.[lId] ?? '';
        if (value === savedValue) {
            return Promise.resolve();
        }
        return saveCellValue(studentUuid, lesson, value);
    };

    if (loading) {
        return <div className="teacher-form-container">Загрузка...</div>;
    }

    if (!isTeacher) {
        return <Navigate to="/login" replace />;
    }

    const titleParts = ['Ведомость'];
    if (groupNumber) titleParts.push(`группы № ${groupNumber}`);
    if (disciplineName) titleParts.push(`— ${disciplineName}`);

    return (
        <div className="teacher-form-container schedule-page-container">
            <div className="form-header-row">
                <h2>{titleParts.join(' ')}</h2>
                <Link
                    to={`/teacher/disciplines/${disciplineUuid}/groups`}
                    state={{ disciplineName }}
                >
                    Назад к группам
                </Link>
            </div>

            {error && <div className="alert error">{error}</div>}

            {students.length === 0 ? (
                <p>В этой группе пока нет студентов.</p>
            ) : lessons.length === 0 ? (
                <p>По этой дисциплине и группе пока не создано ни одного контрольного мероприятия.</p>
            ) : (
                <div className="table-responsive">
                    <table className="schedule-table">
                        <thead>
                            <tr>
                                <th>Студент</th>
                                <th>№ зачетной книжки</th>
                                {lessons.map((lesson) => {
                                    const headerLabel = lesson.topic
                                        ? `${lesson.control_type} — ${lesson.topic}`
                                        : lesson.control_type;
                                    const formattedDate = lesson.lesson_date
                                        ? new Date(lesson.lesson_date).toLocaleDateString('ru-RU')
                                        : '';
                                    return (
                                        <th key={lesson.uuid}>
                                            <div>{headerLabel}</div>
                                            {formattedDate && (
                                                <div className="column-subdate">{formattedDate}</div>
                                            )}
                                        </th>
                                    );
                                })}
                            </tr>
                        </thead>
                        <tbody>
                            {students.map((student) => {
                                const sId = String(student.uuid).toLowerCase();
                                return (
                                    <tr key={student.uuid}>
                                        <td>
                                            <Link
                                                to={`/teacher/students/${student.uuid}`}
                                                state={{
                                                    studentFio: student.fio,
                                                    recordBookNumber: student.record_book_number,
                                                    disciplineUuid,
                                                    disciplineName,
                                                    groupUuid,
                                                    groupNumber,
                                                }}
                                                className="student-link"
                                            >
                                                {student.fio}
                                            </Link>
                                        </td>
                                        <td>{student.record_book_number}</td>
                                        {lessons.map((lesson) => {
                                            const lId = String(lesson.uuid).toLowerCase();
                                            const cellKey = `${sId}:${lId}`;
                                            const val = grades?.[sId]?.[lId] ?? '';
                                            const normalizedType = String(lesson.control_type || '')
                                                .trim()
                                                .toLowerCase();
                                            const isSeminar = ['семинар', 'seminar'].includes(normalizedType);
                                            const isFinalGrade = FINAL_GRADE_TYPES.has(normalizedType);

                                            if (isSeminar) {
                                                const isAttended = val === 'Посещено';
                                                const isMissed = val === 'Не посещено';

                                                return (
                                                    <td key={lesson.uuid}>
                                                        <div className="grade-current-value">
                                                            {val || 'Не отмечено'}
                                                        </div>
                                                        <div className="seminar-toggle-group">
                                                            <button
                                                                type="button"
                                                                disabled={savingKey === cellKey}
                                                                className={`seminar-btn ${isAttended ? 'seminar-btn--active-ok' : ''}`}
                                                                onClick={() =>
                                                                    saveCellValue(
                                                                        student.uuid,
                                                                        lesson,
                                                                        isAttended ? '' : 'Посещено'
                                                                    )
                                                                }
                                                            >
                                                                Посещено
                                                            </button>
                                                            <button
                                                                type="button"
                                                                disabled={savingKey === cellKey}
                                                                className={`seminar-btn ${isMissed ? 'seminar-btn--active-miss' : ''}`}
                                                                onClick={() =>
                                                                    saveCellValue(
                                                                        student.uuid,
                                                                        lesson,
                                                                        isMissed ? '' : 'Не посещено'
                                                                    )
                                                                }
                                                            >
                                                                Не посещено
                                                            </button>
                                                        </div>
                                                    </td>
                                                );
                                            }

                                            if (isFinalGrade) {
                                                return (
                                                    <td key={lesson.uuid}>
                                                        <div className="grade-current-value">
                                                            {val ? `Оценка: ${val}` : 'Не выставлено'}
                                                        </div>
                                                        <select
                                                            className="grade-input"
                                                            value={val}
                                                            disabled={savingKey === cellKey}
                                                            onChange={(e) => {
                                                                const nextVal = e.target.value;
                                                                handleCellChange(
                                                                    student.uuid,
                                                                    lesson.uuid,
                                                                    nextVal
                                                                );
                                                                saveCellValue(
                                                                    student.uuid,
                                                                    lesson,
                                                                    nextVal
                                                                );
                                                            }}
                                                        >
                                                            <option value="">Выберите оценку...</option>
                                                            {GRADE_OPTIONS.map((opt) => (
                                                                <option key={opt} value={opt}>
                                                                    {opt}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </td>
                                                );
                                            }

                                            return (
                                                <td key={lesson.uuid}>
                                                    <div className="grade-current-value">
                                                        {val ? `Оценка: ${val}` : 'Не выставлено'}
                                                    </div>
                                                    <input
                                                        type="text"
                                                        className="grade-input"
                                                        value={val}
                                                        disabled={savingKey === cellKey}
                                                        placeholder="Введите значение..."
                                                        onChange={(e) =>
                                                            handleCellChange(
                                                                student.uuid,
                                                                lesson.uuid,
                                                                e.target.value
                                                            )
                                                        }
                                                        onBlur={() =>
                                                            handleCellSave(student.uuid, lesson)
                                                        }
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Enter') {
                                                                e.target.blur();
                                                            }
                                                        }}
                                                    />
                                                </td>
                                            );
                                        })}
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}