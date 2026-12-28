import { createContext, useContext, useState } from "react";
import { api, SESSION_KEY } from "../lib/api";

const UserContext = createContext();

export function UserProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem(SESSION_KEY));
    } catch {
      return null;
    }
  });

  // Logs in against the Node API. Any active staff account may enter the admin area;
  // what each role may change is enforced by the API (adminRole: staff < manager < super_admin).
  const login = async (email, password) => {
    try {
      const res = await api.post("/api/admin/auth/login", { email, password });
      const { token, user: u } = res.data.data;
      const next = {
        id: u.id,
        name: u.name,
        email: u.email,
        adminRole: u.role,
        role: "admin",
        token,
      };
      setUser(next);
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
      return next;
    } catch (err) {
      const status = err.response?.status;
      if (status === 404 || !err.response)
        throw new Error("Cannot reach the API server. Is the Node backend running on port 8083?");
      if (status === 429) throw new Error("Too many attempts. Please wait a few minutes.");
      throw new Error(err.response?.data?.message || "Invalid credentials.");
    }
  };

  const logout = () => {
    setUser(null);
    sessionStorage.removeItem(SESSION_KEY);
  };

  return (
    <UserContext.Provider
      value={{ user, login, logout, isAdmin: user?.role === "admin" }}
    >
      {children}
    </UserContext.Provider>
  );
}

export const useUser = () => useContext(UserContext);
