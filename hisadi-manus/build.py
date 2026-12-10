#!/usr/bin/env python3
"""Builds www/ for the 'دفتر حصادي' APK from the father's Manus page (src/index.html, kept as-is):
adds the phone bridge (shim.js) and the Excel library offline (no internet needed)."""
import os, shutil
H = os.path.dirname(os.path.abspath(__file__))
s = open(os.path.join(H, 'src', 'index.html'), encoding='utf-8').read()
CDN = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'
assert s.count(CDN) == 1
s = s.replace(CDN, 'xlsx.full.min.js')
shim = open(os.path.join(H, 'shim.js'), encoding='utf-8').read()
i = s.index('<script>')
s = s[:i] + '<script>\n' + shim + '\n</script>' + s[i:]
out = os.path.join(H, 'www')
if os.path.isdir(out): shutil.rmtree(out)
os.makedirs(out)
open(os.path.join(out, 'index.html'), 'w', encoding='utf-8').write(s)
x = os.path.join(H, 'node_modules', 'xlsx', 'dist', 'xlsx.full.min.js')
assert os.path.isfile(x), 'run npm install first'
shutil.copy(x, os.path.join(out, 'xlsx.full.min.js'))
print('built www', open(os.path.join(H, 'VERSION')).read().strip())
