const COLORS = ['#000000', '#0000aa', '#00aa00', '#00aaaa', '#aa0000', '#aa00aa', '#ffaa00', '#aaaaaa',
  '#555555', '#5555ff', '#55ff55', '#55ffff', '#ff5555', '#ff55ff', '#ffff55', '#ffffff']

// 'plain §cred §#12ab34hex' -> [{ text, color }]. Bold, italic and the like are left out.
function colorRuns (line, defaultColor) {
  const [first, ...rest] = line.split('\u00a7')
  const runs = [{ text: first, color: defaultColor }]
  for (const part of rest) {
    const hex = /^#[0-9a-f]{6}/i.exec(part)?.[0]
    const color = hex ?? COLORS[parseInt(part[0], 16)] ?? (part[0] === 'r' ? defaultColor : runs[runs.length - 1].color)
    runs.push({ text: part.slice(hex ? 7 : 1), color })
  }
  return runs.filter(run => run.text)
}

module.exports = { colorRuns }
