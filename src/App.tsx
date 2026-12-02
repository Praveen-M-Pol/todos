import React, { useEffect, useRef, useState } from 'react';
import { readTodos, writeTodos } from './fileStorage';
import TodoItem from './TodoItem';
import { daysUntil, isOverdue, todayKey, updatedLabel } from './dates';
import { MoonIcon, PlusIcon, SunIcon } from './icons';
import { useTheme } from './theme';
import type { Filter, SortOrder, Todo } from './types';

const FILTERS: Record<Filter, { label: string; test: (t: Todo) => boolean }> = {
  all: { label: 'All', test: () => true },
  active: { label: 'Active', test: (t) => !t.completed },
  overdue: { label: 'Overdue', test: isOverdue },
  completed: { label: 'Done', test: (t) => t.completed },
};

const FILTER_NAMES = Object.keys(FILTERS) as Filter[];

/** Due-date sort: open todos first, earliest due date first, undated last. */
function byDueDate(a: Todo, b: Todo): number {
  if (a.completed !== b.completed) return a.completed ? 1 : -1;
  if (!a.dueDate && !b.dueDate) return 0;
  if (!a.dueDate) return 1;
  if (!b.dueDate) return -1;
  return a.dueDate.localeCompare(b.dueDate) || byNewest(a, b);
}

/** Newest first, so a freshly added todo always appears at the top. */
function byNewest(a: Todo, b: Todo): number {
  return b.createdAt.localeCompare(a.createdAt);
}

/** "YYYY-MM-DD" for today plus `days`. */
function dayFromToday(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const QUICK_DATES = [
  { label: 'Today', days: 0 },
  { label: 'Tomorrow', days: 1 },
  { label: 'Next week', days: 7 },
];

const errorMessage = (e: unknown): string => (e instanceof Error ? e.message : String(e));

const newId = (): string =>
  crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;

export default function App() {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [text, setText] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<SortOrder>('added');
  const [status, setStatus] = useState('Loading todos…');
  const [error, setError] = useState('');
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const writeQueue = useRef<Promise<void>>(Promise.resolve());
  const { theme, toggleTheme } = useTheme();

  // Load todos from todos.json on startup.
  useEffect(() => {
    readTodos()
      .then(({ todos: list, updatedAt }) => {
        setTodos(list);
        setUpdatedAt(updatedAt);
        setLoaded(true);
        setStatus(`Loaded ${list.length} todo${list.length === 1 ? '' : 's'}`);
      })
      .catch((e) => {
        setStatus('');
        setError(`Could not load todos: ${errorMessage(e)}`);
      });
  }, []);

  // Every change updates the screen AND rewrites todos.json. Writes are queued
  // so rapid edits are saved in order and never overlap.
  function commit(next: Todo[]) {
    setTodos(next);
    setStatus('Saving…');
    writeQueue.current = writeQueue.current
      .then(() => writeTodos(next))
      .then((savedAt) => {
        setUpdatedAt(savedAt);
        setStatus(`Saved at ${new Date(savedAt).toLocaleTimeString()}`);
        setError('');
      })
      .catch((e: unknown) => setError(`Save failed: ${errorMessage(e)}`));
  }

  function addTodo(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const title = text.trim();
    if (!title) return;
    const todo: Todo = { id: newId(), title, completed: false, createdAt: new Date().toISOString() };
    if (dueDate) todo.dueDate = dueDate;
    commit([...todos, todo]);
    setText('');
    setDueDate('');
  }

  const updateTodo = (id: string, changes: Partial<Omit<Todo, 'id'>>) =>
    commit(todos.map((t) => (t.id === id ? { ...t, ...changes } : t)));
  const deleteTodo = (id: string) => commit(todos.filter((t) => t.id !== id));
  const clearCompleted = () => commit(todos.filter((t) => !t.completed));

  const counts = Object.fromEntries(
    FILTER_NAMES.map((f) => [f, todos.filter(FILTERS[f].test).length])
  ) as Record<Filter, number>;
  const dueToday = todos.filter((t) => !t.completed && t.dueDate && daysUntil(t.dueDate) === 0).length;
  const progress = todos.length ? Math.round((counts.completed / todos.length) * 100) : 0;

  const visible = todos.filter(FILTERS[filter].test);
  visible.sort(sort === 'due' ? byDueDate : byNewest);

  const today = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="page">
      <main className="card">
        <header className="hero">
          <div className="hero-top">
            <div>
              <p className="eyebrow">
                <span>{today}</span>
                {updatedAt && (
                  <>
                    <span className="dot" aria-hidden>
                      •
                    </span>
                    <span title={new Date(updatedAt).toLocaleString()}>
                      Updated {updatedLabel(updatedAt)}
                    </span>
                  </>
                )}
              </p>
              <h1>My Todos</h1>
            </div>
            <button
              className="theme-toggle"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            >
              {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
            </button>
          </div>

          <div className="stats">
            <Stat value={counts.active} label="To do" />
            <Stat value={dueToday} label="Due today" tone={dueToday ? 'amber' : undefined} />
            <Stat value={counts.overdue} label="Overdue" tone={counts.overdue ? 'red' : undefined} />
            <Stat value={counts.completed} label="Done" />
          </div>

          <div className="progress" aria-label={`${progress}% complete`}>
            <div className="progress-bar" style={{ width: `${progress}%` }} />
          </div>
          <p className="progress-label">{progress}% complete</p>
        </header>

        {/* Disabled until the file has loaded, so a failed load can't overwrite it. */}
        <form onSubmit={addTodo} className="composer">
          <div className="composer-row">
            <input
              className="field grow"
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="What needs to be done?"
              disabled={!loaded}
              aria-label="New todo"
            />
            <button className="btn" type="submit" disabled={!loaded || !text.trim()}>
              <PlusIcon /> Add
            </button>
          </div>
          <div className="composer-row due-row">
            <span className="due-caption">Due</span>
            {QUICK_DATES.map((q) => {
              const value = dayFromToday(q.days);
              return (
                <button
                  key={q.label}
                  type="button"
                  className={`chip ${dueDate === value ? 'selected' : ''}`}
                  onClick={() => setDueDate(dueDate === value ? '' : value)}
                  disabled={!loaded}
                >
                  {q.label}
                </button>
              );
            })}
            <input
              className="field date"
              type="date"
              min={todayKey()}
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              disabled={!loaded}
              aria-label="Due date"
            />
            {dueDate && (
              <button type="button" className="ghost small" onClick={() => setDueDate('')}>
                Clear
              </button>
            )}
          </div>
        </form>

        <div className="toolbar">
          <nav className="tabs" aria-label="Filter todos">
            {FILTER_NAMES.map((f) => (
              <button
                key={f}
                className={`tab ${filter === f ? 'active' : ''}`}
                onClick={() => setFilter(f)}
                aria-pressed={filter === f}
              >
                {FILTERS[f].label}
                <span className="count">{counts[f]}</span>
              </button>
            ))}
          </nav>
          <label className="sort">
            Sort
            <select value={sort} onChange={(e) => setSort(e.target.value as SortOrder)}>
              <option value="added">Newest first</option>
              <option value="due">Due date</option>
            </select>
          </label>
        </div>

        <ul className="list">
          {loaded && visible.length === 0 && (
            <li className="empty">
              <span className="empty-emoji" aria-hidden>
                {filter === 'overdue' ? '🎉' : '📝'}
              </span>
              {filter === 'overdue'
                ? 'Nothing overdue. Nice work!'
                : filter === 'completed'
                  ? 'Nothing finished yet.'
                  : 'No todos here. Add one above.'}
            </li>
          )}
          {visible.map((t) => (
            <TodoItem key={t.id} todo={t} onUpdate={updateTodo} onDelete={deleteTodo} />
          ))}
        </ul>

        <footer className="footer">
          <span className={error ? 'error' : 'status'}>{error || status}</span>
          {counts.completed > 0 && (
            <button className="ghost small" onClick={clearCompleted}>
              Clear completed
            </button>
          )}
        </footer>
      </main>
    </div>
  );
}

function Stat({ value, label, tone }: { value: number; label: string; tone?: 'red' | 'amber' }) {
  return (
    <div className={`stat ${tone ?? ''}`}>
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </div>
  );
}
