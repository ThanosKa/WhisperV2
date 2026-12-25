#!/usr/bin/env python3
"""Merge a verification fragment (id, verdict, evidence, decision) into decisions.tsv by first id token."""
import sys, pathlib
master = pathlib.Path(__file__).with_name("decisions.tsv")
frag = pathlib.Path(sys.argv[1])
rows = [l.split("\t") for l in master.read_text().splitlines()]
head, body = rows[0], rows[1:]
index = {r[0].split()[0]: r for r in body}
added = updated = 0
for line in frag.read_text().splitlines()[1:]:
    if not line.strip():
        continue
    c = line.split("\t")
    c += [""] * (4 - len(c))
    key = c[0].split()[0]
    if key in index:
        r = index[key]
        r += [""] * (6 - len(r))
        r[1], r[2], r[3] = c[1], c[2], c[3]
        if r[5] in ("", "pending", "pending-verify"):
            r[5] = "verified"
        updated += 1
    else:
        body.append([c[0], c[1], c[2], c[3], "-", "verified"])
        added += 1
master.write_text("\n".join("\t".join(r) for r in [head] + body) + "\n")
print(f"updated {updated}, added {added}")
