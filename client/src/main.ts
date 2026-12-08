// ---------- Types ----------
interface Todo {
  id: number;
  title: string;
  done: boolean;
}

type Filter = "all" | "active" | "completed";

// ---------- API ----------
const API = "/api/todos";

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

const api = {
  list: () => request<Todo[]>(API),
  create: (title: string) =>
    request<Todo>(API, { method: "POST", body: JSON.stringify({ title }) }),
  update: (id: number, changes: Partial<Omit<Todo, "id">>) =>
    request<Todo>(`${API}/${id}`, { method: "PATCH", body: JSON.stringify(changes) }),
  remove: (id: number) => request<void>(`${API}/${id}`, { method: "DELETE" }),
};

// ---------- State ----------
const FILTER_KEY = "todo-filter";

const state: { todos: Todo[]; filter: Filter; editingId: number | null; loading: boolean } = {
  todos: [],
  filter: (localStorage.getItem(FILTER_KEY) as Filter) || "all",
  editingId: null,
  loading: true,
};

// ---------- DOM helpers ----------
function $<T extends HTMLElement>(selector: string): T {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Error(`Missing element: ${selector}`);
  return el;
}

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> & { dataset?: Record<string, string> } = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  const { dataset, ...rest } = props;
  Object.assign(el, rest);
  if (dataset) Object.assign(el.dataset, dataset);
  el.append(...children);
  return el;
}

const form = $<HTMLFormElement>("#todo-form");
const input = $<HTMLInputElement>("#todo-input");
const list = $<HTMLUListElement>("#todo-list");
const counter = $<HTMLSpanElement>("#counter");
const clearBtn = $<HTMLButtonElement>("#clear-completed");
const progressBar = $<HTMLDivElement>("#progress-bar");
const progressText = $<HTMLSpanElement>("#progress-text");
const toast = $<HTMLDivElement>("#toast");
const dateEl = $<HTMLParagraphElement>("#today");
const filterButtons = document.querySelectorAll<HTMLButtonElement>(".filters button");

dateEl.textContent = new Date().toLocaleDateString(undefined, {
  weekday: "long",
  month: "long",
  day: "numeric",
});

// ---------- Toast ----------
let toastTimer: number | undefined;
function showToast(message: string): void {
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("show"), 3000);
}

// Run an action optimistically; roll back and notify on failure.
async function withRollback(action: () => Promise<unknown>): Promise<void> {
  const snapshot = state.todos.map((t) => ({ ...t }));
  render();
  try {
    await action();
  } catch {
    state.todos = snapshot;
    render();
    showToast("Couldn't reach the server. Change undone.");
  }
}

// ---------- Rendering ----------
function visibleTodos(): Todo[] {
  if (state.filter === "active") return state.todos.filter((t) => !t.done);
  if (state.filter === "completed") return state.todos.filter((t) => t.done);
  return state.todos;
}

function emptyMessage(): string {
  if (state.todos.length === 0) return "Nothing here yet. Add your first task above.";
  if (state.filter === "active") return "All done. Nice work!";
  return "No completed tasks yet.";
}

function renderItem(todo: Todo): HTMLLIElement {
  const li = h("li", { className: `item${todo.done ? " done" : ""}` });

  const check = h("button", {
    className: "check",
    type: "button",
    title: todo.done ? "Mark as not done" : "Mark as done",
    ariaLabel: todo.done ? "Mark as not done" : "Mark as done",
    innerHTML: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  });
  check.addEventListener("click", () => toggle(todo.id));

  let body: HTMLElement;
  if (state.editingId === todo.id) {
    const edit = h("input", { className: "edit", value: todo.title, type: "text" });
    let finished = false;
    const finish = (save: boolean) => {
      if (finished) return;
      finished = true;
      if (save) rename(todo.id, edit.value);
      else {
        state.editingId = null;
        render();
      }
    };
    edit.addEventListener("keydown", (e) => {
      if (e.key === "Enter") finish(true);
      if (e.key === "Escape") finish(false);
    });
    edit.addEventListener("blur", () => finish(true));
    requestAnimationFrame(() => {
      edit.focus();
      edit.setSelectionRange(edit.value.length, edit.value.length);
    });
    body = edit;
  } else {
    body = h("span", { className: "title", title: "Double-click to edit" }, todo.title);
    body.addEventListener("dblclick", () => {
      state.editingId = todo.id;
      render();
    });
  }

  const editBtn = h("button", {
    className: "icon",
    type: "button",
    title: "Edit",
    ariaLabel: "Edit",
    innerHTML:
      '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>',
  });
  editBtn.addEventListener("click", () => {
    state.editingId = todo.id;
    render();
  });

  const delBtn = h("button", {
    className: "icon danger",
    type: "button",
    title: "Delete",
    ariaLabel: "Delete",
    innerHTML:
      '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 11v6M14 11v6M6 7l1 12h10l1-12M9 7V4h6v3"/></svg>',
  });
  delBtn.addEventListener("click", () => {
    li.classList.add("leaving");
    li.addEventListener("animationend", () => remove(todo.id), { once: true });
  });

  li.append(check, body, h("div", { className: "actions" }, editBtn, delBtn));
  return li;
}

function render(): void {
  list.replaceChildren();

  if (state.loading) {
    for (let i = 0; i < 3; i++) list.append(h("li", { className: "item skeleton" }));
  } else {
    const items = visibleTodos();
    if (items.length === 0) {
      list.append(h("li", { className: "empty" }, emptyMessage()));
    } else {
      list.append(...items.map(renderItem));
    }
  }

  const total = state.todos.length;
  const completed = state.todos.filter((t) => t.done).length;
  const active = total - completed;
  const pct = total === 0 ? 0 : Math.round((completed / total) * 100);

  counter.textContent = `${active} ${active === 1 ? "task" : "tasks"} left`;
  progressBar.style.width = `${pct}%`;
  progressText.textContent = `${pct}%`;
  clearBtn.disabled = completed === 0;

  const counts: Record<Filter, number> = { all: total, active, completed };
  filterButtons.forEach((btn) => {
    const f = btn.dataset.filter as Filter;
    btn.classList.toggle("active", f === state.filter);
    const badge = btn.querySelector(".count");
    if (badge) badge.textContent = String(counts[f]);
  });
}

// ---------- Actions ----------
async function load(): Promise<void> {
  try {
    state.todos = await api.list();
  } catch {
    showToast("Couldn't load tasks. Is the server running?");
  } finally {
    state.loading = false;
    render();
  }
}

async function add(title: string): Promise<void> {
  try {
    const todo = await api.create(title);
    state.todos.push(todo);
    if (state.filter === "completed") setFilter("all");
    render();
  } catch {
    showToast("Couldn't add the task.");
  }
}

function toggle(id: number): void {
  const todo = state.todos.find((t) => t.id === id);
  if (!todo) return;
  todo.done = !todo.done;
  withRollback(() => api.update(id, { done: todo.done }));
}

function rename(id: number, value: string): void {
  state.editingId = null;
  const todo = state.todos.find((t) => t.id === id);
  const title = value.trim();
  if (!todo || !title || title === todo.title) return render();
  todo.title = title;
  withRollback(() => api.update(id, { title }));
}

function remove(id: number): void {
  state.todos = state.todos.filter((t) => t.id !== id);
  withRollback(() => api.remove(id));
}

function clearCompleted(): void {
  const doneIds = state.todos.filter((t) => t.done).map((t) => t.id);
  state.todos = state.todos.filter((t) => !t.done);
  withRollback(() => Promise.all(doneIds.map(api.remove)));
}

function setFilter(filter: Filter): void {
  state.filter = filter;
  localStorage.setItem(FILTER_KEY, filter);
  render();
}

// ---------- Events ----------
form.addEventListener("submit", (e: SubmitEvent) => {
  e.preventDefault();
  const title = input.value.trim();
  if (!title) {
    input.classList.add("shake");
    input.addEventListener("animationend", () => input.classList.remove("shake"), { once: true });
    return;
  }
  input.value = "";
  add(title);
});

filterButtons.forEach((btn) =>
  btn.addEventListener("click", () => setFilter(btn.dataset.filter as Filter))
);

clearBtn.addEventListener("click", clearCompleted);

document.addEventListener("keydown", (e) => {
  if (e.key === "/" && document.activeElement !== input && state.editingId === null) {
    e.preventDefault();
    input.focus();
  }
});

render();
load();
