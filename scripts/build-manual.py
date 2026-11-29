"""Build the double-clickable offline HTML manual from docs/MANUAL.md."""
from html import escape
from pathlib import Path
import re

root = Path(__file__).resolve().parent.parent
def inline(text):
    text = escape(text)
    def link(match):
        target = match.group(2)
        if target.endswith('.md'):
            target = target[:-3] + '.html'
        return f'<a href="{target}">{match.group(1)}</a>'
    text = re.sub(r'\[([^\]]+)\]\((https?://[^)]+|[A-Za-z0-9_-]+\.(?:md|html))\)', link, text)
    text = re.sub(r'`([^`]+)`', r'<code>\1</code>', text)
    return re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', text)


def render(source):
  blocks = []
  list_type = None
  for line in source.splitlines():
      heading = re.match(r'^(#{1,3})\s+(.+)$', line)
      ordered = re.match(r'^\d+\.\s+(.+)$', line)
      unordered = re.match(r'^-\s+(.+)$', line)
      desired_list = 'ol' if ordered else 'ul' if unordered else None
      if list_type and list_type != desired_list:
          blocks.append(f'</{list_type}>')
          list_type = None
      if heading:
          level = len(heading.group(1))
          blocks.append(f'<h{level}>{inline(heading.group(2))}</h{level}>')
      elif desired_list:
          if not list_type:
              blocks.append(f'<{desired_list}>')
              list_type = desired_list
          blocks.append(f'<li>{inline((ordered or unordered).group(1))}</li>')
      elif line.strip():
          blocks.append(f'<p>{inline(line)}</p>')
  if list_type:
      blocks.append(f'</{list_type}>')
  return '\n'.join(blocks)

html = '''<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>TutorMath — инструкция по запуску и защите</title>
<style>
body{font:17px/1.65 system-ui,-apple-system,"Segoe UI",sans-serif;color:#1a1917;background:#fbf9f5;margin:0}
main{max-width:880px;margin:40px auto;padding:48px;background:#fff;border:1px solid #e4dfd4;border-radius:20px}
h1,h2,h3{line-height:1.25}h1{font-size:2.1rem}h2{border-top:1px solid #e4dfd4;padding-top:28px;margin-top:42px}h3{margin-top:28px}
li{margin:9px 0}a{color:#2554e8}code{background:#f2f0eb;padding:2px 5px;border-radius:4px;overflow-wrap:anywhere}
@media(max-width:600px){main{margin:0;padding:24px;border:0;border-radius:0}body{font-size:16px}}
@media print{body{background:#fff;font-size:11pt}main{border:0;margin:0;padding:0;max-width:none}h2,h3{break-after:avoid}li{break-inside:avoid}}
</style></head><body><main>
'''
for name in ('MANUAL', 'LOCAL'):
    source = (root / 'docs' / f'{name}.md').read_text(encoding='utf-8')
    (root / 'docs' / f'{name}.html').write_text(html + render(source) + '\n</main></body></html>\n', encoding='utf-8')
