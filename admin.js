
// =====================================================
// ReportSDState - Staff Management Portal
// Local prototype using shared browser storage.
// =====================================================

const STORAGE_KEY = "campusalert";

const STAGES = [

  "Submitted",

  "Reviewed",

  "In Progress",

  "Resolved"
];

const STATUS_CLASSES = {

  Submitted: "status-submitted",

  Reviewed: "status-reviewed",

  "In Progress": "status-progress",

  Resolved: "status-resolved"
};

const $ = selector =>
  document.querySelector(selector);

// =====================================================
// LOAD SAVED DATA
// =====================================================

function loadState() {

  try {

    const state = JSON.parse(

      localStorage.getItem(STORAGE_KEY) || "{}"

    );

    if (!state || typeof state !== "object") {

      return { reports: [] };
    }

    if (!Array.isArray(state.reports)) {

      state.reports = [];
    }

    return state;

  } catch {

    return { reports: [] };
  }
}

function saveState(state) {

  localStorage.setItem(

    STORAGE_KEY,

    JSON.stringify(state)
  );
}

// =====================================================
// HELPERS
// =====================================================

function toast(message) {

  const element = $("#toast");

  element.textContent = message;

  element.classList.add("show");

  setTimeout(() => {

    element.classList.remove("show");

  }, 2400);
}

function formatDate(value) {

  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {

    return value;
  }

  return date.toLocaleString();
}

function getStatus(report) {

  return STAGES.includes(report.status)
    ? report.status
    : "Submitted";
}

// =====================================================
// REPORT STATISTICS
// =====================================================

function renderStatistics(reports) {

  const pending = reports.filter(report =>

    getStatus(report) === "Submitted"
  );

  const progress = reports.filter(report =>

    getStatus(report) === "Reviewed" ||

    getStatus(report) === "In Progress"
  );

  const resolved = reports.filter(report =>

    getStatus(report) === "Resolved"
  );

  $("#total-count").textContent =
    reports.length;

  $("#pending-count").textContent =
    pending.length;

  $("#progress-count").textContent =
    progress.length;

  $("#resolved-count").textContent =
    resolved.length;
}

// =====================================================
// UPDATE REPORT STATUS
// =====================================================

function updateStatus(reportId, newStatus) {

  const state = loadState();

  const report = state.reports.find(

    report => report.id === reportId
  );

  if (!report) {

    toast("Report not found.");

    return;
  }

  const currentStage = STAGES.indexOf(

    getStatus(report)
  );

  const nextStage = STAGES.indexOf(newStatus);

  // Staff must complete each stage in order.

  if (nextStage !== currentStage + 1) {

    toast("Please complete the previous stage first.");

    renderReports();

    return;
  }

  const now = new Date().toISOString();

  // Support reports submitted before tracking was added.

  if (!report.updates) {

    report.updates = {

      Submitted: report.createdAt || report.time,

      Reviewed: null,

      "In Progress": null,

      Resolved: null
    };
  }

  // Update the report status.

  report.status = newStatus;

  // Save actual date and time.

  report.updates[newStatus] = now;

  report.lastUpdated = now;

  // Record the status history.

  if (!Array.isArray(report.statusHistory)) {

    report.statusHistory = [];
  }

  report.statusHistory.push({

    status: newStatus,

    updatedAt: now,

    updatedBy: "Demo Staff"
  });

  // Save changes to shared storage.

  saveState(state);

  toast("Report updated to: " + newStatus);

  renderReports();
}

// =====================================================
// STAFF MESSAGE
// =====================================================

function saveStaffNote(reportId, message) {

  const state = loadState();

  const report = state.reports.find(

    report => report.id === reportId
  );

  if (!report) {

    toast("Report not found.");

    return;
  }

  if (!message.trim()) {

    toast("Please enter an update.");

    return;
  }

  report.staffNote = message.trim();

  report.lastUpdated =
    new Date().toISOString();

  saveState(state);

  toast("Staff update saved.");

  renderReports();
}

// =====================================================
// CREATE REPORT DETAIL FIELD
// =====================================================

function createDetail(label, value) {

  const field = document.createElement("div");

  field.className = "admin-detail";

  const title = document.createElement("b");

  title.textContent = label;

  const content = document.createElement("p");

  content.textContent = value || "Not provided";

  field.append(title, content);

  return field;
}

// =====================================================
// CREATE INDIVIDUAL REPORT CARD
// =====================================================

function createReportCard(report) {

  const status = getStatus(report);

  const currentStage = STAGES.indexOf(status);

  const card = document.createElement("article");

  card.className = "admin-report";

  if (report.type === "Emergency") {

    card.classList.add("emergency");
  }

  // Report heading.

  const header = document.createElement("div");

  header.className = "report-header";

  const title = document.createElement("h3");

  title.textContent = report.type;

  const badge = document.createElement("span");

  badge.className =

    "status-badge " + STATUS_CLASSES[status];

  badge.textContent = status;

  header.append(title, badge);

  // Report reference.

  const reference = document.createElement("p");

  reference.className = "small";

  reference.textContent =
    "Reference: " + report.id;

  // Student and incident information.

  const details = document.createElement("div");

  details.className = "admin-details";

  details.append(

    createDetail(
      "Student Name",
      report.name
    ),

    createDetail(
      "Student ID",
      report.studentId
    ),

    createDetail(
      "Location",
      report.location
    ),

    createDetail(
      "Submission Date",
      formatDate(report.createdAt || report.time)
    ),

    createDetail(
      "Description",
      report.extra?.Description
    ),

    createDetail(
      "People Involved",
      report.extra?.["People involved"]
    )
  );

  // Staff checklist.

  const checklist = document.createElement("div");

  checklist.className = "admin-checklist";

  const checklistTitle = document.createElement("h3");

  checklistTitle.textContent = "Update Report Status";

  checklist.appendChild(checklistTitle);

  const instruction = document.createElement("p");

  instruction.className = "small";

  instruction.textContent =

    "Check each box only after that stage has been completed.";

  checklist.appendChild(instruction);

  STAGES.forEach((stage, index) => {

    const label = document.createElement("label");

    const checkbox = document.createElement("input");

    checkbox.type = "checkbox";

    // Previously completed stages remain checked.

    checkbox.checked = index <= currentStage;

    // Only the next available stage can be selected.

    checkbox.disabled =
      index !== currentStage + 1;

    const text = document.createElement("span");

    const stageName = document.createElement("b");

    stageName.textContent = stage;

    const date = document.createElement("p");

    date.className = "small";

    if (report.updates?.[stage]) {

      date.textContent =

        formatDate(report.updates[stage]);

    } else if (stage === "Submitted") {

      date.textContent =

        formatDate(report.createdAt || report.time);

    } else if (index <= currentStage) {

      date.textContent =
        "Completed - timestamp unavailable";

    } else if (index === currentStage + 1) {

      date.textContent =
        "Ready for staff confirmation";

    } else {

      date.textContent = "Pending";
    }

    text.append(stageName, date);

    checkbox.onchange = () => {

      if (checkbox.checked) {

        updateStatus(report.id, stage);
      }
    };

    label.append(checkbox, text);

    checklist.appendChild(label);
  });

  // Staff message area.

  const notesSection = document.createElement("div");

  notesSection.style.marginTop = "20px";

  const notesTitle = document.createElement("h3");

  notesTitle.textContent = "Message to Student";

  const noteDescription = document.createElement("p");

  noteDescription.className = "small";

  noteDescription.textContent =

    "Provide additional information about the report's progress.";

  const textarea = document.createElement("textarea");

  textarea.className = "admin-notes";

  textarea.placeholder =

    "Example: Your report has been reviewed and assigned " +

    "to the residence hall maintenance department.";

  textarea.value = report.staffNote || "";

  textarea.maxLength = 1000;

  const saveButton = document.createElement("button");

  saveButton.className = "btn calm";

  saveButton.type = "button";

  saveButton.textContent = "Save Staff Update";

  saveButton.onclick = () => {

    saveStaffNote(report.id, textarea.value);
  };

  notesSection.append(

    notesTitle,

    noteDescription,

    textarea,

    saveButton
  );

  // Last update information.

  const lastUpdate = document.createElement("p");

  lastUpdate.className = "small";

  lastUpdate.style.marginTop = "12px";

  lastUpdate.textContent = report.lastUpdated

    ? "Last updated: " + formatDate(report.lastUpdated)

    : "No staff updates yet.";

  card.append(

    header,

    reference,

    details,

    checklist,

    notesSection,

    lastUpdate
  );

  return card;
}

// =====================================================
// DISPLAY AND FILTER REPORTS
// =====================================================

function renderReports() {

  const state = loadState();

  const reports = state.reports;

  renderStatistics(reports);

  const search =

    $("#report-search").value.trim().toLowerCase();

  const selectedStatus =

    $("#status-filter").value;

  const filteredReports = reports.filter(report => {

    const matchesStatus =

      selectedStatus === "All" ||

      getStatus(report) === selectedStatus;

    const searchableText = [

      report.name,

      report.studentId,

      report.id,

      report.type,

      report.location

    ].join(" ").toLowerCase();

    const matchesSearch =

      searchableText.includes(search);

    return matchesStatus && matchesSearch;
  });

  const container = $("#admin-reports");

  container.innerHTML = "";

  if (!filteredReports.length) {

    const empty = document.createElement("div");

    empty.className = "empty-state";

    empty.textContent = reports.length

      ? "No reports match your search."

      : "No incident reports have been submitted yet.";

    container.appendChild(empty);

    return;
  }

  filteredReports.forEach(report => {

    container.appendChild(

      createReportCard(report)
    );
  });
}

// =====================================================
// DASHBOARD EVENTS
// =====================================================

$("#refresh-reports").onclick = () => {

  renderReports();

  toast("Reports refreshed.");
};

$("#report-search").addEventListener(

  "input",

  renderReports
);

$("#status-filter").addEventListener(

  "change",

  renderReports
);

// Receive newly submitted reports automatically.

window.addEventListener("storage", event => {

  if (event.key === STORAGE_KEY) {

    renderReports();
  }
});

window.addEventListener("focus", renderReports);

// =====================================================
// START STAFF DASHBOARD
// =====================================================

renderReports();
