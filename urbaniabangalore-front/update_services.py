import re

file_path = 'src/pages/Services.jsx'
with open(file_path, 'r', encoding='utf-8') as f:
    text = f.read()

pattern = r'<article\s+key=\{service\.id\}\s+className="p-\[27px\] bg-\[#f4f1ea\] min-h-\[225px\] flex flex-col"\s*>'
replacement = '<article\n                key={service.id}\n                id={service.id}\n                className="p-[27px] bg-[#f4f1ea] min-h-[225px] flex flex-col"\n              >'

text = re.sub(pattern, replacement, text)

with open(file_path, 'w', encoding='utf-8') as f:
    f.write(text)

print("Services updated!")
