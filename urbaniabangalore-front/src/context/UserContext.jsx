import { createContext, useContext, useState } from "react";
import { api } from "../lib/api";

const UserContext = createContext();
const adminEmail = "admin@urbaniabangalore.in";

export function UserProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem("urbania-admin-session"));
    } catch {
      return null;
    }
  });

  const login = async (email, password) => {
    try {
      const res = await api.post("/api/users/login", { email, password });
      if (res.data.success) {
        const next = {
          name: email.split("@")[0] || "Admin",
          email,
          password, // Stored to send as headers for admin write operations
          role: "admin",
        };
        setUser(next);
        sessionStorage.setItem("urbania-admin-session", JSON.stringify(next));
        return next;
      }
    } catch (err) {
      throw new Error(err.response?.data?.message || "Invalid credentials.");
    }
  };

  const logout = () => {
    setUser(null);
    sessionStorage.removeItem("urbania-admin-session");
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
