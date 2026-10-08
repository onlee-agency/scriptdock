"""Prints the M:name markers in a page, in the order they appear, one line."""
import re
import sys

html = open(sys.argv[1], encoding='utf-8', errors='replace').read()
print(' '.join(re.findall(r'M:[a-z0-9-]+', html)))
