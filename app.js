// =====================================================
// CampusAlert — plain JavaScript, no frameworks.
// Accounts, contacts and reports are stored by the ReportSDState API
// in its database (personal details encrypted). See api.js.
// =====================================================

// ---- Settings ----

// Shown until /emergency/config loads. In demo mode the server swaps the
// number that is actually dialed for a test number.
let HELP_NUMBER = "605-688-5117";
let DIAL_NUMBER = "+16056885117";

const MENTAL_HEALTH_URL =
  "https://www.sdstate.edu/university-wellbeing/counseling-services";

const HOLD_MS = 2000;

// Site buttons -> report category stored by the API.
const CATEGORY_FOR = {
  "Dorm Issue": "maintenance",
  "Personal Issue": "other",
  "Physical Injury": "other",
  Other: "other"
};

// ---- State (loaded from the API, nothing personal is kept in the browser) ----

const state = {
  user: null,
  contacts: [],
  reports: [],
  config: null,
  pendingEmail: null
};

// ---- Helpers ----

const $ = (selector) => document.querySelector(selector);

const $$ = (selector) => document.querySelectorAll(selector);

function toast(message) {
  const t = $("#toast");

  t.textContent = message;
  t.classList.add("show");

  clearTimeout(toast.timer);

  toast.timer = setTimeout(() => {
    t.classList.remove("show");
  }, 3200);
}

function showError(err) {
  toast(err instanceof ApiError ? err.detail : "Something went wrong.");
}

function formatTime(iso) {
  return iso ? new Date(iso).toLocaleString() : "";
}

// "Dorm Issue" from the app, or the stored category, e.g. "Maintenance".
function reportType(report) {
  const category = report.category || "";
  return report.issue_type || category.charAt(0).toUpperCase() + category.slice(1);
}

function formatPhone(e164) {
  const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164 || "");
  return m ? `${m[1]}-${m[2]}-${m[3]}` : (e164 || "");
}

// Disable a form's submit button while a request is running.
async function busy(form, task) {
  const button = form.querySelector("[type=submit]");

  if (button) button.disabled = true;

  try {
    return await task();
  } finally {
    if (button) button.disabled = false;
  }
}

// ---- Screen navigation ----

function go(name) {

  $$(".screen").forEach((screen) => {
    screen.classList.remove("active");
  });

  const target = $("#screen-" + name);

  if (!target) return;

  target.classList.add("active");

  window.scrollTo(0, 0);

  if (name === "home") renderHome();

  if (name === "profile") fillProfile();

  if (name !== "calling") stopTimer();
}

// Navigation buttons

document.addEventListener("click", (e) => {

  const element = e.target.closest("[data-go]");

  if (element) {
    go(element.dataset.go);
  }

});

// ---- Emergency numbers from the server ----

function showHelpNumber() {

  $$(".help-number").forEach((element) => {
    element.textContent = HELP_NUMBER;
  });

  $("#call-link").href = "tel:" + DIAL_NUMBER;

}

async function loadConfig() {

  try {
    const config = await Api.emergencyConfig();

    state.config = config;

    HELP_NUMBER = formatPhone(config.campus_police.phone);
    DIAL_NUMBER = config.campus_police.dial_number;

    $("#emergency-notice").textContent = config.notice;

    $("#call-note").textContent = config.demo_notice || "";

  } catch {
    // Keep the built-in number so SOS still works without the server.
  }

  showHelpNumber();

}

// =====================================================
// INPUT VALIDATION
// =====================================================

// Names: letters, spaces, apostrophes, periods and hyphens only.

function attachNameValidation(input) {

  if (!input) return;

  input.addEventListener("input", () => {

    input.value = input.value.replace(
      /[^A-Za-zÀ-ÖØ-öø-ÿ' .-]/g,
      ""
    );

  });
}

// Phone numbers: numbers and standard phone symbols only.

function attachPhoneValidation(input) {

  if (!input) return;

  input.addEventListener("input", () => {

    input.value = input.value.replace(
      /[^0-9+() .-]/g,
      ""
    );

    // Plus sign only allowed at the beginning.

    input.value = input.value.replace(
      /(?!^)\+/g,
      ""
    );

  });
}

// Apply validation to all relevant fields.

$$('input[name="name"], input[name="emergencyName"]')
  .forEach(attachNameValidation);

$$('input[name="phone"], input[name="emergencyPhone"]')
  .forEach(attachPhoneValidation);

// =====================================================
// SESSION
// =====================================================

async function loadSession() {

  const [user, contacts] = await Promise.all([
    Api.me(),
    Api.contacts()
  ]);

  state.user = user;
  state.contacts = contacts.contacts;

}

async function signedIn(tokens) {

  Tokens.set(tokens);

  await loadSession();

  go("home");

}

// =====================================================
// LOGIN AND SIGNUP
// =====================================================

// Demo login: the seeded demo student on the server.

$("#btn-demo").onclick = async () => {

  try {
    await signedIn(await Api.demoLogin());

    $("#login-form").reset();

  } catch (err) {
    showError(err);
  }

};

// LOGIN

$("#login-form").onsubmit = (e) => {

  e.preventDefault();

  const email = $("#login-email").value.trim().toLowerCase();

  const password = $("#login-password").value;

  busy(e.target, async () => {

    try {
      await signedIn(await Api.login(email, password));

      e.target.reset();

      toast("Login successful!");

    } catch (err) {

      if (err.code === "email_not_verified") {
        startVerify(email, null);
        toast("Verify your email to finish signing up.");
        return;
      }

      showError(err);
    }

  });

};

// SIGNUP

$("#signup-form").onsubmit = (e) => {

  e.preventDefault();

  const data = Object.fromEntries(
    new FormData(e.target)
  );

  // Check passwords.

  if (data.password !== data.confirmPassword) {

    toast("Passwords do not match.");

    $("#signup-form [name='confirmPassword']").focus();

    return;
  }

  const email = data.email.trim().toLowerCase();

  busy(e.target, async () => {

    try {
      const result = await Api.register({
        email,
        password: data.password,
        name: data.name.trim(),
        phone: data.phone,
        student_id: data.studentId.trim()
      });

      // The emergency contact is saved once the account is verified.
      sessionStorage.setItem("campusalert.pendingContact." + email, JSON.stringify({
        name: data.emergencyName.trim(),
        phone: data.emergencyPhone,
        relationship: data.emergencyRelationship
      }));

      e.target.reset();

      startVerify(email, result.demo_code);

    } catch (err) {
      showError(err);
    }

  });

};

// VERIFY EMAIL

function startVerify(email, demoCode) {

  state.pendingEmail = email;

  $("#verify-email").textContent = email;

  showDemoCode(demoCode);

  go("verify");

}

function showDemoCode(code) {

  $("#demo-code-box").hidden = !code;

  $("#demo-code").textContent = code || "";

  if (code) $("#verify-form").elements.code.value = code;

}

$("#verify-form").onsubmit = (e) => {

  e.preventDefault();

  const email = state.pendingEmail;

  const code = e.target.elements.code.value.trim();

  busy(e.target, async () => {

    try {
      Tokens.set(await Api.verifyEmail(email, code));

      // Save the emergency contact entered during signup.
      const key = "campusalert.pendingContact." + email;
      const contact = JSON.parse(sessionStorage.getItem(key) || "null");

      if (contact) {
        await Api.addContact(contact);
        sessionStorage.removeItem(key);
      }

      await loadSession();

      e.target.reset();

      toast("Account created and saved!");

      go("home");

    } catch (err) {
      showError(err);
    }

  });

};

$("#btn-resend").onclick = async () => {

  try {
    const result = await Api.resendCode(state.pendingEmail);

    showDemoCode(result.demo_code);

    toast("We sent a new code.");

  } catch (err) {
    showError(err);
  }

};

// =====================================================
// HOME SCREEN AND REPORT TRACKING
// Statuses and staff messages come from the database; staff
// update them from the staff dashboard (admin.html).
// =====================================================

const REPORT_STAGES = [
  "Submitted",
  "Reviewed",
  "In Progress",
  "Resolved"
];

// API status -> stage name shown in the app.
const STAGE_FOR = {
  submitted: "Submitted",
  in_review: "Reviewed",
  in_progress: "In Progress",
  resolved: "Resolved"
};

const STAGE_KEYS = {
  Submitted: "submitted",
  Reviewed: "in_review",
  "In Progress": "in_progress",
  Resolved: "resolved"
};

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

async function renderHome() {

  if (!state.user) {

    go("login");

    return;
  }

  $("#home-name").textContent =
    (state.user.name || "Student").split(" ")[0];

  $("#avatar").textContent =
    (state.user.name || "S").charAt(0).toUpperCase();

  try {
    state.reports = (await Api.reports(20)).reports;
  } catch (err) {
    showError(err);
  }

  renderReports();

}

function renderReports() {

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

  if (!state.reports.length) {

    const empty = document.createElement("li");

    empty.className = "muted";

    empty.textContent = "No reports yet.";

    list.appendChild(empty);

    return;
  }

  state.reports.forEach(report => {

    const li = document.createElement("li");

    const status = STAGE_FOR[report.status] || "Submitted";

    const currentStage =
      REPORT_STAGES.indexOf(status);

    const history = report.status_history || {};

    // Report heading and current status.

    const header = document.createElement("div");

    header.className = "report-header";

    const title = document.createElement("b");

    title.textContent = reportType(report);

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
      "Reference: " + report.reference_id;

    // Submission date.

    const date = document.createElement("p");

    date.className = "report-date";

    date.textContent =
      "Submitted: " + formatTime(report.created_at);

    // Tracking button.

    const trackingButton =
      document.createElement("button");

    trackingButton.type = "button";

    trackingButton.className = "tracking-toggle";

    // Tracking timeline.

    const tracker = document.createElement("div");

    tracker.className = "report-tracker";

    tracker.dataset.reportId = report.reference_id;

    tracker.hidden = !openReports.has(report.reference_id);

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

      const reachedAt = history[STAGE_KEYS[stage]];

      if (reachedAt) {

        timestamp.textContent = formatTime(reachedAt);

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

    if (report.staff_note) {

      const note = document.createElement("div");

      note.className = "report-note";

      const noteTitle = document.createElement("b");

      noteTitle.textContent = "Latest Staff Update";

      const noteText = document.createElement("p");

      noteText.textContent = report.staff_note;

      note.append(noteTitle, noteText);

      tracker.appendChild(note);
    }

    // Explain that response times are estimated.

    const disclaimer = document.createElement("p");

    disclaimer.className = "report-note";

    disclaimer.textContent =
      "Response times are estimates, not guarantees. " +
      "Statuses are updated by staff in the staff dashboard.";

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

// Pick up staff updates: when returning to the tab, and every
// 15 seconds while the home screen is open.

function refreshHomeIfOpen() {

  if (state.user && $("#screen-home").classList.contains("active")) {
    renderHome();
  }

}

window.addEventListener("focus", refreshHomeIfOpen);

setInterval(() => {
  if (!document.hidden) refreshHomeIfOpen();
}, 15000);

// =====================================================
// SOS BUTTON — HOLD FOR 2 SECONDS
// =====================================================

const sosBtn = $("#sos-btn");

let holdTimer = null;

function startHold(e) {

  e.preventDefault();

  sosBtn.classList.add("holding");

  holdTimer = setTimeout(() => {

    sosBtn.classList.remove("holding");

    startCall();

  }, HOLD_MS);

}

function cancelHold() {

  clearTimeout(holdTimer);

  sosBtn.classList.remove("holding");

}

sosBtn.addEventListener("pointerdown", startHold);

["pointerup", "pointerleave", "pointercancel"].forEach((eventName) => {

  sosBtn.addEventListener(eventName, cancelHold);

});

sosBtn.addEventListener("click", () => {

  toast("Keep holding the SOS button for 2 seconds");

});

// =====================================================
// CALLING SCREEN AND TIMER
// =====================================================

let timerInterval = null;

function startCall() {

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

  // Record the action, but never wait on the server to place a call.
  Api.emergencyEvent("call_campus_police").catch(() => {});

  // Opens the phone dialer (a test number in demo mode).

  window.location.href = "tel:" + DIAL_NUMBER;

}

function stopTimer() {

  clearInterval(timerInterval);

  timerInterval = null;

}

// =====================================================
// GPS HELPER
// =====================================================

function getGPS() {

  return new Promise((resolve) => {

    if (!navigator.geolocation) {

      return resolve(null);

    }

    navigator.geolocation.getCurrentPosition(

      (position) => {

        resolve({

          lat: Number(position.coords.latitude.toFixed(5)),

          lng: Number(position.coords.longitude.toFixed(5))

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

// GPS BUTTONS

$$(".use-gps").forEach((btn) => {

  btn.onclick = async () => {

    btn.textContent = "Locating…";

    const position = await getGPS();

    const input = btn.parentElement.querySelector(".loc-input");

    input.value = position
      ? `GPS ${position.lat}, ${position.lng}`
      : "SDSU Campus, Brookings SD";

    btn.textContent = "📍 Use my GPS";

    if (!position) {

      toast("Location unavailable — using campus default.");

    }

  };

});

// =====================================================
// EMERGENCY QUICK REPORT
// =====================================================

$("#emergency-form").onsubmit = (e) => {

  e.preventDefault();

  const data = Object.fromEntries(
    new FormData(e.target)
  );

  busy(e.target, async () => {

    try {
      const { report } = await Api.submitReport({
        category: "emergency",
        issue_type: "Emergency",
        location: data.location,
        details: data.description
      });

      e.target.reset();

      showDone(
        "Report Sent",
        "Saved to the database. This prototype does not notify emergency services. Call 911 for a real emergency.",
        report,
        { Description: data.description }
      );

    } catch (err) {
      showError(err);
    }

  });

};

// =====================================================
// NON-EMERGENCY REPORTS
// =====================================================

let currentCategory = "";

$$(".cat[data-cat]").forEach((btn) => {

  btn.onclick = () => {

    currentCategory = btn.dataset.cat;

    $("#cat-tag").textContent = currentCategory;

    go("nonemergency-form");

  };

});

// Mental health resources

$("#btn-mental").onclick = () => {

  window.open(
    MENTAL_HEALTH_URL,
    "_blank",
    "noopener"
  );

};

// Submit non-emergency report

$("#nonemergency-form").onsubmit = (e) => {

  e.preventDefault();

  const data = Object.fromEntries(
    new FormData(e.target)
  );

  busy(e.target, async () => {

    try {
      const { report } = await Api.submitReport({
        category: CATEGORY_FOR[currentCategory] || "other",
        issue_type: currentCategory,
        location: data.location,
        details: `${data.description}\n\nPeople involved: ${data.people}`
      });

      e.target.reset();

      showDone(
        "Report Submitted",
        "Saved to the database. Save your reference ID to follow up. This prototype does not send the report to SDSU.",
        report,
        {
          "People involved": data.people,
          Description: data.description
        }
      );

    } catch (err) {
      showError(err);
    }

  });

};

// =====================================================
// REPORT CONFIRMATION (only after the API saved it)
// =====================================================

function showRows(rows) {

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

}

function showDone(title, subtitle, report, extra) {

  $("#done-title").textContent = title;

  $("#done-sub").textContent = subtitle;

  showRows({

    Reference: report.reference_id,

    Type: reportType(report),

    Location: report.location,

    ...extra,

    Status: STAGE_FOR[report.status] || report.status,

    Time: formatTime(report.created_at)

  });

  go("done");

}

// =====================================================
// LIVE LOCATION — confirm the recipient, then send once
// =====================================================

let sharePosition = null;

$("#btn-location").onclick = async () => {

  go("location");

  const contact = state.contacts[0];

  const shareBtn = $("#btn-share");

  shareBtn.disabled = true;

  $("#loc-label-field").hidden = true;

  if (!contact) {

    $("#loc-recipient").textContent =
      "Add an emergency contact in your profile first.";

    $("#loc-status").textContent = "No recipient yet.";

    return;
  }

  $("#loc-recipient").innerHTML = "";

  $("#loc-recipient").append(
    "Send your location to ",
    Object.assign(document.createElement("b"), { textContent: contact.name }),
    ` (${formatPhone(contact.phone)})?`
  );

  $("#loc-status").textContent = "Finding your location…";

  sharePosition = await getGPS();

  if (sharePosition) {

    $("#loc-status").textContent =
      `GPS position: ${sharePosition.lat}, ${sharePosition.lng}`;

  } else {

    $("#loc-status").textContent =
      "GPS unavailable. Tell your contact where you are instead.";

    $("#loc-label-field").hidden = false;

    $("#loc-label").value = "";

  }

  shareBtn.disabled = false;

};

$("#btn-share").onclick = async () => {

  const contact = state.contacts[0];

  const label = $("#loc-label").value.trim();

  if (!sharePosition && !label) {

    toast("Enter where you are.");

    $("#loc-label").focus();

    return;
  }

  const body = { contact_id: contact.id };

  if (sharePosition) {
    body.latitude = sharePosition.lat;
    body.longitude = sharePosition.lng;
  }

  if (label) body.location_label = label;

  $("#btn-share").disabled = true;

  try {
    const result = await Api.shareLocation(body);

    $("#done-title").textContent =
      result.status === "simulated" ? "Location Text Simulated" : "Location Sent";

    $("#done-sub").textContent = result.message;

    showRows({
      To: `${result.recipient.name} (${formatPhone(result.recipient.phone)})`,
      Message: result.text,
      "Saved in database": result.stored ? "Yes" : "No — sent once, never stored"
    });

    go("done");

  } catch (err) {

    // Live SMS failed: let the phone's messaging app send the same text.
    if (err.code === "sms_unavailable") {
      toast(err.message);
    } else {
      showError(err);
    }

  } finally {
    $("#btn-share").disabled = false;
  }

};

// =====================================================
// PROFILE — LOAD STUDENT INFORMATION
// =====================================================

function fillProfile() {

  if (!state.user) {

    go("login");

    return;
  }

  const form = $("#profile-form");

  const contact = state.contacts[0] || {};

  const values = {

    name: state.user.name,

    studentId: state.user.student_id,

    email: state.user.email,

    phone: formatPhone(state.user.phone),

    emergencyName: contact.name,

    emergencyPhone: formatPhone(contact.phone),

    emergencyRelationship: contact.relationship

  };

  Object.entries(values).forEach(([key, value]) => {

    if (form.elements[key]) {

      form.elements[key].value = value || "";

    }

  });

  $("#btn-all-data").hidden = state.user.role !== "maintainer";

}

// =====================================================
// PROFILE — SAVE CHANGES
// =====================================================

$("#profile-form").onsubmit = (e) => {

  e.preventDefault();

  const updated = Object.fromEntries(
    new FormData(e.target)
  );

  busy(e.target, async () => {

    try {
      state.user = await Api.updateMe({
        name: updated.name.trim(),
        phone: updated.phone,
        student_id: updated.studentId.trim()
      });

      const contact = {
        name: updated.emergencyName.trim(),
        phone: updated.emergencyPhone,
        relationship: updated.emergencyRelationship
      };

      if (state.contacts[0]) {
        await Api.updateContact(state.contacts[0].id, contact);
      } else {
        await Api.addContact(contact);
      }

      state.contacts = (await Api.contacts()).contacts;

      toast("Profile saved to the database.");

      go("home");

    } catch (err) {
      showError(err);
    }

  });

};

// =====================================================
// STORED DATA — show rows exactly as the database holds them
// =====================================================

const TABLE_TITLES = {
  users: "Account (users)",
  emergency_contacts: "Emergency contacts",
  reports: "Reports",
  emergency_events: "Emergency actions"
};

function renderStoredData(title, data) {

  $("#data-title").textContent = title;

  const summary = $("#data-summary");

  summary.innerHTML = "";

  [
    ["Database", data.database],
    ["Showing", data.scope],
    ["Encryption", data.cipher],
    ["Key", data.key_location],
    ["Passwords", data.passwords],
    ["Location", data.not_stored]
  ].forEach(([label, value]) => {

    const row = document.createElement("div");

    row.append(
      Object.assign(document.createElement("span"), { textContent: label }),
      Object.assign(document.createElement("span"), { textContent: value })
    );

    summary.appendChild(row);

  });

  const container = $("#data-tables");

  container.innerHTML = "";

  data.tables.forEach((table) => {

    const section = document.createElement("div");

    section.className = "db-table";

    const heading = document.createElement("h3");

    const total = table.total_rows !== undefined ? table.total_rows : table.rows.length;

    const count = total === 1 ? "1 row" : `${total} rows`;

    heading.append(
      TABLE_TITLES[table.table] || table.table,
      Object.assign(document.createElement("span"), { className: "small", textContent: count })
    );

    section.appendChild(heading);

    if (!table.rows.length) {
      section.appendChild(
        Object.assign(document.createElement("p"), { className: "small", textContent: "No rows yet." })
      );
    }

    table.rows.forEach((cells) => {

      const row = document.createElement("div");

      row.className = "db-row";

      cells.forEach((cell) => {

        const line = document.createElement("div");

        line.className = "db-cell " + cell.kind;

        const col = document.createElement("span");

        col.className = "col";

        col.textContent = cell.column;

        const stored = document.createElement("span");

        stored.className = "stored";

        stored.textContent = cell.stored === null ? "NULL" : cell.stored;

        line.append(col, stored);

        if (cell.kind !== "plain") {

          const badge = document.createElement("span");

          badge.className = "kind " + cell.kind;

          badge.textContent = cell.kind === "encrypted" ? "Encrypted" : "Hashed";

          col.append(document.createElement("br"), badge);

        }

        if (cell.decrypted !== undefined) {

          const plain = document.createElement("span");

          plain.className = "decrypted";

          plain.textContent = "→ " + cell.decrypted;

          line.appendChild(plain);

        }

        row.appendChild(line);

      });

      section.appendChild(row);

    });

    container.appendChild(section);

  });

  go("data");

}

$("#btn-my-data").onclick = async () => {

  try {
    renderStoredData("My stored data", await Api.myData());
  } catch (err) {
    showError(err);
  }

};

$("#btn-all-data").onclick = async () => {

  try {
    renderStoredData("Database view", await Api.database());
  } catch (err) {
    showError(err);
  }

};

// =====================================================
// SIGN OUT
// =====================================================

$("#btn-signout").onclick = async () => {

  try {
    await Api.logout();
  } catch {
    // Signing out locally is enough if the server can't be reached.
  }

  Tokens.clear();

  state.user = null;

  state.contacts = [];

  state.reports = [];

  $("#login-form").reset();

  go("login");

};

// =====================================================
// START APPLICATION
// =====================================================

(async () => {

  // The prototype used to keep everything in localStorage; clear that copy.
  localStorage.removeItem("campusalert");

  showHelpNumber();

  loadConfig();

  if (Tokens.get()) {

    try {
      await loadSession();
      go("home");
      return;
    } catch {
      Tokens.clear();
    }

  }

  go("login");

})();
