import { PinataSDK } from 'pinata'
import { requireUser, getUserWallets } from './_lib/auth.js'
import { readAgreementV2 } from './_lib/chain.js'
import { checkDocumentAccess } from './_lib/access.js'
import { decryptDocument, encryptDocument, fetchFromGateway, isEncrypted } from './_lib/docCrypto.js'
import { getEsignProvider } from './_lib/esign.js'

const pinata = new PinataSDK({
  pinataJwt: process.env.PINATA_JWT,
  pinataGateway: process.env.PINATA_GATEWAY,
})

const ID_PATTERN = /^0x[0-9a-fA-F]{64}$/
const IDENTIFIER_PATTERN = /^([^\s@]+@[^\s@]+\.[^\s@]+|[6-9]\d{9})$/ // email or Indian mobile

// eSign requests are kept as small encrypted JSON files on IPFS, tagged with the agreement ID,
// so no database is needed. The newest one wins.
async function loadRecord(agreementId) {
  const result = await pinata.files.public.list()
    .keyvalues({ app: 'smarantic', kind: 'esign', agreementId: agreementId.toLowerCase() })
  const latest = (result.files || []).sort((a, b) => b.created_at.localeCompare(a.created_at))[0]
  if (!latest) return null
  return JSON.parse(decryptDocument(await fetchFromGateway(latest.cid)).toString('utf8'))
}

async function saveRecord(agreementId, record) {
  const bytes = encryptDocument(Buffer.from(JSON.stringify(record)))
  await pinata.upload.public.file(new File([bytes], 'esign.lxc'))
    .keyvalues({ app: 'smarantic', kind: 'esign', agreementId: agreementId.toLowerCase() })
}

// What the browser is allowed to see: no identifiers (emails / phone numbers)
const publicView = (record) => record && {
  state: record.state,
  signed: record.signed || [],
  signers: record.signers.map(s => s.name),
  startedAt: record.startedAt,
  hasSignedCopy: !!record.signedCid,
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const provider = getEsignProvider()
  const { action, agreementId, signers } = req.body || {}

  if (action === 'status' && !provider) return res.status(200).json({ enabled: false })
  if (!provider) return res.status(501).json({ error: 'Aadhaar eSign is not available yet.' })
  if (!ID_PATTERN.test(agreementId || '')) return res.status(400).json({ error: 'Invalid agreement ID.' })

  const user = await requireUser(req, res)
  if (!user) return

  try {
    const agreement = await readAgreementV2(agreementId)
    if (!agreement) return res.status(404).json({ error: 'Agreement not found.' })

    const wallets = await getUserWallets(user.userId)
    const access = await checkDocumentAccess({ agreement, agreementId, wallets, now: Math.floor(Date.now() / 1000) })
    if (!access.allowed) return res.status(403).json({ error: 'Only the people signing this agreement can use eSign.' })

    let record = await loadRecord(agreementId)

    if (action === 'status') {
      return res.status(200).json({ enabled: true, provider: provider.name, request: publicView(record) })
    }

    if (action === 'start') {
      if (record && record.state === 'pending') {
        return res.status(409).json({ error: 'An eSign request is already in progress for this agreement.' })
      }
      if (!Array.isArray(signers) || signers.length !== 2 ||
          signers.some(s => !s?.name?.trim() || !IDENTIFIER_PATTERN.test(String(s.identifier || '').trim()))) {
        return res.status(400).json({ error: 'Enter a valid email or 10-digit mobile number for both people.' })
      }

      const stored = await fetchFromGateway(agreement.ipfsCID)
      const pdf = isEncrypted(stored) ? decryptDocument(stored) : stored
      if (pdf.subarray(0, 4).toString('latin1') !== '%PDF') {
        return res.status(400).json({ error: 'Aadhaar eSign needs the agreement to be a PDF.' })
      }

      const cleanSigners = signers.map(s => ({ name: s.name.trim(), identifier: String(s.identifier).trim() }))
      const { requestId } = await provider.createSignRequest({
        pdf, fileName: 'agreement.pdf', signers: cleanSigners, reference: agreementId,
      })
      record = { provider: provider.name, requestId, state: 'pending', signed: [], signers: cleanSigners, startedAt: Date.now() }
      await saveRecord(agreementId, record)
      return res.status(200).json({ request: publicView(record) })
    }

    if (action === 'refresh') {
      if (!record) return res.status(404).json({ error: 'No eSign request yet.' })
      if (record.state === 'pending') {
        const status = await provider.getStatus(record.requestId)
        record = { ...record, state: status.state, signed: status.signed || record.signed }
        if (status.state === 'completed' && !record.signedCid) {
          const signedPdf = await provider.downloadSigned(record.requestId)
          const upload = await pinata.upload.public.file(new File([encryptDocument(signedPdf)], 'esigned.lxc'))
            .keyvalues({ app: 'smarantic', kind: 'esigned', agreementId: agreementId.toLowerCase() })
          record.signedCid = upload.cid
        }
        await saveRecord(agreementId, record)
      }
      return res.status(200).json({ request: publicView(record) })
    }

    if (action === 'download') {
      if (!record?.signedCid) return res.status(404).json({ error: 'The eSigned copy is not ready yet.' })
      const signedPdf = decryptDocument(await fetchFromGateway(record.signedCid))
      res.setHeader('Content-Type', 'application/pdf')
      res.setHeader('Cache-Control', 'private, no-store')
      return res.status(200).send(signedPdf)
    }

    return res.status(400).json({ error: 'Unknown action.' })
  } catch (err) {
    console.error('eSign error:', err)
    return res.status(500).json({ error: 'eSign failed. Please try again.' })
  }
}
