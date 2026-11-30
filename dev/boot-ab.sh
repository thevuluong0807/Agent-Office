#!/bin/sh
# A/B khởi động lạnh, chạy xen kẽ để nhiễu máy chia đều: sh dev/boot-ab.sh <a.html> <b.html> [vòng=4]; GPU=1 = GPU thật
for i in $(seq ${3:-4}); do for f in "$1" "$2"; do echo "$(basename "$f") $(sh "$(dirname "$0")/boot-measure.sh" "$f" 9472 ${WAIT:-20000})"; done; done | node -e '
const rows = require("fs").readFileSync(0, "utf8").trim().split("\n").map((l) => { const i = l.indexOf(" "); return [l.slice(0, i), JSON.parse(l.slice(i + 1))] })
const med = (a) => { a = a.filter((x) => x != null).sort((x, y) => x - y); return a.length ? Math.round(a[a.length >> 1]) : null }
for (const name of [...new Set(rows.map((r) => r[0]))]) {
  const R = rows.filter((r) => r[0] === name).map((r) => r[1])
  const after = (r) => r.lt.filter(([s]) => s >= (r.b.first ?? 1e9)), before = (r) => r.lt.filter(([s]) => s < (r.b.first ?? 0))
  console.log(name, "first", med(R.map((r) => r.b.first)), "full", med(R.map((r) => r.b.full)), "init", med(R.map((r) => r.b.init)),
    "| task max trước frame đầu", med(R.map((r) => Math.max(0, ...before(r).map((t) => t[1])))), "| sau frame đầu (≤3 s): số", med(R.map((r) => after(r).length)), "max", med(R.map((r) => Math.max(0, ...after(r).map((t) => t[1])))))
}'
