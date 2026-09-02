import re

# 1. Update Layout.jsx
file_path = 'src/components/Layout.jsx'
with open(file_path, 'r', encoding='utf-8') as f:
    layout_text = f.read()

# Replace the broken href with string-safe title/name
layout_text = re.sub(
    r'href=\{`(/fleet|/places|/services)#\$\{\(item\.id \|\| item\.name\)\s*\.toLowerCase\(\)\s*\.replace\(/\[\^a-z0-9\]\+/g, \"-\"\)\s*\.replace\(\/\(\^-|-\$\)\/g, \"\"\)\}`\}',
    r'href={`\1#${String(item.name || item.title).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}`}',
    layout_text,
    flags=re.MULTILINE
)

with open(file_path, 'w', encoding='utf-8') as f:
    f.write(layout_text)


# 2. Update FleetCards.jsx
file_path = 'src/components/ui/FleetCards.jsx'
with open(file_path, 'r', encoding='utf-8') as f:
    fleet_text = f.read()

fleet_text = re.sub(
    r'<article className="bg-\[#f8f7f3\] group" key=\{v\.id\} id=\{v\.id\}>',
    r'<article className="bg-[#f8f7f3] group" key={v.id} id={String(v.name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}>',
    fleet_text
)

with open(file_path, 'w', encoding='utf-8') as f:
    f.write(fleet_text)


# 3. Update Places.jsx
file_path = 'src/pages/Places.jsx'
with open(file_path, 'r', encoding='utf-8') as f:
    places_text = f.read()

places_text = re.sub(
    r'id=\{place\.id \|\| place\.name\.toLowerCase\(\)\.replace\(/\[\^a-z0-9\]\+/g, "-"\)\.replace\(\/\(\^-|-\$\)\/g, ""\)\}',
    r'id={String(place.name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}',
    places_text
)

with open(file_path, 'w', encoding='utf-8') as f:
    f.write(places_text)


# 4. Update Services.jsx
file_path = 'src/pages/Services.jsx'
with open(file_path, 'r', encoding='utf-8') as f:
    services_text = f.read()

services_text = re.sub(
    r'key=\{service\.id\}\s+id=\{service\.id\}',
    r'key={service.id}\n                id={String(service.title).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}',
    services_text
)

with open(file_path, 'w', encoding='utf-8') as f:
    f.write(services_text)

print("All IDs fixed!")
