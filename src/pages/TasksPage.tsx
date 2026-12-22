import React, { useMemo, useState } from 'react';
import {
  Plus,
  CheckCircle2,
  Circle,
  Clock,
  Trash2,
  Edit3,
  Briefcase,
  Timer,
  AlertCircle,
  Calendar as CalendarIcon,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TaskCategory, TaskItem, TaskPriority, TaskStatus } from '../types';
import { PRIORITY_META, TASK_CATEGORIES } from '../data/constants';
import { formatShortDate, formatTime12, relativeDayLabel } from '../utils/format';

type TaskFilter = 'today' | 'upcoming' | 'overdue' | 'completed' | 'all';

const EMPTY_FORM = {
  title: '',
  notes: '',
  dueDate: '',
  startTime: '09:00',
  endTime: '10:00',
  priority: 'medium' as TaskPriority,
  status: 'todo' as TaskStatus,
  category: 'Work' as TaskCategory,
  estimatedHours: '1',
  loggedHours: '0',
};

export function TasksPage() {
  const { data, today, addTask, updateTask, toggleTaskDone, deleteTask } = useApp();
  const [filter, setFilter] = useState<TaskFilter>('today');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'schedule'>('list');
  const [scheduleDate, setScheduleDate] = useState(today);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM, dueDate: today });

  const stats = useMemo(() => {
    const todayList = data.tasks.filter((t) => t.dueDate === today);
    const todayDone = todayList.filter((t) => t.status === 'done').length;
    const overdue = data.tasks.filter((t) => t.dueDate < today && t.status !== 'done').length;
    const loggedToday = todayList.reduce((s, t) => s + (t.loggedHours || 0), 0);
    const workDone = data.tasks.filter((t) => t.category === 'Work' && t.status === 'done').length;
    const workTotal = data.tasks.filter((t) => t.category === 'Work').length;
    const hoursTotal = data.tasks.reduce((s, t) => s + (t.loggedHours || 0), 0);
    return {
      todayCount: todayList.length,
      todayDone,
      overdue,
      loggedToday,
      workDone,
      workTotal,
      hoursTotal,
    };
  }, [data.tasks, today]);

  const filteredTasks = useMemo(() => {
    return data.tasks
      .filter((t) => {
        if (categoryFilter !== 'All' && t.category !== categoryFilter) return false;
        if (filter === 'today') return t.dueDate === today;
        if (filter === 'upcoming') return t.dueDate > today && t.status !== 'done';
        if (filter === 'overdue') return t.dueDate < today && t.status !== 'done';
        if (filter === 'completed') return t.status === 'done';
        return true;
      })
      .sort((a, b) => {
        if (a.status === 'done' && b.status !== 'done') return 1;
        if (a.status !== 'done' && b.status === 'done') return -1;
        if (a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
        return (a.startTime || '99:99').localeCompare(b.startTime || '99:99');
      });
  }, [data.tasks, filter, categoryFilter, today]);

  // Daily schedule combines tasks + events for scheduleDate
  const scheduleItems = useMemo(() => {
    const taskItems = data.tasks
      .filter((t) => t.dueDate === scheduleDate)
      .map((t) => ({
        kind: 'task' as const,
        id: t.id,
        title: t.title,
        startTime: t.startTime || '23:59',
        hasTime: Boolean(t.startTime),
        endTime: t.endTime,
        category: t.category,
        priority: t.priority,
        done: t.status === 'done',
        raw: t,
      }));
    const eventItems = data.events
      .filter((e) => e.date === scheduleDate)
      .map((e) => ({
        kind: 'event' as const,
        id: e.id,
        title: e.title,
        startTime: e.startTime || '23:59',
        hasTime: Boolean(e.startTime),
        endTime: e.endTime,
        category: e.category,
        important: e.important,
        location: e.location,
      }));
    return [...taskItems, ...eventItems].sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [data.tasks, data.events, scheduleDate]);

  const openNewModal = (defaultDate = today) => {
    setEditingTask(null);
    setForm({ ...EMPTY_FORM, dueDate: defaultDate });
    setModalOpen(true);
  };

  const openEditModal = (t: TaskItem) => {
    setEditingTask(t);
    setForm({
      title: t.title,
      notes: t.notes || '',
      dueDate: t.dueDate,
      startTime: t.startTime || '',
      endTime: t.endTime || '',
      priority: t.priority,
      status: t.status,
      category: t.category,
      estimatedHours: t.estimatedHours !== undefined ? String(t.estimatedHours) : '',
      loggedHours: t.loggedHours !== undefined ? String(t.loggedHours) : '',
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const payload = {
      title: form.title.trim(),
      notes: form.notes.trim() || undefined,
      dueDate: form.dueDate || today,
      startTime: form.startTime || undefined,
      endTime: form.endTime || undefined,
      priority: form.priority,
      status: form.status,
      category: form.category,
      estimatedHours: form.estimatedHours ? Number(form.estimatedHours) : undefined,
      loggedHours: form.loggedHours ? Number(form.loggedHours) : undefined,
    };
    if (editingTask) {
      updateTask(editingTask.id, payload);
    } else {
      addTask(payload);
    }
    setModalOpen(false);
  };

  const cycleStatus = (t: TaskItem) => {
    const order: TaskStatus[] = ['todo', 'in_progress', 'done'];
    const next = order[(order.indexOf(t.status) + 1) % order.length];
    updateTask(t.id, {
      status: next,
      loggedHours: next === 'done' && !t.loggedHours && t.estimatedHours ? t.estimatedHours : t.loggedHours,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Tasks & Work Tracker</h1>
          <p className="text-sm text-slate-500 mt-0.5">Schedule daily tasks, log work hours, and stay ahead of deadlines</p>
        </div>
        <button
          onClick={() => openNewModal(viewMode === 'schedule' ? scheduleDate : today)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold cursor-pointer shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Add Task
        </button>
      </div>

      {/* Work Tracker Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Today’s Progress</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900">
            {stats.todayDone} / {stats.todayCount}
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full"
              style={{ width: `${stats.todayCount ? (stats.todayDone / stats.todayCount) * 100 : 0}%` }}
            />
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Hours Logged Today</span>
            <Timer className="w-4 h-4 text-sky-600" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900">
            {stats.loggedToday.toFixed(1)}h
            <span className="text-xs font-normal text-slate-400 ml-1">/ {data.settings.dailyWorkHoursTarget}h</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Total logged: {stats.hoursTotal.toFixed(1)}h</div>
        </div>

        <div className="card p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Work Items Done</span>
            <Briefcase className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900">
            {stats.workDone} / {stats.workTotal}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {stats.workTotal ? Math.round((stats.workDone / stats.workTotal) * 100) : 0}% completion rate
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Overdue Tasks</span>
            <AlertCircle className={`w-4 h-4 ${stats.overdue > 0 ? 'text-rose-600' : 'text-slate-400'}`} />
          </div>
          <div className={`mt-2 font-display text-2xl font-bold ${stats.overdue > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
            {stats.overdue}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">{stats.overdue > 0 ? 'Needs rescheduling' : 'All caught up!'}</div>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="card p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {([
            ['today', 'Today'],
            ['upcoming', 'Upcoming'],
            ['overdue', `Overdue (${stats.overdue})`],
            ['completed', 'Completed'],
            ['all', 'All'],
          ] as [TaskFilter, string][]).map(([key, label]) => (
            <button
              key={key}
              onClick={() => {
                setFilter(key);
                setViewMode('list');
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'list' && filter === key
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
          >
            <option value="All">All Categories</option>
            {TASK_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="flex p-0.5 rounded-lg bg-slate-100">
            <button
              onClick={() => setViewMode('list')}
              className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                viewMode === 'list' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
            >
              List
            </button>
            <button
              onClick={() => setViewMode('schedule')}
              className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                viewMode === 'schedule' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
            >
              Daily Schedule
            </button>
          </div>
        </div>
      </div>

      {/* Main Content: List View vs Schedule View */}
      {viewMode === 'list' ? (
        <div className="space-y-2.5">
          {filteredTasks.length === 0 ? (
            <div className="card p-12 text-center">
              <div className="text-slate-400 text-sm">No tasks match this view.</div>
              <button
                onClick={() => openNewModal(today)}
                className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Create a task
              </button>
            </div>
          ) : (
            filteredTasks.map((task) => {
              const done = task.status === 'done';
              const isOverdue = task.dueDate < today && !done;
              const pMeta = PRIORITY_META[task.priority];
              return (
                <div
                  key={task.id}
                  className={`card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                    done ? 'opacity-70 bg-slate-50' : ''
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <button
                      onClick={() => toggleTaskDone(task.id)}
                      className="mt-0.5 text-slate-400 hover:text-emerald-600 cursor-pointer shrink-0"
                    >
                      {done ? <CheckCircle2 className="w-5 h-5 text-emerald-500" /> : <Circle className="w-5 h-5" />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className={`text-sm font-semibold ${done ? 'line-through text-slate-500' : 'text-slate-900'}`}>
                        {task.title}
                      </div>
                      {task.notes && <p className="text-xs text-slate-500 mt-0.5">{task.notes}</p>}
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            isOverdue ? 'text-rose-600' : 'text-slate-600'
                          }`}
                        >
                          <CalendarIcon className="w-3 h-3" />
                          {relativeDayLabel(task.dueDate, today)} ({formatShortDate(task.dueDate)})
                        </span>
                        {task.startTime && (
                          <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
                            <Clock className="w-3 h-3" />
                            {formatTime12(task.startTime)}
                            {task.endTime ? ` – ${formatTime12(task.endTime)}` : ''}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium">
                          {task.category}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full border font-medium ${pMeta.badge}`}>
                          {pMeta.label}
                        </span>
                        {(task.estimatedHours || task.loggedHours) ? (
                          <span className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 font-medium">
                            {task.loggedHours || 0}h / {task.estimatedHours || 0}h
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pl-8 sm:pl-0 shrink-0">
                    <button
                      onClick={() => cycleStatus(task)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer border transition-colors ${
                        task.status === 'done'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : task.status === 'in_progress'
                          ? 'bg-sky-50 text-sky-700 border-sky-200'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {task.status === 'done' ? 'Done' : task.status === 'in_progress' ? 'In Progress' : 'To Do'}
                    </button>
                    <button
                      onClick={() => openEditModal(task)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                      aria-label="Edit task"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => deleteTask(task.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      aria-label="Delete task"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="card p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 pb-4 border-b border-slate-100">
            <div>
              <h2 className="font-display font-bold text-slate-900 text-lg">Daily Schedule Timeline</h2>
              <p className="text-xs text-slate-500">Combined view of your scheduled tasks and calendar events</p>
            </div>
            <input
              type="date"
              value={scheduleDate}
              onChange={(e) => setScheduleDate(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm font-medium"
            />
          </div>

          {scheduleItems.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">
              Nothing scheduled on {formatShortDate(scheduleDate)}.
            </div>
          ) : (
            <div className="relative pl-6 border-l-2 border-slate-200 space-y-4">
              {scheduleItems.map((item) => (
                <div key={`${item.kind}-${item.id}`} className="relative">
                  <span
                    className={`absolute -left-[31px] top-3 w-3.5 h-3.5 rounded-full border-2 border-white shadow-xs ${
                      item.kind === 'event'
                        ? item.important
                          ? 'bg-amber-500'
                          : 'bg-indigo-500'
                        : item.done
                        ? 'bg-emerald-500'
                        : 'bg-sky-500'
                    }`}
                  />
                  <div
                    className={`p-3.5 rounded-xl border ${
                      item.kind === 'event'
                        ? 'bg-amber-50/50 border-amber-200'
                        : item.done
                        ? 'bg-slate-50 border-slate-200 opacity-70'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-700">
                          {item.hasTime
                            ? `${formatTime12(item.startTime)}${item.endTime ? ` – ${formatTime12(item.endTime)}` : ''}`
                            : 'Anytime'}
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                            item.kind === 'event' ? 'bg-amber-200/70 text-amber-900' : 'bg-sky-100 text-sky-800'
                          }`}
                        >
                          {item.kind === 'event' ? (item.important ? 'Important Event' : 'Event') : 'Task'}
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-slate-500">{item.category}</span>
                    </div>
                    <div className={`text-sm font-semibold mt-1 ${item.kind === 'task' && item.done ? 'line-through text-slate-500' : 'text-slate-900'}`}>
                      {item.title}
                    </div>
                    {item.kind === 'event' && item.location && (
                      <div className="text-xs text-slate-500 mt-0.5">📍 {item.location}</div>
                    )}
                    {item.kind === 'task' && (
                      <button
                        onClick={() => toggleTaskDone(item.id)}
                        className="mt-2 text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                      >
                        {item.done ? 'Mark incomplete' : 'Mark complete'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add/Edit Task Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-display font-bold text-slate-900">
                {editingTask ? 'Edit Task' : 'New Task / Work Item'}
              </h3>
              <button onClick={() => setModalOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Task Title</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="What needs to be done?"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Due Date</label>
                  <input
                    type="date"
                    value={form.dueDate}
                    onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Start Time</label>
                  <input
                    type="time"
                    value={form.startTime}
                    onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">End Time</label>
                  <input
                    type="time"
                    value={form.endTime}
                    onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value as TaskCategory })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    {TASK_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Priority</label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value as TaskPriority })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as TaskStatus })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    <option value="todo">To Do</option>
                    <option value="in_progress">In Progress</option>
                    <option value="done">Done</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Estimated Hours</label>
                  <input
                    type="number"
                    step="0.25"
                    min="0"
                    value={form.estimatedHours}
                    onChange={(e) => setForm({ ...form, estimatedHours: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Hours Logged</label>
                  <input
                    type="number"
                    step="0.25"
                    min="0"
                    value={form.loggedHours}
                    onChange={(e) => setForm({ ...form, loggedHours: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Extra details or checklist..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold cursor-pointer"
                >
                  {editingTask ? 'Save Changes' : 'Add Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
