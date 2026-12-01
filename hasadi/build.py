#!/usr/bin/env python3
"""Builds www/ for the Hasadi APK from src/index.html: offline font, version stamp."""
import os, re, shutil
H = os.path.dirname(os.path.abspath(__file__))
ver = open(os.path.join(H, 'VERSION')).read().strip()
s = open(os.path.join(H, 'src', 'index.html'), encoding='utf-8').read()
# drop Google Fonts (the app must work with no internet) and use the bundled Cairo files
s, n = re.subn(r'<link[^>]+fonts\.(googleapis|gstatic)\.com[^>]*>\s*', '', s)
assert n >= 3, n  # 3 in <head> (+ the web-only link inside the print report)
faces = ''.join(
    f"@font-face{{font-family:Cairo;font-style:normal;font-weight:{w};font-display:block;src:url(fonts/cairo-{sub}-{w}-normal.woff2) format('woff2');unicode-range:{rng}}}\n"
    for w in (600, 700, 800, 900)
    for sub, rng in (('arabic', 'U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0897-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC'),
                     ('latin', 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD')))
assert s.count('<style>') >= 1
s = s.replace('<style>', '<style>\n' + faces, 1)
assert '__VER__' in s
s = s.replace('__VER__', ver)
s = s.replace('<meta name="viewport" content="width=device-width,initial-scale=1">',
              '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">')
out = os.path.join(H, 'www')
if os.path.isdir(out): shutil.rmtree(out)
os.makedirs(os.path.join(out, 'fonts'))
open(os.path.join(out, 'index.html'), 'w', encoding='utf-8').write(s)
for f in os.listdir(os.path.join(H, 'src', 'fonts')):
    shutil.copy(os.path.join(H, 'src', 'fonts', f), os.path.join(out, 'fonts', f))
print('built www, version', ver)
