import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AuthError,
  ConflictError,
  forgetToken,
  getToken,
  readTodos,
  storageMode,
  writeTodos,
} from './fileStorage';
import GithubConnect from './GithubConnect';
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
  // Locally the app can always save; the hosted app needs a GitHub token on this device.
  const [connected, setConnected] = useState(() => storageMode === 'file' || !!getToken());
  const pending = useRef<Todo[] | null>(null); // newest list waiting to be saved
  const saving = useRef(false);
  const { theme, toggleTheme } = useTheme();

  const canEdit = loaded && connected;

  /** (Re)load the list. `quiet` skips the status message (used for background refreshes). */
  const load = useCallback(async (quiet = false) => {
    try {
      const { todos: list, updatedAt } = await readTodos();
      // Don't replace the screen if a change was made while this was loading.
      if (saving.current || pending.current) return;
      setTodos(list);
      setUpdatedAt(updatedAt);
      setLoaded(true);
      if (!quiet) setStatus(`Loaded ${list.length} todo${list.length === 1 ? '' : 's'}`);
    } catch (e) {
      if (!quiet) {
        setStatus('');
        setError(`Could not load todos: ${errorMessage(e)}`);
      }
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // When you come back to the tab (e.g. after editing on your phone), fetch the latest list.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && loaded) void load(true);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [load, loaded]);

  // Every change updates the screen at once and is then saved. Saves run one at a
  // time; if several changes happen during a save, only the newest list is sent next.
  function commit(next: Todo[]) {
    setTodos(next);
    setStatus('Saving…');
    pending.current = next;
    if (!saving.current) void flush();
  }

  async function flush() {
    saving.current = true;
    while (pending.current) {
      const list = pending.current;
      pending.current = null;
      try {
        const savedAt = await writeTodos(list);
        setUpdatedAt(savedAt);
        setError('');
        if (!pending.current) setStatus(`Saved at ${new Date(savedAt).toLocaleTimeString()}`);
      } catch (e) {
        pending.current = null;
        saving.current = false;
        if (e instanceof ConflictError) {
          // Never overwrite the other device's changes: show the latest list instead.
          await load(true);
          setError('Your list was changed on another device, so the latest version is shown. Please redo your last change.');
        } else if (e instanceof AuthError) {
          forgetToken();
          setConnected(false);
          setError(e.message);
        } else {
          setError(`Save failed: ${errorMessage(e)}`);
        }
        setStatus('');
        return;
      }
    }
    saving.current = false;
  }

  function disconnect() {
    forgetToken();
    setConnected(false);
    setStatus('Disconnected. This device can now only view todos.');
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

        {storageMode === 'github' && !connected && (
          <GithubConnect
            onConnected={() => {
              setConnected(true);
              setError('');
              setStatus('Connected. Changes now save to GitHub.');
              void load(true);
            }}
          />
        )}

        {/* Disabled until the list has loaded (so a failed load can't overwrite it)
            and, on the hosted app, until this device is connected to GitHub. */}
        <form onSubmit={addTodo} className="composer">
          <div className="composer-row">
            <input
              className="field grow"
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="What needs to be done?"
              disabled={!canEdit}
              aria-label="New todo"
            />
            <button className="btn" type="submit" disabled={!canEdit || !text.trim()}>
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
                  disabled={!canEdit}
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
              disabled={!canEdit}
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
                  : canEdit
                    ? 'No todos here. Add one above.'
                    : 'No todos here.'}
            </li>
          )}
          {visible.map((t) => (
            <TodoItem
              key={t.id}
              todo={t}
              readOnly={!canEdit}
              onUpdate={updateTodo}
              onDelete={deleteTodo}
            />
          ))}
        </ul>

        <footer className="footer">
          <span className={error ? 'error' : 'status'}>{error || status}</span>
          <div className="footer-actions">
            {canEdit && counts.completed > 0 && (
              <button className="ghost small" onClick={clearCompleted}>
                Clear completed
              </button>
            )}
            {storageMode === 'github' && connected && (
              <button className="ghost small" onClick={disconnect} title="Forget the GitHub token on this device">
                Disconnect
              </button>
            )}
          </div>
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
