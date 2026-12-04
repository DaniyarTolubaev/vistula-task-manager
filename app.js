const form = document.getElementById("task-form");
const titleInput = document.getElementById("task-title");
const descriptionInput = document.getElementById("task-description");
const submitButton = document.getElementById("task-submit");
const cancelEditButton = document.getElementById("cancel-edit");
const taskList = document.getElementById("task-list");
const taskCount = document.getElementById("task-count");
const statusMessage = document.getElementById("status-message");

let config;
let editingTaskId = null;

function showMessage(message, type) {
  statusMessage.textContent = message;
  statusMessage.className = type ? `status-message ${type}` : "status-message";
}

function getTaskEndpoint(query = "") {
  const baseUrl = config.supabaseUrl.replace(/\/+$/, "");
  const tableName = encodeURIComponent(config.tableName);
  return `${baseUrl}/rest/v1/${tableName}${query}`;
}

function getHeaders(includePrefer = false) {
  const headers = {
    apikey: config.supabasePublishableKey,
    Authorization: `Bearer ${config.supabasePublishableKey}`,
    "Content-Type": "application/json",
  };
  if (includePrefer) {
    headers.Prefer = "return=representation";
  }
  return headers;
}

async function requestTasks(path = "", options = {}) {
  let response;
  try {
    response = await fetch(getTaskEndpoint(path), {
      ...options,
      headers: { ...getHeaders(options.includePrefer), ...options.headers },
    });
  } catch (error) {
    throw new Error("Could not reach Supabase. Check your internet connection and try again.");
  }

  if (!response.ok) {
    const details = await response.text();
    throw new Error(`Supabase request failed (${response.status})${details ? `: ${details}` : "."}`);
  }

  if (response.status === 204) {
    return null;
  }

  return response.json();
}

function createTaskElement(task) {
  const item = document.createElement("article");
  item.className = `task-item${task.completed ? " is-completed" : ""}`;
  item.dataset.id = String(task.id);

  const content = document.createElement("div");
  content.className = "task-content";

  const title = document.createElement("h3");
  title.className = "task-title";
  title.textContent = task.title;

  const description = document.createElement("p");
  description.className = "task-description";
  description.textContent = task.description || "No description provided.";

  const status = document.createElement("span");
  status.className = "task-status";
  status.textContent = task.completed ? "Completed" : "In progress";

  content.append(title, description, status);

  const actions = document.createElement("div");
  actions.className = "task-actions";
  actions.setAttribute("aria-label", `Actions for ${task.title}`);

  const toggleButton = document.createElement("button");
  toggleButton.className = "task-action toggle-task";
  toggleButton.type = "button";
  toggleButton.textContent = task.completed ? "Mark active" : "Complete";
  toggleButton.setAttribute("aria-label", `${task.completed ? "Mark" : "Complete"} ${task.title}`);

  const editButton = document.createElement("button");
  editButton.className = "task-action edit-task";
  editButton.type = "button";
  editButton.textContent = "Edit";
  editButton.setAttribute("aria-label", `Edit ${task.title}`);

  const deleteButton = document.createElement("button");
  deleteButton.className = "task-action delete-task";
  deleteButton.type = "button";
  deleteButton.textContent = "Delete";
  deleteButton.setAttribute("aria-label", `Delete ${task.title}`);

  actions.append(toggleButton, editButton, deleteButton);
  item.append(content, actions);
  return item;
}

async function loadTasks() {
  taskList.replaceChildren();
  const loading = document.createElement("p");
  loading.className = "list-note";
  loading.textContent = "Loading your tasks…";
  taskList.append(loading);
  taskCount.textContent = "Loading…";

  try {
    const tasks = await requestTasks("?select=*");
    renderTasks(tasks);
  } catch (error) {
    taskList.replaceChildren();
    taskCount.textContent = "Unavailable";
    showMessage(error.message, "error");
  }
}

function renderTasks(tasks) {
  taskList.replaceChildren();
  taskCount.textContent = `${tasks.length} ${tasks.length === 1 ? "task" : "tasks"}`;

  if (tasks.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    const icon = document.createElement("span");
    icon.className = "empty-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = "✦";
    const heading = document.createElement("h3");
    heading.textContent = "Nothing on your list yet";
    const text = document.createElement("p");
    text.textContent = "Add your first task and make a little progress today.";
    empty.append(icon, heading, text);
    taskList.append(empty);
    return;
  }

  tasks.forEach((task) => taskList.append(createTaskElement(task)));
}

function resetForm() {
  form.reset();
  editingTaskId = null;
  submitButton.textContent = "Add task";
  cancelEditButton.hidden = true;
  document.getElementById("form-heading").textContent = "Create a task";
}

async function startEditing(taskId) {
  try {
    const tasks = await requestTasks(`?id=eq.${encodeURIComponent(taskId)}&select=*`);
    if (!Array.isArray(tasks) || tasks.length === 0) {
      throw new Error("That task could not be found. Refresh the list and try again.");
    }

    const task = tasks[0];
    editingTaskId = task.id;
    titleInput.value = task.title;
    descriptionInput.value = task.description || "";
    submitButton.textContent = "Save changes";
    cancelEditButton.hidden = false;
    document.getElementById("form-heading").textContent = "Edit task";
    titleInput.focus();
    showMessage("Editing task. Save your changes when you are ready.", "success");
  } catch (error) {
    showMessage(error.message, "error");
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const title = titleInput.value.trim();
  const description = descriptionInput.value.trim();

  if (!title) {
    showMessage("Please enter a task title before saving.", "error");
    titleInput.focus();
    return;
  }

  const payload = { title, description, completed: false };
  const isEditing = editingTaskId !== null;
  const path = isEditing ? `?id=eq.${encodeURIComponent(editingTaskId)}` : "";
  const options = {
    method: isEditing ? "PATCH" : "POST",
    body: JSON.stringify(isEditing ? { title, description } : payload),
    includePrefer: true,
  };

  submitButton.disabled = true;
  showMessage(isEditing ? "Saving your changes…" : "Adding your task…");
  try {
    await requestTasks(path, options);
    resetForm();
    showMessage(isEditing ? "Task updated successfully." : "Task added successfully.", "success");
    await loadTasks();
  } catch (error) {
    showMessage(error.message, "error");
  } finally {
    submitButton.disabled = false;
  }
});

cancelEditButton.addEventListener("click", () => {
  resetForm();
  showMessage("Editing canceled.");
});

taskList.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button) return;

  const taskElement = button.closest(".task-item");
  if (!taskElement) return;
  const taskId = taskElement.dataset.id;

  if (button.classList.contains("edit-task")) {
    await startEditing(taskId);
    return;
  }

  if (button.classList.contains("delete-task")) {
    if (!window.confirm("Delete this task? This cannot be undone.")) return;
    try {
      await requestTasks(`?id=eq.${encodeURIComponent(taskId)}`, { method: "DELETE", includePrefer: true });
      if (String(editingTaskId) === taskId) resetForm();
      showMessage("Task deleted successfully.", "success");
      await loadTasks();
    } catch (error) {
      showMessage(error.message, "error");
    }
    return;
  }

  if (button.classList.contains("toggle-task")) {
    const isCompleted = taskElement.classList.contains("is-completed");
    try {
      await requestTasks(`?id=eq.${encodeURIComponent(taskId)}`, {
        method: "PATCH",
        body: JSON.stringify({ completed: !isCompleted }),
        includePrefer: true,
      });
      showMessage(isCompleted ? "Task marked as in progress." : "Task completed.", "success");
      await loadTasks();
    } catch (error) {
      showMessage(error.message, "error");
    }
  }
});

async function initialize() {
  try {
    const response = await fetch("./config.json");
    if (!response.ok) {
      throw new Error(`Could not load config.json (${response.status}).`);
    }
    config = await response.json();
    if (!config.supabaseUrl || !config.supabasePublishableKey) {
      taskCount.textContent = "Setup needed";
      taskList.replaceChildren();
      showMessage("Add your Supabase project URL and publishable key to config.json to load tasks.", "error");
      return;
    }
    await loadTasks();
  } catch (error) {
    taskCount.textContent = "Unavailable";
    taskList.replaceChildren();
    showMessage(error.message, "error");
  }
}

initialize();
