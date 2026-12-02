// Vite plugin that lets the React app read and write ./todos.json.
//
// A browser page cannot touch files in the project folder on its own, so
// the Vite server (already running for `npm run dev` / `npm run preview`)
// exposes two routes for it:
//
//   GET /api/todos  -> { todos, updatedAt } from todos.json
//   PUT /api/todos  -> replaces the todos in todos.json; returns { ok, updatedAt }
//
// There is no separate backend: this runs inside the Vite server.

import fs from 'node:fs/promises';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Connect, Plugin } from 'vite';

const ROUTE = '/api/todos';
const MAX_BODY_BYTES = 1024 * 1024; // 1 MB is far more than any todo list needs
const MAX_TODOS = 5000;

/** A request the client got wrong: answered with this status and message. */
class HttpError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = '';
    let size = 0;
    req.setEncoding('utf8');
    req.on('data', (chunk: string) => {
      size += Buffer.byteLength(chunk);
      // Past the limit, keep reading but stop storing, then answer 413 at the end.
      if (size <= MAX_BODY_BYTES) body += chunk;
    });
    req.on('end', () =>
      size > MAX_BODY_BYTES ? reject(new HttpError(413, 'Request is too large.')) : resolve(body)
    );
    req.on('error', reject);
  });
}

function send(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(data));
}

/**
 * Only the app's own page may use this route. Browsers send an Origin header
 * on cross-site requests; if it doesn't match the server's own host, refuse.
 * (Vite also checks this, but the route shouldn't rely on Vite's internals.)
 */
function assertSameOrigin(req: IncomingMessage) {
  const origin = req.headers.origin;
  if (!origin) return; // same-origin GETs and non-browser tools send none
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new HttpError(403, 'Forbidden.');
  }
  if (originHost !== req.headers.host) throw new HttpError(403, 'Forbidden.');
}

const isString = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Check one todo and keep only the known fields, so nothing unexpected reaches the file. */
function cleanTodo(value: unknown, index: number) {
  const t = value as Record<string, unknown> | null;
  const ok =
    t !== null &&
    typeof t === 'object' &&
    isString(t.id, 100) &&
    t.id.length > 0 &&
    isString(t.title, 1000) &&
    t.title.trim().length > 0 &&
    typeof t.completed === 'boolean' &&
    isString(t.createdAt, 40) &&
    (t.dueDate === undefined || (isString(t.dueDate, 10) && DAY.test(t.dueDate)));
  if (!ok) throw new HttpError(400, `Todo #${index + 1} is not valid.`);
  const todo = t as { id: string; title: string; completed: boolean; createdAt: string; dueDate?: string };
  return {
    id: todo.id,
    title: todo.title,
    completed: todo.completed,
    createdAt: todo.createdAt,
    ...(todo.dueDate ? { dueDate: todo.dueDate } : {}),
  };
}

function cleanTodos(value: unknown) {
  if (!Array.isArray(value)) throw new HttpError(400, 'Expected a list of todos.');
  if (value.length > MAX_TODOS) throw new HttpError(400, `At most ${MAX_TODOS} todos are allowed.`);
  return value.map(cleanTodo);
}

interface TodoFileData {
  todos: ReturnType<typeof cleanTodos>;
  /** When the todos were last saved (ISO time), or null if never. */
  updatedAt: string | null;
}

async function readTodos(file: string): Promise<TodoFileData> {
  let text = '';
  try {
    text = (await fs.readFile(file, 'utf8')).trim();
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
  }
  if (!text) return { todos: [], updatedAt: null }; // missing or empty file = no todos yet
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('todos.json is not valid JSON.');
  }
  const list = Array.isArray(data) ? data : data?.todos;
  if (!Array.isArray(list)) throw new Error('todos.json does not contain a todo list.');
  // A hand-edited file with a bad entry is reported rather than silently
  // "fixed", so the next save can't quietly drop anything.
  let todos;
  try {
    todos = cleanTodos(list);
  } catch (e) {
    throw new Error(`todos.json: ${e instanceof Error ? e.message : e}`);
  }
  // Files written by hand may lack updatedAt; fall back to the file's modified time.
  const updatedAt =
    typeof data?.updatedAt === 'string' ? data.updatedAt : (await fs.stat(file)).mtime.toISOString();
  return { todos, updatedAt };
}

async function writeTodos(file: string, todos: TodoFileData['todos']): Promise<string> {
  const updatedAt = new Date().toISOString();
  const content = JSON.stringify({ updatedAt, todos }, null, 2);
  // Write to a temporary file first, then swap it in, so a crash mid-write
  // never leaves todos.json half written.
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, content + '\n', 'utf8');
  await fs.rename(tmp, file);
  return updatedAt;
}

export default function todoFilePlugin(fileName = 'todos.json'): Plugin {
  let file = '';
  // Requests are handled one at a time so overlapping saves can't interleave.
  let queue: Promise<unknown> = Promise.resolve();

  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    if (req.url?.split('?')[0] !== ROUTE) return next();

    queue = queue.then(async () => {
      try {
        assertSameOrigin(req);
        if (req.method === 'GET') {
          send(res, 200, await readTodos(file));
        } else if (req.method === 'PUT') {
          // Requiring JSON means a browser can't send this from another site
          // without a CORS preflight, which this route never approves.
          if (!req.headers['content-type']?.startsWith('application/json')) {
            throw new HttpError(415, 'Expected JSON.');
          }
          let body: unknown;
          try {
            body = JSON.parse(await readBody(req));
          } catch (e) {
            throw e instanceof HttpError ? e : new HttpError(400, 'Request is not valid JSON.');
          }
          send(res, 200, { ok: true, updatedAt: await writeTodos(file, cleanTodos(body)) });
        } else {
          res.setHeader('Allow', 'GET, PUT');
          throw new HttpError(405, 'Method not allowed.');
        }
      } catch (e) {
        if (e instanceof HttpError) send(res, e.status, { error: e.message });
        else send(res, 500, { error: e instanceof Error ? e.message : String(e) });
      }
    });
  };

  return {
    name: 'todo-file',
    configResolved(config) {
      file = path.resolve(config.root, fileName);
    },
    config: () => ({
      // Saving todos.json must not make Vite reload the page.
      server: { watch: { ignored: [`**/${fileName}`, `**/${fileName}.tmp`] } },
    }),
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
