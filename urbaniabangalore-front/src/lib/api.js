import axios from "axios";

// Using relative baseURL so Vite dev proxy handles it in development,
// and standard reverse proxy handles it in production.
export const api = axios.create({
  baseURL: "",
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
  if (!err.response) return "Cannot reach the API server. Is the backend running?";
  return err.message;
}
