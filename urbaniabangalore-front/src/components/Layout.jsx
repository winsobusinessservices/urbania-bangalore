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
  LogOut,
  PhoneCall,
} from "lucide-react";
import { useState, useEffect } from "react";
import { useUser } from "../context/UserContext";
import { useSiteData } from "../context/SiteDataContext";
import { ChevronDown } from "lucide-react";
import { phoneNumber } from "../data";

export function Layout() {
  const [open, setOpen] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState(null);
  const [scrolled, setScrolled] = useState(false);
  const { user, isAdmin, logout } = useUser();
  const { vehicles, places, services } = useSiteData();

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 10) {
        setScrolled(true);
      } else {
        setScrolled(false);
      }
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <>
      <header
        className={`fixed top-0 left-0 w-full text-white z-50 transition-all duration-300 ${
          scrolled
            ? "bg-[#10231e]/85 backdrop-blur-md shadow-md"
            : "bg-[#10231e]"
        }`}
      >
        <nav className="w-[min(1180px,calc(100%-48px))] mx-auto h-[84px] flex items-center justify-between relative">
          <Link
            className="text-[18px] tracking-[3px] no-underline text-inherit font-semibold flex flex-col items-center"
            to="/"
          >
            <img src="/logo2.png" alt="" className="h-12 w-fit rounded-xl" />
            <pre className="m-0 font-inherit">
              <i className="font-['Playfair_Display',serif] font-medium tracking-[1px] not-italic mr-2">
                Urbania
              </i>
              BANGALORE
            </pre>
          </Link>
          <button
            className="bg-transparent border-0 text-white md:hidden cursor-pointer"
            onClick={() => { setOpen(!open); setActiveDropdown(null); }}
          >
            {open ? <X /> : <Menu />}
          </button>
          <div
            className={
              open
                ? "flex absolute z-[6] top-[70px] left-0 w-full bg-[#11231ef2] px-[25px] py-[20px] flex-col items-start gap-[19px] md:static md:flex-row md:w-auto md:bg-transparent md:px-0 md:py-0 md:items-center md:gap-[29px]"
                : "hidden md:flex items-center gap-[29px]"
            }
          >
            <NavLink
              end
              to="/"
              className={({ isActive }) =>
                isActive
                  ? "text-[#c9a469] no-underline text-[12px]"
                  : "text-white no-underline text-[12px]"
              }
            >
              Home
            </NavLink>
            <div className="relative group/navitem flex flex-col md:flex-row md:items-center h-full items-start w-full md:w-auto">
              <div className="flex items-center justify-between w-full md:w-auto">
                <NavLink
                  to="/fleet"
                  className={({ isActive }) =>
                    `flex items-center gap-1 no-underline text-[12px] ${
                      isActive
                        ? "text-[#c9a469]"
                        : "text-white hover:text-[#c9a469]"
                    }`
                  }
                >
                  Fleet
                </NavLink>
                <button 
                  className="md:hidden p-1 text-white/70 bg-transparent border-0"
                  onClick={(e) => { e.preventDefault(); setActiveDropdown(activeDropdown === 'fleet' ? null : 'fleet'); }}
                >
                  <ChevronDown className={`w-4 h-4 transition-transform ${activeDropdown === 'fleet' ? 'rotate-180' : ''}`} />
                </button>
                <ChevronDown className="hidden md:block w-3.5 h-3.5 opacity-70 text-white ml-1 pointer-events-none" />
              </div>
              <div className={`md:absolute static md:top-[calc(100%-10px)] left-0 md:pt-4 pt-2 md:opacity-0 opacity-100 md:translate-y-2 translate-y-0 md:pointer-events-none pointer-events-auto group-hover/navitem:opacity-100 group-hover/navitem:translate-y-0 group-hover/navitem:pointer-events-auto transition-all duration-300 z-50 md:pl-0 pl-4 w-full md:w-auto ${activeDropdown === 'fleet' ? 'block' : 'hidden md:block'}`}>
                <div className="bg-[#11231ef2] backdrop-blur-xl border border-[#c9a469]/20 p-2 shadow-xl min-w-[200px] flex flex-col gap-0.5 rounded-sm">
                  {vehicles
                    ?.filter((item) => item.status !== "INACTIVE")
                    .map((item) => (
                      <Link
                        key={item.id || item.id || item.name}
                        to={`/fleet/${item.id}`}
                        className="px-3 py-2.5 text-[12px] text-white/70 hover:text-[#c9a469] hover:bg-[#c9a469]/5 transition-colors whitespace-nowrap no-underline"
                      >
                        {item.name}
                      </Link>
                    ))}
                </div>
              </div>
            </div>
            <div className="relative group/navitem flex flex-col md:flex-row md:items-center h-full items-start w-full md:w-auto">
              <div className="flex items-center justify-between w-full md:w-auto">
                <NavLink
                  to="/places"
                  className={({ isActive }) =>
                    `flex items-center gap-1 no-underline text-[12px] ${
                      isActive
                        ? "text-[#c9a469]"
                        : "text-white hover:text-[#c9a469]"
                    }`
                  }
                >
                  Places
                </NavLink>
                <button 
                  className="md:hidden p-1 text-white/70 bg-transparent border-0"
                  onClick={(e) => { e.preventDefault(); setActiveDropdown(activeDropdown === 'places' ? null : 'places'); }}
                >
                  <ChevronDown className={`w-4 h-4 transition-transform ${activeDropdown === 'places' ? 'rotate-180' : ''}`} />
                </button>
                <ChevronDown className="hidden md:block w-3.5 h-3.5 opacity-70 text-white ml-1 pointer-events-none" />
              </div>
              <div className={`md:absolute static md:top-[calc(100%-10px)] left-0 md:pt-4 pt-2 md:opacity-0 opacity-100 md:translate-y-2 translate-y-0 md:pointer-events-none pointer-events-auto group-hover/navitem:opacity-100 group-hover/navitem:translate-y-0 group-hover/navitem:pointer-events-auto transition-all duration-300 z-50 md:pl-0 pl-4 w-full md:w-auto ${activeDropdown === 'places' ? 'block' : 'hidden md:block'}`}>
                <div className="bg-[#11231ef2] backdrop-blur-xl border border-[#c9a469]/20 p-2 shadow-xl min-w-[200px] flex flex-col gap-0.5 rounded-sm">
                  {["Karnataka", "Tamil Nadu", "Kerala", "Andhra Pradesh", "Goa"].map((stateName) => (
                      <Link
                        key={stateName}
                        to={`/places#${String(stateName).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}`}
                        className="px-3 py-2.5 text-[12px] text-white/70 hover:text-[#c9a469] hover:bg-[#c9a469]/5 transition-colors whitespace-nowrap no-underline"
                      >
                        {stateName}
                      </Link>
                    ))}
                </div>
              </div>
            </div>
            <div className="relative group/navitem flex flex-col md:flex-row md:items-center h-full items-start w-full md:w-auto">
              <div className="flex items-center justify-between w-full md:w-auto">
                <NavLink
                  to="/services"
                  className={({ isActive }) =>
                    `flex items-center gap-1 no-underline text-[12px] ${
                      isActive
                        ? "text-[#c9a469]"
                        : "text-white hover:text-[#c9a469]"
                    }`
                  }
                >
                  Services
                </NavLink>
                <button 
                  className="md:hidden p-1 text-white/70 bg-transparent border-0"
                  onClick={(e) => { e.preventDefault(); setActiveDropdown(activeDropdown === 'services' ? null : 'services'); }}
                >
                  <ChevronDown className={`w-4 h-4 transition-transform ${activeDropdown === 'services' ? 'rotate-180' : ''}`} />
                </button>
                <ChevronDown className="hidden md:block w-3.5 h-3.5 opacity-70 text-white ml-1 pointer-events-none" />
              </div>
              <div className={`md:absolute static md:top-[calc(100%-10px)] left-0 md:pt-4 pt-2 md:opacity-0 opacity-100 md:translate-y-2 translate-y-0 md:pointer-events-none pointer-events-auto group-hover/navitem:opacity-100 group-hover/navitem:translate-y-0 group-hover/navitem:pointer-events-auto transition-all duration-300 z-50 md:pl-0 pl-4 w-full md:w-auto ${activeDropdown === 'services' ? 'block' : 'hidden md:block'}`}>
                <div className="bg-[#11231ef2] backdrop-blur-xl border border-[#c9a469]/20 p-2 shadow-xl min-w-[200px] flex flex-col gap-0.5 rounded-sm">
                  {services
                    ?.filter((item) => item.status !== "INACTIVE")
                    .map((item) => (
                      <Link
                        key={item.id || item.id || item.name}
                        to={`/services#${String(item.name || item.title).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}`}
                        className="px-3 py-2.5 text-[12px] text-white/70 hover:text-[#c9a469] hover:bg-[#c9a469]/5 transition-colors whitespace-nowrap no-underline"
                      >
                        {item.title}
                      </Link>
                    ))}
                </div>
              </div>
            </div>
            {/* <NavLink
              to="/corporate"
              className={({ isActive }) =>
                isActive
                  ? "text-[#c9a469] no-underline text-[12px]"
                  : "text-white no-underline text-[12px]"
              }
            >
              Corporate
            </NavLink> */}
            {/* <NavLink
              to="/book"
              className={({ isActive }) =>
                isActive
                  ? "text-[#c9a469] no-underline text-[12px]"
                  : "text-white no-underline text-[12px]"
              }
            >
              Fare Estimate
            </NavLink> */}
            <NavLink
              to="/contact"
              className={({ isActive }) =>
                isActive
                  ? "text-[#c9a469] no-underline text-[12px]"
                  : "text-white no-underline text-[12px]"
              }
            >
              Contact
            </NavLink>
            {isAdmin && (
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  isActive
                    ? "text-[#c9a469] no-underline text-[12px]"
                    : "text-white no-underline text-[12px]"
                }
              >
                Admin
              </NavLink>
            )}
            {/* {user ? (
              <button
                className="border-0 bg-transparent text-white text-[12px] cursor-pointer no-underline p-0"
                onClick={logout}
              >
                Logout
              </button>
            ) : (
              <NavLink
                className="border-0 bg-transparent text-white text-[12px] cursor-pointer no-underline p-0"
                to="/login"
              >
                Admin Login
              </NavLink>
            )} */}
            <NavLink
              className="bg-[#c9a469] text-[#10231e]! px-[16px] py-[10px] uppercase font-semibold tracking-[1px] no-underline text-[12px] hover:bg-[#b58b4c] transition-colors"
              to="/book"
            >
              Book Now
            </NavLink>
          </div>
        </nav>
      </header>
      <div className="pt-[84px]">
        <Outlet />
      </div>
      <footer className="bg-[#0d1e1a]">
        <div className="bg-[#e8e6de] text-[#10231e] text-center py-[29px]">
          <div className="w-[min(1180px,calc(100%-48px))] mx-auto">
            <b className="font-['DM_Sans',sans-serif] font-semibold text-[13px] uppercase tracking-[2px]">
              Our Promise
            </b>
            <p className="font-['Playfair_Display',serif] font-medium text-[19px] leading-[1.5] max-w-[940px] mx-auto mt-[12px] m-0">
              India's most refined group transportation service. We sit at the
              intersection of premium automotive aesthetics and Indian
              hospitality - regal, trustworthy, and aspirational.
            </p>
          </div>
        </div>
        <div className="w-[min(1180px,calc(100%-48px))] mx-auto grid grid-cols-[1.5fr_repeat(3,1fr)] max-md:grid-cols-[1fr_1fr] gap-[35px] pb-[50px] pt-[55px]">
          <div className="flex flex-col gap-[9px]">
            <Link
              className="text-[18px] tracking-[3px] no-underline text-inherit font-semibold text-white"
              to="/"
            >
              <i className="font-['Playfair_Display',serif] font-medium tracking-[1px] not-italic">
                URBANIA
              </i>{" "}
              BANGALORE
            </Link>
            <p className="text-[11px] leading-[1.6] text-[#a6afaa] no-underline m-0">
              Bangalore's most trusted luxury van rental. Force Urbania & Tempo
              Traveller for every occasion.
            </p>
          </div>
          <div className="flex flex-col gap-[9px]">
            <b className="font-['Playfair_Display',serif] font-medium text-[17px] text-[#e4e7df] mb-[7px]">
              Quick Links
            </b>
            <Link
              className="text-[11px] leading-[1.6] text-[#a6afaa] no-underline"
              to="/"
            >
              Home
            </Link>
            <Link
              className="text-[11px] leading-[1.6] text-[#a6afaa] no-underline"
              to="/fleet"
            >
              Fleet
            </Link>
            <Link
              className="text-[11px] leading-[1.6] text-[#a6afaa] no-underline"
              to="/places"
            >
              Places
            </Link>
            <Link
              className="text-[11px] leading-[1.6] text-[#a6afaa] no-underline"
              to="/book"
            >
              Fare Estimator
            </Link>
            <Link
              className="text-[11px] leading-[1.6] text-[#a6afaa] no-underline"
              to="/services"
            >
              Services
            </Link>
            <Link
              className="text-[11px] leading-[1.6] text-[#a6afaa] no-underline"
              to="/contact"
            >
              Contact
            </Link>
          </div>
          <div className="flex flex-col gap-[9px]">
            <b className="font-['Playfair_Display',serif] font-medium text-[17px] text-[#e4e7df] mb-[7px]">
              Services
            </b>
            <span className="text-[11px] leading-[1.6] text-[#a6afaa] no-underline">
              Airport Transfers
            </span>
            <span className="text-[11px] leading-[1.6] text-[#a6afaa] no-underline">
              Corporate Travel
            </span>
            <span className="text-[11px] leading-[1.6] text-[#a6afaa] no-underline">
              Wedding Transport
            </span>
            <span className="text-[11px] leading-[1.6] text-[#a6afaa] no-underline">
              Outstation Tours
            </span>
          </div>
          <div className="flex flex-col gap-[9px]">
            <b className="font-['Playfair_Display',serif] font-medium text-[17px] text-[#e4e7df] mb-[7px]">
              Contact Us
            </b>
            <a
              className="text-[11px] leading-[1.6] text-[#a6afaa] no-underline"
              href="tel:+919740371016"
            >
              {phoneNumber}
            </a>
            <a
              className="text-[11px] leading-[1.6] text-[#a6afaa] no-underline"
              href="mailto:info@savariurbania.com"
            >
              info@urbaniabangalore.com
            </a>
            <span className="text-[11px] leading-[1.6] text-[#a6afaa] no-underline">
              Bangalore, Karnataka, India
            </span>
          </div>
        </div>
        <div className="w-[min(1180px,calc(100%-48px))] mx-auto flex flex-wrap gap-x-[30px] gap-y-[10px] text-[#9fa8a4] text-[11px] pt-[20px] pb-[20px] max-md:pb-[120px] border-t border-[#ffffff1f]">
          © 2026 Urbania Bangalore. All rights reserved.
          <span>Luxury · Comfort · Every Journey</span>
          {/* quiet staff entry: the admin signs in here instead of typing /admin */}
          <Link to={isAdmin ? "/admin" : "/login"} className="ml-auto max-md:ml-0 max-md:basis-full text-[#c9a469] md:text-[#9fa8a4] max-md:text-[13px] max-md:font-semibold max-md:underline no-underline hover:text-[#c9a469]">
            {isAdmin ? "Admin panel" : "Staff login"}
          </Link>
        </div>
      </footer>
      <div className="fixed right-[22px] bottom-[22px] z-30 grid gap-[9px]">
        <a
          className="w-[43px] h-[43px] rounded-full bg-[#209e5e] text-white grid place-items-center no-underline text-[19px] shadow-[0_6px_16px_#0003]"
          href={
            "https://wa.me/+91" +
            phoneNumber.slice(3) +
            "?text=Hi%2C%20I%E2%80%99m%20interested%20in%20booking%20a%20vehicle.%20Please%20share%20the%20available%20options%20and%20quotation%2C%20including%20the%20rental%2Fbooking%20charges%20and%20details.%20Thank%20you!"
          }
          aria-label="WhatsApp"
        >
          <img
            width="25"
            height="25"
            src="https://img.icons8.com/color/48/whatsapp--v1.png"
            alt="whatsapp--v1"
          />
        </a>
        <a
          className="w-[43px] h-[43px] rounded-full bg-[#173c33] text-white grid place-items-center no-underline text-[19px] shadow-[0_6px_16px_#0003]"
          href={"tel:+" + phoneNumber.slice(3)}
          aria-label="Call"
        >
          <PhoneCall size={15} />
        </a>
      </div>
    </>
  );
}

