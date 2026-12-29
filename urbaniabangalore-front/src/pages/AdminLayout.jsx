import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Menu,
  Phone,
  X,
  LayoutDashboard,
  CalendarDays,
  CarFront,
  Settings,
  Images,
  MapPinned,
  MessageSquare,
  Wrench,
  KeyRound,
  LogOut,
  IndianRupee,
} from "lucide-react";
import { useState } from "react";
import { useUser } from "../context/UserContext";
import { ChangePasswordDialog } from "../components/ChangePasswordDialog";

const admin = [
  ["", "Overview", LayoutDashboard],
  ["bookings", "Bookings", CalendarDays],
  ["vehicles", "Vehicles", CarFront],
  ["services", "Services", Wrench],
  ["pricing", "Pricing", IndianRupee],
  ["destinations", "Destinations", MapPinned],
  ["settings", "Website settings", Settings],
];

export function AdminLayout() {
  const [pwOpen, setPwOpen] = useState(false);
  const nav = useNavigate();
  const { user, logout } = useUser();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  
  return (
    <div className="admin-ui bg-[#f5f3ee] min-h-screen grid grid-cols-[240px_1fr] max-md:grid-cols-1 relative">
      {sidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 md:hidden" 
          onClick={() => setSidebarOpen(false)} 
        />
      )}
      {pwOpen && <ChangePasswordDialog onClose={() => setPwOpen(false)} />}
      <aside className={`bg-[#112720] md:sticky md:top-0 md:h-screen md:self-start md:overflow-y-auto px-[18px] py-[30px] text-[#dce7df] flex flex-col gap-[8px] max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:w-[240px] max-md:z-50 max-md:transition-transform max-md:duration-300 ${sidebarOpen ? "max-md:translate-x-0" : "max-md:-translate-x-full"}`}>
        <Link
          className="text-[16px] tracking-[3px] no-underline text-white font-semibold"
          to="/"
        >
          URBANIA{" "}
          <i className="font-semibold tracking-[1px] not-italic">
            ADMIN
          </i>
        </Link>
        <span className="font-['DM_Mono',monospace] text-[10px] tracking-[1.5px] text-[#8ba097] mx-[10px] mt-[30px] mb-[8px]">
          MANAGEMENT CONSOLE
        </span>
        {admin.map(([to, label, Icon]) => (
          <NavLink
            end={!to}
            to={"/admin/" + to}
            key={label}
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              isActive
                ? "bg-[#ffffff13] text-[#f4ca83] border-l-2 border-[#c9a469] no-underline text-[13px] text-left px-[10px] py-[12px] flex gap-[12px] items-center cursor-pointer"
                : "text-[#bdc8c2] no-underline text-[13px] border-0 border-l-2 border-transparent bg-transparent text-left px-[10px] py-[12px] flex gap-[12px] items-center cursor-pointer"
            }
          >
            <Icon size={17} />
            {label}
          </NavLink>
        ))}
        <button
          className="mt-auto text-[#bdc8c2] text-[13px] border-0 bg-transparent text-left px-[10px] py-[12px] flex gap-[12px] items-center cursor-pointer"
          onClick={() => { setSidebarOpen(false); setPwOpen(true); }}
        >
          <KeyRound size={17} /> Change password
        </button>
        <button
          className="text-[#bdc8c2] text-[13px] border-0 bg-transparent text-left px-[10px] py-[12px] flex gap-[12px] items-center cursor-pointer"
          onClick={() => {
            logout();
            nav("/");
          }}
        >
          <LogOut size={17} /> Logout
        </button>
      </aside>
      <div className="px-[42px] py-[30px] max-md:px-[16px] max-md:py-[24px]">
        <div className="flex justify-between items-center mb-[45px] max-md:mb-[30px]">
          <div className="flex items-center gap-[15px]">
            <button 
              className="md:hidden bg-transparent border-0 text-[#10231e] cursor-pointer p-0 flex items-center"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={24} />
            </button>
            <div>
              <small className="block font-['DM_Mono',monospace] text-[10px] text-[#67716c] tracking-[1px]">
                CONTENT MANAGEMENT
              </small>
              <b className="block font-semibold text-[16px] mt-[4px]">
                Welcome, {user?.name || "Admin"}
              </b>
            </div>
          </div>
          <div
            title={user?.email}
            className="w-[36px] h-[36px] rounded-full grid place-items-center bg-[#c5a168] text-white text-[12px] font-semibold uppercase"
          >
            {(user?.name || "A").trim().slice(0, 2)}
          </div>
        </div>
        <Outlet />
      </div>
    </div>
  );
}
