import axios from "axios";

// Using relative baseURL so Vite dev proxy handles it in development,
// and standard reverse proxy handles it in production.
export const api = axios.create({
  baseURL: "",
});
