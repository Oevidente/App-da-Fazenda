import os

filepath = 'src/components/Settings.tsx'
with open(filepath, 'r') as f:
    content = f.read()

# Remove from interface
content = content.replace("  theme: 'dark' | 'light';\n  setTheme: (theme: 'dark' | 'light') => void;\n", "")
content = content.replace("export default function Settings({ theme, setTheme, farmName, setFarmName }: SettingsProps) {", "export default function Settings({ farmName, setFarmName }: SettingsProps) {")

import re
# Remove theme block
# It starts at: {/* Theme select block */}
# Ends before: {/* Identity section */}
content = re.sub(r"\{\/\* Theme select block \*\/\}.*?\{\/\* Identity section \*\/\}", "{/* Identity section */}", content, flags=re.DOTALL)

with open(filepath, 'w') as f:
    f.write(content)
print("Settings fixed")
