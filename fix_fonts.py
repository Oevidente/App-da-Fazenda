import os
import re

def process_file(filepath):
    with open(filepath, 'r') as f:
        content = f.read()

    # replace font-bold -> font-semibold
    new_content = re.sub(r'\bfont-bold\b', 'font-semibold', content)
    
    # replace font-black -> font-bold
    new_content = re.sub(r'\bfont-black\b', 'font-bold', new_content)
    
    # replace font-extrabold -> font-bold
    new_content = re.sub(r'\bfont-extrabold\b', 'font-bold', new_content)

    if content != new_content:
        with open(filepath, 'w') as f:
            f.write(new_content)
        print(f"Updated {filepath}")

for root, _, files in os.walk('src'):
    for file in files:
        if file.endswith(('.tsx', '.ts', '.css', '.html', '.js', '.jsx')):
            process_file(os.path.join(root, file))

# Also process index.html just in case
if os.path.exists('index.html'):
    process_file('index.html')
