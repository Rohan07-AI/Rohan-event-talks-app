import os
import shutil

# Target directories
IMAGES_DIR = 'Images'
DOCUMENTS_DIR = 'Documents'
VIDEOS_DIR = 'Videos'

# Ensure directories exist
for d in [IMAGES_DIR, DOCUMENTS_DIR, VIDEOS_DIR]:
    if not os.path.exists(d):
        os.makedirs(d)

# Extensions mapping
extensions_map = {
    ('.jpg', '.jpeg', '.gif'): IMAGES_DIR,
    ('.txt',): DOCUMENTS_DIR,
    ('.mp4',): VIDEOS_DIR
}

# List all files at the root level of the project
try:
    files = [f for f in os.listdir('.') if os.path.isfile(f)]
except Exception as e:
    print(f"Error reading directory: {e}")
    files = []

moved_count = 0

for file in files:
    # Skip python scripts, gitignore, and project-critical requirements.txt
    if file.endswith('.py') or file == '.gitignore' or file == 'requirements.txt':
        continue
        
    lower_file = file.lower()
    for exts, dest in extensions_map.items():
        if any(lower_file.endswith(ext) for ext in exts):
            try:
                src_path = file
                dest_path = os.path.join(dest, file)
                print(f"Moving: {src_path} -> {dest_path}")
                shutil.move(src_path, dest_path)
                moved_count += 1
                break
            except Exception as ex:
                print(f"Failed to move {file}: {ex}")

print(f"Organization complete. Moved {moved_count} files.")
