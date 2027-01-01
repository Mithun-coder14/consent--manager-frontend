import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'crypto'

// Encrypted file layout on IPFS:
//   'LXC1' (4 bytes) | keyId (16) | iv (12) | auth tag (16) | ciphertext
const MAGIC = Buffer.from('LXC1', 'utf8')
const HEADER_LEN = 4 + 16 + 12 + 16

export const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024 // stays under Vercel's 4.5 MB body limit

export function newKeyId() {
  return randomBytes(16).toString('hex')
}

// Same keyId always produces the same key — no database needed
export function deriveKey(keyIdHex) {
  const master = process.env.DOC_MASTER_KEY
  if (!master || master.length !== 64) throw new Error('Server encryption is not configured.')
  return createHmac('sha256', Buffer.from(master, 'hex'))
    .update(`LEXCHAIN_DOC_V1:${keyIdHex}`)
    .digest()
}

export function isEncrypted(bytes) {
  return bytes.length >= HEADER_LEN && bytes.subarray(0, 4).equals(MAGIC)
}

export function encryptDocument(plain) {
  const keyId = newKeyId()
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', deriveKey(keyId), iv)
  const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()])
  const tag = cipher.getAuthTag()
  return Buffer.concat([MAGIC, Buffer.from(keyId, 'hex'), iv, tag, ciphertext])
}

export function decryptDocument(bytes) {
  if (!isEncrypted(bytes)) throw new Error('Not an encrypted document.')
  const keyId = bytes.subarray(4, 20).toString('hex')
  const iv = bytes.subarray(20, 32)
  const tag = bytes.subarray(32, 48)
  const decipher = createDecipheriv('aes-256-gcm', deriveKey(keyId), iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(bytes.subarray(HEADER_LEN)), decipher.final()])
}

export function sha256Hex(bytes) {
  return '0x' + createHash('sha256').update(bytes).digest('hex')
}

// Message an invite-link holder signs (with the invite key) to read the document before joining
export function inviteViewMessage(agreementId, timestamp) {
  return `Smarantic document access\nAgreement: ${agreementId.toLowerCase()}\nTime: ${timestamp}`
}

export function viewAccessMessage(agreementId, kind, index) {
  return `LexChain document access\nAgreement: ${agreementId.toLowerCase()}\nSlot: ${kind}:${index}`
}

// Reads the key ID stored in the first bytes of an encrypted file on IPFS
export async function readKeyIdFromIPFS(cid) {
  try {
    const response = await fetch(`https://${process.env.PINATA_GATEWAY}/ipfs/${cid}`, {
      headers: { Range: 'bytes=0-19' },
    })
    if (!response.ok) return null
    const buf = Buffer.from(await response.arrayBuffer())
    if (buf.length < 20 || buf.subarray(0, 4).toString('utf8') !== 'LXC1') return null
    return buf.subarray(4, 20).toString('hex')
  } catch {
    return null
  }
}

export async function fetchFromGateway(cid) {
  const gateways = [
    process.env.PINATA_GATEWAY && `https://${process.env.PINATA_GATEWAY}/ipfs/${cid}`,
    `https://ipfs.io/ipfs/${cid}`,
    `https://dweb.link/ipfs/${cid}`,
  ].filter(Boolean)

  for (const url of gateways) {
    try {
      const response = await fetch(url)
      if (response.ok) return Buffer.from(await response.arrayBuffer())
    } catch { /* try the next gateway */ }
  }
  throw new Error('Could not load the document from IPFS.')
}
