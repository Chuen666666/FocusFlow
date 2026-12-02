"use strict";

const form = document.querySelector("#todo-form");
const input = document.querySelector("#todo-input");
const message = document.querySelector("#form-message");
const list = document.querySelector("#todo-list");
const emptyState = document.querySelector("#empty-state");
const totalCount = document.querySelector("#total-count");
const activeCount = document.querySelector("#active-count");

const tasks = [];
let nextTaskId = 1;

function renderTasks() {
  list.replaceChildren();

  const orderedTasks = [
    ...tasks.filter((task) => !task.completed),
    ...tasks.filter((task) => task.completed),
  ];

  for (const task of orderedTasks) {
    const item = document.createElement("li");
    item.className = "todo-item";
    if (task.completed) {
      item.classList.add("is-completed");
    }

    const checkbox = document.createElement("input");
    checkbox.className = "todo-checkbox";
    checkbox.type = "checkbox";
    checkbox.checked = task.completed;
    checkbox.dataset.action = "toggle";
    checkbox.dataset.taskId = String(task.id);
    checkbox.setAttribute(
      "aria-label",
      task.completed ? `將「${task.text}」恢復未完成` : `完成「${task.text}」`,
    );

    const text = document.createElement("span");
    text.className = "todo-text";
    text.textContent = task.text;

    const deleteButton = document.createElement("button");
    deleteButton.className = "delete-button";
    deleteButton.type = "button";
    deleteButton.textContent = "刪除";
    deleteButton.dataset.action = "delete";
    deleteButton.dataset.taskId = String(task.id);
    deleteButton.setAttribute("aria-label", `刪除「${task.text}」`);

    item.append(checkbox, text, deleteButton);
    list.append(item);
  }

  const remaining = tasks.filter((task) => !task.completed).length;
  totalCount.textContent = String(tasks.length);
  activeCount.textContent = String(remaining);
  emptyState.hidden = tasks.length > 0;
  list.hidden = tasks.length === 0;
}

form.addEventListener("submit", (event) => {
  event.preventDefault();

  const text = input.value.trim();
  if (!text) {
    message.textContent = "請輸入待辦事項後再新增。";
    input.value = "";
    input.focus();
    return;
  }

  tasks.push({
    id: nextTaskId,
    text,
    completed: false,
  });
  nextTaskId += 1;

  message.textContent = "";
  input.value = "";
  renderTasks();
  input.focus();
});

list.addEventListener("change", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLInputElement) || target.dataset.action !== "toggle") {
    return;
  }

  const taskId = Number(target.dataset.taskId);
  const task = tasks.find((item) => item.id === taskId);
  if (!task) {
    return;
  }

  task.completed = target.checked;
  renderTasks();
});

list.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLButtonElement) || target.dataset.action !== "delete") {
    return;
  }

  const taskId = Number(target.dataset.taskId);
  const taskIndex = tasks.findIndex((item) => item.id === taskId);
  if (taskIndex === -1) {
    return;
  }

  tasks.splice(taskIndex, 1);
  renderTasks();
});

input.addEventListener("input", () => {
  if (message.textContent) {
    message.textContent = "";
  }
});

renderTasks();