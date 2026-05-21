(function () {
  "use strict";

  const STORAGE_KEY = "dochazka.records.v1";
  const API_URL = "api/records.php";
  const CLIENT_NAME = "Slavia pojišťovna a.s.";
  const MD_HOURS = 8;
  const MONTHS = [
    "leden",
    "únor",
    "březen",
    "duben",
    "květen",
    "červen",
    "červenec",
    "srpen",
    "září",
    "říjen",
    "listopad",
    "prosinec"
  ];

  const elements = {
    reportPeriod: document.getElementById("reportPeriod"),
    reportContent: document.getElementById("reportContent"),
    printReport: document.getElementById("printReport"),
    closeReport: document.getElementById("closeReport")
  };

  elements.printReport.addEventListener("click", () => window.print());
  elements.closeReport.addEventListener("click", () => window.close());

  renderReport();

  async function renderReport() {
    const month = getRequestedMonth();
    let loadedRecords = [];
    try {
      loadedRecords = await loadRecords();
    } catch (error) {
      elements.reportContent.innerHTML = `<div class="empty">${error.authRequired ? "Nejdřív se přihlas v docházce." : "Data se nepodařilo načíst."}</div>`;
      return;
    }

    const records = loadedRecords
      .filter((record) => record.date.startsWith(month))
      .filter((record) => !record.project || normalize(record.project) === normalize(CLIENT_NAME))
      .sort(compareRecords);

    const [year, monthIndex] = month.split("-").map(Number);
    elements.reportPeriod.textContent = `${MONTHS[monthIndex - 1]} ${year}`;
    document.title = `Report ${CLIENT_NAME} ${month}`;

    if (records.length === 0) {
      elements.reportContent.innerHTML = `<div class="empty">Pro vybraný měsíc nejsou uložené žádné záznamy.</div>`;
      return;
    }

    const totalMinutes = records.reduce((sum, record) => sum + recordDuration(record), 0);
    const totalHours = totalMinutes / 60;
    const totalMd = totalHours / MD_HOURS;

    const table = document.createElement("table");
    table.appendChild(createHead());
    table.appendChild(createBody(records));
    table.appendChild(createFoot(totalHours, totalMd));

    elements.reportContent.innerHTML = "";
    elements.reportContent.appendChild(table);
    elements.reportContent.appendChild(createElement("p", "note", `Přepočet MD: 1 MD = ${MD_HOURS} hodin.`));
  }

  function createHead() {
    const head = document.createElement("thead");
    const row = document.createElement("tr");
    row.appendChild(createElement("th", "", "Den"));
    row.appendChild(createElement("th", "", "Činnost"));
    row.appendChild(createElement("th", "hours", "Hodiny"));
    head.appendChild(row);
    return head;
  }

  function createBody(records) {
    const body = document.createElement("tbody");
    records.forEach((record) => {
      const row = document.createElement("tr");
      row.appendChild(createElement("td", "", formatDate(record.date)));
      row.appendChild(createElement("td", "", record.description || "Práce pro klienta"));
      row.appendChild(createElement("td", "hours", formatNumber(recordDuration(record) / 60)));
      body.appendChild(row);
    });
    return body;
  }

  function createFoot(totalHours, totalMd) {
    const foot = document.createElement("tfoot");

    const hoursRow = document.createElement("tr");
    hoursRow.appendChild(createElement("td", "", ""));
    hoursRow.appendChild(createElement("td", "", "Celkem hodin"));
    hoursRow.appendChild(createElement("td", "hours", formatNumber(totalHours)));
    foot.appendChild(hoursRow);

    const mdRow = document.createElement("tr");
    mdRow.appendChild(createElement("td", "", ""));
    mdRow.appendChild(createElement("td", "", "Celkem MD"));
    mdRow.appendChild(createElement("td", "hours", formatNumber(totalMd)));
    foot.appendChild(mdRow);

    return foot;
  }

  async function loadRecords() {
    if (location.protocol === "http:" || location.protocol === "https:") {
      const response = await fetch(API_URL, { headers: { Accept: "application/json" } });
      if (response.status === 401) {
        const error = new Error("Authentication required.");
        error.authRequired = true;
        throw error;
      }
      if (!response.ok) {
        throw new Error("Data se nepodařilo načíst.");
      }
      return response.json();
    }

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (error) {
      return [];
    }
  }

  function getRequestedMonth() {
    const params = new URLSearchParams(location.search);
    const requested = params.get("month");
    if (/^\d{4}-\d{2}$/.test(requested || "")) {
      return requested;
    }
    const today = new Date();
    return `${today.getFullYear()}-${pad(today.getMonth() + 1)}`;
  }

  function formatDate(isoDate) {
    const [year, month, day] = isoDate.split("-").map(Number);
    return `${pad(day)}.${pad(month)}.${year}`;
  }

  function recordDuration(record) {
    return Math.max(0, timeToMinutes(record.end) - timeToMinutes(record.start));
  }

  function timeToMinutes(time) {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
  }

  function compareRecords(a, b) {
    return `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`);
  }

  function formatNumber(value) {
    return value.toLocaleString("cs-CZ", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  function normalize(value) {
    return String(value).trim().toLocaleLowerCase("cs-CZ");
  }

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function createElement(tagName, className, text) {
    const element = document.createElement(tagName);
    if (className) {
      element.className = className;
    }
    element.textContent = text;
    return element;
  }
})();
