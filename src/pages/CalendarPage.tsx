import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Moon,
  Plus,
  Star,
  BookOpen,
  Trash2,
  MapPin,
  Clock,
  CheckCircle2,
  Circle,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { EVENT_CATEGORIES, MOOD_META } from '../data/constants';
import { getHolidayByDate, getHolidaysForYear } from '../data/sriLankanHolidays';
import { EventCategory } from '../types';
import {
  formatLongDate,
  formatMonthYear,
  formatShortDate,
  formatTime12,
  parseLocalDate,
  toLocalDateStr,
} from '../utils/format';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CalendarPage() {
  const {
    data,
    today,
    selectedDate,
    setSelectedDate,
    addEvent,
    deleteEvent,
    toggleTaskDone,
    openDiaryForDate,
  } = useApp();

  const initialDateObj = parseLocalDate(selectedDate || today);
  const [viewYear, setViewYear] = useState(initialDateObj.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDateObj.getMonth());
  const [tab, setTab] = useState<'calendar' | 'holidays'>('calendar');
  const [holidayFilter, setHolidayFilter] = useState<'all' | 'poya' | 'mercantile'>('all');
  const [eventModalOpen, setEventModalOpen] = useState(false);

  const [eventForm, setEventForm] = useState({
    title: '',
    date: selectedDate || today,
    startTime: '10:00',
    endTime: '11:00',
    location: '',
    category: 'Personal' as EventCategory,
    important: false,
    notes: '',
  });

  // Build calendar grid cells
  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: { dateStr: string; day: number; inMonth: boolean }[] = [];

    // Previous month padding
    for (let i = startWeekday - 1; i >= 0; i--) {
      const d = new Date(viewYear, viewMonth, -i);
      cells.push({ dateStr: toLocalDateStr(d), day: d.getDate(), inMonth: false });
    }
    // Current month
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(viewYear, viewMonth, day);
      cells.push({ dateStr: toLocalDateStr(d), day, inMonth: true });
    }
    // Next month padding to full rows
    while (cells.length % 7 !== 0) {
      const nextIndex = cells.length - startWeekday - daysInMonth + 1;
      const d = new Date(viewYear, viewMonth + 1, nextIndex);
      cells.push({ dateStr: toLocalDateStr(d), day: d.getDate(), inMonth: false });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const monthHolidays = useMemo(() => {
    const prefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
    return getHolidaysForYear(viewYear).filter((h) => h.date.startsWith(prefix));
  }, [viewYear, viewMonth]);

  const yearHolidays = useMemo(() => {
    const base = getHolidaysForYear(viewYear);
    if (holidayFilter === 'poya') return base.filter((h) => h.poya);
    if (holidayFilter === 'mercantile') return base.filter((h) => h.mercantile);
    return base;
  }, [viewYear, holidayFilter]);

  // Day panel data
  const activeHoliday = getHolidayByDate(selectedDate);
  const activeEvents = useMemo(
    () =>
      data.events
        .filter((e) => e.date === selectedDate)
        .sort((a, b) => (a.startTime || '99:99').localeCompare(b.startTime || '99:99')),
    [data.events, selectedDate]
  );
  const activeTasks = useMemo(
    () => data.tasks.filter((t) => t.dueDate === selectedDate),
    [data.tasks, selectedDate]
  );
  const activeDiary = useMemo(
    () => data.diaryEntries.find((d) => d.date === selectedDate),
    [data.diaryEntries, selectedDate]
  );

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const d = parseLocalDate(today);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
    setSelectedDate(today);
  };

  const openAddEvent = () => {
    setEventForm({
      title: '',
      date: selectedDate,
      startTime: '10:00',
      endTime: '11:00',
      location: '',
      category: 'Personal',
      important: false,
      notes: '',
    });
    setEventModalOpen(true);
  };

  const handleSaveEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventForm.title.trim()) return;
    addEvent({
      title: eventForm.title.trim(),
      date: eventForm.date,
      startTime: eventForm.startTime || undefined,
      endTime: eventForm.endTime || undefined,
      location: eventForm.location.trim() || undefined,
      category: eventForm.category,
      important: eventForm.important,
      notes: eventForm.notes.trim() || undefined,
    });
    setSelectedDate(eventForm.date);
    const d = parseLocalDate(eventForm.date);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
    setEventModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Sri Lankan Calendar & Holidays</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Official 2026 & 2027 Poya, Public, Bank & Mercantile holidays with your schedule and diary
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex p-0.5 rounded-xl bg-slate-200/70">
            <button
              onClick={() => setTab('calendar')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === 'calendar' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Monthly Grid
            </button>
            <button
              onClick={() => setTab('holidays')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === 'holidays' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {viewYear} Holiday List
            </button>
          </div>
          <button
            onClick={openAddEvent}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Event
          </button>
        </div>
      </div>

      {tab === 'calendar' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Calendar Grid */}
          <div className="xl:col-span-8 card p-4 sm:p-6">
            {/* Month Controls */}
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <button onClick={prevMonth} className="p-2 rounded-xl hover:bg-slate-100 text-slate-600 cursor-pointer">
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <h2 className="font-display font-bold text-slate-900 text-lg min-w-[160px] text-center">
                  {formatMonthYear(viewYear, viewMonth)}
                </h2>
                <button onClick={nextMonth} className="p-2 rounded-xl hover:bg-slate-100 text-slate-600 cursor-pointer">
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <button
                onClick={goToday}
                className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Today
              </button>
            </div>

            {/* Weekday Header */}
            <div className="grid grid-cols-7 gap-1 mb-1">
              {WEEKDAYS.map((wd, idx) => (
                <div
                  key={wd}
                  className={`text-center text-[11px] font-semibold uppercase tracking-wider py-2 ${
                    idx === 0 || idx === 6 ? 'text-rose-500' : 'text-slate-500'
                  }`}
                >
                  {wd}
                </div>
              ))}
            </div>

            {/* Days Grid */}
            <div className="grid grid-cols-7 gap-1">
              {calendarCells.map((cell) => {
                const holiday = getHolidayByDate(cell.dateStr);
                const dayEvents = data.events.filter((e) => e.date === cell.dateStr);
                const dayTasks = data.tasks.filter((t) => t.dueDate === cell.dateStr);
                const hasDiary = data.diaryEntries.some((d) => d.date === cell.dateStr);
                const isToday = cell.dateStr === today;
                const isSelected = cell.dateStr === selectedDate;
                const importantCount = dayEvents.filter((e) => e.important).length;

                return (
                  <button
                    key={cell.dateStr}
                    onClick={() => setSelectedDate(cell.dateStr)}
                    className={`min-h-[76px] sm:min-h-[90px] p-1.5 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                      isSelected
                        ? 'border-emerald-500 bg-emerald-50/50 ring-2 ring-emerald-500/20'
                        : holiday?.poya
                        ? 'border-amber-200 bg-amber-50/60 hover:border-amber-300'
                        : holiday
                        ? 'border-rose-200/80 bg-rose-50/40 hover:border-rose-300'
                        : cell.inMonth
                        ? 'border-slate-100 bg-white hover:border-slate-300'
                        : 'border-transparent bg-slate-50/50 opacity-50'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-semibold ${
                          isToday
                            ? 'bg-slate-900 text-white'
                            : holiday?.poya
                            ? 'text-amber-900'
                            : holiday
                            ? 'text-rose-700'
                            : 'text-slate-700'
                        }`}
                      >
                        {cell.day}
                      </span>
                      <div className="flex items-center gap-0.5">
                        {holiday?.poya && <Moon className="w-3 h-3 text-amber-500 fill-amber-400" />}
                        {importantCount > 0 && <Star className="w-3 h-3 text-amber-500 fill-amber-400" />}
                        {hasDiary && <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" title="Diary entry" />}
                      </div>
                    </div>

                    <div className="w-full space-y-0.5 mt-1 overflow-hidden">
                      {holiday && (
                        <div
                          className={`text-[9px] sm:text-[10px] font-semibold truncate px-1 py-0.5 rounded ${
                            holiday.poya ? 'bg-amber-200/70 text-amber-950' : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {holiday.name.replace('Full Moon ', '').replace(' Day', '')}
                        </div>
                      )}
                      {dayEvents.slice(0, holiday ? 1 : 2).map((ev) => (
                        <div
                          key={ev.id}
                          className="text-[9px] sm:text-[10px] font-medium truncate px-1 py-0.5 rounded bg-sky-100 text-sky-900"
                        >
                          {ev.title}
                        </div>
                      ))}
                      {(dayTasks.length > 0) && (
                        <div className="text-[9px] font-medium text-slate-500 px-1 truncate">
                          {dayTasks.filter((t) => t.status === 'done').length}/{dayTasks.length} tasks
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Legend */}
            <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <Moon className="w-3.5 h-3.5 text-amber-500 fill-amber-400" /> Full Moon Poya Day
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded bg-rose-200" /> Public / Bank / Mercantile Holiday
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" /> Important Event
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-indigo-500" /> Diary Logged
              </span>
            </div>

            {monthHolidays.length > 0 && (
              <div className="mt-4 p-3 rounded-xl bg-amber-50/50 border border-amber-100">
                <div className="text-xs font-bold text-amber-900 mb-1.5">
                  Sri Lankan Holidays in {formatMonthYear(viewYear, viewMonth)}
                </div>
                <div className="flex flex-wrap gap-2">
                  {monthHolidays.map((h) => (
                    <button
                      key={h.date}
                      onClick={() => setSelectedDate(h.date)}
                      className="text-xs px-2.5 py-1 rounded-lg bg-white border border-amber-200 text-slate-800 hover:border-amber-400 cursor-pointer"
                    >
                      <strong>{formatShortDate(h.date)}:</strong> {h.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Day Detail Panel */}
          <div className="xl:col-span-4 space-y-4">
            <div className="card p-5 space-y-5">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">Selected Day</div>
                  <h3 className="font-display font-bold text-slate-900 text-lg mt-0.5">{formatLongDate(selectedDate)}</h3>
                </div>
                <button
                  onClick={openAddEvent}
                  className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white cursor-pointer shrink-0"
                  title="Add event on this day"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {/* Sri Lankan Holiday Banner */}
              {activeHoliday && (
                <div
                  className={`p-3.5 rounded-xl border ${
                    activeHoliday.poya ? 'bg-amber-50 border-amber-200' : 'bg-rose-50 border-rose-200'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                    {activeHoliday.poya && <Moon className="w-4 h-4 text-amber-600 fill-amber-400" />}
                    {activeHoliday.name}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {activeHoliday.poya && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-200 text-amber-950">
                        POYA • All Sectors
                      </span>
                    )}
                    {activeHoliday.public && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white border border-slate-200 text-slate-700">
                        Public (P)
                      </span>
                    )}
                    {activeHoliday.bank && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white border border-slate-200 text-slate-700">
                        Bank (B)
                      </span>
                    )}
                    {activeHoliday.mercantile && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        Mercantile (M)
                      </span>
                    )}
                  </div>
                  {activeHoliday.note && <div className="text-[11px] text-slate-600 mt-1.5">{activeHoliday.note}</div>}
                </div>
              )}

              {/* Events */}
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Events & Schedule ({activeEvents.length})
                </div>
                {activeEvents.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">No events scheduled on this date.</p>
                ) : (
                  <div className="space-y-2">
                    {activeEvents.map((ev) => (
                      <div key={ev.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {ev.important && <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400 shrink-0" />}
                            <span className="text-sm font-semibold text-slate-900 truncate">{ev.title}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap gap-2">
                            {ev.startTime && (
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3 h-3" /> {formatTime12(ev.startTime)}
                                {ev.endTime ? ` – ${formatTime12(ev.endTime)}` : ''}
                              </span>
                            )}
                            {ev.location && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3 h-3" /> {ev.location}
                              </span>
                            )}
                          </div>
                          {ev.notes && <div className="text-xs text-slate-600 mt-1">{ev.notes}</div>}
                        </div>
                        <button
                          onClick={() => deleteEvent(ev.id)}
                          className="p-1 rounded text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Tasks */}
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Tasks Due ({activeTasks.length})
                </div>
                {activeTasks.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">No tasks due on this date.</p>
                ) : (
                  <div className="space-y-1.5">
                    {activeTasks.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => toggleTaskDone(t.id)}
                        className="w-full flex items-center gap-2 p-2 rounded-lg hover:bg-slate-50 text-left cursor-pointer"
                      >
                        {t.status === 'done' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <span className={`text-xs font-medium ${t.status === 'done' ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                          {t.title}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Diary Preview */}
              <div className="pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Diary Entry</span>
                  <button
                    onClick={() => openDiaryForDate(selectedDate)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    {activeDiary ? 'Open Diary' : 'Write Entry'}
                  </button>
                </div>
                {activeDiary ? (
                  <div className="p-3 rounded-xl bg-indigo-50/50 border border-indigo-100">
                    <div className="flex items-center gap-2 text-xs font-semibold text-indigo-800 mb-1">
                      <span>{MOOD_META[activeDiary.mood].emoji} {MOOD_META[activeDiary.mood].label}</span>
                      <span className="text-slate-400">•</span>
                      <span>Energy {activeDiary.energy}/5</span>
                    </div>
                    <div className="text-xs font-semibold text-slate-900">{activeDiary.title}</div>
                    <p className="text-xs text-slate-600 mt-1 line-clamp-3">{activeDiary.content}</p>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 italic">No diary entry recorded for this day.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Full Year Holiday List View */
        <div className="card p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-2">
              {[2026, 2027].map((yr) => (
                <button
                  key={yr}
                  onClick={() => setViewYear(yr)}
                  className={`px-4 py-1.5 rounded-xl text-sm font-bold cursor-pointer ${
                    viewYear === yr ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {yr}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {([
                ['all', 'All Holidays'],
                ['poya', 'Poya Days'],
                ['mercantile', 'Mercantile Holidays'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setHolidayFilter(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    holidayFilter === key ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 pr-4">Day</th>
                  <th className="py-2.5 pr-4">Holiday</th>
                  <th className="py-2.5">Categories</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {yearHolidays.map((h) => {
                  const d = parseLocalDate(h.date);
                  const weekday = d.toLocaleDateString('en-LK', { weekday: 'short' });
                  const isPast = h.date < today;
                  return (
                    <tr
                      key={h.date}
                      onClick={() => {
                        setSelectedDate(h.date);
                        setViewMonth(d.getMonth());
                        setTab('calendar');
                      }}
                      className={`hover:bg-slate-50 cursor-pointer ${isPast ? 'opacity-60' : ''}`}
                    >
                      <td className="py-3 pr-4 font-semibold text-slate-900 whitespace-nowrap">{formatShortDate(h.date)}</td>
                      <td className="py-3 pr-4 text-slate-500 whitespace-nowrap">{weekday}</td>
                      <td className="py-3 pr-4">
                        <div className="font-medium text-slate-900 flex items-center gap-1.5">
                          {h.poya && <Moon className="w-3.5 h-3.5 text-amber-500 fill-amber-400 shrink-0" />}
                          {h.name}
                        </div>
                        {h.note && <div className="text-[11px] text-slate-500">{h.note}</div>}
                      </td>
                      <td className="py-3 whitespace-nowrap">
                        <div className="flex gap-1">
                          {h.poya && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900">
                              POYA
                            </span>
                          )}
                          {h.public && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                              P
                            </span>
                          )}
                          {h.bank && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800">
                              B
                            </span>
                          )}
                          {h.mercantile && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                              M
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-slate-400 mt-4">
            Legend: P = Public, B = Bank (weekends are also bank holidays), M = Mercantile (Shop & Office Employees Act),
            POYA = Full Moon Poya Day (applicable to all sectors). Islamic holidays may vary by moon sighting.
          </p>
        </div>
      )}

      {/* Add Event Modal */}
      {eventModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-display font-bold text-slate-900">Add Calendar Event</h3>
              <button onClick={() => setEventModalOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEvent} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Event Title</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={eventForm.title}
                  onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })}
                  placeholder="e.g. Client Demo, Doctor Appointment, Poya Visit"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Date</label>
                  <input
                    type="date"
                    value={eventForm.date}
                    onChange={(e) => setEventForm({ ...eventForm, date: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Start</label>
                  <input
                    type="time"
                    value={eventForm.startTime}
                    onChange={(e) => setEventForm({ ...eventForm, startTime: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">End</label>
                  <input
                    type="time"
                    value={eventForm.endTime}
                    onChange={(e) => setEventForm({ ...eventForm, endTime: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Category</label>
                  <select
                    value={eventForm.category}
                    onChange={(e) => setEventForm({ ...eventForm, category: e.target.value as EventCategory })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    {EVENT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Location</label>
                  <input
                    type="text"
                    value={eventForm.location}
                    onChange={(e) => setEventForm({ ...eventForm, location: e.target.value })}
                    placeholder="Optional"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={eventForm.important}
                  onChange={(e) => setEventForm({ ...eventForm, important: e.target.checked })}
                  className="rounded border-slate-300 text-amber-500 focus:ring-amber-500"
                />
                <Star className="w-4 h-4 text-amber-500" />
                Mark as Important Event (shows on Home dashboard)
              </label>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={eventForm.notes}
                  onChange={(e) => setEventForm({ ...eventForm, notes: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEventModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold cursor-pointer"
                >
                  Save Event
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
