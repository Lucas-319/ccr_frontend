import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle, XCircle } from 'lucide-react';
import { api } from '../config/api';
import { Child, ChildAttendance } from '../types';
import { formatMonthYear } from '../utils';
import { Button } from '../components/ui/Button';

export const Attendance: React.FC = () => {
    const [children, setChildren] = useState<Child[]>([]);
    const [attendanceMap, setAttendanceMap] = useState<Record<string, boolean>>({});
    const [loading, setLoading] = useState(true);
    const [sundayDates, setSundayDates] = useState<string[]>([]);
    const [selectedDate, setSelectedDate] = useState('');
    const [selectedShift, setSelectedShift] = useState<'MORNING' | 'NIGHT'>('MORNING');

    const sortedChildren = useMemo(() => {
        return [...children].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    }, [children]);

    const parsePtDate = (value: string) => {
        const [day, month, year] = value.split('/').map(Number);
        return new Date(year, month - 1, day);
    };

    const loadSundays = async () => {
        const now = new Date();
        const currentMonth = formatMonthYear(now);
        const data = await api.request<{ sundays: { date: string }[] }>(`/sundays/calendar?month=${currentMonth}`);
        const upcoming = data.sundays
            .map((item) => item.date)
            .filter((date) => parsePtDate(date) >= new Date(now.getFullYear(), now.getMonth(), now.getDate()));

        if (upcoming.length > 0) {
            setSundayDates(upcoming);
            setSelectedDate(upcoming[0]);
            return;
        }

        const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
        const nextMonthValue = formatMonthYear(nextMonth);
        const nextData = await api.request<{ sundays: { date: string }[] }>(`/sundays/calendar?month=${nextMonthValue}`);
        const nextDates = nextData.sundays.map((item) => item.date);
        setSundayDates(nextDates);
        setSelectedDate(nextDates[0] || '');
    };

    const loadChildren = async () => {
        const data = await api.request<Child[]>('/children');
        setChildren(data);
    };

    const loadAttendance = async (date: string, shift: 'MORNING' | 'NIGHT') => {
        if (!date) return;
        const data = await api.request<ChildAttendance[]>(`/children/attendance?start=${date}&shift=${shift}`);
        const map: Record<string, boolean> = {};
        data.forEach((item) => {
            map[item.child.id] = item.present;
        });
        setAttendanceMap(map);
    };

    useEffect(() => {
        const init = async () => {
            try {
                await Promise.all([loadChildren(), loadSundays()]);
            } finally {
                setLoading(false);
            }
        };
        init();
    }, []);

    useEffect(() => {
        if (!selectedDate) return;
        loadAttendance(selectedDate, selectedShift);
    }, [selectedDate, selectedShift]);

    const updateAttendance = async (childId: string, present: boolean) => {
        const payload = {
            date: selectedDate,
            shift: selectedShift,
            present,
        };

        try {
            await api.request(`/children/${childId}/attendance`, {
                method: 'POST',
                body: JSON.stringify(payload),
            });
        } catch (e) {
            await api.request(`/children/${childId}/attendance`, {
                method: 'PUT',
                body: JSON.stringify(payload),
            });
        }

        setAttendanceMap((prev) => ({ ...prev, [childId]: present }));
    };

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-3xl font-bold text-slate-800 dark:text-white">Presenca</h1>
                <p className="text-slate-500 dark:text-slate-400 text-base">Marque a presenca das criancas por domingo</p>
            </div>

            <div className="glass-panel p-4 md:p-6 rounded-3xl border border-white/50 dark:border-slate-700 bg-gradient-to-r from-primary-50/40 to-transparent dark:from-primary-900/20">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="flex flex-col gap-1.5">
                        <label className="text-sm font-medium text-slate-600 dark:text-slate-300 ml-1">Domingo</label>
                        <select
                            className="w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 px-4 py-3.5 text-base shadow-sm focus:ring-2 focus:ring-primary-500/30"
                            value={selectedDate}
                            onChange={(e) => setSelectedDate(e.target.value)}
                        >
                            {sundayDates.map((date) => (
                                <option key={date} value={date}>{date}</option>
                            ))}
                        </select>
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <label className="text-sm font-medium text-slate-600 dark:text-slate-300 ml-1">Turno</label>
                        <select
                            className="w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 px-4 py-3.5 text-base shadow-sm focus:ring-2 focus:ring-primary-500/30"
                            value={selectedShift}
                            onChange={(e) => setSelectedShift(e.target.value as 'MORNING' | 'NIGHT')}
                        >
                            <option value="MORNING">🌅 Manha</option>
                            <option value="NIGHT">🌙 Noite</option>
                        </select>
                    </div>
                </div>
            </div>

            {loading ? (
                <div className="flex justify-center p-12">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-500"></div>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {sortedChildren.map((child) => {
                        const present = attendanceMap[child.id];
                        return (
                            <motion.div
                                key={child.id}
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                className={`glass-panel p-5 rounded-2xl border border-white/50 dark:border-slate-700 transition-all ${present === true ? 'border-emerald-400 dark:border-emerald-600 bg-gradient-to-br from-emerald-50/50 dark:from-emerald-900/20 to-white dark:to-slate-900' :
                                    present === false ? 'border-red-400 dark:border-red-600 bg-gradient-to-br from-red-50/50 dark:from-red-900/20 to-white dark:to-slate-900' :
                                        'hover:border-slate-300 dark:hover:border-slate-600'
                                    }`}
                            >
                                <div className="flex items-start justify-between gap-2 mb-3">
                                    <div>
                                        <div className="font-semibold text-slate-800 dark:text-slate-100">{child.name}</div>
                                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">Responsavel: {child.responsibleName}</div>
                                    </div>
                                    {present !== undefined && (
                                        <div className={`text-xs font-bold px-2 py-1 rounded-full ${present ? 'bg-emerald-200 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200' :
                                            'bg-red-200 dark:bg-red-900/50 text-red-800 dark:text-red-200'
                                            }`}>
                                            {present ? '✓ Presente' : '✗ Faltou'}
                                        </div>
                                    )}
                                </div>

                                <div className="mt-4 flex gap-2">
                                    <Button
                                        variant={present ? 'primary' : 'secondary'}
                                        className="flex-1"
                                        onClick={() => updateAttendance(child.id, true)}
                                    >
                                        <CheckCircle size={16} />
                                        Presente
                                    </Button>
                                    <Button
                                        variant={!present && present !== undefined ? 'danger' : 'secondary'}
                                        className="flex-1"
                                        onClick={() => updateAttendance(child.id, false)}
                                    >
                                        <XCircle size={16} />
                                        Faltou
                                    </Button>
                                </div>
                            </motion.div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};
