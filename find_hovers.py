import re
import glob

for filepath in glob.glob('src/**/*.tsx', recursive=True):
    with open(filepath, 'r') as f:
        content = f.read()
    
    # find lines with hover:bg-gray or hover:bg-white
    lines = content.split('\n')
    for i, line in enumerate(lines):
        if re.search(r'hover:bg-(white|gray)', line):
            print(f"{filepath}:{i+1}: {line.strip()}")
