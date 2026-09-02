import sys

file_path = 'src/components/Layout.jsx'
with open(file_path, 'r', encoding='utf-8') as f:
    layout = f.read()

# 1. Add state variable
layout = layout.replace(
    'const [open, setOpen] = useState(false);',
    'const [open, setOpen] = useState(false);\n  const [activeDropdown, setActiveDropdown] = useState(null);'
)

# 2. Add effect to clear activeDropdown when menu closes
layout = layout.replace(
    'onClick={() => setOpen(!open)}',
    'onClick={() => { setOpen(!open); setActiveDropdown(null); }}'
)

# 3. Fleet NavLink
fleet_old = '''<div className="relative group/navitem flex flex-col md:flex-row md:items-center h-full items-start w-full md:w-auto">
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
                Fleet <ChevronDown className="w-3.5 h-3.5 opacity-70" />
              </NavLink>'''
fleet_new = '''<div className="relative group/navitem flex flex-col md:flex-row md:items-center h-full items-start w-full md:w-auto">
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
              </div>'''
layout = layout.replace(fleet_old, fleet_new)

# 4. Places NavLink
places_old = '''<div className="relative group/navitem flex flex-col md:flex-row md:items-center h-full items-start w-full md:w-auto">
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
                Places <ChevronDown className="w-3.5 h-3.5 opacity-70" />
              </NavLink>'''
places_new = '''<div className="relative group/navitem flex flex-col md:flex-row md:items-center h-full items-start w-full md:w-auto">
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
              </div>'''
layout = layout.replace(places_old, places_new)

# 5. Services NavLink
services_old = '''<div className="relative group/navitem flex flex-col md:flex-row md:items-center h-full items-start w-full md:w-auto">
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
                Services <ChevronDown className="w-3.5 h-3.5 opacity-70" />
              </NavLink>'''
services_new = '''<div className="relative group/navitem flex flex-col md:flex-row md:items-center h-full items-start w-full md:w-auto">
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
              </div>'''
layout = layout.replace(services_old, services_new)

# 6. Dropdown classes
dropdown_old = 'className="md:absolute static md:top-[calc(100%-10px)] left-0 md:pt-4 pt-2 md:opacity-0 opacity-100 md:translate-y-2 translate-y-0 md:pointer-events-none pointer-events-auto group-hover/navitem:opacity-100 group-hover/navitem:translate-y-0 group-hover/navitem:pointer-events-auto transition-all duration-300 z-50 md:pl-0 pl-4 w-full md:w-auto"'
parts = layout.split(dropdown_old)
if len(parts) == 4:
    class1 = 'className={`md:absolute static md:top-[calc(100%-10px)] left-0 md:pt-4 pt-2 md:opacity-0 opacity-100 md:translate-y-2 translate-y-0 md:pointer-events-none pointer-events-auto group-hover/navitem:opacity-100 group-hover/navitem:translate-y-0 group-hover/navitem:pointer-events-auto transition-all duration-300 z-50 md:pl-0 pl-4 w-full md:w-auto ${activeDropdown === \'fleet\' ? \'block\' : \'hidden md:block\'}`}'
    class2 = 'className={`md:absolute static md:top-[calc(100%-10px)] left-0 md:pt-4 pt-2 md:opacity-0 opacity-100 md:translate-y-2 translate-y-0 md:pointer-events-none pointer-events-auto group-hover/navitem:opacity-100 group-hover/navitem:translate-y-0 group-hover/navitem:pointer-events-auto transition-all duration-300 z-50 md:pl-0 pl-4 w-full md:w-auto ${activeDropdown === \'places\' ? \'block\' : \'hidden md:block\'}`}'
    class3 = 'className={`md:absolute static md:top-[calc(100%-10px)] left-0 md:pt-4 pt-2 md:opacity-0 opacity-100 md:translate-y-2 translate-y-0 md:pointer-events-none pointer-events-auto group-hover/navitem:opacity-100 group-hover/navitem:translate-y-0 group-hover/navitem:pointer-events-auto transition-all duration-300 z-50 md:pl-0 pl-4 w-full md:w-auto ${activeDropdown === \'services\' ? \'block\' : \'hidden md:block\'}`}'
    layout = parts[0] + class1 + parts[1] + class2 + parts[2] + class3 + parts[3]
else:
    print(f"Error: expected 4 parts, got {len(parts)}")
    sys.exit(1)

with open(file_path, 'w', encoding='utf-8') as f:
    f.write(layout)

print("Updated Layout.jsx with mobile toggles!")
