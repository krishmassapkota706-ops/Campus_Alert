


// =====================================================
// ReportSDState - Student Application
// HTML, CSS and plain JavaScript.
// LocalStorage is used for prototype data storage.
// =====================================================

// ===== Settings =====

const HELP_NUMBER = "605-691-3414";
const HELP_TEL = HELP_NUMBER.replace(/-/g, "");

const MENTAL_HEALTH_URL =
  "https://www.sdstate.edu/university-wellbeing/counseling-services";

const HOLD_MS = 2000;

const STORAGE_KEY = "campusalert";

const REPORT_STAGES = [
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

const STAGE_ESTIMATES = {
  Submitted: "Report saved",
  Reviewed: "Target: within 6 hours of submission",
  "In Progress": "Target: within 24 hours of submission",
  Resolved: "Target: within 24 hours of work starting"
};

// ===== Demo Account =====

const DEMO_USER = {
  name: "Demo Student",
  studentId: "101234567",
  email: "demo@jacks.sdstate.edu",
  phone: "605-555-0142",
  emergencyName: "Demo Parent",
  emergencyPhone: "605-555-0199",
  emergencyRelationship: "Parent"
};

// ===== Saved State =====

function loadState() {

  let data;

  try {
    data = JSON.parse(
      localStorage.getItem(STORAGE_KEY) || "null"
    );
  } catch {
    data = null;
  }

  if (!data || typeof data !== "object") {
    data = {
      account: null,
      user: null,
      reports: []
    };
  }

  if (!Array.isArray(data.reports)) {
    data.reports = [];
  }

  if (!("account" in data)) {
    data.account = null;
  }

  if (!("user" in data)) {
    data.user = null;
  }

  return data;
}

let state = loadState();

function save() {

  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(state)
  );
}

// ===== Helpers =====

const $ = selector =>
  document.querySelector(selector);

const $$ = selector =>
  document.querySelectorAll(selector);

function toast(message) {

  const t = $("#toast");

  t.textContent = message;
  t.classList.add("show");

  setTimeout(() => {
    t.classList.remove("show");
  }, 2400);
}

function makeId(prefix) {

  if (window.crypto && crypto.randomUUID) {
    return prefix + "-" + crypto.randomUUID()
      .slice(0, 8)
      .toUpperCase();
  }

  return prefix + "-" +
    Math.random().toString(36)
      .slice(2, 10)
      .toUpperCase();
}

function formatDate(value) {

  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString();
}

// ===== Screen Navigation =====

function go(name) {

  const target = $("#screen-" + name);

  if (!target) return;

  $$(".screen").forEach(screen => {
    screen.classList.remove("active");
  });

  target.classList.add("active");

  window.scrollTo(0, 0);

  if (name === "home") {
    renderHome();
  }

  if (name === "profile") {
    fillProfile();
  }

  if (name !== "calling") {
    stopTimer();
  }
}

document.addEventListener("click", e => {

  const element = e.target.closest("[data-go]");

  if (element) {
    go(element.dataset.go);
  }
});

// ===== Help Number =====

$$(".help-number").forEach(element => {
  element.textContent = HELP_NUMBER;
});

$("#call-link").href = "tel:" + HELP_TEL;

// =====================================================
// INPUT VALIDATION
// =====================================================

function attachNameValidation(input) {

  if (!input) return;

  input.addEventListener("input", () => {

    input.value = input.value.replace(
      /[^A-Za-zÀ-ÖØ-öø-ÿ' .-]/g,
      ""
    );
  });
}

function attachPhoneValidation(input) {

  if (!input) return;

  input.addEventListener("input", () => {

    input.value = input.value.replace(
      /[^0-9+() .-]/g,
      ""
    );

    input.value = input.value.replace(
      /(?!^)\+/g,
      ""
    );
  });
}

$$('input[name="name"], input[name="emergencyName"]')
  .forEach(attachNameValidation);

$$('input[name="phone"], input[name="emergencyPhone"]')
  .forEach(attachPhoneValidation);

// =====================================================
// LOGIN AND SIGNUP
// =====================================================

// Demo Login

$("#btn-demo").onclick = () => {

  state = loadState();

  state.user = {
    ...DEMO_USER,
    isDemo: true
  };

  save();

  $("#login-form").reset();

  go("home");
};

// Registered Student Login

$("#login-form").onsubmit = e => {

  e.preventDefault();

  state = loadState();

  const email =
    $("#login-email").value.trim().toLowerCase();

  const password =
    $("#login-password").value;

  if (!state.account) {

    toast(
      "No account found. Please create an account first."
    );

    return;
  }

  if (
    state.account.email.toLowerCase() !== email ||
    state.account.password !== password
  ) {

    toast("Incorrect email or password.");

    return;
  }

  state.user = {
    ...state.account,
    isDemo: false
  };

  delete state.user.password;

  save();

  e.target.reset();

  toast("Login successful!");

  go("home");
};

// Create Student Account

$("#signup-form").onsubmit = e => {

  e.preventDefault();

  state = loadState();

  const data = Object.fromEntries(
    new FormData(e.target)
  );

  if (data.password !== data.confirmPassword) {

    toast("Passwords do not match.");

    $("#signup-form [name='confirmPassword']")
      .focus();

    return;
  }

  if (
    state.account &&
    state.account.email.toLowerCase() ===
    data.email.trim().toLowerCase()
  ) {

    toast("An account with this email already exists.");

    return;
  }

  // This prototype supports one registered account.
  if (state.account) {

    toast("This browser already has a registered account.");

    return;
  }

  delete data.confirmPassword;

  data.name = data.name.trim();
  data.studentId = data.studentId.trim();
  data.email = data.email.trim().toLowerCase();
  data.emergencyName = data.emergencyName.trim();

  state.account = { ...data };

  state.user = {
    ...data,
    isDemo: false
  };

  delete state.user.password;

  save();

  e.target.reset();

  toast("Account created successfully!");

  go("home");
};

// =====================================================
// HOME SCREEN AND REPORT TRACKING
// =====================================================

function renderHome() {

  if (!state.user) {

    go("login");

    return;
  }

  $("#home-name").textContent =
    (state.user.name || "Student").split(" ")[0];

  $("#avatar").textContent =
    (state.user.name || "S").charAt(0).toUpperCase();

  const list = $("#report-list");

  // Remember which report timelines are open.
  const openReports = new Set(
    Array.from(
      list.querySelectorAll(
        ".report-tracker:not([hidden])"
      )
    ).map(tracker => tracker.dataset.reportId)
  );

  list.innerHTML = "";

  // Display only reports belonging to the current user.

  const studentReports = state.reports.filter(report => {

    if (report.ownerEmail) {

      return report.ownerEmail.toLowerCase() ===
        state.user.email.toLowerCase();
    }

    // Support older reports without an ownerEmail.
    return report.studentId === state.user.studentId;
  });

  if (!studentReports.length) {

    const empty = document.createElement("li");

    empty.className = "muted";

    empty.textContent = "No reports yet.";

    list.appendChild(empty);

    return;
  }

  studentReports.forEach(report => {

    const li = document.createElement("li");

    const status = REPORT_STAGES.includes(report.status)
      ? report.status
      : "Submitted";

    const currentStage =
      REPORT_STAGES.indexOf(status);

    // Report heading and current status.

    const header = document.createElement("div");

    header.className = "report-header";

    const title = document.createElement("b");

    title.textContent = report.type;

    const badge = document.createElement("span");

    badge.className =
      "status-badge " + STATUS_CLASSES[status];

    badge.textContent = status;

    header.append(title, badge);

    // Location.

    const location = document.createElement("p");

    location.className = "small report-location";

    location.textContent =
      "Location: " + report.location;

    // Reference ID.

    const reference = document.createElement("p");

    reference.className = "report-reference";

    reference.textContent =
      "Reference: " + report.id;

    // Submission date.

    const date = document.createElement("p");

    date.className = "report-date";

    date.textContent =
      "Submitted: " +
      formatDate(report.createdAt || report.time);

    // Tracking button.

    const trackingButton =
      document.createElement("button");

    trackingButton.type = "button";

    trackingButton.className = "tracking-toggle";

    // Tracking timeline.

    const tracker = document.createElement("div");

    tracker.className = "report-tracker";

    tracker.dataset.reportId = report.id;

    tracker.hidden = !openReports.has(report.id);

    trackingButton.textContent = tracker.hidden
      ? "View Report Progress ▼"
      : "Hide Report Progress ▲";

    trackingButton.setAttribute(
      "aria-expanded",
      String(!tracker.hidden)
    );

    trackingButton.onclick = () => {

      tracker.hidden = !tracker.hidden;

      trackingButton.textContent = tracker.hidden
        ? "View Report Progress ▼"
        : "Hide Report Progress ▲";

      trackingButton.setAttribute(
        "aria-expanded",
        String(!tracker.hidden)
      );
    };

    // Create each tracking stage.

    REPORT_STAGES.forEach((stage, index) => {

      const step = document.createElement("div");

      step.className = "tracker-step";

      const dot = document.createElement("span");

      dot.className = "tracker-dot";

      if (index <= currentStage) {

        step.classList.add("completed");

        dot.textContent = "✓";

      } else if (index === currentStage + 1) {

        step.classList.add("current");

        dot.textContent = "•";

      } else {

        dot.textContent = "•";
      }

      const label = document.createElement("b");

      label.textContent = stage;

      const timestamp = document.createElement("p");

      if (report.updates?.[stage]) {

        timestamp.textContent =
          formatDate(report.updates[stage]);

      } else if (stage === "Submitted") {

        timestamp.textContent =
          formatDate(report.createdAt || report.time);

      } else if (index <= currentStage) {

        timestamp.textContent =
          "Completed - timestamp unavailable";

      } else {

        timestamp.textContent =
          STAGE_ESTIMATES[stage];
      }

      step.append(dot, label, timestamp);

      tracker.appendChild(step);
    });

    // Display the latest staff message.

    if (report.staffNote) {

      const note = document.createElement("div");

      note.className = "report-note";

      const noteTitle = document.createElement("b");

      noteTitle.textContent = "Latest Staff Update";

      const noteText = document.createElement("p");

      noteText.textContent = report.staffNote;

      note.append(noteTitle, noteText);

      tracker.appendChild(note);
    }

    // Explain that response times are estimated.

    const disclaimer = document.createElement("p");

    disclaimer.className = "report-note";

    disclaimer.textContent =
      "Response times are estimates, not guarantees. " +
      "Statuses are manually updated by staff in the prototype.";

    tracker.appendChild(disclaimer);

    li.append(
      header,
      location,
      reference,
      date,
      trackingButton,
      tracker
    );

    list.appendChild(li);
  });
}

// =====================================================
// SOS BUTTON
// =====================================================

const sosBtn = $("#sos-btn");

let holdTimer = null;
let holdCompleted = false;

function startHold(e) {

  e.preventDefault();

  clearTimeout(holdTimer);

  holdCompleted = false;

  sosBtn.classList.add("holding");

  holdTimer = setTimeout(() => {

    holdCompleted = true;

    sosBtn.classList.remove("holding");

    startCall();

  }, HOLD_MS);
}

function cancelHold() {

  clearTimeout(holdTimer);

  sosBtn.classList.remove("holding");
}

sosBtn.addEventListener(
  "pointerdown",
  startHold
);

[
  "pointerup",
  "pointerleave",
  "pointercancel"
].forEach(eventName => {

  sosBtn.addEventListener(
    eventName,
    cancelHold
  );
});

sosBtn.addEventListener("click", () => {

  if (!holdCompleted) {

    toast(
      "Keep holding the SOS button for 2 seconds"
    );
  }
});

// =====================================================
// CALLING SCREEN
// =====================================================

let timerInterval = null;

function startCall() {

  stopTimer();

  go("calling");

  let seconds = 0;

  $("#call-timer").textContent = "00:00";

  timerInterval = setInterval(() => {

    seconds++;

    const minutes = String(
      Math.floor(seconds / 60)
    ).padStart(2, "0");

    const secs = String(
      seconds % 60
    ).padStart(2, "0");

    $("#call-timer").textContent =
      `${minutes}:${secs}`;

  }, 1000);

  window.location.href = "tel:" + HELP_TEL;
}

function stopTimer() {

  clearInterval(timerInterval);

  timerInterval = null;
}

// =====================================================
// GPS HELPER
// =====================================================

function getGPS() {

  return new Promise(resolve => {

    if (!navigator.geolocation) {

      return resolve(null);
    }

    navigator.geolocation.getCurrentPosition(

      position => {

        resolve({

          lat: position.coords.latitude.toFixed(5),

          lng: position.coords.longitude.toFixed(5)

        });
      },

      () => resolve(null),

      {
        enableHighAccuracy: true,
        timeout: 8000
      }
    );
  });
}

$$(".use-gps").forEach(btn => {

  btn.onclick = async () => {

    btn.textContent = "Locating…";

    btn.disabled = true;

    const position = await getGPS();

    const input =
      btn.parentElement.querySelector(".loc-input");

    if (position) {

      input.value =
        `GPS ${position.lat}, ${position.lng}`;

    } else {

      toast(
        "GPS unavailable. Please enter your location manually."
      );
    }

    btn.textContent = "📍 Use my GPS";

    btn.disabled = false;
  };
});

// =====================================================
// EMERGENCY QUICK REPORT
// =====================================================

$("#emergency-form").onsubmit = e => {

  e.preventDefault();

  const data = Object.fromEntries(
    new FormData(e.target)
  );

  const report = addReport(

    "Emergency",

    data.location,

    {
      Description: data.description
    }
  );

  if (!report) return;

  e.target.reset();

  showDone(

    "Emergency Report Saved",

    "This prototype does not notify emergency services. " +
    "Call 911 for a real emergency.",

    report
  );
};

// =====================================================
// NON-EMERGENCY REPORTS
// =====================================================

let currentCategory = "";

$$(".cat[data-cat]").forEach(btn => {

  btn.onclick = () => {

    currentCategory = btn.dataset.cat;

    $("#cat-tag").textContent = currentCategory;

    go("nonemergency-form");
  };
});

// Mental Health Resources

$("#btn-mental").onclick = () => {

  window.open(

    MENTAL_HEALTH_URL,

    "_blank",

    "noopener"
  );
};

// Submit Non-Emergency Report

$("#nonemergency-form").onsubmit = e => {

  e.preventDefault();

  if (!currentCategory) {

    go("categories");

    return;
  }

  const data = Object.fromEntries(
    new FormData(e.target)
  );

  const report = addReport(

    currentCategory,

    data.location,

    {
      "People involved": data.people,

      Description: data.description
    }
  );

  if (!report) return;

  e.target.reset();

  showDone(

    "Report Submitted",

    "Track your report in Recent Reports. " +
    "This prototype stores reports locally and does not send them to SDSU.",

    report
  );
};

// =====================================================
// SAVE REPORT WITH INITIAL STATUS
// =====================================================

function addReport(type, location, extra) {

  state = loadState();

  if (!state.user) {

    toast("Please sign in first.");

    go("login");

    return null;
  }

  const now = new Date().toISOString();

  const report = {

    id: makeId(
      type === "Emergency" ? "EMG" : "NEM"
    ),

    type,

    location,

    extra,

    name: state.user.name,

    studentId: state.user.studentId,

    ownerEmail: state.user.email,

    time: formatDate(now),

    createdAt: now,

    status: "Submitted",

    updates: {

      Submitted: now,

      Reviewed: null,

      "In Progress": null,

      Resolved: null
    },

    staffNote: "",

    statusHistory: [

      {
        status: "Submitted",

        updatedAt: now,

        updatedBy: "Student"
      }
    ]
  };

  state.reports.unshift(report);

  save();

  return report;
}

// =====================================================
// REPORT CONFIRMATION
// =====================================================

function showDone(title, subtitle, report) {

  $("#done-title").textContent = title;

  $("#done-sub").textContent = subtitle;

  const rows = {

    Reference: report.id,

    Type: report.type,

    Location: report.location,

    ...report.extra,

    Status: report.status,

    Time: report.time
  };

  const container = $("#done-rows");

  container.innerHTML = "";

  Object.entries(rows).forEach(([key, value]) => {

    const row = document.createElement("div");

    const label = document.createElement("span");

    label.textContent = key;

    const content = document.createElement("span");

    content.textContent = value;

    row.append(label, content);

    container.appendChild(row);
  });

  go("done");
}

// =====================================================
// LIVE LOCATION SHARING
// =====================================================

$("#btn-location").onclick = async () => {

  if (!state.user) return;

  go("location");

  $("#loc-status").textContent =
    "Finding your location…";

  const sms = $("#sms-link");

  sms.removeAttribute("href");

  sms.style.pointerEvents = "none";

  sms.style.opacity = ".5";

  const position = await getGPS();

  if (
    !$("#screen-location").classList.contains("active")
    || !state.user
  ) {
    return;
  }

  if (!position) {

    $("#loc-status").textContent =
      "GPS unavailable. Unable to determine your location.";

    toast("Please enable location services and try again.");

    return;
  }

  const where =
    `https://maps.google.com/?q=${position.lat},${position.lng}`;

  $("#loc-status").textContent =
    `GPS position: ${position.lat}, ${position.lng}`;

  const body =
    `ReportSDState: ${state.user.name} ` +
    `(${state.user.studentId}) shared their location: ${where}`;

  sms.href =
    `sms:${HELP_TEL}?&body=${encodeURIComponent(body)}`;

  sms.style.pointerEvents = "";

  sms.style.opacity = "1";

  sms.onclick = () => {

    setTimeout(() => {

      $("#done-title").textContent =
        "Location Text Opened";

      $("#done-sub").textContent =
        "Check your messaging app and send the text " +
        "to share your location.";

      $("#done-rows").innerHTML = "";

      const row = document.createElement("div");

      const label = document.createElement("span");

      label.textContent = "To";

      const value = document.createElement("span");

      value.textContent = HELP_NUMBER;

      row.append(label, value);

      $("#done-rows").appendChild(row);

      go("done");

    }, 600);
  };
};

// =====================================================
// PROFILE
// =====================================================

function fillProfile() {

  if (!state.user) {

    go("login");

    return;
  }

  const form = $("#profile-form");

  const fields = [

    "name",

    "studentId",

    "email",

    "phone",

    "emergencyName",

    "emergencyPhone",

    "emergencyRelationship"
  ];

  fields.forEach(key => {

    if (form.elements[key]) {

      form.elements[key].value =
        state.user[key] || "";
    }
  });
}

// Save Profile

$("#profile-form").onsubmit = e => {

  e.preventDefault();

  state = loadState();

  if (!state.user) {

    go("login");

    return;
  }

  const updated = Object.fromEntries(
    new FormData(e.target)
  );

  // Preserve the account identity used for report tracking.

  updated.email = state.user.email;

  updated.studentId = state.user.studentId;

  state.user = {

    ...state.user,

    ...updated
  };

  if (state.account && !state.user.isDemo) {

    state.account = {

      ...state.account,

      ...updated
    };
  }

  save();

  toast("Profile saved successfully.");

  go("home");
};

// =====================================================
// SIGN OUT
// =====================================================

$("#btn-signout").onclick = () => {

  state = loadState();

  state.user = null;

  save();

  $("#login-form").reset();

  go("login");
};

// =====================================================
// AUTOMATIC REPORT STATUS SYNCHRONIZATION
// =====================================================

// When a staff member updates a report in another tab,
// the student application automatically reloads the data.

window.addEventListener("storage", event => {

  if (event.key === STORAGE_KEY) {

    state = loadState();

    if (
      $("#screen-home").classList.contains("active")
    ) {

      renderHome();
    }
  }
});

// Refresh report information when returning to the tab.

window.addEventListener("focus", () => {

  state = loadState();

  if (
    $("#screen-home").classList.contains("active")
  ) {

    renderHome();
  }
});

// =====================================================
// START APPLICATION
// =====================================================

go(state.user ? "home" : "login");
