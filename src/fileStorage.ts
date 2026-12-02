// Loads and saves todos. Where they live depends on how the app was built:
//
//  - 'file':   todos.json in the project folder, read and written by the Vite
//              server (see todoFilePlugin.ts). Used with `npm run dev`,
//              `npm run dev:phone` and `npm run preview`.
//  - 'github': todos.json in a GitHub repository, through GitHub's API. Used
//              by the hosted app (GitHub Pages), so every device shares one list.
//              The deploy workflow turns this on by setting VITE_GITHUB_REPO.
//              Reading a public repo needs nothing; saving needs a GitHub
//              access token, which each device keeps in its own localStorage.

import type { Todo } from './types';

export type StorageMode = 'file' | 'github';

const API = '/api/todos';
const GITHUB_REPO = import.meta.env.VITE_GITHUB_REPO || null; // "owner/repo"
const GITHUB_BRANCH = import.meta.env.VITE_GITHUB_BRANCH || 'main';
const GITHUB_PATH = 'todos.json';
const TOKEN_KEY = 'my-todos:github-token';

export const storageMode: StorageMode = GITHUB_REPO ? 'github' : 'file';
export const githubRepo = GITHUB_REPO;

export interface LoadedTodos {
  todos: Todo[];
  /** When the todos were last saved (ISO time), or null if never. */
  updatedAt: string | null;
}

/** Someone else (e.g. your other device) saved first; reload before saving again. */
export class ConflictError extends Error {}

/** The saved GitHub token no longer works; the device needs to connect again. */
export class AuthError extends Error {}

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

function parseTodoFile(text: string): LoadedTodos {
  const trimmed = text.trim();
  if (!trimmed) return { todos: [], updatedAt: null };
  let data;
  try {
    data = JSON.parse(trimmed);
  } catch {
    throw new Error('todos.json is not valid JSON.');
  }
  const todos = Array.isArray(data) ? data : data?.todos;
  const valid =
    Array.isArray(todos) &&
    todos.every(
      (t) =>
        t && typeof t.id === 'string' && typeof t.title === 'string' && typeof t.completed === 'boolean'
    );
  if (!valid) throw new Error('todos.json does not contain a valid todo list.');
  return { todos, updatedAt: typeof data?.updatedAt === 'string' ? data.updatedAt : null };
}

// ---------- Local file (through the Vite server) ----------

async function fileRequest<T>(init?: RequestInit): Promise<T> {
  const res = await fetch(API, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error ?? `Request failed (${res.status})`);
  return data as T;
}

// ---------- GitHub ----------

export const getToken = (): string | null => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

export function forgetToken() {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* nothing stored */
  }
}

/** File's current version on GitHub; required to save, and how conflicts are spotted. */
let githubSha: string | undefined;

function githubHeaders(token: string | null): HeadersInit {
  return {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

const contentsUrl = () =>
  `https://api.github.com/repos/${GITHUB_REPO}/contents/${GITHUB_PATH}`;

// GitHub sends file contents as base64; these keep non-English text (and emoji) intact.
function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function fromBase64(b64: string): string {
  const binary = atob(b64.replace(/\s/g, ''));
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}

async function githubError(res: Response, action: string): Promise<Error> {
  const data = await res.json().catch(() => null);
  const detail = data?.message ? ` (${data.message})` : '';
  if (res.status === 401) return new AuthError('Your GitHub token is invalid or has expired. Connect again.');
  if (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0') {
    return new Error('GitHub is limiting requests right now. Try again in a few minutes.');
  }
  if (res.status === 403 || (res.status === 404 && action === 'save')) {
    return new Error(`Your GitHub token is not allowed to ${action} todos.json in ${GITHUB_REPO}${detail}.`);
  }
  return new Error(`GitHub could not ${action} todos.json: ${res.status}${detail}`);
}

async function readGithub(): Promise<LoadedTodos> {
  const res = await fetch(`${contentsUrl()}?ref=${encodeURIComponent(GITHUB_BRANCH)}`, {
    headers: githubHeaders(getToken()),
    cache: 'no-store',
  });
  if (res.status === 404) {
    githubSha = undefined; // no file yet: the first save creates it
    return { todos: [], updatedAt: null };
  }
  if (!res.ok) throw await githubError(res, 'read');
  const data = await res.json();
  githubSha = data.sha;
  return parseTodoFile(fromBase64(data.content ?? ''));
}

async function writeGithub(todos: Todo[]): Promise<string> {
  const token = getToken();
  if (!token) throw new Error('Connect GitHub to save changes.');
  const updatedAt = new Date().toISOString();
  const content = JSON.stringify({ updatedAt, todos }, null, 2) + '\n';
  const res = await fetch(contentsUrl(), {
    method: 'PUT',
    headers: { ...githubHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: 'Update todos',
      content: toBase64(content),
      branch: GITHUB_BRANCH,
      ...(githubSha ? { sha: githubSha } : {}),
    }),
  });
  // 409/422: the file changed since we loaded it (another device saved).
  if (res.status === 409 || res.status === 422) {
    throw new ConflictError('Your list was changed on another device.');
  }
  if (!res.ok) throw await githubError(res, 'save');
  const data = await res.json();
  githubSha = data.content?.sha;
  return updatedAt;
}

/** Check a token can reach the repository, then remember it on this device. */
export async function connectGithub(token: string): Promise<void> {
  const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}`, {
    headers: githubHeaders(token),
    cache: 'no-store',
  });
  if (res.status === 401) throw new Error('GitHub did not accept that token. Check you copied all of it.');
  if (!res.ok) throw new Error(`That token cannot access ${GITHUB_REPO} (GitHub answered ${res.status}).`);
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch (e) {
    throw new Error(`This browser would not store the token: ${errorMessage(e)}`);
  }
}

// ---------- Public API ----------

/** Read all todos, plus when they were last saved. */
export function readTodos(): Promise<LoadedTodos> {
  return storageMode === 'github' ? readGithub() : fileRequest<LoadedTodos>();
}

/** Save the full current list. Returns the time it was saved. */
export async function writeTodos(todos: Todo[]): Promise<string> {
  if (storageMode === 'github') return writeGithub(todos);
  const { updatedAt } = await fileRequest<{ updatedAt: string }>({
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(todos),
  });
  return updatedAt;
}
