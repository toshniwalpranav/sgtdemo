// Makes a .pdf file in the browser. Each page is drawn on a canvas, so Marathi, Hindi, ₹ and
// other characters come out exactly as typed (the built-in PDF fonts cannot show them).
const W = 1240, H = 1754, M = 70, LINE = 26, PAD = 10, BOTTOM = H - 90
const FONT = 'system-ui, -apple-system, "Segoe UI", "Noto Sans Devanagari", sans-serif'
const chars = s => Intl.Segmenter ? Array.from(new Intl.Segmenter().segment(s), x => x.segment) : Array.from(s)

function wrap(ctx, text, width) {
  const out = []
  for (const para of String(text ?? '').split(/\r?\n/)) {
    let line = ''
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? line + ' ' + word : word
      if (ctx.measureText(next).width <= width) { line = next; continue }
      if (line) out.push(line)
      line = ''
      for (const c of chars(word)) { // a word wider than the column is broken
        if (line && ctx.measureText(line + c).width > width) { out.push(line); line = '' }
        line += c
      }
    }
    out.push(line)
  }
  return out
}

function drawPages(title, subtitle, head, widths, rows) {
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H })
  const ctx = canvas.getContext('2d')
  const font = (size, bold) => { ctx.font = `${bold ? '700 ' : ''}${size}px ${FONT}` }
  ctx.textBaseline = 'top'
  font(18)
  const cells = rows.map(r => r.map((v, i) => wrap(ctx, v, widths[i] - PAD * 2)))

  // split the rows into pages; a very tall row continues on the next page
  const top = first => (first ? 230 : M) + LINE + PAD * 2
  const pages = [[]]
  let y = top(true)
  for (const row of cells) {
    const total = Math.max(1, ...row.map(c => c.length))
    let from = 0
    while (from < total) {
      const room = Math.floor((BOTTOM - y - PAD * 2) / LINE)
      const whole = total - from <= room
      if (room < 1 || (!whole && from === 0 && room < 10)) { pages.push([]); y = top(false); continue }
      const n = Math.min(room, total - from)
      pages[pages.length - 1].push({ row: row.map(c => c.slice(from, from + n)), h: n * LINE + PAD * 2 })
      y += n * LINE + PAD * 2
      from += n
    }
  }

  const cellRow = (row, h, y, bold, fill) => {
    let x = M
    row.forEach((lines, i) => {
      if (fill) { ctx.fillStyle = fill; ctx.fillRect(x, y, widths[i], h) }
      ctx.strokeStyle = '#c9c9c9'; ctx.strokeRect(x, y, widths[i], h)
      ctx.fillStyle = '#14213d'; font(18, bold)
      lines.forEach((t, j) => ctx.fillText(t, x + PAD, y + PAD + j * LINE))
      x += widths[i]
    })
  }

  return pages.map((page, p) => {
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H)
    let y = M
    if (p === 0) {
      font(34, true); ctx.fillStyle = '#e11d2a'; ctx.fillText('Shree Gajanan', M, y)
      const w = ctx.measureText('Shree Gajanan ').width
      ctx.fillStyle = '#14213d'; ctx.fillText('Technologies Pvt Ltd', M + w, y)
      ctx.fillStyle = '#f5c542'; ctx.fillRect(M, y + 52, W - M * 2, 5)
      font(28, true); ctx.fillStyle = '#14213d'; ctx.fillText(title, M, y + 76)
      font(18); ctx.fillStyle = '#5b6272'; ctx.fillText(subtitle, M, y + 118)
      y = 230
    }
    font(18, true)
    cellRow(head.map(h => [h]), LINE + PAD * 2, y, true, '#fdecee')
    y += LINE + PAD * 2
    for (const r of page) { cellRow(r.row, r.h, y); y += r.h }
    font(16); ctx.fillStyle = '#5b6272'
    ctx.fillText(`Page ${p + 1} of ${pages.length}`, W - M - 110, H - 55)
    return atob(canvas.toDataURL('image/jpeg', 0.9).split(',')[1])
  })
}

// wraps the page pictures (JPEG) in a minimal A4 PDF
function toPdf(images) {
  const objects = ['<</Type/Catalog/Pages 2 0 R>>', `<</Type/Pages/Count ${images.length}/Kids[${images.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`]
  images.forEach((jpg, i) => {
    const n = 3 + i * 3, draw = 'q 595.28 0 0 841.89 0 0 cm /P Do Q'
    objects.push(
      `<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.28 841.89]/Resources<</XObject<</P ${n + 2} 0 R>>>>/Contents ${n + 1} 0 R>>`,
      `<</Length ${draw.length}>>\nstream\n${draw}\nendstream`,
      `<</Type/XObject/Subtype/Image/Width ${W}/Height ${H}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>\nstream\n${jpg}\nendstream`,
    )
  })
  let out = '%PDF-1.4\n'
  const offsets = objects.map((o, i) => { const at = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return at })
  const xref = out.length
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}`
  out += `trailer\n<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`
  return Uint8Array.from(out, c => c.charCodeAt(0))
}

export async function downloadPdf(file, title, subtitle, head, widths, rows) {
  await document.fonts?.ready
  const url = URL.createObjectURL(new Blob([toPdf(drawPages(title, subtitle, head, widths, rows))], { type: 'application/pdf' }))
  Object.assign(document.createElement('a'), { href: url, download: file }).click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
