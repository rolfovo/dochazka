(function () {
  "use strict";

  const STORAGE_KEY = "dochazka.records.v1";
  const DEFAULT_CLIENT_NAME = "Slavia pojišťovna a.s.";
  const START_HOUR = 6;
  const END_HOUR = 22;
  const HOUR_HEIGHT = 60;
  const STEP_MINUTES = 15;
  const DAY_NAMES = ["Ne", "Po", "Út", "St", "Čt", "Pá", "So"];
  const DAY_NAMES_LONG = ["Neděle", "Pondělí", "Úterý", "Středa", "Čtvrtek", "Pátek", "Sobota"];
  const MONTHS = [
    "Leden",
    "Únor",
    "Březen",
    "Duben",
    "Květen",
    "Červen",
    "Červenec",
    "Srpen",
    "Září",
    "Říjen",
    "Listopad",
    "Prosinec"
  ];

  const state = {
    currentDate: stripTime(new Date()),
    view: "week",
    records: [],
    editingId: null,
    draft: null,
    drag: null
  };

  const elements = {
    periodTitle: document.getElementById("periodTitle"),
    periodSubtitle: document.getElementById("periodSubtitle"),
    todayButton: document.getElementById("todayButton"),
    prevPeriod: document.getElementById("prevPeriod"),
    nextPeriod: document.getElementById("nextPeriod"),
    exportCsv: document.getElementById("exportCsv"),
    calendar: document.getElementById("calendar"),
    periodHours: document.getElementById("periodHours"),
    periodEntries: document.getElementById("periodEntries"),
    daySummary: document.getElementById("daySummary"),
    recentList: document.getElementById("recentList"),
    dialog: document.getElementById("entryDialog"),
    form: document.getElementById("entryForm"),
    dialogTitle: document.getElementById("dialogTitle"),
    closeDialog: document.getElementById("closeDialog"),
    cancelDialog: document.getElementById("cancelDialog"),
    saveEntry: document.getElementById("saveEntry"),
    deleteEntry: document.getElementById("deleteEntry"),
    dialogError: document.getElementById("dialogError"),
    entryDate: document.getElementById("entryDate"),
    entryStart: document.getElementById("entryStart"),
    entryEnd: document.getElementById("entryEnd"),
    entryDuration: document.getElementById("entryDuration"),
    entryProject: document.getElementById("entryProject"),
    entryDescription: document.getElementById("entryDescription"),
    reportMonth: document.getElementById("reportMonth"),
    openReport: document.getElementById("openReport")
  };

  bindEvents();
  initializeApp();

  async function initializeApp() {
    elements.reportMonth.value = toYearMonth(state.currentDate);
    try {
      state.records = await loadRecords();
    } catch (error) {
      state.records = loadLocalRecords();
      elements.periodSubtitle.textContent = "Serverová data se nepodařilo načíst";
    }
    render();
  }

  function bindEvents() {
    elements.prevPeriod.addEventListener("click", () => movePeriod(-1));
    elements.nextPeriod.addEventListener("click", () => movePeriod(1));
    elements.todayButton.addEventListener("click", () => {
      state.currentDate = stripTime(new Date());
      render();
    });
    elements.exportCsv.addEventListener("click", exportCsv);
    elements.openReport.addEventListener("click", openMonthlyReport);

    document.querySelectorAll("[data-view]").forEach((button) => {
      button.addEventListener("click", () => {
        state.view = button.dataset.view;
        render();
      });
    });

    elements.form.addEventListener("submit", (event) => {
      event.preventDefault();
      saveDialog();
    });

    elements.closeDialog.addEventListener("click", closeDialog);
    elements.cancelDialog.addEventListener("click", closeDialog);
    elements.deleteEntry.addEventListener("click", deleteCurrentEntry);

    [elements.entryDate, elements.entryStart, elements.entryEnd].forEach((input) => {
      input.addEventListener("input", updateDialogDuration);
    });

    document.addEventListener("pointermove", onPointerMove);
    document.addEventListener("pointerup", onPointerUp);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && state.drag) {
        clearDrag();
      }
    });
  }

  function render() {
    updateViewButtons();
    updateHeader();
    syncReportMonth();

    if (state.view === "month") {
      renderMonth();
    } else {
      const days = state.view === "day" ? [state.currentDate] : getWeekDays(state.currentDate);
      renderTimeline(days);
    }

    renderSummary();
  }

  function syncReportMonth() {
    if (document.activeElement !== elements.reportMonth) {
      elements.reportMonth.value = toYearMonth(state.currentDate);
    }
  }

  function updateViewButtons() {
    document.querySelectorAll("[data-view]").forEach((button) => {
      button.classList.toggle("active", button.dataset.view === state.view);
    });
  }

  function updateHeader() {
    const date = state.currentDate;
    elements.todayButton.textContent = state.view === "day" ? "Dnes" : state.view === "month" ? "Tento měsíc" : "Tento týden";

    if (state.view === "day") {
      elements.periodTitle.textContent = `${DAY_NAMES_LONG[date.getDay()]} ${formatLongDate(date)}`;
      elements.periodSubtitle.textContent = "Denní záznam";
      return;
    }

    if (state.view === "month") {
      elements.periodTitle.textContent = `${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
      elements.periodSubtitle.textContent = "Měsíční přehled";
      return;
    }

    elements.periodTitle.textContent = `${MONTHS[date.getMonth()]} ${date.getFullYear()} Týden ${getIsoWeek(date)}`;
    elements.periodSubtitle.textContent = "Týdenní kalendář";
  }

  function renderTimeline(days) {
    elements.calendar.innerHTML = "";

    const timeline = document.createElement("div");
    timeline.className = "timeline";
    timeline.style.setProperty("--day-count", String(days.length));

    const header = document.createElement("div");
    header.className = "timeline-header";
    header.appendChild(createElement("div", "timeline-corner", ""));

    days.forEach((date) => {
      const heading = createElement("div", "day-heading", `${DAY_NAMES[date.getDay()]} ${date.getDate()}.`);
      heading.classList.toggle("today", isSameDay(date, new Date()));
      header.appendChild(heading);
    });

    const body = document.createElement("div");
    body.className = "timeline-body";

    const scale = document.createElement("div");
    scale.className = "time-scale";
    scale.style.minHeight = `${(END_HOUR - START_HOUR) * HOUR_HEIGHT}px`;
    for (let hour = START_HOUR; hour <= END_HOUR; hour += 1) {
      const label = createElement("div", "time-label", `${pad(hour)}:00`);
      label.style.top = `${(hour - START_HOUR) * HOUR_HEIGHT}px`;
      scale.appendChild(label);
    }
    body.appendChild(scale);

    days.forEach((date) => {
      const column = document.createElement("div");
      column.className = "day-column";
      column.dataset.date = toISODate(date);
      column.style.minHeight = `${(END_HOUR - START_HOUR) * HOUR_HEIGHT}px`;
      column.classList.toggle("today", isSameDay(date, new Date()));
      column.addEventListener("pointerdown", onColumnPointerDown);

      getRecordsForDate(toISODate(date)).forEach((record) => {
        column.appendChild(createEntryNode(record));
      });

      body.appendChild(column);
    });

    timeline.appendChild(header);
    timeline.appendChild(body);
    elements.calendar.appendChild(timeline);
  }

  function renderMonth() {
    elements.calendar.innerHTML = "";

    const month = document.createElement("div");
    month.className = "month-view";

    ["Po", "Út", "St", "Čt", "Pá", "So", "Ne"].forEach((name) => {
      month.appendChild(createElement("div", "month-head", name));
    });

    const first = new Date(state.currentDate.getFullYear(), state.currentDate.getMonth(), 1);
    const start = startOfWeek(first);

    for (let index = 0; index < 42; index += 1) {
      const date = addDays(start, index);
      const iso = toISODate(date);
      const day = document.createElement("button");
      day.type = "button";
      day.className = "month-day";
      day.classList.toggle("outside", date.getMonth() !== state.currentDate.getMonth());
      day.classList.toggle("today", isSameDay(date, new Date()));
      day.addEventListener("click", () => {
        state.currentDate = date;
        state.view = "day";
        render();
      });

      const records = getRecordsForDate(iso);
      const total = records.reduce((sum, record) => sum + recordDuration(record), 0);
      const dateLine = document.createElement("div");
      dateLine.className = "month-date";
      dateLine.appendChild(createElement("span", "", String(date.getDate())));
      if (total > 0) {
        dateLine.appendChild(createElement("span", "month-total", formatDuration(total)));
      }
      day.appendChild(dateLine);

      records.slice(0, 3).forEach((record) => {
        day.appendChild(createElement("div", "month-item", `${record.start} ${record.description || record.project || "Práce"}`));
      });

      month.appendChild(day);
    }

    elements.calendar.appendChild(month);
  }

  function createEntryNode(record) {
    const entry = document.createElement("button");
    entry.type = "button";
    entry.className = "entry";
    entry.dataset.id = record.id;

    const start = timeToMinutes(record.start);
    const end = timeToMinutes(record.end);
    entry.style.top = `${((start - START_HOUR * 60) / 60) * HOUR_HEIGHT}px`;
    entry.style.height = `${Math.max(26, ((end - start) / 60) * HOUR_HEIGHT)}px`;

    const time = createElement("span", "entry-time", `${record.start} - ${record.end} `);
    time.appendChild(createElement("span", "entry-meta", `[${formatDuration(recordDuration(record))}]`));
    entry.appendChild(time);
    entry.appendChild(createElement("span", "entry-title", record.description || record.project || "Práce"));

    entry.addEventListener("pointerdown", (event) => event.stopPropagation());
    entry.addEventListener("click", () => openDialog(record));

    return entry;
  }

  function renderSummary() {
    const visibleDates = getVisibleDates();
    const visibleSet = new Set(visibleDates.map(toISODate));
    const visibleRecords = state.records
      .filter((record) => visibleSet.has(record.date))
      .sort(compareRecords);
    const totalMinutes = visibleRecords.reduce((sum, record) => sum + recordDuration(record), 0);

    elements.periodHours.textContent = formatDuration(totalMinutes);
    elements.periodEntries.textContent = visibleRecords.length === 0
      ? "Žádné záznamy"
      : `${visibleRecords.length} ${plural(visibleRecords.length, "záznam", "záznamy", "záznamů")}`;

    elements.daySummary.innerHTML = "";
    visibleDates.forEach((date) => {
      const records = getRecordsForDate(toISODate(date));
      const minutes = records.reduce((sum, record) => sum + recordDuration(record), 0);
      const row = document.createElement("div");
      row.className = "summary-row";
      row.appendChild(createElement("strong", "", `${DAY_NAMES[date.getDay()]} ${date.getDate()}. ${date.getMonth() + 1}.`));
      row.appendChild(createElement("span", "", formatDuration(minutes)));
      elements.daySummary.appendChild(row);
    });

    elements.recentList.innerHTML = "";
    const recent = [...state.records].sort(compareRecords).reverse().slice(0, 6);
    if (recent.length === 0) {
      elements.recentList.appendChild(createElement("div", "empty-state", "Zatím tu není žádný záznam."));
      return;
    }

    recent.forEach((record) => {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "recent-row";
      row.addEventListener("click", () => openDialog(record));
      row.appendChild(createElement("strong", "", `${formatShortDate(parseISODate(record.date))} ${record.start}`));
      row.appendChild(createElement("span", "", formatDuration(recordDuration(record))));
      row.appendChild(createElement("span", "", record.description || record.project || "Práce"));
      elements.recentList.appendChild(row);
    });
  }

  function getVisibleDates() {
    if (state.view === "day") {
      return [state.currentDate];
    }

    if (state.view === "month") {
      const first = new Date(state.currentDate.getFullYear(), state.currentDate.getMonth(), 1);
      const dates = [];
      const lastDay = new Date(state.currentDate.getFullYear(), state.currentDate.getMonth() + 1, 0).getDate();
      for (let day = 1; day <= lastDay; day += 1) {
        dates.push(new Date(first.getFullYear(), first.getMonth(), day));
      }
      return dates;
    }

    return getWeekDays(state.currentDate);
  }

  function onColumnPointerDown(event) {
    if (event.button !== 0) {
      return;
    }

    const column = event.currentTarget;
    const start = minutesFromPointer(event, column);
    const preview = document.createElement("div");
    preview.className = "entry preview";
    column.appendChild(preview);
    column.classList.add("dragging");
    column.setPointerCapture(event.pointerId);

    state.drag = {
      pointerId: event.pointerId,
      date: column.dataset.date,
      column,
      start,
      current: start,
      preview
    };

    updatePreview();
  }

  function onPointerMove(event) {
    if (!state.drag || event.pointerId !== state.drag.pointerId) {
      return;
    }

    state.drag.current = minutesFromPointer(event, state.drag.column);
    updatePreview();
  }

  function onPointerUp(event) {
    if (!state.drag || event.pointerId !== state.drag.pointerId) {
      return;
    }

    const drag = state.drag;
    const start = Math.min(drag.start, drag.current);
    let end = Math.max(drag.start, drag.current);
    let finalStart = start;

    if (end - finalStart < STEP_MINUTES) {
      end = Math.min(END_HOUR * 60, finalStart + 60);
      if (end - finalStart < STEP_MINUTES) {
        finalStart = Math.max(START_HOUR * 60, end - 60);
      }
    }

    const record = {
      id: createId(),
      date: drag.date,
      start: minutesToTime(finalStart),
      end: minutesToTime(end),
      project: "",
      description: ""
    };

    clearDrag();
    openDialog(record, true);
  }

  function clearDrag() {
    if (!state.drag) {
      return;
    }

    state.drag.column.classList.remove("dragging");
    state.drag.preview.remove();
    state.drag = null;
  }

  function updatePreview() {
    const drag = state.drag;
    const start = Math.min(drag.start, drag.current);
    const end = Math.max(drag.start, drag.current);
    const displayEnd = end > start ? end : Math.min(END_HOUR * 60, start + STEP_MINUTES);
    const height = Math.max(24, ((Math.max(STEP_MINUTES, end - start)) / 60) * HOUR_HEIGHT);
    drag.preview.style.top = `${((start - START_HOUR * 60) / 60) * HOUR_HEIGHT}px`;
    drag.preview.style.height = `${height}px`;
    drag.preview.textContent = `${minutesToTime(start)} - ${minutesToTime(displayEnd)}`;
  }

  function openDialog(record, isDraft) {
    const dialogRecord = isDraft && !record.project
      ? { ...record, project: DEFAULT_CLIENT_NAME }
      : record;

    state.editingId = isDraft ? null : dialogRecord.id;
    state.draft = { ...dialogRecord };
    elements.dialogTitle.textContent = isDraft ? "Nový záznam" : "Upravit záznam";
    elements.deleteEntry.hidden = Boolean(isDraft);
    elements.dialogError.textContent = "";
    elements.entryDate.value = dialogRecord.date;
    elements.entryStart.value = dialogRecord.start;
    elements.entryEnd.value = dialogRecord.end;
    elements.entryProject.value = dialogRecord.project || "";
    elements.entryDescription.value = dialogRecord.description || "";
    updateDialogDuration();
    elements.dialog.showModal();
    elements.entryDescription.focus();
  }

  function closeDialog() {
    elements.dialog.close();
    state.editingId = null;
    state.draft = null;
    elements.dialogError.textContent = "";
  }

  async function saveDialog() {
    const date = elements.entryDate.value;
    const start = elements.entryStart.value;
    const end = elements.entryEnd.value;
    const startMinutes = timeToMinutes(start);
    const endMinutes = timeToMinutes(end);

    if (!date || !start || !end) {
      elements.dialogError.textContent = "Vyplň datum, začátek a konec.";
      return;
    }

    if (endMinutes <= startMinutes) {
      elements.dialogError.textContent = "Konec musí být později než začátek.";
      return;
    }

    const record = {
      id: state.editingId || state.draft.id || createId(),
      date,
      start,
      end,
      project: elements.entryProject.value.trim(),
      description: elements.entryDescription.value.trim()
    };

    const previousRecords = [...state.records];
    const index = state.records.findIndex((item) => item.id === record.id);
    if (index >= 0) {
      state.records[index] = record;
    } else {
      state.records.push(record);
    }

    state.currentDate = parseISODate(date);
    try {
      await saveRecord(record);
      closeDialog();
      render();
    } catch (error) {
      state.records = previousRecords;
      elements.dialogError.textContent = "Záznam se nepodařilo uložit na server.";
    }
  }

  async function deleteCurrentEntry() {
    if (!state.editingId) {
      closeDialog();
      return;
    }

    const removed = state.records.find((record) => record.id === state.editingId);
    state.records = state.records.filter((record) => record.id !== state.editingId);
    try {
      await deleteRecord(state.editingId);
      closeDialog();
      render();
    } catch (error) {
      if (removed) {
        state.records.push(removed);
        state.records.sort(compareRecords);
      }
      elements.dialogError.textContent = "Záznam se nepodařilo smazat ze serveru.";
    }
  }

  function updateDialogDuration() {
    const start = elements.entryStart.value;
    const end = elements.entryEnd.value;
    if (!start || !end) {
      elements.entryDuration.value = "";
      return;
    }

    const minutes = timeToMinutes(end) - timeToMinutes(start);
    elements.entryDuration.value = minutes > 0 ? formatDuration(minutes) : "0:00";
  }

  function movePeriod(direction) {
    if (state.view === "day") {
      state.currentDate = addDays(state.currentDate, direction);
    } else if (state.view === "month") {
      state.currentDate = new Date(state.currentDate.getFullYear(), state.currentDate.getMonth() + direction, 1);
    } else {
      state.currentDate = addDays(state.currentDate, direction * 7);
    }
    render();
  }

  function exportCsv() {
    const header = ["Datum", "Začátek", "Konec", "Trvání", "Projekt", "Popis"];
    const rows = [...state.records].sort(compareRecords).map((record) => [
      record.date,
      record.start,
      record.end,
      formatDuration(recordDuration(record)),
      record.project || "",
      record.description || ""
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map(escapeCsv).join(";"))
      .join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `dochazka-${toISODate(new Date())}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function openMonthlyReport() {
    const month = elements.reportMonth.value || toYearMonth(state.currentDate);
    window.open(`report.html?month=${encodeURIComponent(month)}`, "_blank", "noopener");
  }

  function escapeCsv(value) {
    const text = String(value).replaceAll('"', '""');
    return `"${text}"`;
  }

  async function loadRecords() {
    if (location.protocol !== "http:" && location.protocol !== "https:") {
      return loadLocalRecords();
    }

    const response = await fetch("/api/records", {
      headers: { Accept: "application/json" }
    });
    if (!response.ok) {
      throw new Error("Records could not be loaded.");
    }
    const records = await response.json();
    return Array.isArray(records) ? records.filter(isValidRecord).sort(compareRecords) : [];
  }

  async function saveRecord(record) {
    if (location.protocol !== "http:" && location.protocol !== "https:") {
      saveLocalRecords();
      return record;
    }

    const response = await fetch("/api/records", {
      method: "POST",
      headers: {
        "Accept": "application/json",
        "Content-Type": "application/json"
      },
      body: JSON.stringify(record)
    });
    if (!response.ok) {
      throw new Error("Record could not be saved.");
    }
    return response.json();
  }

  async function deleteRecord(id) {
    if (location.protocol !== "http:" && location.protocol !== "https:") {
      saveLocalRecords();
      return;
    }

    const response = await fetch(`/api/records/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { Accept: "application/json" }
    });
    if (!response.ok) {
      throw new Error("Record could not be deleted.");
    }
  }

  function loadLocalRecords() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return [];
      }
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter(isValidRecord) : [];
    } catch (error) {
      return [];
    }
  }

  function saveLocalRecords() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.records));
  }

  function isValidRecord(record) {
    return record
      && typeof record.id === "string"
      && /^\d{4}-\d{2}-\d{2}$/.test(record.date)
      && /^\d{2}:\d{2}$/.test(record.start)
      && /^\d{2}:\d{2}$/.test(record.end);
  }

  function getRecordsForDate(date) {
    return state.records
      .filter((record) => record.date === date)
      .sort(compareRecords);
  }

  function compareRecords(a, b) {
    return `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`);
  }

  function recordDuration(record) {
    return Math.max(0, timeToMinutes(record.end) - timeToMinutes(record.start));
  }

  function minutesFromPointer(event, column) {
    const rect = column.getBoundingClientRect();
    const y = Math.min(Math.max(0, event.clientY - rect.top), rect.height);
    const raw = START_HOUR * 60 + (y / HOUR_HEIGHT) * 60;
    return clamp(roundToStep(raw), START_HOUR * 60, END_HOUR * 60);
  }

  function roundToStep(minutes) {
    return Math.round(minutes / STEP_MINUTES) * STEP_MINUTES;
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function formatDuration(minutes) {
    const safe = Math.max(0, minutes);
    const hours = Math.floor(safe / 60);
    const rest = safe % 60;
    return `${hours}:${pad(rest)}`;
  }

  function minutesToTime(minutes) {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return `${pad(hours)}:${pad(rest)}`;
  }

  function timeToMinutes(time) {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
  }

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function stripTime(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  function toISODate(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function toYearMonth(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
  }

  function parseISODate(value) {
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day);
  }

  function addDays(date, count) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + count);
  }

  function startOfWeek(date) {
    const day = date.getDay() || 7;
    return addDays(stripTime(date), 1 - day);
  }

  function getWeekDays(date) {
    const start = startOfWeek(date);
    return Array.from({ length: 7 }, (_, index) => addDays(start, index));
  }

  function getIsoWeek(date) {
    const target = stripTime(date);
    target.setDate(target.getDate() + 4 - (target.getDay() || 7));
    const yearStart = new Date(target.getFullYear(), 0, 1);
    return Math.ceil((((target - yearStart) / 86400000) + 1) / 7);
  }

  function isSameDay(a, b) {
    return toISODate(a) === toISODate(stripTime(b));
  }

  function formatLongDate(date) {
    return date.toLocaleDateString("cs-CZ", {
      day: "numeric",
      month: "long",
      year: "numeric"
    });
  }

  function formatShortDate(date) {
    return `${date.getDate()}. ${date.getMonth() + 1}.`;
  }

  function plural(count, one, few, many) {
    if (count === 1) {
      return one;
    }
    if (count >= 2 && count <= 4) {
      return few;
    }
    return many;
  }

  function createId() {
    if (window.crypto && window.crypto.randomUUID) {
      return window.crypto.randomUUID();
    }
    return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function createElement(tagName, className, text) {
    const element = document.createElement(tagName);
    if (className) {
      element.className = className;
    }
    if (text) {
      element.textContent = text;
    }
    return element;
  }
})();
