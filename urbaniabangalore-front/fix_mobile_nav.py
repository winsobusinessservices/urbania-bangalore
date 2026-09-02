import re

file_path = 'src/components/Layout.jsx'
with open(file_path, 'r', encoding='utf-8') as f:
    layout = f.read()

# Replace parent container
layout = layout.replace(
    'className="relative group/navitem flex items-center h-full"',
    'className="relative group/navitem flex flex-col md:flex-row md:items-center h-full items-start w-full md:w-auto"'
)

# Replace dropdown container
layout = layout.replace(
    'className="absolute top-[calc(100%-10px)] left-0 pt-4 opacity-0 translate-y-2 pointer-events-none group-hover/navitem:opacity-100 group-hover/navitem:translate-y-0 group-hover/navitem:pointer-events-auto transition-all duration-300 z-50"',
    'className="md:absolute static md:top-[calc(100%-10px)] left-0 md:pt-4 pt-2 md:opacity-0 opacity-100 md:translate-y-2 translate-y-0 md:pointer-events-none pointer-events-auto group-hover/navitem:opacity-100 group-hover/navitem:translate-y-0 group-hover/navitem:pointer-events-auto transition-all duration-300 z-50 md:pl-0 pl-4 w-full md:w-auto"'
)

with open(file_path, 'w', encoding='utf-8') as f:
    f.write(layout)

print("Updated mobile dropdown classes!")
