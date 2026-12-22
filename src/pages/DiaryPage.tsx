import React, { useEffect, useMemo, useState } from 'react';
import {
  Save,
  Trash2,
  Search,
  Moon,
  Sparkles,
  Check,
  Plus,
  Calendar as CalendarIcon,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DiaryMood } from '../types';
import { MOOD_META } from '../data/constants';
import { getHolidayByDate } from '../data/sriLankanHolidays';
import { formatLongDate, formatShortDate } from '../utils/format';

export function DiaryPage() {
  const { data, today, selectedDate, setSelectedDate, upsertDiaryEntry, deleteDiaryEntry } = useApp();
  const [search, setSearch] = useState('');
  const [moodFilter, setMoodFilter] = useState<string>('all');
  const [savedNotice, setSavedNotice] = useState(false);

  const existingEntry = useMemo(
    () => data.diaryEntries.find((d) => d.date === selectedDate),
    [data.diaryEntries, selectedDate]
  );

  const [title, setTitle] = useState('');
  const [mood, setMood] = useState<DiaryMood>('good');
  const [energy, setEnergy] = useState(4);
  const [content, setContent] = useState('');
  const [highlights, setHighlights] = useState('');
  const [gratitude, setGratitude] = useState('');
  const [improvements, setImprovements] = useState('');
  const [tagsInput, setTagsInput] = useState('');

  useEffect(() => {
    if (existingEntry) {
      setTitle(existingEntry.title);
      setMood(existingEntry.mood);
      setEnergy(existingEntry.energy);
      setContent(existingEntry.content);
      setHighlights(existingEntry.highlights);
      setGratitude(existingEntry.gratitude);
      setImprovements(existingEntry.improvements);
      setTagsInput(existingEntry.tags.join(', '));
    } else {
      setTitle('');
      setMood('good');
      setEnergy(4);
      setContent('');
      setHighlights('');
      setGratitude('');
      setImprovements('');
      setTagsInput('');
    }
    setSavedNotice(false);
  }, [existingEntry, selectedDate]);

  const holiday = getHolidayByDate(selectedDate);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...data.diaryEntries]
      .filter((entry) => {
        if (moodFilter !== 'all' && entry.mood !== moodFilter) return false;
        if (!q) return true;
        return (
          entry.title.toLowerCase().includes(q) ||
          entry.content.toLowerCase().includes(q) ||
          entry.improvements.toLowerCase().includes(q) ||
          entry.tags.some((t) => t.toLowerCase().includes(q)) ||
          entry.date.includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [data.diaryEntries, search, moodFilter]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const tags = tagsInput
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    upsertDiaryEntry({
      id: existingEntry?.id,
      date: selectedDate,
      title: title.trim() || `Daily Update — ${formatShortDate(selectedDate)}`,
      mood,
      energy,
      content: content.trim(),
      highlights: highlights.trim(),
      gratitude: gratitude.trim(),
      improvements: improvements.trim(),
      tags,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Daily Diary & Reflection</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Capture daily updates, wins, gratitude, and what you want to improve tomorrow
          </p>
        </div>
        <button
          onClick={() => setSelectedDate(today)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          Today’s Entry
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Past Entries Sidebar */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="card p-4 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search diary entries or tags..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div className="flex flex-wrap gap-1">
              <button
                onClick={() => setMoodFilter('all')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                  moodFilter === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                All
              </button>
              {(Object.keys(MOOD_META) as DiaryMood[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setMoodFilter(m)}
                  className={`px-2 py-1 rounded-full text-[11px] font-medium cursor-pointer ${
                    moodFilter === m ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {MOOD_META[m].emoji}
                </button>
              ))}
            </div>
          </div>

          <div className="card p-3 space-y-1.5 max-h-[540px] overflow-y-auto">
            <div className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Saved Entries ({filteredEntries.length})
            </div>
            {filteredEntries.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">No diary entries match.</div>
            ) : (
              filteredEntries.map((entry) => {
                const active = entry.date === selectedDate;
                return (
                  <button
                    key={entry.id}
                    onClick={() => setSelectedDate(entry.date)}
                    className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                      active
                        ? 'bg-indigo-50 border-indigo-200 ring-1 ring-indigo-500/20'
                        : 'bg-white border-transparent hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-500">
                        {formatShortDate(entry.date)}
                        {entry.date === today ? ' • Today' : ''}
                      </span>
                      <span className="text-sm" title={MOOD_META[entry.mood].label}>
                        {MOOD_META[entry.mood].emoji}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900 truncate mt-0.5">{entry.title}</div>
                    <p className="text-xs text-slate-500 line-clamp-2 mt-0.5">{entry.content}</p>
                    {entry.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {entry.tags.slice(0, 3).map((tag) => (
                          <span key={tag} className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Diary Editor */}
        <section className="lg:col-span-8">
          <form onSubmit={handleSave} className="card p-5 sm:p-7 space-y-5">
            {/* Date & Holiday Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600">
                  {existingEntry ? 'Editing Saved Entry' : 'New Daily Entry'}
                </div>
                <h2 className="font-display font-bold text-xl text-slate-900 mt-0.5">{formatLongDate(selectedDate)}</h2>
                {holiday && (
                  <div className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200">
                    <Moon className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                    {holiday.name}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <CalendarIcon className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="pl-8 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
                  />
                </div>
                {existingEntry && (
                  <button
                    type="button"
                    onClick={() => deleteDiaryEntry(existingEntry.id)}
                    className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    title="Delete entry"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Title */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Entry Headline</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Give your day a short title..."
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-base font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* Mood & Energy */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">How are you feeling?</label>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(MOOD_META) as DiaryMood[]).map((m) => (
                    <button
                      type="button"
                      key={m}
                      onClick={() => setMood(m)}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                        mood === m
                          ? `${MOOD_META[m].bg} ${MOOD_META[m].color} ring-2 ring-offset-1 ring-slate-200`
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {MOOD_META[m].emoji} {MOOD_META[m].label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Energy / Productivity: <span className="text-indigo-700 font-bold">{energy} / 5</span>
                </label>
                <div className="flex gap-1.5">
                  {[1, 2, 3, 4, 5].map((lvl) => (
                    <button
                      type="button"
                      key={lvl}
                      onClick={() => setEnergy(lvl)}
                      className={`flex-1 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                        lvl <= energy
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Main Journal Content */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Daily Update / Journal</label>
              <textarea
                rows={6}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write freely about what happened today, how work went, money decisions, and thoughts..."
                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* Structured Reflection Prompts */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 mb-1">
                  <Sparkles className="w-3.5 h-3.5" /> Key Highlights / Wins
                </label>
                <textarea
                  rows={3}
                  value={highlights}
                  onChange={(e) => setHighlights(e.target.value)}
                  placeholder="What went well today?"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/30 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-amber-700 mb-1">What I Need to Improve Tomorrow</label>
                <textarea
                  rows={3}
                  value={improvements}
                  onChange={(e) => setImprovements(e.target.value)}
                  placeholder="Habits, spending, or work focus to improve..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-amber-200/80 bg-amber-50/30 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Gratitude</label>
                <input
                  type="text"
                  value={gratitude}
                  onChange={(e) => setGratitude(e.target.value)}
                  placeholder="One or more things you’re grateful for..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Tags (comma separated)</label>
                <input
                  type="text"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="work, family, investing, health"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            {/* Save Bar */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <div className="text-xs text-emerald-600 font-semibold flex items-center gap-1.5">
                {savedNotice && (
                  <>
                    <Check className="w-4 h-4" /> Saved to your diary!
                  </>
                )}
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold cursor-pointer shadow-xs"
              >
                <Save className="w-4 h-4" />
                Save Entry
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
