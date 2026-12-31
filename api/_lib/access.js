import { recoverMessageAddress, zeroAddress } from 'viem'
import { inviteViewMessage } from './docCrypto.js'

export const INVITE_PROOF_MAX_AGE_SECONDS = 5 * 60

// Decides whether the caller may read an agreement's document.
// Allowed: Party A, Party B, or — while the invite is still unclaimed — whoever holds the invite key.
export async function checkDocumentAccess({ agreement, agreementId, wallets = [], inviteProof, now }) {
  const partyA = agreement.partyA.toLowerCase()
  const partyB = agreement.partyB.toLowerCase()

  if (wallets.includes(partyA)) return { allowed: true, as: 'partyA' }
  if (partyB !== zeroAddress && wallets.includes(partyB)) return { allowed: true, as: 'partyB' }

  if (inviteProof) {
    const unclaimed = partyB === zeroAddress
    const inviteSigner = (agreement.inviteSigner || zeroAddress).toLowerCase()
    if (!unclaimed || inviteSigner === zeroAddress) {
      return { allowed: false, reason: 'This invite has already been used. Sign in with the account that joined.' }
    }

    const timestamp = Number(inviteProof.timestamp)
    if (!Number.isFinite(timestamp) || Math.abs(now - timestamp) > INVITE_PROOF_MAX_AGE_SECONDS) {
      return { allowed: false, reason: 'This access request has expired. Reload the page and try again.' }
    }

    try {
      const recovered = await recoverMessageAddress({
        message: inviteViewMessage(agreementId, timestamp),
        signature: inviteProof.signature,
      })
      if (recovered.toLowerCase() === inviteSigner) return { allowed: true, as: 'invitee' }
    } catch { /* malformed signature */ }
    return { allowed: false, reason: 'This invite link is not valid for this agreement.' }
  }

  return { allowed: false, reason: 'Only the people signing this agreement can open its document.' }
}
