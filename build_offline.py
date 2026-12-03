"""Build a portable single HTML file from the exact Python config and UI."""
import json
from pathlib import Path
import runpy

root = Path(__file__).resolve().parent
config = runpy.run_path(str(root / 'game_designer_config.py'))
criteria = [item for section in config['SECTIONS'] for group in section['groups'] for item in group['items']]
assert len({item['id'] for item in criteria}) == len(criteria), 'Criterion IDs must be unique'
data = json.dumps(config['PUBLIC_CONFIG'], ensure_ascii=False).replace('<', '\\u003c')
(root / 'config.json').write_text(data, encoding='utf-8')
html = (root / 'index.html').read_text(encoding='utf-8')
html = html.replace('<link rel="stylesheet" href="styles.css">', '<style>\n' + (root / 'styles.css').read_text(encoding='utf-8') + '\n</style>')
scripts = ['vendor/docx.js','export-fonts.js','materials.js','portrait-export.js','app.js']
for name in scripts:
    html = html.replace(f'<script src="{name}" defer></script>', '')
script = ('\n'.join((root / name).read_text(encoding='utf-8') for name in scripts)).replace('</script', '<\\/script')
html = html.replace('</body>', '<script type="application/json" id="embedded-config">' + data + '</script>\n<script>\n' + script + '\n</script>\n</body>')
(root / 'OPEN.html').write_text(html, encoding='utf-8')
print(f"OPEN.html ready: {len(config['SECTIONS'])} sections, {len(criteria)} criteria, no network dependencies")
