import axios from "axios";

// Using relative baseURL so Vite dev proxy handles it in development,
// and standard reverse proxy handles it in production.
// Production: the backend lives on its own address (https://admin.urbaniabangalore.com). Set it as
// VITE_API_URL in .env before "npm run build". It is used ONLY in the production build, so local
// development keeps using the Vite proxy to localhost:8083.
export const API_BASE = import.meta.env.PROD
  ? (import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE || "").replace(/\/+$/, "")
  : "";
export const apiUrl = (path) => API_BASE + path;

export const api = axios.create({
  baseURL: API_BASE,
});

export const SESSION_KEY = "urbania-admin-session";

// Attach the admin JWT (issued by the Node API) to every request.
api.interceptors.request.use((config) => {
  try {
    const session = JSON.parse(sessionStorage.getItem(SESSION_KEY));
    if (session?.token) config.headers.Authorization = `Bearer ${session.token}`;
  } catch {
    /* no session */
  }
  return config;
});

// Expired/invalid token on an admin call -> drop the session and go to login.
api.interceptors.response.use(
  (res) => res,
  (err) => {
    const url = err.config?.url || "";
    if (
      err.response?.status === 401 &&
      url.startsWith("/api/admin") &&
      !url.startsWith("/api/admin/auth/login")
    ) {
      sessionStorage.removeItem(SESSION_KEY);
      if (!window.location.pathname.startsWith("/login")) window.location.assign("/login");
    }
    return Promise.reject(err);
  },
);

// Human-readable message from an API error (shows field-level validation problems too).
export function apiError(err) {
  const d = err.response?.data;
  if (d?.errors?.length) return d.errors.map((e) => `${e.field}: ${e.message}`).join("; ");
  if (d?.message) return d.message;
  // A real network failure carries .request or an axios code. A plain Error (for example a form check like "Enter the reference") must show its own message.
  if (!err.response && (err.request || err.code)) return "Cannot reach the API server. Is the backend running?";
  return err.message;
}
