import sys

file_path = 'src/components/Layout.jsx'
with open(file_path, 'r', encoding='utf-8') as f:
    text = f.read()

# Add imports
text = text.replace('import { useUser } from "../context/UserContext";', 'import { useUser } from "../context/UserContext";\nimport { useSiteData } from "../context/SiteDataContext";\nimport { ChevronDown } from "lucide-react";')

if 'const { vehicles, places, services } = useSiteData();' not in text:
    text = text.replace('const { user, isAdmin, logout } = useUser();', 'const { user, isAdmin, logout } = useUser();\n  const { vehicles, places, services } = useSiteData();')

def replacement(label, path, map_var, map_path, map_label, item_id):
    return '''<div className="relative group/navitem flex items-center h-full">
              <NavLink
                to="''' + path + '''"
                className={({ isActive }) =>
                  `flex items-center gap-1 no-underline text-[12px] ${
                    isActive ? "text-[#c9a469]" : "text-white hover:text-[#c9a469]"
                  }`
                }
              >
                ''' + label + ''' <ChevronDown className="w-3.5 h-3.5 opacity-70" />
              </NavLink>
              <div className="absolute top-[calc(100%-10px)] left-0 pt-4 opacity-0 translate-y-2 pointer-events-none group-hover/navitem:opacity-100 group-hover/navitem:translate-y-0 group-hover/navitem:pointer-events-auto transition-all duration-300 z-50">
                <div className="bg-[#11231ef2] backdrop-blur-xl border border-[#c9a469]/20 p-2 shadow-xl min-w-[200px] flex flex-col gap-0.5 rounded-sm">
                  {''' + map_var + '''?.filter(item => item.status !== 'INACTIVE').map((item) => (
                    <a key={item.''' + item_id + ''' || item.id || item.name} href={`''' + map_path + '''#${(item.id || item.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}`} className="px-3 py-2.5 text-[12px] text-white/70 hover:text-[#c9a469] hover:bg-[#c9a469]/5 transition-colors whitespace-nowrap no-underline">
                      {item.''' + map_label + '''}
                    </a>
                  ))}
                </div>
              </div>
            </div>'''

fleet_orig = '''<NavLink
              to="/fleet"
              className={({ isActive }) =>
                isActive
                  ? "text-[#c9a469] no-underline text-[12px]"
                  : "text-white no-underline text-[12px]"
              }
            >
              Fleet
            </NavLink>'''

places_orig = '''<NavLink
              to="/places"
              className={({ isActive }) =>
                isActive
                  ? "text-[#c9a469] no-underline text-[12px]"
                  : "text-white no-underline text-[12px]"
              }
            >
              Places
            </NavLink>'''

services_orig = '''<NavLink
              to="/services"
              className={({ isActive }) =>
                isActive
                  ? "text-[#c9a469] no-underline text-[12px]"
                  : "text-white no-underline text-[12px]"
              }
            >
              Services
            </NavLink>'''

text = text.replace(fleet_orig, replacement('Fleet', '/fleet', 'vehicles', '/fleet', 'name', 'id'))
text = text.replace(places_orig, replacement('Places', '/places', 'places', '/places', 'name', 'id'))
text = text.replace(services_orig, replacement('Services', '/services', 'services', '/services', 'title', 'id'))

with open(file_path, 'w', encoding='utf-8') as f:
    f.write(text)

print("Fixed Layout.jsx!")
