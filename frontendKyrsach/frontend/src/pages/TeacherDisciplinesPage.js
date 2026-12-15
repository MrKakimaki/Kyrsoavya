import React, { useState, useEffect, useMemo } from 'react';
import { Link, Navigate } from 'react-router-dom';
import api from '../api/axios';
import './css/GroupsPage.css';
import './css/CreateTeacherForm.css';

export default function TeacherDisciplinesPage() {
    const [loading, setLoading] = useState(true);
    const [isTeacher, setIsTeacher] = useState(false);
    const [disciplines, setDisciplines] = useState([]);
    const [groupsByDiscipline, setGroupsByDiscipline] = useState({});
    const [error, setError] = useState(null);

    useEffect(() => {
        let isMounted = true;

        api.get('check-auth/')
            .then((res) => {
                if (res.data?.is_authenticated && res.data?.role === 'Преподаватель') {
                    if (isMounted) setIsTeacher(true);
                    return api.get('teacher/disciplines/');
                }
                if (isMounted) setIsTeacher(false);
                return null;
            })
            .then(async (res) => {
                if (!res?.data || !isMounted) return;

                const list = res.data;
                setDisciplines(list);

                const missingUuids = list
                    .filter((d) => !Array.isArray(d.groups))
                    .map((d) => d.uuid);

                if (missingUuids.length > 0) {
                    const results = await Promise.all(
                        missingUuids.map((uuid) =>
                            api
                                .get(`teacher/disciplines/${uuid}/groups/`)
                                .then((r) => ({ uuid, groups: r.data?.groups || [] }))
                                .catch(() => ({ uuid, groups: [] }))
                        )
                    );

                    if (isMounted) {
                        const map = {};
                        results.forEach(({ uuid, groups }) => {
                            map[uuid] = groups;
                        });
                        setGroupsByDiscipline(map);
                    }
                }
            })
            .catch((err) => {
                if (isMounted) {
                    setError(err.response?.data?.error || 'Ошибка загрузки дисциплин');
                }
                console.error('Ошибка загрузки дисциплин преподавателя', err);
            })
            .finally(() => {
                if (isMounted) setLoading(false);
            });

        return () => {
            isMounted = false;
        };
    }, []);

    const groupedDisciplines = useMemo(() => {
        const map = new Map();

        disciplines.forEach((d) => {
            const rawName = (d.name || '').trim();
            const key = rawName.toLowerCase();

            if (!map.has(key)) {
                map.set(key, {
                    name: rawName,
                    primaryUuid: d.uuid,
                    disciplineUuids: [],
                    departments: new Set(),
                    groups: [],
                    seenGroupKeys: new Set(),
                });
            }

            const entry = map.get(key);
            if (!entry.disciplineUuids.includes(d.uuid)) {
                entry.disciplineUuids.push(d.uuid);
            }
            if (d.department_name) {
                entry.departments.add(d.department_name);
            }

            const itemGroups = Array.isArray(d.groups)
                ? d.groups
                : groupsByDiscipline[d.uuid] || [];

            itemGroups.forEach((g) => {
                const uniqueKey = `${d.uuid}:${g.uuid}`;
                if (!entry.seenGroupKeys.has(uniqueKey)) {
                    entry.seenGroupKeys.add(uniqueKey);
                    entry.groups.push({
                        ...g,
                        disciplineUuid: d.uuid,
                    });
                }
            });
        });

        return Array.from(map.values()).map((item) => ({
            ...item,
            departmentsList: Array.from(item.departments),
        }));
    }, [disciplines, groupsByDiscipline]);

    if (loading) {
        return <div className="teacher-form-container">Загрузка...</div>;
    }

    if (!isTeacher) {
        return <Navigate to="/login" replace />;
    }

    return (
        <div className="groups-container">
            <div className="groups-header">
                <div>
                    <h2 className="groups-title">Мои дисциплины</h2>
                    <p className="groups-subtitle">
                        Выберите группу в карточке дисциплины, чтобы открыть ведомость
                    </p>
                </div>
            </div>

            {error && <div className="alert error">{error}</div>}

            {!error && groupedDisciplines.length === 0 ? (
                <p>За вами пока не закреплено ни одной дисциплины.</p>
            ) : (
                <div className="disciplines-grid">
                    {groupedDisciplines.map((item) => (
                        <div key={item.name} className="discipline-card">
                            <Link
                                to={`/teacher/disciplines/${item.primaryUuid}/groups`}
                                state={{
                                    disciplineName: item.name,
                                    disciplineUuids: item.disciplineUuids,
                                    preloadedGroups: item.groups,
                                }}
                                className="discipline-card__header-link"
                            >
                                <div className="discipline-card__title">{item.name}</div>
                                {item.departmentsList.length > 0 && (
                                    <div className="discipline-card__meta">
                                        Кафедра: <strong>{item.departmentsList.join(', ')}</strong>
                                    </div>
                                )}
                                <div className="discipline-card__meta">
                                    Группы: <strong>{item.groups.length}</strong>
                                </div>
                            </Link>

                            <div className="discipline-card__groups-scroller">
                                {item.groups.length === 0 ? (
                                    <span className="discipline-card__no-groups">
                                        Группы не назначены
                                    </span>
                                ) : (
                                    item.groups.map((group) => {
                                        const label =
                                            group.group_display ||
                                            (group.group_number
                                                ? `№ ${group.group_number}`
                                                : 'Группа');
                                        return (
                                            <Link
                                                key={`${group.disciplineUuid}-${group.uuid}`}
                                                to={`/teacher/disciplines/${group.disciplineUuid}/groups/${group.uuid}/schedule`}
                                                state={{
                                                    disciplineName: item.name,
                                                    groupNumber: group.group_number,
                                                    groupDisplay: group.group_display,
                                                }}
                                                className="discipline-group-chip"
                                                title={
                                                    typeof group.semester_number !== 'undefined'
                                                        ? `${label} (семестр ${group.semester_number})`
                                                        : label
                                                }
                                            >
                                                {label}
                                            </Link>
                                        );
                                    })
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}