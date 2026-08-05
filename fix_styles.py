import os
import re

files_to_patch = [
    'src/components/Finance.tsx',
    'src/components/FinanceDashboard.tsx',
    'src/components/ReportsCenter.tsx',
    'src/components/DailyRatesSection.tsx',
    'src/components/QuickInvoiceScanner.tsx'
]

replacements = [
    (r'(?<!dark:)bg-black/20', r'bg-gray-100 dark:bg-black/20'),
    (r'(?<!dark:)bg-black/30', r'bg-gray-100 dark:bg-black/30'),
    (r'(?<!dark:)bg-black/40', r'bg-gray-50 dark:bg-black/40'),
    (r'(?<!dark:)bg-black/50', r'bg-gray-100 dark:bg-black/50'),
    (r'(?<!dark:)bg-black/60', r'bg-gray-50 dark:bg-black/60'),
    (r'(?<!dark:)text-white/40', r'text-gray-400 dark:text-white/40'),
    (r'(?<!dark:)text-white/50', r'text-gray-500 dark:text-white/50'),
    (r'(?<!dark:)text-white/60', r'text-gray-500 dark:text-white/60'),
    (r'(?<!dark:)text-white/70', r'text-gray-600 dark:text-white/70'),
    (r'(?<!dark:)text-white/80', r'text-gray-700 dark:text-white/80'),
    (r'(?<!dark:)text-white/90', r'text-gray-800 dark:text-white/90'),
    (r'(?<!dark:)text-white', r'text-gray-800 dark:text-white'),
    (r'(?<!dark:)border-white/5', r'border-gray-200 dark:border-white/5'),
    (r'(?<!dark:)border-white/10', r'border-gray-200 dark:border-white/10'),
    (r'(?<!dark:)border-white/15', r'border-gray-200 dark:border-white/15'),
    (r'(?<!dark:)border-white/20', r'border-gray-200 dark:border-white/20'),
    (r'(?<!dark:)border-white/30', r'border-gray-300 dark:border-white/30'),
    (r'(?<!dark:)bg-white/5', r'bg-gray-50 dark:bg-white/5'),
    (r'(?<!dark:)bg-white/10', r'bg-gray-100 dark:bg-white/10'),
    # Fix gradients that use black
    (r'(?<!dark:)via-black/50', r'via-gray-100 dark:via-black/50'),
]

for filepath in files_to_patch:
    if not os.path.exists(filepath):
        continue
    with open(filepath, 'r') as f:
        content = f.read()
    
    for old, new in replacements:
        content = re.sub(old, new, content)
        
    with open(filepath, 'w') as f:
        f.write(content)
        
print("Done")
