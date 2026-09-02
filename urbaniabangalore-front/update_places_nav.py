import re

# 1. Update Layout.jsx
file_path = 'src/components/Layout.jsx'
with open(file_path, 'r', encoding='utf-8') as f:
    layout = f.read()

places_nav_regex = r'\{places\s*\?\.\s*filter\(\(item\)\s*=>\s*item\.status\s*!==\s*"INACTIVE"\)\s*\.map\(\(item\)\s*=>\s*\([\s\S]*?</a>\s*\)\)}'
states_replacement = '''{["Karnataka", "Tamil Nadu", "Kerala", "Andhra Pradesh", "Goa"].map((stateName) => (
                      <a
                        key={stateName}
                        href={`/places#${String(stateName).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}`}
                        className="px-3 py-2.5 text-[12px] text-white/70 hover:text-[#c9a469] hover:bg-[#c9a469]/5 transition-colors whitespace-nowrap no-underline"
                      >
                        {stateName}
                      </a>
                    ))}'''

layout = re.sub(places_nav_regex, states_replacement, layout)

with open(file_path, 'w', encoding='utf-8') as f:
    f.write(layout)


# 2. Update Places.jsx
file_path = 'src/pages/Places.jsx'
with open(file_path, 'r', encoding='utf-8') as f:
    places = f.read()

places = places.replace('<div key={dest.state}>', '<div key={dest.state} id={String(dest.state).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}>')

with open(file_path, 'w', encoding='utf-8') as f:
    f.write(places)

print("Updated Places dropdown to states!")
