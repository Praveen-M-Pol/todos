# My Todos

A todo app built with React and TypeScript that saves your todos to a plain JSON file, `todos.json`, in the project folder. There is no database and no separate backend server: the Vite dev server that runs the app also reads and writes the file.

## Features

- **Add, edit, complete and delete** todos. Every change is saved to `todos.json` straight away.
- **Due dates (optional).** Pick **Today**, **Tomorrow** or **Next week**, or choose any date. Labels such as "Today", "Tomorrow" or "2 days overdue" are coloured red when overdue, amber when due today and blue when due within 3 days.
- **Filters** for All, Active, Overdue and Done, each with a count.
- **Sorting** by newest first (new todos appear at the top) or by due date.
- **Header** with today's date, when your todos were last saved, counts for to do, due today, overdue and done, and a progress bar.
- **Dark mode.** It follows your device's setting until you choose a theme with the toggle, then remembers your choice in that browser.
- **Works on phones**, with large tap targets and space for screen notches.

## Requirements

- [Node.js](https://nodejs.org/) **20.19 or later**, or **22.12 or later** (required by Vite 8)
- Any modern browser

## Getting started

```bash
npm install
npm run dev
```

Open the address it prints, normally <http://localhost:5173>.

If `todos.json` doesn't exist, the app starts with an empty list and creates the file on the first save.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app on this computer only. |
| `npm run dev:phone` | Starts the app so phones and other devices on the same Wi-Fi can open it (see [Using it on your phone](#using-it-on-your-phone)). |
| `npm run build` | Checks types and builds the app into `dist/`. |
| `npm run typecheck` | Checks types without building. |
| `npm run preview` | Serves the built app from `dist/`. Saving to `todos.json` works here too. |

## How saving works

A web page can't read or write files on your computer by itself, so the app asks the Vite server to do it. [`todoFilePlugin.ts`](todoFilePlugin.ts) adds one route to the dev and preview servers:

| Request | Result |
|---|---|
| `GET /api/todos` | Returns `{ todos, updatedAt }` from `todos.json`. |
| `PUT /api/todos` | Replaces the todos in `todos.json` with the list sent, and returns `{ ok, updatedAt }`. |

Each save rewrites the whole file. Saves happen one at a time, in order. Each save is written to a temporary file first and then swapped in, so a crash can't leave `todos.json` half-written.

### File format

```json
{
  "updatedAt": "2026-12-02T14:38:05.669Z",
  "todos": [
    {
      "id": "2aede3a5-5151-449c-8ba5-d7b0feced81f",
      "title": "Buy milk",
      "completed": false,
      "createdAt": "2026-12-02T14:25:48.929Z",
      "dueDate": "2026-12-05"
    }
  ]
}
```

- `dueDate` is optional and is a calendar day (`YYYY-MM-DD`).
- You can edit the file by hand while the app is closed. Reload the page after editing: the app reads the file when it loads, and the next save from an open page overwrites the file.
- If the file isn't valid, for example a todo has no title, the app shows an error and doesn't overwrite it, so you can fix it.

## Security

The `/api/todos` route:

- only accepts requests from the app's own page, so other websites can't read or change your todos;
- only accepts saves sent as JSON;
- refuses requests larger than 1 MB;
- checks every todo and drops any unknown fields before writing.

Vite also blocks requests sent under unexpected host names (DNS rebinding).

There is **no login**. With `npm run dev`, only this computer can reach the app. With `npm run dev:phone`, **anyone on the same network can view and edit your todos**, so only use it on networks you trust.

## Using it on your phone

1. Run `npm run dev:phone`.
2. On a phone connected to the same Wi-Fi, open the **Network** address it prints, for example `http://192.168.1.20:5173`.
3. If Windows asks whether Node.js can use the network, allow it on **private** networks.

## Limitations

- **The app only saves while Vite is running** (`npm run dev`, `npm run dev:phone` or `npm run preview`). If you upload `dist/` to a static host such as GitHub Pages, the page loads but can't load or save todos.
- **There is one shared list.** Everyone who opens the app sees and edits the same `todos.json`.
- **Two open tabs don't sync.** If the app is open in two tabs or on two devices, each one keeps its own copy until reloaded, and the last save wins.

## Project structure

```
├── index.html            Page shell; sets the theme before the page draws
├── todoFilePlugin.ts     Vite add-on that reads and writes todos.json
├── vite.config.ts        Vite configuration
├── todos.json            Your todos (created automatically)
└── src/
    ├── main.tsx          Starts React
    ├── App.tsx           Main screen: header, add form, filters, list
    ├── TodoItem.tsx      One todo, with inline editing
    ├── fileStorage.ts    Loads and saves todos through /api/todos
    ├── dates.ts          Due-date and "last updated" labels
    ├── theme.ts          Light and dark mode
    ├── icons.tsx         Inline SVG icons
    ├── types.ts          Shared TypeScript types
    └── styles.css        All styles, including the dark theme
```

## Built with

[React 18](https://react.dev/), [TypeScript](https://www.typescriptlang.org/) and [Vite 8](https://vite.dev/).
