#!/bin/zsh -l
# Klik dua kali untuk membuka kantor. Biarkan jendela ini terbuka selama kantor dipakai.
cd "$(dirname "$0")" || exit 1
alamat="http://localhost:${PORT:-4700}"
if curl -s -o /dev/null "$alamat/api/keadaan"; then
  open "$alamat"
  echo "Grapheio sudah terbuka di $alamat"
  exit 0
fi
[ -d node_modules ] || npm install --no-fund --no-audit
(for i in {1..60}; do curl -s -o /dev/null "$alamat/api/keadaan" && open "$alamat" && break; sleep 0.5; done) &
npm start
