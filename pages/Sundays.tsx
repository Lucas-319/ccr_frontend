import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { CalendarPlus, CheckCircle, X, UserPlus } from 'lucide-react';
import { api } from '../config/api';
import { SundayCalendarResponse, SundayReport, Child } from '../types';
import { formatMonthYear } from '../utils';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { useAuth } from '../context/AuthContext';

export const Sundays: React.FC = () => {
    const { user } = useAuth();
    const [monthDate, setMonthDate] = useState(new Date());
    const [calendar, setCalendar] = useState<SundayCalendarResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [children, setChildren] = useState<Child[]>([]);

    const [attendanceModalOpen, setAttendanceModalOpen] = useState(false);
    const [selectedDate, setSelectedDate] = useState('');
    const [selectedShift, setSelectedShift] = useState<'MORNING' | 'NIGHT'>('MORNING');
    const [selectedChildId, setSelectedChildId] = useState('');
    const [present, setPresent] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [reportModalOpen, setReportModalOpen] = useState(false);
    const [reportLoading, setReportLoading] = useState(false);
    const [reportError, setReportError] = useState('');
    const [reportData, setReportData] = useState<SundayReport[]>([]);
    const [reportMeta, setReportMeta] = useState<{ date: string; shift: 'MORNING' | 'NIGHT' } | null>(null);
    const [removeModalOpen, setRemoveModalOpen] = useState(false);
    const [removeTarget, setRemoveTarget] = useState<{ date: string; shift: 'MORNING' | 'NIGHT'; userId: string; userName: string } | null>(null);

    const monthLabel = useMemo(() => {
        return monthDate.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    }, [monthDate]);

    const formatNamesLimited = (names: string[], maxChars: number) => {
        const joined = names.join(', ');
        if (joined.length <= maxChars) return joined;
        return `${joined.slice(0, Math.max(0, maxChars - 3)).trimEnd()}...`;
    };

    const fetchReport = async (date: string, shift: 'MORNING' | 'NIGHT') => {
        setReportLoading(true);
        setReportError('');
        try {
            const data = await api.request<SundayReport[]>(`/sundays/report?start=${date}&end=${date}&shift=${shift}`);
            setReportData(data);
        } catch (e) {
            setReportData([]);
            setReportError('Nao foi possivel carregar o relatorio do domingo.');
        } finally {
            setReportLoading(false);
        }
    };

    const loadCalendar = async () => {
        setLoading(true);
        try {
            const data = await api.request<SundayCalendarResponse>(`/sundays/calendar?month=${formatMonthYear(monthDate)}`);
            setCalendar(data);
            setError('');
        } catch (e) {
            setError('Nao foi possivel carregar o calendario.');
        } finally {
            setLoading(false);
        }
    };

    const loadChildren = async () => {
        try {
            const data = await api.request<Child[]>('/children');
            setChildren(data);
        } catch (e) {
            setChildren([]);
        }
    };

    useEffect(() => {
        loadCalendar();
    }, [monthDate]);

    useEffect(() => {
        loadChildren();
    }, []);

    const handleAvailability = async (date: string, shift: 'MORNING' | 'NIGHT', isAvailable: boolean) => {
        try {
            if (isAvailable) {
                await api.request(`/sundays?date=${date}&shift=${shift}`, { method: 'DELETE' });
            } else {
                await api.request('/sundays', {
                    method: 'POST',
                    body: JSON.stringify({ date, shift }),
                });
            }
            await loadCalendar();
        } catch (e) {
            setError('Nao foi possivel atualizar a disponibilidade.');
        }
    };

    const openReportModal = (date: string, shift: 'MORNING' | 'NIGHT') => {
        setReportMeta({ date, shift });
        setReportModalOpen(true);
        fetchReport(date, shift);
    };

    const openRemoveModal = (date: string, shift: 'MORNING' | 'NIGHT', userId: string, userName: string) => {
        setRemoveTarget({ date, shift, userId, userName });
        setRemoveModalOpen(true);
    };

    const confirmRemoveAvailability = async () => {
        if (!removeTarget) return;
        try {
            await api.request(`/sundays?date=${removeTarget.date}&shift=${removeTarget.shift}&userId=${removeTarget.userId}`, { method: 'DELETE' });
            await loadCalendar();
            if (reportMeta && reportMeta.date === removeTarget.date && reportMeta.shift === removeTarget.shift) {
                await fetchReport(removeTarget.date, removeTarget.shift);
            }
        } catch (e) {
            setError('Nao foi possivel remover a disponibilidade.');
        } finally {
            setRemoveModalOpen(false);
            setRemoveTarget(null);
        }
    };

    const openAttendanceModal = (date: string, shift: 'MORNING' | 'NIGHT') => {
        setSelectedDate(date);
        setSelectedShift(shift);
        setSelectedChildId(children[0]?.id || '');
        setPresent(true);
        setAttendanceModalOpen(true);
    };

    const handleAttendanceSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedChildId || !selectedDate) return;
        setSubmitting(true);
        const payload = { date: selectedDate, shift: selectedShift, present };

        try {
            await api.request(`/children/${selectedChildId}/attendance`, {
                method: 'POST',
                body: JSON.stringify(payload),
            });
            setAttendanceModalOpen(false);
            await loadCalendar();
        } catch (error) {
            try {
                await api.request(`/children/${selectedChildId}/attendance`, {
                    method: 'PUT',
                    body: JSON.stringify(payload),
                });
                setAttendanceModalOpen(false);
                await loadCalendar();
            } catch (e) {
                setError('Nao foi possivel registrar a presenca.');
            }
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-slate-800 dark:text-white">Domingos</h1>
                    <p className="text-slate-500 dark:text-slate-400 text-base">Disponibilidade e presencas do mes</p>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="secondary" onClick={() => setMonthDate(new Date(monthDate.getFullYear(), monthDate.getMonth() - 1, 1))}>
                        Mes anterior
                    </Button>
                    <Button variant="secondary" onClick={() => setMonthDate(new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 1))}>
                        Proximo mes
                    </Button>
                </div>
            </div>

            <div className="flex flex-col gap-2">
                <h2 className="text-4xl font-bold text-primary-600 dark:text-primary-400 capitalize">{monthLabel}</h2>
                <div className="h-1 w-20 bg-gradient-to-r from-primary-500 via-emerald-500 to-violet-500 rounded-full"></div>
            </div>

            {loading ? (
                <div className="flex justify-center p-12">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500"></div>
                </div>
            ) : error ? (
                <div className="text-center text-sm text-red-500 bg-red-50 dark:bg-red-900/20 p-4 rounded-2xl">
                    {error}
                </div>
            ) : (
                <div className="space-y-4">
                    {calendar?.sundays.map((sunday) => (
                        <div key={sunday.date} className="glass-panel p-5 rounded-2xl border border-white/50 dark:border-slate-700">
                            <div className="flex items-center justify-between mb-4">
                                <div className="font-semibold text-slate-800 dark:text-slate-100">{sunday.date}</div>
                                <div className="text-xs text-slate-500 dark:text-slate-400">{sunday.reports.length} turnos</div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {sunday.reports.map((report) => {
                                    const isAvailable = report.availableUsers.some((u) => u.name === user?.name);
                                    const attendingChildren = children.filter((child) =>
                                        report.attendances.some((att) => att.child.id === child.id)
                                    ) || [];
                                    const attendingNames = attendingChildren.map((child) => child.name);

                                    return (
                                        <div
                                            key={`${report.date}-${report.shift}`}
                                            role="button"
                                            tabIndex={0}
                                            onClick={() => openReportModal(report.date, report.shift)}
                                            className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 hover:border-primary-300 dark:hover:border-primary-700 transition-colors cursor-pointer"
                                        >
                                            <div className="flex items-center justify-between mb-3">
                                                <div className="font-bold text-lg text-slate-700 dark:text-slate-200">
                                                    {report.shift === 'MORNING' ? '🌅 Manha' : '🌙 Noite'}
                                                </div>
                                                <div className="text-xs font-semibold px-2 py-1 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 rounded-full">
                                                    {report.availableUsers.length} disponiveis
                                                </div>
                                            </div>

                                            {report.availableUsers.length > 0 && (
                                                <div className="mb-3 p-2 bg-slate-50 dark:bg-slate-800/50 rounded-lg">
                                                    <p className="text-sm font-semibold text-slate-600 dark:text-slate-400 mb-1">Voluntarios:</p>
                                                    <div className="flex flex-wrap gap-1">
                                                        {report.availableUsers.map((userItem) => (
                                                            <span
                                                                key={userItem.id}
                                                                className="text-xs px-2 py-1 bg-violet-100 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 rounded-full inline-flex items-center gap-1"
                                                            >
                                                                {userItem.name}
                                                                {user?.role === 'ADMIN' && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={(event) => {
                                                                            event.stopPropagation();
                                                                            openRemoveModal(report.date, report.shift, userItem.id, userItem.name);
                                                                        }}
                                                                        className="ml-1 text-violet-600 dark:text-violet-300 hover:text-violet-800 dark:hover:text-violet-200"
                                                                        aria-label={`Remover disponibilidade de ${userItem.name}`}
                                                                    >
                                                                        <X size={12} />
                                                                    </button>
                                                                )}
                                                            </span>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}

                                            {attendingChildren.length > 0 && (
                                                <div className="mb-3 p-2 bg-slate-50 dark:bg-slate-800/50 rounded-lg">
                                                    <p className="text-sm font-semibold text-slate-600 dark:text-slate-400 mb-1">Criancas presentes:</p>
                                                    <div className="text-sm text-emerald-700 dark:text-emerald-300">
                                                        ✓ {formatNamesLimited(attendingNames, 80)}
                                                    </div>
                                                </div>
                                            )}

                                            <div className="mt-3 flex flex-col gap-2">
                                                <Button
                                                    variant={isAvailable ? 'secondary' : 'primary'}
                                                    className="w-full"
                                                    onClick={(event) => {
                                                        event.stopPropagation();
                                                        handleAvailability(report.date, report.shift, isAvailable);
                                                    }}
                                                >
                                                    <CalendarPlus size={16} />
                                                    {isAvailable ? 'Cancelar disponibilidade' : 'Marcar disponibilidade'}
                                                </Button>
                                                <Button
                                                    variant="secondary"
                                                    className="w-full"
                                                    onClick={(event) => {
                                                        event.stopPropagation();
                                                        openAttendanceModal(report.date, report.shift);
                                                    }}
                                                >
                                                    <CheckCircle size={16} />
                                                    Registrar presenca
                                                </Button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            <Modal
                open={attendanceModalOpen}
                onClose={() => setAttendanceModalOpen(false)}
                title="Registrar presenca"
                subtitle={`${selectedDate} - ${selectedShift === 'MORNING' ? 'Manha' : 'Noite'}`}
                size="md"
            >
                <form onSubmit={handleAttendanceSubmit} className="space-y-4">
                    <div className="flex flex-col gap-1.5">
                        <label className="text-xs font-medium text-slate-500 dark:text-slate-400 ml-1">Crianca</label>
                        <select
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 px-3 py-3 text-sm"
                            value={selectedChildId}
                            onChange={(e) => setSelectedChildId(e.target.value)}
                            required
                        >
                            {children.map((child) => (
                                <option key={child.id} value={child.id}>{child.name}</option>
                            ))}
                        </select>
                    </div>

                    <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                        <input
                            type="checkbox"
                            className="rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                            checked={present}
                            onChange={(e) => setPresent(e.target.checked)}
                        />
                        Presente
                    </label>

                    <div className="pt-4 flex justify-end gap-3">
                        <Button type="button" variant="ghost" onClick={() => setAttendanceModalOpen(false)}>Cancelar</Button>
                        <Button type="submit" isLoading={submitting}>
                            <UserPlus size={16} />
                            Salvar presenca
                        </Button>
                    </div>
                </form>
            </Modal>

            <Modal
                open={reportModalOpen && !!reportMeta}
                onClose={() => setReportModalOpen(false)}
                title="Relatorio do Domingo"
                subtitle={reportMeta ? `${reportMeta.date} - ${reportMeta.shift === 'MORNING' ? 'Manha' : 'Noite'}` : undefined}
                size="lg"
            >
                {reportLoading ? (
                    <div className="flex justify-center p-8">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500"></div>
                    </div>
                ) : reportError ? (
                    <div className="text-center text-sm text-red-500 bg-red-50 dark:bg-red-900/20 p-4 rounded-2xl">
                        {reportError}
                    </div>
                ) : reportData.length === 0 ? (
                    <div className="text-center text-sm text-slate-500 dark:text-slate-400 p-4">
                        Nenhum dado encontrado para este turno.
                    </div>
                ) : (
                    <div className="space-y-6">
                        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
                            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">Voluntarios disponiveis</h3>
                            {reportData[0].availableUsers.length === 0 ? (
                                <p className="text-sm text-slate-500 dark:text-slate-400">Nenhum voluntario marcado.</p>
                            ) : (
                                <div className="flex flex-wrap gap-2">
                                    {reportData[0].availableUsers.map((userItem) => (
                                        <span
                                            key={userItem.id}
                                            className="text-xs px-2.5 py-1 bg-violet-100 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 rounded-full inline-flex items-center gap-1"
                                        >
                                            {userItem.name}
                                            {user?.role === 'ADMIN' && reportMeta && (
                                                <button
                                                    type="button"
                                                    onClick={() => openRemoveModal(reportMeta.date, reportMeta.shift, userItem.id, userItem.name)}
                                                    className="ml-1 text-violet-600 dark:text-violet-300 hover:text-violet-800 dark:hover:text-violet-200"
                                                    aria-label={`Remover disponibilidade de ${userItem.name}`}
                                                >
                                                    <X size={12} />
                                                </button>
                                            )}
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
                            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">Presencas registradas</h3>
                            {reportData[0].attendances.length === 0 ? (
                                <p className="text-sm text-slate-500 dark:text-slate-400">Nenhuma presenca registrada.</p>
                            ) : (
                                <div className="space-y-2">
                                    {reportData[0].attendances.map((attendance) => (
                                        <div key={`${attendance.child.id}-${attendance.date}-${attendance.shift}`} className="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                                            <div className="text-sm text-slate-700 dark:text-slate-200">
                                                {attendance.child.name}
                                            </div>
                                            <div className={`text-xs font-semibold px-2 py-1 rounded-full ${attendance.present
                                                ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300'
                                                : 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300'
                                                }`}>
                                                {attendance.present ? 'Presente' : 'Faltou'}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </Modal>

            <Modal
                open={removeModalOpen && !!removeTarget}
                onClose={() => setRemoveModalOpen(false)}
                title="Remover disponibilidade?"
                subtitle={removeTarget ? `Confirmar remocao de ${removeTarget.userName} em ${removeTarget.date} (${removeTarget.shift === 'MORNING' ? 'Manha' : 'Noite'}).` : undefined}
                size="sm"
            >
                <div className="flex justify-end gap-2">
                    <Button variant="ghost" onClick={() => setRemoveModalOpen(false)}>Cancelar</Button>
                    <Button variant="danger" onClick={confirmRemoveAvailability}>Remover</Button>
                </div>
            </Modal>
        </div>
    );
};
