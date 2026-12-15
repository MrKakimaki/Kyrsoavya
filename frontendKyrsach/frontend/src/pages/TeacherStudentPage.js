import React, { useState, useEffect } from 'react';
import { Link, Navigate, useParams, useLocation } from 'react-router-dom';
import api from '../api/axios';
import './css/CreateTeacherForm.css';

/**
 * Страница личной карточки студента: статистика успеваемости, заметки и экспорт в Excel.
 */
export default function TeacherStudentPage() {
    const { studentUuid } = useParams();
    const location = useLocation();

    const stateDisciplineUuid = location.state?.disciplineUuid || '';
    const disciplineName = location.state?.disciplineName || '';
    const groupUuid = location.state?.groupUuid || '';
    const groupNumber = location.state?.groupNumber || '';

    const [loading, setLoading] = useState(true);
    const [isTeacher, setIsTeacher] = useState(false);
    const [studentData, setStudentData] = useState(null);
    const [notes, setNotes] = useState([]);
    const [disciplines, setDisciplines] = useState([]);
    const [selectedDiscipline, setSelectedDiscipline] = useState(stateDisciplineUuid);
    const [noteText, setNoteText] = useState('');
    const [savingNote, setSavingNote] = useState(false);
    const [exporting, setExporting] = useState(false);
    const [error, setError] = useState(null);

    useEffect(() => {
        let isMounted = true;

        api.get('check-auth/')
            .then((res) => {
                if (res.data?.is_authenticated && res.data?.role === 'Преподаватель') {
                    if (isMounted) setIsTeacher(true);
                    const params = stateDisciplineUuid
                        ? { discipline_uuid: stateDisciplineUuid }
                        : {};
                    return Promise.all([
                        api.get(`students/${studentUuid}/`, { params }),
                        stateDisciplineUuid
                            ? Promise.resolve(null)
                            : api.get('teacher/disciplines/'),
                    ]);
                }
                if (isMounted) setIsTeacher(false);
                return null;
            })
            .then((results) => {
                if (!results || !isMounted) return;
                const [studentRes, disciplinesRes] = results;

                if (studentRes?.data) {
                    setStudentData(studentRes.data);
                    setNotes(studentRes.data.notes || []);
                }
                if (disciplinesRes?.data) {
                    setDisciplines(disciplinesRes.data);
                    if (!stateDisciplineUuid && disciplinesRes.data.length > 0) {
                        setSelectedDiscipline(disciplinesRes.data[0].uuid);
                    }
                }
            })
            .catch((err) => {
                if (isMounted) {
                    setError(err.response?.data?.error || 'Ошибка загрузки карточки студента');
                }
            })
            .finally(() => {
                if (isMounted) setLoading(false);
            });

        return () => {
            isMounted = false;
        };
    }, [studentUuid, stateDisciplineUuid]);

    const handleAddNote = async (e) => {
        e.preventDefault();
        const trimmed = noteText.trim();
        const targetDiscipline = stateDisciplineUuid || selectedDiscipline;

        if (!trimmed || !targetDiscipline) return;

        setSavingNote(true);
        setError(null);
        try {
            const res = await api.post(`students/${studentUuid}/notes/`, {
                text: trimmed,
                discipline_uuid: targetDiscipline,
            });
            setNotes((prev) => [res.data, ...prev]);
            setNoteText('');
        } catch (err) {
            setError(err.response?.data?.error || 'Не удалось сохранить заметку');
        } finally {
            setSavingNote(false);
        }
    };

    const handleDeleteNote = async (noteUuid) => {
        try {
            await api.delete(`students/notes/${noteUuid}/delete/`);
            setNotes((prev) => prev.filter((n) => n.uuid !== noteUuid));
        } catch (err) {
            setError(err.response?.data?.error || 'Не удалось удалить заметку');
        }
    };

    const handleExportExcel = async () => {
        setExporting(true);
        setError(null);
        try {
            const params = stateDisciplineUuid ? { discipline_uuid: stateDisciplineUuid } : {};
            const res = await api.get(`students/${studentUuid}/export/`, {
                params,
                responseType: 'blob',
            });

            const blob = new Blob([res.data], {
                type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            });
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            const safeFio = (studentData?.fio || location.state?.studentFio || 'Студент')
                .trim()
                .replace(/\s+/g, '_');
            link.href = url;
            link.setAttribute('download', `Успеваемость_${safeFio}.xlsx`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
        } catch (err) {
            setError('Не удалось выгрузить отчет в Excel');
        } finally {
            setExporting(false);
        }
    };

    if (loading) {
        return <div className="teacher-form-container">Загрузка...</div>;
    }

    if (!isTeacher) {
        return <Navigate to="/login" replace />;
    }

    const backUrl =
        stateDisciplineUuid && groupUuid
            ? `/teacher/disciplines/${stateDisciplineUuid}/groups/${groupUuid}/schedule`
            : '/teacher/disciplines';

    const fio = studentData?.fio || location.state?.studentFio || 'Студент';
    const recordBook = studentData?.record_book_number || location.state?.recordBookNumber || '—';
    const groupLabel = studentData?.group_display || (groupNumber ? `№ ${groupNumber}` : '—');
    const records = studentData?.records || [];

    const seminarRecords = records.filter((rec) =>
        ['семинар', 'seminar'].includes(String(rec.control_type || '').trim().toLowerCase())
    );
    const attendedCount = seminarRecords.filter((rec) =>
        ['посещено', '1', 'true', 'да', '+'].includes(
            String(rec.value || '').trim().toLowerCase()
        )
    ).length;
    const attendanceSummary =
        seminarRecords.length > 0
            ? `${((attendedCount / seminarRecords.length) * 100).toFixed(1).replace(/\.0$/, '')}% (${attendedCount} из ${seminarRecords.length})`
            : '—';

    return (
        <div className="teacher-form-container">
            <div className="form-header-row">
                <h2>Карточка студента: {fio}</h2>
                <Link to={backUrl} state={{ disciplineName, groupNumber }}>
                    Назад
                </Link>
            </div>

            {error && <div className="alert error">{error}</div>}

            <div style={{ marginBottom: '20px' }}>
                <p><strong>Номер зачетной книжки:</strong> {recordBook}</p>
                <p><strong>Группа:</strong> {groupLabel}</p>
                {studentData?.semester_number && (
                    <p><strong>Семестр:</strong> {studentData.semester_number}</p>
                )}
                <p><strong>Посещаемость семинаров:</strong> {attendanceSummary}</p>
                <button
                    type="button"
                    className="btn-export"
                    onClick={handleExportExcel}
                    disabled={exporting}
                >
                    {exporting ? 'Формирование...' : 'Выгрузить в Excel'}
                </button>
            </div>

            <h3>Успеваемость и посещаемость</h3>
            {records.length === 0 ? (
                <p>Записей об успеваемости и посещаемости пока нет.</p>
            ) : (
                <div className="table-responsive" style={{ marginBottom: '28px' }}>
                    <table className="schedule-table">
                        <thead>
                            <tr>
                                <th>Дисциплина</th>
                                <th>Тип контроля</th>
                                <th>Тема</th>
                                <th>Дата</th>
                                <th>Результат</th>
                            </tr>
                        </thead>
                        <tbody>
                            {records.map((rec) => (
                                <tr key={rec.lesson_uuid}>
                                    <td>{rec.discipline_name || '—'}</td>
                                    <td>{rec.control_type}</td>
                                    <td>{rec.topic || '—'}</td>
                                    <td>
                                        {rec.lesson_date
                                            ? new Date(rec.lesson_date).toLocaleDateString('ru-RU')
                                            : '—'}
                                    </td>
                                    <td>{rec.value || 'Не выставлено'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            <div className="student-notes-section">
                <h3>Заметки преподавателя</h3>

                <form className="note-form" onSubmit={handleAddNote}>
                    {!stateDisciplineUuid && disciplines.length > 0 && (
                        <div className="note-form__field">
                            <label className="note-form__label">Дисциплина</label>
                            <select
                                className="note-form__select"
                                value={selectedDiscipline}
                                onChange={(e) => setSelectedDiscipline(e.target.value)}
                                required
                            >
                                {disciplines.map((d) => (
                                    <option key={d.uuid} value={d.uuid}>
                                        {d.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div className="note-form__field">
                        <textarea
                            className="note-form__textarea"
                            rows={3}
                            placeholder="Введите заметку о студенте..."
                            value={noteText}
                            onChange={(e) => setNoteText(e.target.value)}
                            disabled={savingNote}
                            required
                        />
                    </div>

                    <div className="note-form__actions">
                        <button
                            type="submit"
                            className="submit-btn"
                            disabled={savingNote || !noteText.trim()}
                        >
                            {savingNote ? 'Сохранение...' : 'Добавить заметку'}
                        </button>
                    </div>
                </form>

                {notes.length === 0 ? (
                    <p className="notes-empty">Заметок по этому студенту пока нет.</p>
                ) : (
                    <div className="notes-list">
                        {notes.map((note) => (
                            <div key={note.uuid} className="note-card">
                                <div className="note-card__header">
                                    <div className="note-card__meta">
                                        {note.discipline_name && (
                                            <span className="note-card__discipline">
                                                {note.discipline_name}
                                            </span>
                                        )}
                                        {note.created_at && (
                                            <span className="note-card__date">
                                                {new Date(note.created_at).toLocaleString('ru-RU')}
                                            </span>
                                        )}
                                    </div>
                                    <button
                                        type="button"
                                        className="note-card__delete-btn"
                                        onClick={() => handleDeleteNote(note.uuid)}
                                    >
                                        Удалить
                                    </button>
                                </div>
                                <div className="note-card__text">{note.text}</div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}