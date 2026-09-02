import re

def add_id(file_path, find_str, replace_str):
    with open(file_path, 'r', encoding='utf-8') as f:
        text = f.read()
    if replace_str not in text:
        text = text.replace(find_str, replace_str)
        with open(file_path, 'w', encoding='utf-8') as f:
            f.write(text)

# FleetCards.jsx
fleet_file = 'src/components/ui/FleetCards.jsx'
add_id(fleet_file, '<article className="bg-[#f8f7f3] group" key={v.id}>', '<article className="bg-[#f8f7f3] group" key={v.id} id={v.id}>')

# Places.jsx
places_file = 'src/pages/Places.jsx'
add_id(places_file, '<article\n                      className="bg-white border rounded border-[#d8d5cc] overflow-hidden flex flex-col transition-all duration-300 hover:-translate-y-[4px] hover:shadow-[0_12px_40px_rgba(16,35,30,0.10)] group"\n                      key={place.id || place.name}\n                    >', '<article\n                      className="bg-white border rounded border-[#d8d5cc] overflow-hidden flex flex-col transition-all duration-300 hover:-translate-y-[4px] hover:shadow-[0_12px_40px_rgba(16,35,30,0.10)] group"\n                      key={place.id || place.name}\n                      id={place.id || place.name.toLowerCase().replace(/[^a-z0-9]+/g, \\'-\\').replace(/(^-|-$)/g, \\'\\')}\n                    >')

# Services.jsx
services_file = 'src/pages/Services.jsx'
add_id(services_file, '<article\n                key={service.id}\n                className="p-[27px] bg-[#f4f1ea] min-h-[225px] flex flex-col"\n              >', '<article\n                key={service.id}\n                id={service.id}\n                className="p-[27px] bg-[#f4f1ea] min-h-[225px] flex flex-col"\n              >')

print("IDs added successfully!")
