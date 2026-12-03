// =====================================================
// ReportSDState - Staff Management Portal
// Reports, statuses and staff messages are read from and
// saved to the ReportSDState database through the API.
// Staff sign in with a maintainer account.
// =====================================================

const STAGES = [
  "Submitted",
  "Reviewed",
  "In Progress",
  "Resolved"
];

// Stage name shown here <-> status value stored by the API.
const STAGE_KEYS = {
  Submitted: "submitted",
  Reviewed: "in_review",
  "In Progress": "in_progress",
  Resolved: "resolved"
};

const STAGE_FOR = {
  submitted: "Submitted",
  in_review: "Reviewed",
  in_progress: "In Progress",
  resolved: "Resolved"
};

const STATUS_CLASSES = {
  Submitted: "status-submitted",
  Reviewed: "status-reviewed",
  "In Progress": "status-progress",
  Resolved: "status-resolved"
};

const $ = selector =>
  document.querySelector(selector);

let reports = [];

// =====================================================
// HELPERS
// =====================================================

function toast(message) {

  const element = $("#toast");

  element.textContent = message;

  element.classList.add("show");

  clearTimeout(toast.timer);

  toast.timer = setTimeout(() => {

    element.classList.remove("show");

  }, 2400);
}

function showError(err) {
  toast(err instanceof ApiError ? err.detail : "Something went wrong.");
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

  return STAGE_FOR[report.status] || "Submitted";
}

function reportType(report) {

  const category = report.category || "";

  return report.issue_type ||
    category.charAt(0).toUpperCase() + category.slice(1);
}

// The student app sends "description\n\nPeople involved: names".
function splitDetails(details) {

  const marker = "\n\nPeople involved: ";

  const at = (details || "").lastIndexOf(marker);

  if (at === -1) return { description: details, people: "" };

  return {
    description: details.slice(0, at),
    people: details.slice(at + marker.length)
  };
}

// =====================================================
// SIGN IN / SIGN OUT
// =====================================================

function showDashboard(signedIn) {

  $("#staff-login").hidden = signedIn;

  $("#staff-dashboard").hidden = !signedIn;
}

$("#staff-login-form").onsubmit = async (e) => {

  e.preventDefault();

  const form = e.target;

  try {
    const result = await Api.login(
      form.email.value.trim().toLowerCase(),
      form.password.value
    );

    if (result.user.role !== "maintainer") {

      toast("This account isn't a staff account.");

      return;
    }

    Tokens.set(result);

    form.reset();

    showDashboard(true);

    await loadReports();

  } catch (err) {
    showError(err);
  }
};

$("#staff-signout").onclick = async () => {

  try {
    await Api.logout();
  } catch {
    // Signing out locally is enough if the server can't be reached.
  }

  Tokens.clear();

  reports = [];

  showDashboard(false);
};

// =====================================================
// LOAD REPORTS FROM THE DATABASE
// =====================================================

async function loadReports() {

  try {
    reports = (await Api.adminReports()).reports;

    renderReports();

  } catch (err) {

    if (err.status === 401 || err.status === 403) {

      Tokens.clear();

      showDashboard(false);
    }

    showError(err);
  }
}

// =====================================================
// REPORT STATISTICS
// =====================================================

function renderStatistics() {

  const count = (...stages) =>
    reports.filter(report => stages.includes(getStatus(report))).length;

  $("#total-count").textContent = reports.length;

  $("#pending-count").textContent = count("Submitted");

  $("#progress-count").textContent = count("Reviewed", "In Progress");

  $("#resolved-count").textContent = count("Resolved");
}

// =====================================================
// UPDATE REPORT STATUS AND STAFF MESSAGE
// =====================================================

async function saveUpdate(report, changes, message) {

  try {
    const updated = await Api.updateReport(report.reference_id, changes);

    reports = reports.map(r =>
      r.reference_id === updated.reference_id ? updated : r
    );

    toast(message);

  } catch (err) {
    showError(err);
  }

  renderReports();
}

function updateStatus(report, newStatus) {

  const currentStage = STAGES.indexOf(getStatus(report));

  // Staff must complete each stage in order.

  if (STAGES.indexOf(newStatus) !== currentStage + 1) {

    toast("Please complete the previous stage first.");

    renderReports();

    return;
  }

  saveUpdate(
    report,
    { status: STAGE_KEYS[newStatus] },
    "Report updated to: " + newStatus
  );
}

function saveStaffNote(report, message) {

  if (!message.trim()) {

    toast("Please enter an update.");

    return;
  }

  saveUpdate(
    report,
    { staff_note: message.trim() },
    "Staff update saved and shown to the student."
  );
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

  const history = report.status_history || {};

  const reporter = report.reporter || {};

  const { description, people } = splitDetails(report.details);

  const card = document.createElement("article");

  card.className = "admin-report";

  if (report.category === "emergency") {

    card.classList.add("emergency");
  }

  // Report heading.

  const header = document.createElement("div");

  header.className = "report-header";

  const title = document.createElement("h3");

  title.textContent = reportType(report);

  const badge = document.createElement("span");

  badge.className =
    "status-badge " + STATUS_CLASSES[status];

  badge.textContent = status;

  header.append(title, badge);

  // Report reference.

  const reference = document.createElement("p");

  reference.className = "small";

  reference.textContent =
    "Reference: " + report.reference_id;

  // Student and incident information (decrypted by the API for staff).

  const details = document.createElement("div");

  details.className = "admin-details";

  details.append(
    createDetail("Student Name", reporter.name),
    createDetail("Student ID", reporter.student_id),
    createDetail("Student Email", reporter.email),
    createDetail("Location", report.location),
    createDetail("Submission Date", formatDate(report.created_at)),
    createDetail("Description", description),
    createDetail("People Involved", people)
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

    const reachedAt = history[STAGE_KEYS[stage]];

    if (reachedAt) {

      date.textContent = formatDate(reachedAt);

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

        updateStatus(report, stage);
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
    "Provide additional information about the report's progress. " +
    "Saved encrypted and shown in the student's report tracker.";

  const textarea = document.createElement("textarea");

  textarea.className = "admin-notes";

  textarea.placeholder =
    "Example: Your report has been reviewed and assigned " +
    "to the residence hall maintenance department.";

  textarea.value = report.staff_note || "";

  textarea.maxLength = 500;

  const saveButton = document.createElement("button");

  saveButton.className = "btn calm";

  saveButton.type = "button";

  saveButton.textContent = "Save Staff Update";

  saveButton.onclick = () => {

    saveStaffNote(report, textarea.value);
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

  lastUpdate.textContent = report.updated_at && report.updated_at !== report.created_at
    ? "Last updated: " + formatDate(report.updated_at)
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

  renderStatistics();

  const search =
    $("#report-search").value.trim().toLowerCase();

  const selectedStatus =
    $("#status-filter").value;

  const filteredReports = reports.filter(report => {

    const matchesStatus =
      selectedStatus === "All" ||
      getStatus(report) === selectedStatus;

    const reporter = report.reporter || {};

    const searchableText = [
      reporter.name,
      reporter.student_id,
      report.reference_id,
      reportType(report),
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
// HOW IT IS STORED (raw database rows, ciphertext only)
// =====================================================

async function toggleDatabaseView() {

  const view = $("#database-view");

  if (!view.hidden) {

    view.hidden = true;

    $("#show-database").textContent = "🗄 Show how it's stored";

    return;
  }

  try {
    const data = await Api.database();

    view.innerHTML = "";

    const heading = document.createElement("h3");

    heading.textContent = "What the database actually stores";

    const intro = document.createElement("p");

    intro.className = "small";

    intro.textContent =
      `${data.cipher}. ${data.key_location} ${data.passwords} ${data.not_stored}`;

    view.append(heading, intro);

    data.tables
      .filter(table => table.table === "users" || table.table === "reports")
      .forEach(table => {

        const title = document.createElement("b");

        title.textContent = `${table.table} (${table.total_rows} rows, latest ${table.rows.length})`;

        view.appendChild(title);

        table.rows.slice(0, 5).forEach(cells => {

          const row = document.createElement("div");

          row.className = "db-row";

          cells
            .filter(cell => cell.column !== "id" && !cell.column.endsWith("_at"))
            .forEach(cell => {

              const line = document.createElement("div");

              line.className = "db-cell " + cell.kind;

              const col = document.createElement("span");

              col.className = "col";

              col.textContent = cell.column;

              if (cell.kind !== "plain") {

                const kind = document.createElement("span");

                kind.className = "kind " + cell.kind;

                kind.textContent = cell.kind === "encrypted" ? "Encrypted" : "Hashed";

                col.append(document.createElement("br"), kind);
              }

              const stored = document.createElement("span");

              stored.className = "stored";

              stored.textContent = cell.stored === null ? "NULL" : cell.stored;

              line.append(col, stored);

              row.appendChild(line);
            });

          view.appendChild(row);
        });
      });

    view.hidden = false;

    $("#show-database").textContent = "Hide database view";

  } catch (err) {
    showError(err);
  }
}

// =====================================================
// DASHBOARD EVENTS
// =====================================================

$("#refresh-reports").onclick = async () => {

  await loadReports();

  toast("Reports refreshed.");
};

$("#show-database").onclick = toggleDatabaseView;

$("#report-search").addEventListener(
  "input",
  renderReports
);

$("#status-filter").addEventListener(
  "change",
  renderReports
);

// Pick up newly submitted reports: on returning to the tab and every
// 15 seconds, but never while staff are typing a message.

function autoRefresh() {

  const typing = document.activeElement &&
    document.activeElement.classList.contains("admin-notes");

  if (!$("#staff-dashboard").hidden && !typing && !document.hidden) {

    loadReports();
  }
}

window.addEventListener("focus", autoRefresh);

setInterval(autoRefresh, 15000);

// =====================================================
// START STAFF DASHBOARD
// =====================================================

if (Tokens.get()) {

  showDashboard(true);

  loadReports();

} else {

  showDashboard(false);
}
