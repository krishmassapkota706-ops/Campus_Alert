// =====================================================
// CampusAlert — small client for the ReportSDState API.
// The site and the API are served from the same address
// (Caddy forwards /api/* to the backend), so no CORS setup is needed.
// Only the sign-in tokens are kept in the browser; all data lives in the database.
// =====================================================

const API_BASE = "/api/v1";
// The staff dashboard sets its own key so staff and student can be signed in side by side.
const TOKEN_KEY = window.CAMPUSALERT_TOKEN_KEY || "campusalert.tokens";

class ApiError extends Error {
  constructor(status, body) {
    const error = (body && body.error) || {};
    super(error.message || "Something went wrong. Please try again.");
    this.status = status;
    this.code = error.code || "error";
    this.fields = error.fields || {};
  }

  // First field error if there is one, otherwise the general message.
  get detail() {
    const first = Object.values(this.fields)[0];
    return first || this.message;
  }
}

const Tokens = {
  get() {
    try {
      return JSON.parse(localStorage.getItem(TOKEN_KEY) || "null");
    } catch {
      return null;
    }
  },

  set(tokens) {
    const current = this.get() || {};
    localStorage.setItem(TOKEN_KEY, JSON.stringify({
      access: tokens.access_token,
      refresh: tokens.refresh_token || current.refresh
    }));
  },

  clear() {
    localStorage.removeItem(TOKEN_KEY);
  }
};

async function rawRequest(method, path, body, token) {
  const headers = { Accept: "application/json" };

  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = "Bearer " + token;

  let response;

  try {
    response = await fetch(API_BASE + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch {
    throw new ApiError(0, {
      error: { code: "offline", message: "Can't reach the server. Check your connection." }
    });
  }

  const data = response.status === 204 ? null : await response.json().catch(() => null);

  if (!response.ok) throw new ApiError(response.status, data);

  return data;
}

// Access tokens last 15 minutes: on 401, refresh once and retry.
async function api(method, path, body) {
  const tokens = Tokens.get();

  try {
    return await rawRequest(method, path, body, tokens && tokens.access);
  } catch (err) {
    if (err.status !== 401 || !tokens || !tokens.refresh) throw err;

    try {
      Tokens.set(await rawRequest("POST", "/auth/refresh", undefined, tokens.refresh));
    } catch {
      Tokens.clear();
      throw err;
    }

    return rawRequest(method, path, body, Tokens.get().access);
  }
}

const Api = {
  // Auth
  register: (body) => rawRequest("POST", "/auth/register", body),
  verifyEmail: (email, code) => rawRequest("POST", "/auth/verify-email", { email, code }),
  resendCode: (email) => rawRequest("POST", "/auth/resend-verification", { email }),
  login: (email, password) => rawRequest("POST", "/auth/login", { email, password }),
  demoLogin: () => rawRequest("POST", "/auth/demo-login"),
  logout: () => api("POST", "/auth/logout"),

  // Profile and contacts
  me: () => api("GET", "/me"),
  updateMe: (changes) => api("PATCH", "/me", changes),
  myData: () => api("GET", "/me/data"),
  contacts: () => api("GET", "/contacts"),
  addContact: (contact) => api("POST", "/contacts", contact),
  updateContact: (id, changes) => api("PATCH", "/contacts/" + id, changes),

  // Reports
  submitReport: (report) => api("POST", "/reports", report),
  reports: (perPage = 5) => api("GET", "/reports?per_page=" + perPage),

  // Emergency and location
  emergencyConfig: () => rawRequest("GET", "/emergency/config"),
  emergencyEvent: (action) => api("POST", "/emergency/events", { action }),
  shareLocation: (body) => api("POST", "/location/share", { ...body, confirmed: true }),

  // Maintainers (staff dashboard)
  database: () => api("GET", "/admin/database"),
  adminReports: () => api("GET", "/admin/reports?per_page=100"),
  updateReport: (ref, changes) => api("PATCH", "/admin/reports/" + encodeURIComponent(ref), changes)
};
