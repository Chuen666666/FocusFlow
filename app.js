/* exported accountWorkspace, clearStorageIssue, input, isStoredFocusRecord, isTimerLocked, openWorkspace,
            renderTasks, reportDateInput, setStorageIssue, setWorkspaceRecords, setWorkspaceTasks */
'use strict';

const form = document.querySelector('#todo-form');
const input = document.querySelector('#todo-input');
const message = document.querySelector('#form-message');
const list = document.querySelector('#todo-list');
const emptyState = document.querySelector('#empty-state');
const totalCount = document.querySelector('#total-count');
const activeCount = document.querySelector('#active-count');
const focusTaskSelect = document.querySelector('#focus-task-select');
const durationInput = document.querySelector('#duration-input');
const durationSecondsInput = document.querySelector('#duration-seconds');
const timerEditor = document.querySelector('#timer-editor');
const durationFields = [...timerEditor.querySelectorAll('.timer-editor-unit')].map((unit) => ({
    input: unit.querySelector('input'),
    increase: unit.querySelector('[data-step="1"]'),
    decrease: unit.querySelector('[data-step="-1"]')
}));
const timerDisplay = document.querySelector('#timer-display');
const timerEditCompleted = document.querySelector('#timer-edit-completed');
const timerStatus = document.querySelector('#timer-status');
const timerStartButton = document.querySelector('#timer-start');
const timerPauseButton = document.querySelector('#timer-pause');
const timerResumeButton = document.querySelector('#timer-resume');
const timerResetButton = document.querySelector('#timer-reset');
const storageMessage = document.querySelector('#storage-message');
const recordsEmpty = document.querySelector('#records-empty');
const recordList = document.querySelector('#record-list');
const reportDateInput = document.querySelector('#report-date');
const reportTotalDuration = document.querySelector('#report-total-duration');
const reportCompletionCount = document.querySelector('#report-completion-count');
const reportEmpty = document.querySelector('#report-empty');
const reportTaskChart = document.querySelector('#report-task-chart');

const tasks = [];
const focusRecords = [];
const recordTimeFormatter = new Intl.DateTimeFormat('zh-TW', {dateStyle: 'short', timeStyle: 'short'});
const storageKeys = {
    tasks: 'focusflow.tasks.v1',
    records: 'focusflow.focus-records.v1'
};
const storageWritable = {tasks: true, records: true};
const storageIssues = new Map();
const durationKey = 'focusflow.duration-seconds.v1';
const legacyDurationKey = 'focusflow.duration-minutes.v1';
const maxDurationMinutes = Number(durationInput.max);
let accountWorkspace = null;
let focusDurationSeconds = 30 * 60;
let selectedTaskId = '';
let lockedTaskId = null;
let lockedTask = null;
let timerState = 'idle';
let remainingMs = focusDurationSeconds * 1000;
let deadlineAt = null;
let intervalId = null;
let activeDurationMs = null;
let completedTaskName = '';
let sessionStartedAt = null;
let focusSegmentStartedAt = null;
let accumulatedFocusMs = 0;

function renderStorageMessage() {
    storageMessage.textContent = [...storageIssues.values()].join(' ');
    storageMessage.hidden = storageIssues.size === 0;
}

function setStorageIssue(key, text) {
    storageIssues.set(key, text);
    renderStorageMessage();
}

function clearStorageIssue(key) {
    storageIssues.delete(key);
    renderStorageMessage();
}

function isEntityId(value) {
    return (typeof value === 'string' && value.length > 0) || (Number.isSafeInteger(value) && value > 0);
}

function isStoredTask(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value) &&
        isEntityId(value.id) &&
        typeof value.text === 'string' &&
        value.text.trim().length > 0 &&
        typeof value.completed === 'boolean'
    );
}

function isStoredFocusRecord(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value) &&
        typeof value.id === 'string' &&
        value.id.length > 0 &&
        isEntityId(value.taskId) &&
        typeof value.taskName === 'string' &&
        value.taskName.length > 0 &&
        typeof value.startedAt === 'string' &&
        Number.isFinite(Date.parse(value.startedAt)) &&
        typeof value.endedAt === 'string' &&
        Number.isFinite(Date.parse(value.endedAt)) &&
        Number.isSafeInteger(value.plannedDurationSeconds) &&
        value.plannedDurationSeconds > 0 &&
        Number.isSafeInteger(value.focusedSeconds) &&
        value.focusedSeconds >= 0 &&
        (value.isTestMode === undefined || typeof value.isTestMode === 'boolean')
    );
}

function loadStoredItems(collectionName, validator, label) {
    try {
        const storedValue = window.localStorage.getItem(storageKeys[collectionName]);
        if (storedValue === null) {
            return [];
        }

        const parsedValue = JSON.parse(storedValue);
        if (!Array.isArray(parsedValue) || !parsedValue.every(validator)) {
            throw new TypeError('Stored data does not match the expected format.');
        }

        const ids = parsedValue.map((item) => String(item.id));
        if (new Set(ids).size !== ids.length) {
            throw new TypeError('Stored data contains duplicate IDs.');
        }
        return parsedValue;
    } catch (error) {
        storageWritable[collectionName] = false;
        setStorageIssue(
            `${collectionName}-read`,
            `無法讀取或解析已儲存的${label}；為避免覆蓋原資料，已暫停保存這類資料。`
        );
        console.error(`FocusFlow ${label} storage could not be loaded.`, error);
        return [];
    }
}

function saveStoredItems(collectionName, items, label) {
    if (!storageWritable[collectionName]) {
        return;
    }

    try {
        window.localStorage.setItem(storageKeys[collectionName], JSON.stringify(items));
        clearStorageIssue(`${collectionName}-write`);
    } catch (error) {
        setStorageIssue(`${collectionName}-write`, `儲存${label}失敗；本次變更目前只保留在頁面開啟期間。`);
        console.error(`FocusFlow ${label} could not be saved.`, error);
    }
}

function loadSavedData() {
    tasks.push(...loadStoredItems('tasks', isStoredTask, '待辦事項').map((task) => ({...task, id: String(task.id)})));
    focusRecords.push(
        ...loadStoredItems('records', isStoredFocusRecord, '專注紀錄').map((record) => ({
            ...record,
            taskId: String(record.taskId)
        }))
    );
}

function openWorkspace(workspace) {
    accountWorkspace = workspace;
    tasks.length = 0;
    focusRecords.length = 0;
    selectedTaskId = '';
    input.value = '';
    message.textContent = '';
    storageIssues.clear();
    renderStorageMessage();
    if (!workspace) {
        loadSavedData();
    }
    resetTimer();
}

function setWorkspaceTasks(items) {
    tasks.length = 0;
    tasks.push(...items);
    renderTasks();
}

function setWorkspaceRecords(items) {
    focusRecords.length = 0;
    focusRecords.push(...items);
    renderRecentRecords();
    renderDailyReport();
}

function isTimerLocked() {
    return timerState === 'running' || timerState === 'paused';
}

function getFocusDuration() {
    return focusDurationSeconds * 1000;
}

function isValidDuration(seconds) {
    return Number.isInteger(seconds) && seconds >= 1 && seconds <= maxDurationMinutes * 60;
}

function readDurationInputs() {
    if (!durationInput.validity.valid || !durationSecondsInput.validity.valid) {
        return NaN;
    }
    return durationInput.valueAsNumber * 60 + durationSecondsInput.valueAsNumber;
}

function loadDuration() {
    try {
        const savedSeconds = localStorage.getItem(durationKey);
        const stored =
            savedSeconds === null ? Number(localStorage.getItem(legacyDurationKey)) * 60 : Number(savedSeconds);
        if (isValidDuration(stored)) {
            focusDurationSeconds = stored;
        }
    } catch (error) {
        console.warn('FocusFlow could not read the saved duration.', error);
    }
}

function sizeDurationInput() {
    const digits = Math.max(2, Math.min(3, durationInput.value.length));
    durationInput.style.width = `${digits}ch`;
}

function renderDurationInput() {
    [durationInput.value, durationSecondsInput.value] = formatTime(getFocusDuration()).split(':');
    sizeDurationInput();
}

function formatTime(milliseconds) {
    const totalSeconds = Math.ceil(Math.max(0, milliseconds) / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function getLocalDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function formatFocusDuration(totalSeconds) {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    if (minutes === 0) {
        return `${seconds} 秒`;
    }
    return seconds === 0 ? `${minutes} 分鐘` : `${minutes} 分 ${seconds} 秒`;
}

function renderRecentRecords() {
    recordList.replaceChildren();
    const recentRecords = focusRecords
        .filter((record) => !record.isTestMode)
        .sort((first, second) => Date.parse(second.endedAt) - Date.parse(first.endedAt))
        .slice(0, 5);

    recordsEmpty.hidden = recentRecords.length > 0;
    recordList.hidden = recentRecords.length === 0;

    for (const record of recentRecords) {
        const item = document.createElement('li');
        item.className = 'record-item';

        const taskName = document.createElement('span');
        taskName.className = 'record-task-name';
        taskName.textContent = record.taskName;

        const completedAt = document.createElement('time');
        completedAt.className = 'record-details';
        completedAt.dateTime = record.endedAt;
        completedAt.textContent = recordTimeFormatter.format(new Date(record.endedAt));

        const duration = document.createElement('span');
        duration.className = 'record-duration';
        duration.textContent = formatFocusDuration(record.plannedDurationSeconds);
        item.append(taskName, completedAt, duration);
        recordList.append(item);
    }
}

function renderDailyReport() {
    const selectedDate = reportDateInput.value;
    const dailyRecords = focusRecords.filter(
        (record) => !record.isTestMode && getLocalDateKey(new Date(record.endedAt)) === selectedDate
    );
    const totalFocusedSeconds = dailyRecords.reduce((total, record) => total + record.focusedSeconds, 0);
    const secondsByTask = new Map();

    for (const record of dailyRecords) {
        const taskSummary = secondsByTask.get(record.taskId) || {
            taskName: record.taskName,
            seconds: 0
        };
        taskSummary.seconds += record.focusedSeconds;
        secondsByTask.set(record.taskId, taskSummary);
    }

    reportTotalDuration.textContent = formatTime(totalFocusedSeconds * 1000);
    reportCompletionCount.textContent = String(dailyRecords.length);
    reportTaskChart.replaceChildren();

    const taskSummaries = [...secondsByTask.values()].sort((first, second) => second.seconds - first.seconds);
    reportEmpty.hidden = dailyRecords.length > 0;
    reportTaskChart.hidden = taskSummaries.length === 0;
    const longestTaskSeconds = taskSummaries.length > 0 ? taskSummaries[0].seconds : 0;

    for (const taskSummary of taskSummaries) {
        const item = document.createElement('li');
        item.className = 'report-task-row';

        const name = document.createElement('span');
        name.className = 'report-task-name';
        name.textContent = taskSummary.taskName;

        const barTrack = document.createElement('span');
        barTrack.className = 'report-bar-track';
        barTrack.setAttribute('aria-hidden', 'true');

        const bar = document.createElement('span');
        bar.className = 'report-bar';
        bar.style.width = longestTaskSeconds > 0 ? `${(taskSummary.seconds / longestTaskSeconds) * 100}%` : '0%';
        barTrack.append(bar);

        const duration = document.createElement('span');
        duration.className = 'report-task-duration';
        duration.textContent = formatFocusDuration(taskSummary.seconds);

        item.append(name, duration, barTrack);
        reportTaskChart.append(item);
    }
}

function renderTimerDisplay() {
    timerDisplay.textContent = formatTime(remainingMs);
}

function renderFocusTaskOptions() {
    const availableTasks = tasks.filter((task) => !task.completed);
    const selectedValue = isTimerLocked() ? String(lockedTaskId) : selectedTaskId;
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = '請選擇一項未完成事項';
    focusTaskSelect.replaceChildren(placeholder);

    for (const task of availableTasks) {
        const option = document.createElement('option');
        option.value = String(task.id);
        option.textContent = task.text;
        focusTaskSelect.append(option);
    }

    if (availableTasks.some((task) => String(task.id) === selectedValue)) {
        focusTaskSelect.value = selectedValue;
    } else {
        focusTaskSelect.value = '';
        if (!isTimerLocked()) {
            selectedTaskId = '';
        }
    }
}

function renderTimerControls() {
    const locked = isTimerLocked();
    const selectedTask = tasks.find((task) => String(task.id) === selectedTaskId && !task.completed);
    const unavailable = Boolean(accountWorkspace && !accountWorkspace.ready);

    focusTaskSelect.disabled = locked || unavailable;
    for (const field of durationFields) {
        const {input: durationPart, increase, decrease} = field;
        durationPart.disabled = locked;
        const secondsAtLimit =
            durationPart === durationSecondsInput && durationInput.valueAsNumber === maxDurationMinutes;
        increase.disabled = locked || secondsAtLimit || durationPart.valueAsNumber >= Number(durationPart.max);
        decrease.disabled = locked || durationPart.valueAsNumber <= Number(durationPart.min);
    }
    const validDuration = isValidDuration(readDurationInputs());
    const editingDuration = timerState === 'idle';
    timerEditor.hidden = !editingDuration;
    timerDisplay.hidden = !locked;
    timerEditCompleted.hidden = timerState !== 'completed';
    timerStartButton.hidden = !editingDuration;
    timerStartButton.disabled = !selectedTask || unavailable || !validDuration;
    timerPauseButton.hidden = timerState !== 'running';
    timerResumeButton.hidden = timerState !== 'paused';
    timerResetButton.disabled = timerState === 'idle';

    if (timerState === 'running') {
        timerStatus.textContent = `專注中：${lockedTask.text}（任務與時長已鎖定）`;
    } else if (timerState === 'paused') {
        timerStatus.textContent = `已暫停：${lockedTask.text}（任務與時長仍鎖定）`;
    } else if (timerState === 'completed') {
        timerStatus.textContent = `專注完成！「${completedTaskName}」的計時已結束。`;
    } else if (!validDuration) {
        timerStatus.textContent = '請設定 00:01 至 180:00 的時間，秒數須為 0 至 59。';
    } else if (selectedTask) {
        timerStatus.textContent = `準備就緒，專注目標：${selectedTask.text}`;
    } else {
        timerStatus.textContent = '請先從清單選擇一項未完成事項。';
    }

    renderTimerDisplay();
}

function renderTasks() {
    list.replaceChildren();
    const unavailable = Boolean(accountWorkspace && !accountWorkspace.ready);
    input.disabled = unavailable;
    form.querySelector('button').disabled = unavailable;

    const orderedTasks = [...tasks.filter((task) => !task.completed), ...tasks.filter((task) => task.completed)];

    for (const task of orderedTasks) {
        const item = document.createElement('li');
        item.className = 'todo-item';
        if (task.completed) {
            item.classList.add('is-completed');
        }

        const checkbox = document.createElement('input');
        checkbox.className = 'todo-checkbox';
        checkbox.type = 'checkbox';
        checkbox.checked = task.completed;
        checkbox.dataset.action = 'toggle';
        checkbox.dataset.taskId = String(task.id);
        const taskIsLocked = isTimerLocked() && task.id === lockedTaskId;
        checkbox.disabled = taskIsLocked || unavailable;
        checkbox.setAttribute('aria-label', task.completed ? `將「${task.text}」恢復未完成` : `完成「${task.text}」`);
        if (taskIsLocked) {
            checkbox.title = '專注計時期間無法變更此任務';
        }

        const text = document.createElement('span');
        text.className = 'todo-text';
        text.textContent = task.text;

        const deleteButton = document.createElement('button');
        deleteButton.className = 'delete-button';
        deleteButton.type = 'button';
        deleteButton.textContent = '刪除';
        deleteButton.dataset.action = 'delete';
        deleteButton.dataset.taskId = String(task.id);
        deleteButton.disabled = taskIsLocked || unavailable;
        deleteButton.setAttribute('aria-label', `刪除「${task.text}」`);
        if (taskIsLocked) {
            deleteButton.title = '專注計時期間無法刪除此任務';
        }

        const taskControl = document.createElement('label');
        taskControl.className = 'todo-task';
        taskControl.append(checkbox, text);
        item.append(taskControl, deleteButton);
        list.append(item);
    }

    const remaining = tasks.filter((task) => !task.completed).length;
    totalCount.textContent = String(tasks.length);
    activeCount.textContent = String(remaining);
    emptyState.hidden = tasks.length > 0;
    list.hidden = tasks.length === 0;
    renderFocusTaskOptions();
    renderTimerControls();
    renderRecentRecords();
    renderDailyReport();
}

form.addEventListener('submit', (event) => {
    event.preventDefault();

    const text = input.value.trim();
    if (!text) {
        message.textContent = '請輸入待辦事項後再新增。';
        input.value = '';
        input.focus();
        return;
    }

    const task = {id: createRecordId(), text, completed: false};
    message.textContent = '';
    input.value = '';
    if (accountWorkspace) {
        if (!accountWorkspace.ready) {
            input.value = text;
            return;
        }
        accountWorkspace.createTask(task);
    } else {
        tasks.push(task);
        saveStoredItems('tasks', tasks, '待辦事項');
        renderTasks();
    }
    input.focus();
});

list.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.dataset.action !== 'toggle') {
        return;
    }

    const taskId = target.dataset.taskId;
    const task = tasks.find((item) => item.id === taskId);
    if (!task) {
        return;
    }

    if (isTimerLocked() && task.id === lockedTaskId) {
        target.checked = task.completed;
        return;
    }

    if (accountWorkspace) {
        accountWorkspace.toggleTask(task, target.checked);
        return;
    }
    task.completed = target.checked;
    if (task.completed && selectedTaskId === String(task.id)) {
        selectedTaskId = '';
    }
    saveStoredItems('tasks', tasks, '待辦事項');
    renderTasks();
});

list.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLButtonElement) || target.dataset.action !== 'delete') {
        return;
    }

    const taskId = target.dataset.taskId;
    if (isTimerLocked() && taskId === lockedTaskId) {
        return;
    }

    const taskIndex = tasks.findIndex((item) => item.id === taskId);
    if (taskIndex === -1) {
        return;
    }

    if (accountWorkspace) {
        accountWorkspace.deleteTask(taskId);
        return;
    }
    tasks.splice(taskIndex, 1);
    if (selectedTaskId === String(taskId)) {
        selectedTaskId = '';
    }
    saveStoredItems('tasks', tasks, '待辦事項');
    renderTasks();
});

input.addEventListener('input', () => {
    if (message.textContent) {
        message.textContent = '';
    }
});

function stopTimerInterval() {
    if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
    }
}

function createRecordId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
        return window.crypto.randomUUID();
    }
    return `focus-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function completeTimer() {
    if (timerState !== 'running' || lockedTaskId === null) {
        return;
    }

    const endedAt = deadlineAt;
    if (focusSegmentStartedAt !== null) {
        accumulatedFocusMs += Math.max(0, endedAt - focusSegmentStartedAt);
        focusSegmentStartedAt = null;
    }

    stopTimerInterval();
    remainingMs = 0;
    deadlineAt = null;
    timerState = 'completed';
    const task = lockedTask;
    completedTaskName = task ? task.text : '專注目標';

    if (task && sessionStartedAt !== null && activeDurationMs !== null) {
        const record = {
            id: createRecordId(),
            taskId: task.id,
            taskName: task.text,
            startedAt: new Date(sessionStartedAt).toISOString(),
            endedAt: new Date(endedAt).toISOString(),
            plannedDurationSeconds: activeDurationMs / 1000,
            focusedSeconds: Math.floor(Math.min(activeDurationMs, accumulatedFocusMs) / 1000)
        };
        if (accountWorkspace) {
            accountWorkspace.saveRecord(record);
        } else {
            focusRecords.unshift(record);
            saveStoredItems('records', focusRecords, '專注紀錄');
        }
    }

    lockedTaskId = null;
    lockedTask = null;
    sessionStartedAt = null;
    focusSegmentStartedAt = null;
    accumulatedFocusMs = 0;
    renderTasks();
}

function updateTimer() {
    if (timerState !== 'running' || deadlineAt === null) {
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
    if (
        timerState !== 'idle' ||
        (accountWorkspace && !accountWorkspace.ready) ||
        !isValidDuration(readDurationInputs())
    ) {
        return;
    }

    const task = tasks.find((item) => String(item.id) === focusTaskSelect.value && !item.completed);
    if (!task) {
        renderTimerControls();
        return;
    }

    saveDuration();
    selectedTaskId = String(task.id);
    lockedTaskId = task.id;
    lockedTask = {...task};
    activeDurationMs = getFocusDuration();
    remainingMs = activeDurationMs;
    completedTaskName = '';
    sessionStartedAt = Date.now();
    focusSegmentStartedAt = sessionStartedAt;
    accumulatedFocusMs = 0;
    deadlineAt = sessionStartedAt + remainingMs;
    timerState = 'running';
    renderTasks();
    updateTimer();
    if (timerState === 'running' && intervalId === null) {
        intervalId = window.setInterval(updateTimer, 200);
    }
}

function pauseTimer() {
    if (timerState !== 'running' || deadlineAt === null) {
        return;
    }

    const pausedAt = Date.now();
    remainingMs = Math.max(0, deadlineAt - pausedAt);
    if (remainingMs === 0) {
        completeTimer();
        return;
    }

    if (focusSegmentStartedAt !== null) {
        accumulatedFocusMs += Math.max(0, pausedAt - focusSegmentStartedAt);
        focusSegmentStartedAt = null;
    }
    stopTimerInterval();
    deadlineAt = null;
    timerState = 'paused';
    renderTasks();
}

function resumeTimer() {
    if (timerState !== 'paused' || remainingMs <= 0) {
        return;
    }

    const resumedAt = Date.now();
    deadlineAt = resumedAt + remainingMs;
    focusSegmentStartedAt = resumedAt;
    timerState = 'running';
    renderTasks();
    if (intervalId === null) {
        intervalId = window.setInterval(updateTimer, 200);
    }
}

function resetTimer() {
    stopTimerInterval();
    deadlineAt = null;
    lockedTaskId = null;
    lockedTask = null;
    activeDurationMs = null;
    completedTaskName = '';
    sessionStartedAt = null;
    focusSegmentStartedAt = null;
    accumulatedFocusMs = 0;
    timerState = 'idle';
    remainingMs = getFocusDuration();
    renderDurationInput();
    renderTasks();
}

focusTaskSelect.addEventListener('change', () => {
    if (isTimerLocked()) {
        focusTaskSelect.value = String(lockedTaskId);
        return;
    }

    const task = tasks.find((item) => String(item.id) === focusTaskSelect.value && !item.completed);
    selectedTaskId = task ? String(task.id) : '';
    renderTimerControls();
});

function updateDuration() {
    sizeDurationInput();
    const seconds = readDurationInputs();
    if (isValidDuration(seconds)) {
        focusDurationSeconds = seconds;
        remainingMs = getFocusDuration();
    }
    renderTimerControls();
}

function saveDuration() {
    if (!isValidDuration(readDurationInputs())) {
        return;
    }
    renderDurationInput();
    try {
        localStorage.setItem(durationKey, String(focusDurationSeconds));
    } catch (error) {
        console.warn('FocusFlow could not save the duration.', error);
    }
}

function stepDuration(durationPart, amount) {
    if (timerState !== 'idle') {
        return;
    }
    if (durationPart === durationSecondsInput && amount > 0 && durationInput.valueAsNumber === maxDurationMinutes) {
        return;
    }
    if (!durationPart.validity.valid) {
        const [minutes, seconds] = formatTime(getFocusDuration()).split(':');
        durationPart.value = durationPart === durationInput ? minutes : seconds;
    }
    durationPart.stepUp(amount);
    if (durationPart === durationInput && durationInput.valueAsNumber === maxDurationMinutes) {
        durationSecondsInput.value = '00';
    }
    updateDuration();
    saveDuration();
}

for (const {input: durationPart, increase, decrease} of durationFields) {
    increase.addEventListener('click', () => stepDuration(durationPart, 1));
    decrease.addEventListener('click', () => stepDuration(durationPart, -1));
    durationPart.addEventListener('input', updateDuration);
    durationPart.addEventListener('change', saveDuration);
    durationPart.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            stepDuration(durationPart, event.key === 'ArrowUp' ? 1 : -1);
        } else if (event.key === 'Enter') {
            timerStartButton.click();
        }
    });
    durationPart.addEventListener(
        'wheel',
        (event) => {
            if (document.activeElement !== durationPart || event.ctrlKey || event.deltaY === 0) {
                return;
            }
            event.preventDefault();
            stepDuration(durationPart, event.deltaY < 0 ? 1 : -1);
        },
        {passive: false}
    );
}

timerStartButton.addEventListener('click', startTimer);
timerPauseButton.addEventListener('click', pauseTimer);
timerResumeButton.addEventListener('click', resumeTimer);
timerResetButton.addEventListener('click', resetTimer);
timerEditCompleted.addEventListener('click', () => {
    resetTimer();
    durationInput.focus();
});
reportDateInput.addEventListener('change', () => {
    if (accountWorkspace) {
        accountWorkspace.refreshRecords();
    } else {
        renderDailyReport();
    }
});
document.addEventListener('visibilitychange', updateTimer);

reportDateInput.value = getLocalDateKey(new Date());
loadDuration();
openWorkspace(null);
