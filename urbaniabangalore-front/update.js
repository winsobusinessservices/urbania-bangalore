const fs = require('fs');

const appFile = 'src/App.jsx';
let appContent = fs.readFileSync(appFile, 'utf8');

appContent = appContent.replace('import { lazy, Suspense } from "react";', 'import { lazy, Suspense, useEffect } from "react";');
appContent = appContent.replace('import { BrowserRouter, Routes, Route } from "react-router-dom";', 'import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";');

const scrollComponent = 
function ScrollToHash() {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) {
      setTimeout(() => {
        const element = document.querySelector(hash);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth' });
        }
      }, 100);
    } else {
      window.scrollTo(0, 0);
    }
  }, [hash]);
  return null;
}
;

if (!appContent.includes('ScrollToHash')) {
    appContent = appContent.replace('export default function App() {', scrollComponent + '\nexport default function App() {');
    appContent = appContent.replace('<BrowserRouter>', '<BrowserRouter>\n                  <ScrollToHash />');
    fs.writeFileSync(appFile, appContent);
}

const layoutFile = 'src/components/Layout.jsx';
let layoutContent = fs.readFileSync(layoutFile, 'utf8');

layoutContent = layoutContent.replace('import { useUser } from "../context/UserContext";', 'import { useUser } from "../context/UserContext";\nimport { useSiteData } from "../context/SiteDataContext";\nimport { ChevronDown } from "lucide-react";');

if (!layoutContent.includes('const { vehicles, places, services } = useSiteData();')) {
    layoutContent = layoutContent.replace('const { user, isAdmin, logout } = useUser();', 'const { user, isAdmin, logout } = useUser();\n  const { vehicles, places, services } = useSiteData();');
}

function replaceNavLink(label, toPath, dropdownVar, mapPath, mapLabel, itemId) {
    const pattern = new RegExp(<NavLink\\s+to=" + toPath + "[\\s\\S]*?>\\s* + label + \\s*</NavLink>);
    const replacement = <div className="relative group/navitem flex items-center h-full">
              <NavLink
                to=" + toPath + "
                className={({ isActive }) =>
                  \lex items-center gap-1 no-underline text-[12px] \ + (isActive ? "text-[#c9a469]" : "text-white hover:text-[#c9a469]")
                }
              >
                 + label +  <ChevronDown className="w-3.5 h-3.5 opacity-70" />
              </NavLink>
              <div className="absolute top-[calc(100%-10px)] left-0 pt-4 opacity-0 translate-y-2 pointer-events-none group-hover/navitem:opacity-100 group-hover/navitem:translate-y-0 group-hover/navitem:pointer-events-auto transition-all duration-300 z-50">
                <div className="bg-[#11231ef2] backdrop-blur-xl border border-[#c9a469]/20 p-2 shadow-xl min-w-[200px] flex flex-col gap-0.5 rounded-sm">
                  { + dropdownVar + ?.filter(item => item.status !== 'INACTIVE').map((item) => (
                    <a key={item. + itemId +  || item.id || item.name} href={\` + mapPath + #\\} className="px-3 py-2.5 text-[12px] text-white/70 hover:text-[#c9a469] hover:bg-white/5 transition-colors whitespace-nowrap no-underline">
                      {item. + mapLabel + }
                    </a>
                  ))}
                </div>
              </div>
            </div>;
    layoutContent = layoutContent.replace(pattern, replacement);
}

replaceNavLink('Fleet', '/fleet', 'vehicles', '/fleet', 'name', 'id');
replaceNavLink('Places', '/places', 'places', '/places', 'name', 'id');
replaceNavLink('Services', '/services', 'services', '/services', 'title', 'id');

fs.writeFileSync(layoutFile, layoutContent);

console.log("Files updated successfully!");
