#!/usr/bin/env python3
"""tsv-set.py ID COLUMN VALUE [--append]: set (or append to) one cell of decisions.tsv, matching the row by its first id token."""
import sys, pathlib
master = pathlib.Path(__file__).with_name("decisions.tsv")
key, col, val = sys.argv[1], sys.argv[2], sys.argv[3]
append = "--append" in sys.argv
rows = [l.split("\t") for l in master.read_text().splitlines()]
ci = rows[0].index(col)
hit = 0
for r in rows[1:]:
    if r[0].split()[0] == key:
        r += [""] * (len(rows[0]) - len(r))
        r[ci] = (r[ci] + " " + val).strip() if append else val
        hit += 1
if hit != 1:
    sys.exit(f"{key}: matched {hit} rows")
master.write_text("\n".join("\t".join(r) for r in rows) + "\n")
