import { jsPDF } from 'jspdf'
import QRCode from 'qrcode'
import { STATUS, VERSION_STATUS, typeLabel, isZero, formatDateTime, formatDate } from './lexchain'
import { LEXCHAIN_ADDRESS, EXPLORER_URL, CHAIN } from './contracts/config'

export const verifyUrl = (id) => `${window.location.origin}/verify/${id}`

/**
 * Builds and downloads a PDF certificate from on-chain data.
 * Note: built-in PDF fonts cover English characters only.
 */
export async function downloadCertificate({ id, a, parties, versions, members, sigs, acks }) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = 210
  const M = 18          // page margin in mm
  const BOTTOM = 278    // last usable line before the footer
  let y = 0

  const ensureSpace = (needed = 6) => {
    if (y + needed > BOTTOM) { doc.addPage(); y = 20 }
  }

  const text = (value, { size = 10, bold = false, color = [45, 45, 55], gap = 5, x = M, width = W - 2 * M } = {}) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    doc.setFontSize(size)
    doc.setTextColor(...color)
    for (const ln of doc.splitTextToSize(String(value ?? '—'), width)) {
      ensureSpace(gap)
      doc.text(ln, x, y)
      y += gap
    }
  }

  const heading = (title) => {
    y += 4
    ensureSpace(12)
    text(title, { size: 12, bold: true, color: [109, 40, 217], gap: 6 })
    doc.setDrawColor(220, 215, 240)
    doc.line(M, y - 3, W - M, y - 3)
    y += 1
  }

  const kv = (label, value) => {
    ensureSpace(5)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(110, 110, 125)
    doc.text(label, M, y)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(45, 45, 55)
    for (const ln of doc.splitTextToSize(String(value ?? '—'), W - 2 * M - 42)) {
      ensureSpace(5)
      doc.text(ln, M + 42, y)
      y += 5
    }
  }

  // ---------- Header band + QR ----------
  doc.setFillColor(109, 40, 217)
  doc.rect(0, 0, W, 34, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold'); doc.setFontSize(18)
  doc.text('LexChain', M, 15)
  doc.setFont('helvetica', 'normal'); doc.setFontSize(11)
  doc.text('Certificate of Agreement Record', M, 23)
  doc.setFontSize(8)
  doc.text('If anyone changes, everyone knows.', M, 29)

  const qr = await QRCode.toDataURL(verifyUrl(id), { margin: 1, width: 300 })
  doc.setFillColor(255, 255, 255)
  doc.rect(W - M - 30, 3, 28, 28, 'F')
  doc.addImage(qr, 'PNG', W - M - 29, 4, 26, 26)

  y = 44

  // ---------- Agreement ----------
  const currentIndex = Number(a.currentVersion)
  const current = versions[currentIndex]

  text(a.title, { size: 15, bold: true, gap: 7 })
  if (a.description) text(a.description, { size: 10, color: [100, 100, 115] })
  y += 2

  heading('Agreement')
  kv('Status', STATUS[Number(a.status)]?.label)
  kv('Type', typeLabel(a.agreementType))
  kv('Created', formatDateTime(a.createdAt))
  kv('In force since', formatDateTime(a.activatedAt))
  kv('Ends', formatDate(a.endDate))
  kv('Agreement ID', id)

  heading('Current document')
  kv('Version', `${currentIndex + 1} of ${versions.length} — ${current.note}`)
  kv('Fingerprint', current.contentHash)
  text('The fingerprint is a SHA-256 hash: a unique code calculated from the exact bytes of the document. Changing even one character produces a completely different fingerprint.',
    { size: 8, color: [120, 120, 135], gap: 4 })

  // ---------- Parties ----------
  heading(`Parties (${parties.length})`)
  parties.forEach((p, i) => {
    ensureSpace(14)
    const signedAt = sigs ? Number(sigs[i]) : 0
    text(`${i + 1}. ${p.name}${i === 0 ? '  (creator)' : ''}`, { bold: true })
    text(isZero(p.wallet) ? 'Invite not accepted' : `Wallet: ${p.wallet}`, { size: 8, color: [110, 110, 125], gap: 4, x: M + 5 })
    text(signedAt > 0 ? `Signed version ${currentIndex + 1}: ${formatDateTime(signedAt)}` : `Not signed version ${currentIndex + 1}`,
      { size: 9, color: signedAt > 0 ? [16, 140, 100] : [190, 120, 20], x: M + 5 })
    y += 1
  })

  // ---------- Versions ----------
  heading(`Version history (${versions.length})`)
  versions.forEach((v, i) => {
    ensureSpace(16)
    text(`Version ${i + 1} — ${VERSION_STATUS[Number(v.status)]}${i === currentIndex ? '  (current)' : ''}`, { bold: true })
    text(`${v.note} · proposed ${formatDateTime(v.proposedAt)}${Number(v.activatedAt) > 0 ? ` · in force ${formatDateTime(v.activatedAt)}` : ''}`,
      { size: 9, x: M + 5 })
    text(`Fingerprint: ${v.contentHash}`, { size: 7, color: [110, 110, 125], gap: 4, x: M + 5 })
    y += 1
  })

  // ---------- Team members ----------
  if (members.length) {
    heading(`Team members (${members.length})`)
    members.forEach((m, i) => {
      ensureSpace(10)
      const ack = acks ? Number(acks[i]) : 0
      const party = parties[Number(m.partyIndex)]?.name || ''
      text(`${m.name} — ${m.role || 'Team member'} (${party}'s team)${m.active ? '' : '  [removed]'}`, { bold: true, size: 9 })
      text(
        !m.active ? 'No longer a member'
          : isZero(m.wallet) ? 'Invite not accepted'
          : ack > 0 ? `Confirmed reading version ${currentIndex + 1}: ${formatDateTime(ack)}`
          : `Has not confirmed version ${currentIndex + 1}`,
        { size: 8, color: [110, 110, 125], x: M + 5 }
      )
    })
  }

  // ---------- Blockchain + how to verify ----------
  heading('Blockchain record')
  kv('Network', CHAIN.name)
  kv('Contract', LEXCHAIN_ADDRESS)
  kv('Explorer', `${EXPLORER_URL}/address/${LEXCHAIN_ADDRESS}`)

  heading('How to verify this agreement')
  text('1. Scan the QR code or open:', { size: 9 })
  text(verifyUrl(id), { size: 8, color: [109, 40, 217], x: M + 5 })
  text('2. Upload the original document on that page. LexChain calculates its fingerprint in your browser and checks it against the blockchain record — the document itself is never uploaded.', { size: 9 })
  text('3. A match proves the document is exactly the version the parties signed.', { size: 9 })

  // ---------- Footer on every page ----------
  const pages = doc.getNumberOfPages()
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(140, 140, 150)
    doc.text(`Generated ${new Date().toLocaleString()} · This certificate summarises public blockchain records. The blockchain is the source of truth.`, M, 289)
    doc.text(`Page ${p} of ${pages}`, W - M, 289, { align: 'right' })
  }

  doc.save(`LexChain-certificate-${id.slice(2, 12)}.pdf`)
}
