import { getAccessToken } from '@privy-io/react-auth'
import { privateKeyToAccount } from 'viem/accounts'

export const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024

// Documents are encrypted on the server before they reach IPFS, so a raw IPFS
// link only ever shows scrambled bytes. Use openDocument() to read one.
export async function uploadDocument(file) {
  if (file.size > MAX_DOCUMENT_BYTES) {
    throw new Error('File is too large. The limit is 4 MB — try compressing the PDF.')
  }
  const token = await getAccessToken()
  const response = await fetch('/api/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream', Authorization: `Bearer ${token}` },
    body: file,
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'Could not upload the document.')
  return { cid: data.cid }
}

// Kept for older screens that still call it
export const uploadToPinata = uploadDocument

function inviteViewMessage(agreementId, timestamp) {
  return `Smarantic document access\nAgreement: ${agreementId.toLowerCase()}\nTime: ${timestamp}`
}

// Fetches and decrypts an agreement's document. Works for signed-in parties,
// and for someone holding an unused invite link (pass its key).
export async function fetchDocument(agreementId, inviteKey) {
  const body = { agreementId }
  if (inviteKey) {
    const timestamp = Math.floor(Date.now() / 1000)
    const signature = await privateKeyToAccount(inviteKey).signMessage({
      message: inviteViewMessage(agreementId, timestamp),
    })
    body.inviteProof = { timestamp, signature }
  }

  const token = await getAccessToken().catch(() => null)
  const response = await fetch('/api/document', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw new Error(data.error || 'Could not open the document.')
  }

  return {
    bytes: await response.arrayBuffer(),
    verified: response.headers.get('X-Document-Verified') === 'true',
    encrypted: response.headers.get('X-Document-Encrypted') === 'true',
  }
}

export function detectMimeType(arrayBuffer) {
  const b = new Uint8Array(arrayBuffer.slice(0, 4))
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return 'application/pdf'
  if (b[0] === 0x50 && b[1] === 0x4b) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  return 'text/plain'
}

export async function generateContentHash(file) {
  const buffer = await file.arrayBuffer()
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return '0x' + hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
}
