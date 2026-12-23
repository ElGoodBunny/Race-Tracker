# Semgrep does not look into the scripts of .astro files. This keeps only their code (frontmatter and <script>)
# and leaves every other line empty, so a finding has the line number of the .astro file.
# Usage: awk -f scripts/astro-scripts.awk src/pages/index.astro > index.astro.ts
/^---[ \t\r]*$/ && fences < 2 { fences++; print ""; next }
fences == 1 { print; next }
{
  rest = $0
  code = ""
  while (rest != "") {
    if (!inside) {
      if (!match(rest, /<script[^>]*>/)) break
      inside = 1
    } else {
      if (!match(rest, /<\/script>/)) { code = code rest; break }
      code = code substr(rest, 1, RSTART - 1) ";"
      inside = 0
    }
    rest = substr(rest, RSTART + RLENGTH)
  }
  print code
}
