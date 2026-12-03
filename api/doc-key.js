import { recoverMessageAddress, zeroAddress } from 'viem'
import { requireUser, getUserWallets } from './_lib/auth.js'
import { readAgreementAccess } from './_lib/chain.js'
import { newKeyId, deriveKey, viewAccessMessage, readKeyIdFromIPFS } from './_lib/docCrypto.js'

const isBytes32 = (v) => typeof v === 'string' && /^0x[0-9a-fA-F]{64}$/.test(v)
const isKeyId = (v) => typeof v === 'string' && /^[0-9a-fA-F]{32}$/.test(v)

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const claims = await requireUser(req, res)
  if (!claims) return

  try {
    const { action } = req.body || {}

    // ---------- New key for a document about to be uploaded ----------
    if (action === 'new') {
      const keyId = newKeyId()
      return res.status(200).json({ keyId, key: deriveKey(keyId).toString('base64') })
    }

    // ---------- Key for an existing document ----------
    if (action === 'get') {
      const { agreementId, keyId, inviteProof } = req.body
      if (!isBytes32(agreementId) || !isKeyId(keyId)) {
        return res.status(400).json({ error: 'Invalid request.' })
      }

      const { parties, members, versions } = await readAgreementAccess(agreementId)
      if (!parties.length) return res.status(404).json({ error: 'Agreement not found.' })

      // 1. Is the user a party or an active team member?
      const wallets = await getUserWallets(claims.userId)
      let allowed =
        parties.some(p => wallets.includes(p.wallet.toLowerCase())) ||
        members.some(m => m.active && wallets.includes(m.wallet.toLowerCase()))

      // 2. Or are they holding an unclaimed invite for this agreement?
      if (!allowed && inviteProof?.signature) {
        const { kind, index, signature } = inviteProof
        const slot = kind === 'party' ? parties[index] : kind === 'member' ? members[index] : null
        const slotOpen =
          slot &&
          slot.wallet === zeroAddress &&
          slot.inviteSigner !== zeroAddress &&
          (kind !== 'member' || slot.active)

        if (slotOpen) {
          const signer = await recoverMessageAddress({
            message: viewAccessMessage(agreementId, kind, index),
            signature,
          })
          allowed = signer.toLowerCase() === slot.inviteSigner.toLowerCase()
        }
      }

      if (!allowed) {
        return res.status(403).json({ error: "You don't have access to this document." })
      }

      // 3. Does this document actually belong to this agreement?
      const keyIds = await Promise.all(versions.map(v => readKeyIdFromIPFS(v.ipfsCID)))
      if (!keyIds.includes(keyId.toLowerCase())) {
        return res.status(403).json({ error: 'This document does not belong to this agreement.' })
      }

      return res.status(200).json({ key: deriveKey(keyId).toString('base64') })
    }

    return res.status(400).json({ error: 'Unknown action.' })
  } catch (err) {
    console.error('doc-key error:', err)
    return res.status(500).json({ error: 'Could not unlock the document. Please try again.' })
  }
}