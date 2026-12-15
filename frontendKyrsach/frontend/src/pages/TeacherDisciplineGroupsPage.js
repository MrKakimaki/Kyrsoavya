import React, { useState, useEffect } from 'react';
import { Link, Navigate, useParams, useLocation } from 'react-router-dom';
import api from '../api/axios';
import './css/CreateTeacherForm.css';

export default function TeacherDisciplineGroupsPage() {
    const { disciplineUuid } = useParams();
    const location = useLocation();
    const initialName = location.state?.disciplineName || '';
    const stateUuids = location.state?.disciplineUuids;
    const preloadedGroups = location.state?.preloadedGroups;

    const [loading, setLoading] = useState(true);
    const [isTeacher, setIsTeacher] = useState(false);
    const [disciplineName, setDisciplineName] = useState(initialName);
    const [groups, setGroups] = useState(Array.isArray(preloadedGroups) ? preloadedGroups : []);
    const [error, setError] = useState(null);

    useEffect(() => {
        let isMounted = true;

        api.get('check-auth/')
            .then((res) => {
                if (res.data?.is_authenticated && res.data?.role === 'Преподаватель') {
                    if (isMounted) setIsTeacher(true);
                    return true;
                }
                if (isMounted) setIsTeacher(false);
                return false;
            })
            .then(async (authenticated) => {
                if (!authenticated || !isMounted) return;

                let resolvedName = initialName;
                let targetUuids = Array.isArray(stateUuids) && stateUuids.length > 0
                    ? stateUuids
                    : [];

                if (targetUuids.length === 0) {
                    const primaryRes = await api.get(`teacher/disciplines/${disciplineUuid}/groups/`);
                    resolvedName = primaryRes.data?.discipline_name || resolvedName;

                    try {
                        const allDiscRes = await api.get('teacher/disciplines/');
                        const allDiscs = Array.isArray(allDiscRes.data) ? allDiscRes.data : [];
                        const normalizedTarget = resolvedName.trim().toLowerCase();

                        if (normalizedTarget) {
                            targetUuids = allDiscs
                                .filter((d) => (d.name || '').trim().toLowerCase() === normalizedTarget)
                                .map((d) => d.uuid);
                        }
                    } catch {
                        targetUuids = [disciplineUuid];
                    }

                    if (!targetUuids.includes(disciplineUuid)) {
                        targetUuids.unshift(disciplineUuid);
                    }
                }

                const responses = await Promise.all(
                    targetUuids.map((uuid) =>
                        api
                            .get(`teacher/disciplines/${uuid}/groups/`)
                            .then((r) => ({ uuid, data: r.data }))
                    )
                );

                if (!isMounted) return;

                const mergedGroups = [];
                const seenKeys = new Set();

                responses.forEach(({ uuid, data }) => {
                    if (!resolvedName && data?.discipline_name) {
                        resolvedName = data.discipline_name;
                    }
                    const list = data?.groups || [];
                    list.forEach((g) => {
                        const key = `${uuid}:${g.uuid}`;
                        if (!seenKeys.has(key)) {
                            seenKeys.add(key);
                            mergedGroups.push({
                                ...g,
                                disciplineUuid: uuid,
                            });
                        }
                    });
                });

                if (resolvedName) {
                    setDisciplineName(resolvedName);
                }
                setGroups(mergedGroups);
            })
            .catch((err) => {
                if (isMounted) {
                    setError(err.response?.data?.error || 'Ошибка загрузки групп по дисциплине');
                }
                console.error('Ошибка загрузки групп преподавателя', err);
            })
            .finally(() => {
                if (isMounted) setLoading(false);
            });

        return () => {
            isMounted = false;
        };
    }, [disciplineUuid, initialName, stateUuids]);

    if (loading && groups.length === 0) {
        return <div className="teacher-form-container">Загрузка...</div>;
    }

    if (!isTeacher && !loading) {
        return <Navigate to="/login" replace />;
    }

    return (
        <div className="teacher-form-container">
            <div className="form-header-row">
                <h2>{disciplineName ? `Группы — ${disciplineName}` : 'Группы по дисциплине'}</h2>
                <Link to="/teacher/disciplines">Назад к дисциплинам</Link>
            </div>

            {error && <div className="alert error">{error}</div>}

            {!error && groups.length === 0 ? (
                <p>По этой дисциплине за вами пока не закреплено ни одной группы.</p>
            ) : (
                <ul className="disciplines-list">
                    {groups.map((group) => {
                        const targetDisciplineUuid = group.disciplineUuid || disciplineUuid;
                        return (
                            <li
                                className="group-card"
                                key={`${targetDisciplineUuid}-${group.uuid}`}
                            >
                                <Link
                                    to={`/teacher/disciplines/${targetDisciplineUuid}/groups/${group.uuid}/schedule`}
                                    state={{
                                        disciplineName,
                                        groupNumber: group.group_number,
                                        groupDisplay: group.group_display,
                                    }}
                                    className="group-card__link"
                                >
                                    <span>
                                        {group.group_display || `Группа № ${group.group_number}`}
                                    </span>
                                    <span className="group-card__arrow">→</span>
                                </Link>
                                {typeof group.semester_number !== 'undefined' && (
                                    <div className="group-card__meta">
                                        Семестр: <strong>{group.semester_number}</strong>
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}