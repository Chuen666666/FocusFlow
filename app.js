"use strict";

const form = document.querySelector("#todo-form");
const input = document.querySelector("#todo-input");
const message = document.querySelector("#form-message");
const list = document.querySelector("#todo-list");
const emptyState = document.querySelector("#empty-state");
const totalCount = document.querySelector("#total-count");
const activeCount = document.querySelector("#active-count");
const focusTaskSelect = document.querySelector("#focus-task-select");
const testModeToggle = document.querySelector("#test-mode-toggle");
const timerDuration = document.querySelector("#timer-duration");
const timerDisplay = document.querySelector("#timer-display");
const timerStatus = document.querySelector("#timer-status");
const timerStartButton = document.querySelector("#timer-start");
const timerPauseButton = document.querySelector("#timer-pause");
const timerResumeButton = document.querySelector("#timer-resume");
const timerResetButton = document.querySelector("#timer-reset");

const tasks = [];
let nextTaskId = 1;
let selectedTaskId = "";
let lockedTaskId = null;
let timerState = "idle";
let remainingMs = 25 * 60 * 1000;
let deadlineAt = null;
let intervalId = null;
let lockedTestMode = false;
let activeDurationMs = null;
let completedTaskName = "";

function isTimerLocked() {
  return timerState === "running" || timerState === "paused";
}

function getModeDuration(testMode = testModeToggle.checked) {
  return testMode ? 10 * 1000 : 25 * 60 * 1000;
}

function formatTime(milliseconds) {
  const totalSeconds = Math.ceil(Math.max(0, milliseconds) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function renderTimerDisplay() {
  timerDisplay.textContent = formatTime(remainingMs);
}

function renderFocusTaskOptions() {
  const availableTasks = tasks.filter((task) => !task.completed);
  const selectedValue = isTimerLocked() ? String(lockedTaskId) : selectedTaskId;
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "請選擇一項未完成事項";
  focusTaskSelect.replaceChildren(placeholder);

  for (const task of availableTasks) {
    const option = document.createElement("option");
    option.value = String(task.id);
    option.textContent = task.text;
    focusTaskSelect.append(option);
  }

  if (availableTasks.some((task) => String(task.id) === selectedValue)) {
    focusTaskSelect.value = selectedValue;
  } else {
    focusTaskSelect.value = "";
    if (!isTimerLocked()) {
      selectedTaskId = "";
    }
  }
}

function renderTimerControls() {
  const locked = isTimerLocked();
  const selectedTask = tasks.find(
    (task) => String(task.id) === selectedTaskId && !task.completed,
  );
  const duration = locked ? activeDurationMs : getModeDuration();

  focusTaskSelect.disabled = locked;
  testModeToggle.disabled = locked;
  timerDuration.textContent =
    duration === 10 * 1000 ? "測試模式・10 秒" : "一般模式・25 分鐘";
  timerStartButton.hidden = timerState !== "idle";
  timerStartButton.disabled = !selectedTask;
  timerPauseButton.hidden = timerState !== "running";
  timerResumeButton.hidden = timerState !== "paused";
  timerResetButton.disabled = timerState === "idle";

  if (timerState === "running") {
    const task = tasks.find((item) => item.id === lockedTaskId);
    timerStatus.textContent = `專注中：${task ? task.text : "專注目標"}（任務與模式已鎖定）`;
  } else if (timerState === "paused") {
    const task = tasks.find((item) => item.id === lockedTaskId);
    timerStatus.textContent = `已暫停：${task ? task.text : "專注目標"}（任務與模式仍鎖定）`;
  } else if (timerState === "completed") {
    timerStatus.textContent = `專注完成！「${completedTaskName}」的計時已結束。`;
  } else if (selectedTask) {
    timerStatus.textContent = `準備就緒，專注目標：${selectedTask.text}`;
  } else {
    timerStatus.textContent = "請先從清單選擇一項未完成事項。";
  }

  renderTimerDisplay();
}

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
    const taskIsLocked = isTimerLocked() && task.id === lockedTaskId;
    checkbox.disabled = taskIsLocked;
    checkbox.setAttribute(
      "aria-label",
      task.completed ? `將「${task.text}」恢復未完成` : `完成「${task.text}」`,
    );
    if (taskIsLocked) {
      checkbox.title = "專注計時期間無法變更此任務";
    }

    const text = document.createElement("span");
    text.className = "todo-text";
    text.textContent = task.text;

    const deleteButton = document.createElement("button");
    deleteButton.className = "delete-button";
    deleteButton.type = "button";
    deleteButton.textContent = "刪除";
    deleteButton.dataset.action = "delete";
    deleteButton.dataset.taskId = String(task.id);
    deleteButton.disabled = taskIsLocked;
    deleteButton.setAttribute("aria-label", `刪除「${task.text}」`);
    if (taskIsLocked) {
      deleteButton.title = "專注計時期間無法刪除此任務";
    }

    item.append(checkbox, text, deleteButton);
    list.append(item);
  }

  const remaining = tasks.filter((task) => !task.completed).length;
  totalCount.textContent = String(tasks.length);
  activeCount.textContent = String(remaining);
  emptyState.hidden = tasks.length > 0;
  list.hidden = tasks.length === 0;
  renderFocusTaskOptions();
  renderTimerControls();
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

  if (isTimerLocked() && task.id === lockedTaskId) {
    target.checked = task.completed;
    return;
  }

  task.completed = target.checked;
  if (task.completed && selectedTaskId === String(task.id)) {
    selectedTaskId = "";
  }
  renderTasks();
});

list.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLButtonElement) || target.dataset.action !== "delete") {
    return;
  }

  const taskId = Number(target.dataset.taskId);
  if (isTimerLocked() && taskId === lockedTaskId) {
    return;
  }

  const taskIndex = tasks.findIndex((item) => item.id === taskId);
  if (taskIndex === -1) {
    return;
  }

  tasks.splice(taskIndex, 1);
  if (selectedTaskId === String(taskId)) {
    selectedTaskId = "";
  }
  renderTasks();
});

input.addEventListener("input", () => {
  if (message.textContent) {
    message.textContent = "";
  }
});

function stopTimerInterval() {
  if (intervalId !== null) {
    window.clearInterval(intervalId);
    intervalId = null;
  }
}

function completeTimer() {
  stopTimerInterval();
  remainingMs = 0;
  deadlineAt = null;
  timerState = "completed";
  const task = tasks.find((item) => item.id === lockedTaskId);
  completedTaskName = task ? task.text : "專注目標";
  lockedTaskId = null;
  renderTasks();
}

function updateTimer() {
  if (timerState !== "running" || deadlineAt === null) {
    return;
  }

  remainingMs = Math.max(0, deadlineAt - Date.now());
  if (remainingMs === 0) {
    completeTimer();
    return;
  }

  renderTimerDisplay();
}

function startTimer() {
  if (timerState !== "idle") {
    return;
  }

  const task = tasks.find(
    (item) => String(item.id) === focusTaskSelect.value && !item.completed,
  );
  if (!task) {
    renderTimerControls();
    return;
  }

  selectedTaskId = String(task.id);
  lockedTaskId = task.id;
  lockedTestMode = testModeToggle.checked;
  activeDurationMs = getModeDuration(lockedTestMode);
  remainingMs = activeDurationMs;
  completedTaskName = "";
  deadlineAt = Date.now() + remainingMs;
  timerState = "running";
  renderTasks();
  updateTimer();
  if (timerState === "running" && intervalId === null) {
    intervalId = window.setInterval(updateTimer, 200);
  }
}

function pauseTimer() {
  if (timerState !== "running" || deadlineAt === null) {
    return;
  }

  remainingMs = Math.max(0, deadlineAt - Date.now());
  if (remainingMs === 0) {
    completeTimer();
    return;
  }

  stopTimerInterval();
  deadlineAt = null;
  timerState = "paused";
  renderTasks();
}

function resumeTimer() {
  if (timerState !== "paused" || remainingMs <= 0) {
    return;
  }

  deadlineAt = Date.now() + remainingMs;
  timerState = "running";
  renderTasks();
  if (intervalId === null) {
    intervalId = window.setInterval(updateTimer, 200);
  }
}

function resetTimer() {
  stopTimerInterval();
  deadlineAt = null;
  lockedTaskId = null;
  activeDurationMs = null;
  completedTaskName = "";
  timerState = "idle";
  remainingMs = getModeDuration();
  renderTasks();
}

focusTaskSelect.addEventListener("change", () => {
  if (isTimerLocked()) {
    focusTaskSelect.value = String(lockedTaskId);
    return;
  }

  const task = tasks.find(
    (item) => String(item.id) === focusTaskSelect.value && !item.completed,
  );
  selectedTaskId = task ? String(task.id) : "";
  renderTimerControls();
});

testModeToggle.addEventListener("change", () => {
  if (isTimerLocked()) {
    testModeToggle.checked = lockedTestMode;
    return;
  }

  if (timerState === "idle") {
    remainingMs = getModeDuration();
  }
  renderTimerControls();
});

timerStartButton.addEventListener("click", startTimer);
timerPauseButton.addEventListener("click", pauseTimer);
timerResumeButton.addEventListener("click", resumeTimer);
timerResetButton.addEventListener("click", resetTimer);

renderTasks();