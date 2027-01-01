import { zeroAddress } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { privy, requireUser, getUserWallets } from './_lib/auth.js'
import { readAgreementV2 } from './_lib/chain.js'
import { APP_URL, layout, mailEnabled, sendMail } from './_lib/mail.js'

const ID_PATTERN = /^0x[0-9a-fA-F]{64}$/
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

const emailOf = (user) => user?.email?.address || user?.google?.email || null

async function emailForWallet(address) {
  try {
    return emailOf(await privy.getUserByWalletAddress(address))
  } catch {
    return null
  }
}

// Sends agreement emails. Every event is checked against the contract first, so the
// endpoint can only announce things that really happened on-chain.
//   invite   — Party A emails the invite link to the person they invited
//   signed   — tells the other party that the caller has signed
//   declined — tells Party A that Party B declined
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const { action, agreementId, email, link } = req.body || {}
  if (action === 'status') return res.status(200).json({ enabled: mailEnabled() })
  if (!mailEnabled()) return res.status(501).json({ error: 'Email is not set up yet.' })
  if (!ID_PATTERN.test(agreementId || '')) return res.status(400).json({ error: 'Invalid agreement ID.' })

  const user = await requireUser(req, res)
  if (!user) return

  try {
    const [agreement, wallets, caller] = await Promise.all([
      readAgreementV2(agreementId),
      getUserWallets(user.userId),
      privy.getUser(user.userId),
    ])
    if (!agreement) return res.status(404).json({ error: 'Agreement not found.' })

    const partyA = agreement.partyA.toLowerCase()
    const partyB = agreement.partyB.toLowerCase()
    const isA = wallets.includes(partyA)
    const isB = partyB !== zeroAddress && wallets.includes(partyB)
    const agreementUrl = `${APP_URL}/agreement/${agreementId}`
    const status = Number(agreement.status)

    if (action === 'invite') {
      if (!isA) return res.status(403).json({ error: 'Only the person who created the agreement can send the invite.' })
      if (status !== 1 || partyB !== zeroAddress) return res.status(409).json({ error: 'This invite has already been used.' })
      if (!EMAIL_PATTERN.test(String(email || '').trim())) return res.status(400).json({ error: 'That email address does not look right.' })
      // Rebuild the link from the invite key, and only if that key belongs to this agreement,
      // so the endpoint can't be used to email arbitrary links
      const inviteKey = String(link || '').match(/#invite=(0x[0-9a-fA-F]{64})$/)?.[1]
      const keyMatches = inviteKey &&
        privateKeyToAccount(inviteKey).address.toLowerCase() === agreement.inviteSigner.toLowerCase()
      if (!keyMatches) return res.status(400).json({ error: 'Invalid invite link.' })
      const inviteUrl = `${agreementUrl}#invite=${inviteKey}`

      await sendMail({
        to: String(email).trim(),
        replyTo: emailOf(caller) || undefined,
        subject: `${agreement.partyAName} sent you an agreement to sign`,
        html: layout({
          heading: `${agreement.partyAName} has asked you to sign "${agreement.title}"`,
          lines: [
            `Open the link to read the agreement, get a plain-English summary and sign. Sign in with Google or email — no app, crypto or fees.`,
            `This link is personal to ${agreement.partyBName || 'you'}. Please don't forward it.`,
          ],
          button: { label: 'Review and sign', url: inviteUrl },
          footnote: `Sent by ${agreement.partyAName} using Smarantic. If you weren't expecting this, you can ignore it.`,
        }),
      })
      return res.status(200).json({ sent: true })
    }

    if (action === 'signed') {
      const callerSigned = (isA && agreement.signedByA) || (isB && agreement.signedByB)
      if (!callerSigned) return res.status(409).json({ error: 'No signature found to announce.' })
      const otherAddress = isA ? partyB : partyA
      if (otherAddress === zeroAddress) return res.status(200).json({ sent: false })
      const to = await emailForWallet(otherAddress)
      if (!to) return res.status(200).json({ sent: false })

      const signer = isA ? agreement.partyAName : agreement.partyBName
      const complete = status === 2
      await sendMail({
        to,
        subject: complete ? `"${agreement.title}" is signed by both of you` : `${signer} signed "${agreement.title}"`,
        html: layout({
          heading: complete ? 'Your agreement is fully signed' : `${signer} has signed`,
          lines: complete
            ? [`Both signatures for "${agreement.title}" are now recorded on the blockchain, with a fingerprint of the document. Neither can be changed.`]
            : [`${signer} signed "${agreement.title}". It's your turn to sign.`],
          button: { label: complete ? 'View agreement' : 'Review and sign', url: agreementUrl },
          footnote: 'You are receiving this because you are a party to this agreement on Smarantic.',
        }),
      })
      return res.status(200).json({ sent: true })
    }

    if (action === 'declined') {
      if (!isB || status !== 4) return res.status(409).json({ error: 'No decline found to announce.' })
      const to = await emailForWallet(partyA)
      if (!to) return res.status(200).json({ sent: false })
      await sendMail({
        to,
        subject: `${agreement.partyBName} declined "${agreement.title}"`,
        html: layout({
          heading: `${agreement.partyBName} declined the agreement`,
          lines: [`"${agreement.title}" was declined. You may want to talk it through and create a revised agreement.`],
          button: { label: 'View agreement', url: agreementUrl },
          footnote: 'You are receiving this because you created this agreement on Smarantic.',
        }),
      })
      return res.status(200).json({ sent: true })
    }

    return res.status(400).json({ error: 'Unknown action.' })
  } catch (err) {
    console.error('Notify error:', err)
    return res.status(500).json({ error: 'Could not send the email. Please try again.' })
  }
}
