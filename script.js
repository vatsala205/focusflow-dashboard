const STORAGE_KEY = "focusflow-dashboard-state";

const defaultState = {
  energy: 7,
  reflection: "",
  focusMinutes: 0,
  tasks: [
    { id: crypto.randomUUID(), title: "Finish database systems notes", category: "Deep Work", complete: false },
    { id: crypto.randomUUID(), title: "Revise two aptitude sections", category: "Revision", complete: true },
    { id: crypto.randomUUID(), title: "Draft frontend project README", category: "Assignment", complete: false },
  ],
  habits: [
    { id: crypto.randomUUID(), title: "Morning planning", streak: 6, doneToday: true },
    { id: crypto.randomUUID(), title: "No phone during focus block", streak: 4, doneToday: false },
    { id: crypto.randomUUID(), title: "30 minutes revision", streak: 8, doneToday: true },
  ],
};

const state = loadState();
let taskFilter = "all";

const elements = {
  taskForm: document.querySelector("#task-form"),
  taskTitle: document.querySelector("#task-title"),
  taskCategory: document.querySelector("#task-category"),
  taskList: document.querySelector("#task-list"),
  taskTemplate: document.querySelector("#task-template"),
  filterChips: document.querySelectorAll(".filter-chip"),
  habitList: document.querySelector("#habit-list"),
  habitTemplate: document.querySelector("#habit-template"),
  resetButton: document.querySelector("#reset-dashboard"),
  tasksComplete: document.querySelector("#tasks-complete"),
  focusMinutes: document.querySelector("#focus-minutes"),
  habitScore: document.querySelector("#habit-score"),
  energySlider: document.querySelector("#energy-slider"),
  energyValue: document.querySelector("#energy-value"),
  reflectionInput: document.querySelector("#reflection-input"),
  reflectionCount: document.querySelector("#reflection-count"),
  saveReflection: document.querySelector("#save-reflection"),
  taskCountPill: document.querySelector("#task-count-pill"),
  timerMinutes: document.querySelector("#timer-minutes"),
  timerSeconds: document.querySelector("#timer-seconds"),
  timerCaption: document.querySelector("#timer-caption"),
  timerRing: document.querySelector(".timer-ring"),
  startTimer: document.querySelector("#start-timer"),
  pauseTimer: document.querySelector("#pause-timer"),
  switchMode: document.querySelector("#switch-mode"),
  sessionBadge: document.querySelector("#session-badge"),
  presetChips: document.querySelectorAll(".preset-chip"),
};

const timer = {
  mode: "focus",
  totalSeconds: 25 * 60,
  remainingSeconds: 25 * 60,
  intervalId: null,
};

bindEvents();
renderAll();

function bindEvents() {
  elements.taskForm.addEventListener("submit", handleTaskSubmit);
  elements.resetButton.addEventListener("click", handleReset);
  elements.energySlider.addEventListener("input", handleEnergyChange);
  elements.reflectionInput.addEventListener("input", handleReflectionTyping);
  elements.saveReflection.addEventListener("click", handleReflectionSave);
  elements.startTimer.addEventListener("click", startTimer);
  elements.pauseTimer.addEventListener("click", pauseTimer);
  elements.switchMode.addEventListener("click", handleModeSwitch);

  elements.presetChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      setPreset(Number(chip.dataset.minutes), chip.dataset.mode);
      setActivePreset(chip);
    });
  });

  elements.filterChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      taskFilter = chip.dataset.filter;
      elements.filterChips.forEach((item) => item.classList.toggle("active", item === chip));
      renderTasks();
    });
  });
}

function handleTaskSubmit(event) {
  event.preventDefault();

  const title = elements.taskTitle.value.trim();
  const category = elements.taskCategory.value;

  if (!title) {
    return;
  }

  state.tasks.unshift({
    id: crypto.randomUUID(),
    title,
    category,
    complete: false,
  });

  elements.taskForm.reset();
  persistAndRender();
}

function handleReset() {
  const confirmed = window.confirm("Reset all FocusFlow data? This will clear tasks, habits, notes, and stats.");

  if (!confirmed) {
    return;
  }

  localStorage.removeItem(STORAGE_KEY);
  window.location.reload();
}

function handleEnergyChange(event) {
  state.energy = Number(event.target.value);
  persistAndRender();
}

function handleReflectionTyping(event) {
  updateReflectionCount(event.target.value.length);
}

function handleReflectionSave() {
  state.reflection = elements.reflectionInput.value.trim();
  persistAndRender();
}

function toggleTask(id) {
  state.tasks = state.tasks.map((task) =>
    task.id === id ? { ...task, complete: !task.complete } : task
  );
  persistAndRender();
}

function deleteTask(id) {
  state.tasks = state.tasks.filter((task) => task.id !== id);
  persistAndRender();
}

function toggleHabit(id) {
  state.habits = state.habits.map((habit) => {
    if (habit.id !== id) {
      return habit;
    }

    const doneToday = !habit.doneToday;
    return {
      ...habit,
      doneToday,
      streak: doneToday ? habit.streak + 1 : Math.max(0, habit.streak - 1),
    };
  });

  persistAndRender();
}

function startTimer() {
  if (timer.intervalId) {
    return;
  }

  timer.intervalId = window.setInterval(() => {
    timer.remainingSeconds -= 1;

    if (timer.remainingSeconds <= 0) {
      window.clearInterval(timer.intervalId);
      timer.intervalId = null;
      timer.remainingSeconds = 0;

      if (timer.mode === "focus") {
        state.focusMinutes += Math.round(timer.totalSeconds / 60);
        persistState();
      }

      renderStats();
      renderTimer();
      window.alert(timer.mode === "focus" ? "Focus session complete." : "Break complete. Ready to get back in? ");
      return;
    }

    renderTimer();
  }, 1000);
}

function pauseTimer() {
  if (!timer.intervalId) {
    return;
  }

  window.clearInterval(timer.intervalId);
  timer.intervalId = null;
}

function handleModeSwitch() {
  const nextMode = timer.mode === "focus" ? "break" : "focus";
  const nextMinutes = nextMode === "focus" ? 25 : 10;
  setPreset(nextMinutes, nextMode);
  setActivePreset(null);
}

function setPreset(minutes, mode) {
  pauseTimer();
  timer.mode = mode;
  timer.totalSeconds = minutes * 60;
  timer.remainingSeconds = timer.totalSeconds;
  renderTimer();
}

function setActivePreset(activeChip) {
  elements.presetChips.forEach((chip) => {
    chip.classList.toggle("active", chip === activeChip);
  });
}

function renderAll() {
  renderTasks();
  renderHabits();
  renderStats();
  renderReflection();
  renderTimer();
}

function renderTasks() {
  elements.taskList.innerHTML = "";

  if (state.tasks.length === 0) {
    elements.taskList.innerHTML = '<div class="empty-state">No tasks yet. Add one meaningful priority to start the day.</div>';
    elements.taskCountPill.textContent = "0 active";
    return;
  }

  const activeCount = state.tasks.filter((task) => !task.complete).length;
  elements.taskCountPill.textContent = `${activeCount} active`;

  const visibleTasks = state.tasks.filter((task) => {
    if (taskFilter === "active") {
      return !task.complete;
    }

    if (taskFilter === "done") {
      return task.complete;
    }

    return true;
  });

  if (visibleTasks.length === 0) {
    elements.taskList.innerHTML = '<div class="empty-state">No tasks in this view yet. Try a different filter or add a new priority.</div>';
    return;
  }

  visibleTasks.forEach((task) => {
    const fragment = elements.taskTemplate.content.cloneNode(true);
    const card = fragment.querySelector(".task-card");
    const title = fragment.querySelector(".task-card__title");
    const meta = fragment.querySelector(".task-card__meta");
    const toggle = fragment.querySelector(".task-toggle");
    const deleteButton = fragment.querySelector(".task-delete");

    title.textContent = task.title;
    meta.textContent = task.category;
    card.classList.toggle("is-complete", task.complete);
    toggle.setAttribute("aria-pressed", String(task.complete));
    toggle.setAttribute("aria-label", task.complete ? `Mark ${task.title} active` : `Mark ${task.title} complete`);
    deleteButton.setAttribute("aria-label", `Delete ${task.title}`);

    toggle.addEventListener("click", () => toggleTask(task.id));
    deleteButton.addEventListener("click", () => deleteTask(task.id));

    elements.taskList.appendChild(fragment);
  });
}

function renderHabits() {
  elements.habitList.innerHTML = "";

  state.habits.forEach((habit) => {
    const fragment = elements.habitTemplate.content.cloneNode(true);
    const card = fragment.querySelector(".habit-card");
    const title = fragment.querySelector(".habit-card__title");
    const streak = fragment.querySelector(".habit-card__streak");
    const button = fragment.querySelector(".habit-toggle");

    title.textContent = habit.title;
    streak.textContent = `${habit.streak} day streak`;
    button.textContent = habit.doneToday ? "Completed" : "Mark done";
    card.classList.toggle("is-done", habit.doneToday);
    button.setAttribute("aria-pressed", String(habit.doneToday));
    button.setAttribute("aria-label", habit.doneToday ? `Mark ${habit.title} not done today` : `Mark ${habit.title} done today`);

    button.addEventListener("click", () => toggleHabit(habit.id));

    elements.habitList.appendChild(fragment);
  });
}

function renderStats() {
  const completedTasks = state.tasks.filter((task) => task.complete).length;
  const habitCompletion = state.habits.length
    ? Math.round((state.habits.filter((habit) => habit.doneToday).length / state.habits.length) * 100)
    : 0;

  elements.tasksComplete.textContent = completedTasks;
  elements.focusMinutes.textContent = state.focusMinutes;
  elements.habitScore.textContent = `${habitCompletion}%`;
  elements.energySlider.value = String(state.energy);
  elements.energyValue.textContent = `${state.energy}/10`;
}

function renderReflection() {
  elements.reflectionInput.value = state.reflection;
  updateReflectionCount(state.reflection.length);
}

function renderTimer() {
  const minutes = Math.floor(timer.remainingSeconds / 60);
  const seconds = timer.remainingSeconds % 60;
  const elapsed = timer.totalSeconds - timer.remainingSeconds;
  const progress = timer.totalSeconds === 0 ? 0 : (elapsed / timer.totalSeconds) * 100;
  const isFocus = timer.mode === "focus";

  elements.timerMinutes.textContent = String(minutes).padStart(2, "0");
  elements.timerSeconds.textContent = String(seconds).padStart(2, "0");
  elements.timerCaption.textContent = isFocus
    ? "One intentional session can reset the whole day."
    : "Recovery is part of performance, not a pause from it.";
  elements.sessionBadge.textContent = isFocus ? "Focus" : "Break";
  elements.switchMode.textContent = isFocus ? "Switch to break" : "Switch to focus";
  elements.timerRing.style.setProperty("--progress", `${progress}%`);
}

function updateReflectionCount(length) {
  elements.reflectionCount.textContent = `${length} / 400`;
}

function persistAndRender() {
  persistState();
  renderAll();
}

function persistState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) {
      return structuredClone(defaultState);
    }

    return { ...structuredClone(defaultState), ...JSON.parse(saved) };
  } catch {
    return structuredClone(defaultState);
  }
}
