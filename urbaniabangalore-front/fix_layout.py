file_path = 'src/pages/VehicleDetail.jsx'
with open(file_path, 'r', encoding='utf-8') as f:
    content = f.read()

old_str = 'className="grid gap-[65px] items-center max-md:grid-cols-1 max-md:gap-[30px]"'
new_str = 'className="grid gap-[65px] items-center max-md:gap-[15px]"'
content = content.replace(old_str, new_str)

with open(file_path, 'w', encoding='utf-8') as f:
    f.write(content)

print("Updated grid layout")
