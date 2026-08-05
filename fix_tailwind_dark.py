import os

filepath = 'src/index.css'
with open(filepath, 'r') as f:
    content = f.read()

if '@custom-variant dark' not in content:
    content = content.replace('@import "tailwindcss";', '@import "tailwindcss";\n\n@custom-variant dark (&:where(.dark, .dark *));')
    with open(filepath, 'w') as f:
        f.write(content)
print("Done")
