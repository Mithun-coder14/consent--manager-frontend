import { optionalUser, getUserWallets } from './_lib/auth.js'
import { readAgreementV2 } from './_lib/chain.js'
import { checkDocumentAccess } from './_lib/access.js'
import { decryptDocument, fetchFromGateway, isEncrypted, sha256Hex } from './_lib/docCrypto.js'

const ID_PATTERN = /^0x[0-9a-fA-F]{64}$/

// Returns an agreement's document, decrypted, to its parties or to the holder of an unused invite link.
// Response headers say whether the document still matches the fingerprint recorded on-chain.
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const { agreementId, inviteProof } = req.body || {}
  if (!ID_PATTERN.test(agreementId || '')) return res.status(400).json({ error: 'Invalid agreement ID.' })

  try {
    const agreement = await readAgreementV2(agreementId)
    if (!agreement) return res.status(404).json({ error: 'Agreement not found.' })

    const user = await optionalUser(req)
    const wallets = user ? await getUserWallets(user.userId) : []

    const access = await checkDocumentAccess({
      agreement,
      agreementId,
      wallets,
      inviteProof,
      now: Math.floor(Date.now() / 1000),
    })
    if (!access.allowed) return res.status(403).json({ error: access.reason })

    const stored = await fetchFromGateway(agreement.ipfsCID)
    const encrypted = isEncrypted(stored)
    const plain = encrypted ? decryptDocument(stored) : stored

    const verified = sha256Hex(plain).toLowerCase() === agreement.contentHash.toLowerCase()

    res.setHeader('Content-Type', 'application/octet-stream')
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('X-Document-Verified', verified ? 'true' : 'false')
    res.setHeader('X-Document-Encrypted', encrypted ? 'true' : 'false')
    return res.status(200).send(plain)
  } catch (err) {
    console.error('Document error:', err)
    return res.status(500).json({ error: 'Could not open the document. Please try again.' })
  }
}
