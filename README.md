# Todo App

A simple todo app with a **Node.js + Express** backend and a **TypeScript** frontend.

## Features
- Add, edit (double-click), complete and delete tasks
- Filter by All / Active / Completed
- Progress bar and "clear completed"
- Light and dark mode (follows your system)
- Press `/` to jump to the input

## Run it
```bash
npm install
npm start
```
Then open http://localhost:3000

While working on the frontend, run `npm run watch` in a second terminal to recompile TypeScript on save.

## API
| Method | Route | Description |
|---|---|---|
| GET | `/api/todos` | List todos |
| POST | `/api/todos` | Create a todo `{ "title": "..." }` |
| PATCH | `/api/todos/:id` | Update `{ "title"?: string, "done"?: boolean }` |
| DELETE | `/api/todos/:id` | Delete a todo |

Todos are kept in memory, so they reset when the server restarts.
