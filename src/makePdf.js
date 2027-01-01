import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'

const PAGE = { width: 595.28, height: 841.89 } // A4 in points
const MARGIN = 64
const INK = rgb(0.11, 0.12, 0.14)
const MUTED = rgb(0.42, 0.44, 0.48)
const RULE = rgb(0.85, 0.86, 0.88)

function wrap(text, font, size, maxWidth) {
  const lines = []
  for (const paragraph of String(text).split('\n')) {
    let line = ''
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word
      if (font.widthOfTextAtSize(next, size) <= maxWidth) {
        line = next
      } else {
        if (line) lines.push(line)
        line = word
      }
    }
    lines.push(line)
  }
  return lines
}

// Renders a template's { title, parties, intro, clauses } as an A4 PDF and returns a File.
export async function makeAgreementPdf(doc, fileName) {
  const pdf = await PDFDocument.create()
  pdf.setTitle(doc.title)
  pdf.setCreator('Smarantic')
  pdf.setProducer('Smarantic')

  const regular = await pdf.embedFont(StandardFonts.TimesRoman)
  const bold = await pdf.embedFont(StandardFonts.TimesRomanBold)
  const sans = await pdf.embedFont(StandardFonts.Helvetica)
  const width = PAGE.width - MARGIN * 2

  let page = pdf.addPage([PAGE.width, PAGE.height])
  let y = PAGE.height - MARGIN

  const ensure = (needed) => {
    if (y - needed < MARGIN + 24) {
      page = pdf.addPage([PAGE.width, PAGE.height])
      y = PAGE.height - MARGIN
    }
  }

  const write = (text, { font = regular, size = 11, color = INK, gap = 4, indent = 0 } = {}) => {
    for (const line of wrap(text, font, size, width - indent)) {
      ensure(size + gap)
      page.drawText(line, { x: MARGIN + indent, y: y - size, size, font, color })
      y -= size + gap
    }
  }

  // Title
  write(doc.title, { font: bold, size: 18, gap: 6 })
  y -= 6
  page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE.width - MARGIN, y }, thickness: 0.8, color: RULE })
  y -= 18

  // Parties
  for (const p of doc.parties) {
    write(`${p.role}: ${p.name}`, { font: bold, size: 11, gap: 3 })
  }
  y -= 10
  write(doc.intro, { size: 11, gap: 4 })
  y -= 10

  // Clauses
  doc.clauses.forEach((clause, i) => {
    ensure(40)
    write(`${i + 1}. ${clause.heading}`, { font: bold, size: 12, gap: 4 })
    write(clause.text, { size: 11, gap: 4, indent: 14 })
    y -= 8
  })

  // Signatures
  ensure(130)
  y -= 10
  write('Signatures', { font: bold, size: 12, gap: 8 })
  write(
    'Each party signs this agreement electronically on Smarantic. The time of each signature and a fingerprint of this document are recorded on the Base blockchain, so any later change to this file can be detected.',
    { size: 10, color: MUTED, gap: 3 },
  )
  y -= 16
  const colWidth = width / 2 - 10
  ensure(60)
  doc.parties.forEach((p, i) => {
    const x = MARGIN + i * (colWidth + 20)
    page.drawLine({ start: { x, y: y - 28 }, end: { x: x + colWidth, y: y - 28 }, thickness: 0.6, color: RULE })
    page.drawText(p.name, { x, y: y - 42, size: 10, font: bold, color: INK })
    page.drawText(p.role, { x, y: y - 55, size: 9, font: sans, color: MUTED })
  })
  y -= 70

  // Footer on every page
  const pages = pdf.getPages()
  pages.forEach((pg, i) => {
    pg.drawText(`${doc.title}  ·  Page ${i + 1} of ${pages.length}`, {
      x: MARGIN, y: MARGIN / 2, size: 8, font: sans, color: MUTED,
    })
  })

  const bytes = await pdf.save()
  return new File([bytes], fileName, { type: 'application/pdf' })
}
