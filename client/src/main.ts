interface Todo {
  id: number;
  title: string;
  done: boolean;
}

const API = "/api/todos";

const form = document.getElementById("todo-form") as HTMLFormElement;
const input = document.getElementById("todo-input") as HTMLInputElement;
const list = document.getElementById("todo-list") as HTMLUListElement;
const counter = document.getElementById("counter") as HTMLParagraphElement;

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
  return res.status === 204 ? (undefined as T) : res.json();
}

function render(todos: Todo[]): void {
  list.innerHTML = "";
  for (const todo of todos) {
    const li = document.createElement("li");
    li.className = todo.done ? "done" : "";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = todo.done;
    checkbox.addEventListener("change", async () => {
      await request<Todo>(`${API}/${todo.id}`, {
        method: "PATCH",
        body: JSON.stringify({ done: checkbox.checked }),
      });
      load();
    });

    const span = document.createElement("span");
    span.textContent = todo.title;

    const del = document.createElement("button");
    del.textContent = "✕";
    del.title = "Delete";
    del.addEventListener("click", async () => {
      await request<void>(`${API}/${todo.id}`, { method: "DELETE" });
      load();
    });

    li.append(checkbox, span, del);
    list.appendChild(li);
  }
  const left = todos.filter((t) => !t.done).length;
  counter.textContent = `${left} of ${todos.length} left`;
}

async function load(): Promise<void> {
  const todos = await request<Todo[]>(API);
  render(todos);
}

form.addEventListener("submit", async (e: SubmitEvent) => {
  e.preventDefault();
  const title = input.value.trim();
  if (!title) return;
  await request<Todo>(API, { method: "POST", body: JSON.stringify({ title }) });
  input.value = "";
  load();
});

load();
