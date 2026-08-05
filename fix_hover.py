import os
import re
import glob

for filepath in glob.glob('src/components/*.tsx'):
    with open(filepath, 'r') as f:
        content = f.read()
    
    # Fix hover bugs
    content = re.sub(r'hover:bg-gray-50 dark:bg-white/5', r'hover:bg-gray-50 dark:hover:bg-white/5', content)
    content = re.sub(r'hover:bg-gray-100 dark:bg-white/10', r'hover:bg-gray-100 dark:hover:bg-white/10', content)
    # also check group-hover
    content = re.sub(r'group-hover:bg-gray-50 dark:bg-white/5', r'group-hover:bg-gray-50 dark:group-hover:bg-white/5', content)
    
    with open(filepath, 'w') as f:
        f.write(content)
        
print("Done")
