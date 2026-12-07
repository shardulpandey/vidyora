"""Bundle Vidyora into one self-contained HTML file (dist/Vidyora.html).
Inlines css/app.css and every <script src> in index.html that exists. Run: python _dev/bundle.py
"""
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
html = (ROOT / 'index.html').read_text(encoding='utf-8')

def inline_css(m):
    href = m.group(1)
    css = (ROOT / href).read_text(encoding='utf-8')
    return f'<style>\n{css}\n</style>'

html = re.sub(r'<link rel="stylesheet" href="(css/[^"]+)">', inline_css, html)

missing = []
def inline_js(m):
    src = m.group(1)
    p = ROOT / src
    if not p.exists():
        missing.append(src)
        return ''
    js = p.read_text(encoding='utf-8').replace('</script', '<\\/script')
    return f'<script>/* {src} */\n{js}\n</script>'

html = re.sub(r'<script src="([^"]+)"></script>', inline_js, html)
out = ROOT / 'dist' / 'Vidyora.html'
out.parent.mkdir(exist_ok=True)
out.write_text(html, encoding='utf-8')
print(f'wrote {out} ({out.stat().st_size / 1024:.0f} KB)')
if missing:
    print('skipped (not found):', ', '.join(missing))
