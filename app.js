// =====================================================
// CampusAlert — plain JavaScript, no frameworks.
// Data is saved in the browser using localStorage.
// =====================================================

// ---- Settings ----

const HELP_NUMBER = "605-691-3414";
const HELP_TEL = HELP_NUMBER.replace(/-/g, "");

const MENTAL_HEALTH_URL =
  "https://www.sdstate.edu/wellness-center/counseling-services";

const HOLD_MS = 2000;

// ---- Demo account ----

const DEMO_USER = {
  name: "Krish Sapkota",
  studentId: "101234567",
  email: "krish.sapkota@jacks.sdstate.edu",
  phone: "605-555-0142",
  emergencyName: "Anita Sapkota",
  emergencyPhone: "605-555-0199",
  emergencyRelationship: "Parent"
};

// ---- Saved state ----

let state;

try {
  state = JSON.parse(localStorage.getItem("campusalert") || "null");
} catch {
  state = null;
}

if (!state || typeof state !== "object") {
  state = {
    account: null,
    user: null,
    reports: []
  };
}

if (!Array.isArray(state.reports)) {
  state.reports = [];
}

if (!("account" in state)) {
  state.account = null;
}

if (!("user" in state)) {
  state.user = null;
}

function save() {
  localStorage.setItem("campusalert", JSON.stringify(state));
}

// ---- Helpers ----

const $ = (selector) => document.querySelector(selector);

const $$ = (selector) => document.querySelectorAll(selector);

function toast(message) {
  const t = $("#toast");

  t.textContent = message;
  t.classList.add("show");

  setTimeout(() => {
    t.classList.remove("show");
  }, 2400);
}

function makeId(prefix) {
  return prefix + "-" +
    Math.random().toString(36).slice(2, 7).toUpperCase();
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

// ---- Display help number ----

$$(".help-number").forEach((element) => {
  element.textContent = HELP_NUMBER;
});

$("#call-link").href = "tel:" + HELP_TEL;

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
// LOGIN AND SIGNUP
// =====================================================

// Demo login

$("#btn-demo").onclick = () => {

  state.user = { ...DEMO_USER };

  save();

  $("#login-form").reset();

  go("home");

};

// LOGIN

$("#login-form").onsubmit = (e) => {

  e.preventDefault();

  const email = $("#login-email").value.trim().toLowerCase();

  const password = $("#login-password").value;

  // Check whether an account exists.

  if (!state.account) {

    toast("No account found. Please create an account first.");

    return;
  }

  // Verify credentials.

  if (
    state.account.email.toLowerCase() !== email ||
    state.account.password !== password
  ) {

    toast("Incorrect email or password.");

    return;
  }

  // Login successful.

  state.user = { ...state.account };

  delete state.user.password;

  save();

  e.target.reset();

  toast("Login successful!");

  go("home");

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

  // Check duplicate email.

  if (
    state.account &&
    state.account.email.toLowerCase() ===
    data.email.trim().toLowerCase()
  ) {

    toast("An account with this email already exists.");

    return;
  }

  // Remove confirmation password.

  delete data.confirmPassword;

  // Clean up information.

  data.name = data.name.trim();
  data.studentId = data.studentId.trim();
  data.email = data.email.trim();
  data.emergencyName = data.emergencyName.trim();

  // Save complete account information,
  // including emergency contact details.

  state.account = { ...data };

  // Save currently logged-in user separately.

  state.user = { ...data };

  delete state.user.password;

  save();

  e.target.reset();

  toast("Account created successfully!");

  go("home");

};

// =====================================================
// HOME SCREEN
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

  list.innerHTML = "";

  if (!state.reports.length) {

    const empty = document.createElement("li");

    empty.className = "muted";

    empty.textContent = "No reports yet.";

    list.appendChild(empty);

    return;
  }

  state.reports.slice(0, 5).forEach((report) => {

    const li = document.createElement("li");

    const left = document.createElement("span");

    const type = document.createElement("b");

    type.textContent = report.type;

    const br = document.createElement("br");

    const location = document.createElement("span");

    location.className = "small";

    location.textContent = report.location;

    const right = document.createElement("span");

    right.className = "small";

    right.textContent = report.id;

    left.append(type, br, location);

    li.append(left, right);

    list.appendChild(li);

  });

}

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

  // Opens the phone dialer.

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

  return new Promise((resolve) => {

    if (!navigator.geolocation) {

      return resolve(null);

    }

    navigator.geolocation.getCurrentPosition(

      (position) => {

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

  const report = addReport(
    "Emergency",
    data.location,
    {
      Description: data.description
    }
  );

  e.target.reset();

  showDone(
    "Report Sent",
    "This prototype does not notify emergency services. Call 911 for a real emergency.",
    report
  );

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

  const report = addReport(

    currentCategory,

    data.location,

    {
      "People involved": data.people,
      Description: data.description
    }

  );

  e.target.reset();

  showDone(
    "Report Submitted",
    "Save your reference ID to follow up. This prototype does not send the report to SDSU.",
    report
  );

};

// =====================================================
// SAVE REPORT
// =====================================================

function addReport(type, location, extra) {

  const report = {

    id: makeId(
      type === "Emergency" ? "EMG" : "NEM"
    ),

    type,

    location,

    extra,

    name: state.user.name,

    studentId: state.user.studentId,

    time: new Date().toLocaleString()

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
// LIVE LOCATION
// =====================================================

$("#btn-location").onclick = async () => {

  go("location");

  $("#loc-status").textContent =
    "Finding your location…";

  const sms = $("#sms-link");

  const position = await getGPS();

  const where = position

    ? `https://maps.google.com/?q=${position.lat},${position.lng}`

    : "SDSU Campus, Brookings SD (GPS unavailable)";

  $("#loc-status").textContent = position

    ? `GPS position: ${position.lat}, ${position.lng}`

    : where;

  const body =
    `CampusAlert: ${state.user.name} (${state.user.studentId}) shared their location: ${where}`;

  sms.href =
    `sms:${HELP_TEL}?&body=${encodeURIComponent(body)}`;

  sms.onclick = () => {

    setTimeout(() => {

      $("#done-title").textContent =
        "Location Text Opened";

      $("#done-sub").textContent =
        "Check your messaging app and send the text to share your location.";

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
// PROFILE — LOAD STUDENT INFORMATION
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

  fields.forEach((key) => {

    if (form.elements[key]) {

      form.elements[key].value =
        state.user[key] || "";

    }

  });

}

// =====================================================
// PROFILE — SAVE CHANGES
// =====================================================

$("#profile-form").onsubmit = (e) => {

  e.preventDefault();

  const updated = Object.fromEntries(
    new FormData(e.target)
  );

  // Preserve the original password.

  const password = state.account?.password || "";

  // Update current user.

  state.user = {
    ...state.user,
    ...updated
  };

  // Update registered account too.

  if (state.account) {

    state.account = {

      ...state.account,

      ...updated,

      password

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

  state.user = null;

  save();

  $("#login-form").reset();

  go("login");

};

// =====================================================
// START APPLICATION
// =====================================================

go(state.user ? "home" : "login");