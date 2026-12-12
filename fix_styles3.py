import os
import re
import glob

def process_class_name(class_str):
    # Find if it has a hover:bg-white or hover:bg-gray
    if not re.search(r'hover:bg-(white|gray)', class_str) and not re.search(r'dark:hover:bg-white', class_str):
        return class_str
        
    # Determine the context color
    color = 'emerald'
    if 'text-red' in class_str or 'bg-red' in class_str:
        color = 'red'
    elif 'text-amber' in class_str or 'bg-amber' in class_str or 'text-orange' in class_str:
        color = 'amber'
    elif 'text-blue' in class_str or 'bg-blue' in class_str:
        color = 'blue'
    
    # Replace light mode hover:bg-gray-50/100/200 with light version of color
    # Wait, light mode hover for emerald could be hover:bg-emerald-50
    class_str = re.sub(r'hover:bg-gray-50\b', f'hover:bg-{color}-50', class_str)
    class_str = re.sub(r'hover:bg-gray-100\b', f'hover:bg-{color}-100', class_str)
    class_str = re.sub(r'hover:bg-gray-200\b', f'hover:bg-{color}-200', class_str)
    
    # Replace dark mode hover:bg-white/X with dark version of color
    class_str = re.sub(r'dark:hover:bg-white/5\b', f'dark:hover:bg-{color}-500/10', class_str)
    class_str = re.sub(r'dark:hover:bg-white/10\b', f'dark:hover:bg-{color}-500/20', class_str)
    class_str = re.sub(r'dark:hover:bg-white/15\b', f'dark:hover:bg-{color}-500/20', class_str)
    class_str = re.sub(r'dark:hover:bg-white/20\b', f'dark:hover:bg-{color}-500/30', class_str)
    
    # Also for hover:bg-white/X (without dark:)
    class_str = re.sub(r'(?<!dark:)hover:bg-white/10\b', f'hover:bg-{color}-500/20', class_str)
    class_str = re.sub(r'(?<!dark:)hover:bg-white/15\b', f'hover:bg-{color}-500/20', class_str)
    class_str = re.sub(r'(?<!dark:)hover:bg-white/20\b', f'hover:bg-{color}-500/30', class_str)
    
    return class_str

def replace_classes(match):
    prefix = match.group(1)
    class_str = match.group(2)
    suffix = match.group(3)
    new_class_str = process_class_name(class_str)
    return prefix + new_class_str + suffix

for filepath in glob.glob('src/**/*.tsx', recursive=True):
    with open(filepath, 'r') as f:
        content = f.read()
    
    # regex to find className="..." or className={`...`}
    # It might be complicated with template literals.
    # We can just run the replacements globally on the file content since these Tailwind classes are unique.
    
    def global_replace(content):
        # We can just iterate through words, but we need context of the line to find the color
        lines = content.split('\n')
        new_lines = []
        for line in lines:
            if 'hover:bg-gray' in line or 'hover:bg-white' in line:
                new_lines.append(process_class_name(line))
            else:
                new_lines.append(line)
        return '\n'.join(new_lines)
        
    new_content = global_replace(content)
    
    if new_content != content:
        with open(filepath, 'w') as f:
            f.write(new_content)
        print(f"Updated {filepath}")
