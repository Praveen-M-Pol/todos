// Loads and saves todos to the project's todos.json file.
// The file is read and written by the Vite server (see todoFilePlugin.ts),
// because a browser page cannot access project files directly.

import type { Todo } from './types';

const API = '/api/todos';

export interface LoadedTodos {
  todos: Todo[];
  /** When todos.json was last saved (ISO time), or null if never. */
  updatedAt: string | null;
}

async function request<T>(init?: RequestInit): Promise<T> {
  const res = await fetch(API, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error ?? `Request failed (${res.status})`);
  return data as T;
}

/** Read all todos from todos.json, plus when they were last saved. */
export const readTodos = () => request<LoadedTodos>();

/** Overwrite todos.json with the full current list. Returns the time it was saved. */
export async function writeTodos(todos: Todo[]): Promise<string> {
  const { updatedAt } = await request<{ updatedAt: string }>({
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(todos),
  });
  return updatedAt;
}
