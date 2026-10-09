"""Prints the M:name markers in a page, in the order they appear, one line."""
import re
import sys

html = open(sys.argv[1], encoding='utf-8', errors='replace').read()
# A JavaScript snippet served as a file shows up as its script tag.
found = re.findall(r'M:[a-z0-9-]+|uploads/scriptdock/[^"\']+\.js', html)
print(' '.join('M:file-js' if f.startswith('uploads/') else f for f in found))
