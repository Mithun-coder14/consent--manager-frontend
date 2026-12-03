import { getAccessToken } from '@privy-io/react-auth'
import { privateKeyToAccount } from 'viem/accounts'

const MAGIC = 'LXC1'
const HEADER_SIZE = 4 + 16 + 12 // magic + keyId + IV

const hexToBytes = (hex) => Uint8Array.from(hex.match(/.{2}/g).map(b => parseInt(b, 16)))
const bytesToHex = (bytes) => Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('')

export function viewAccessMessage(agreementId, kind, index) {
  return `LexChain document access\nAgreement: ${agreementId.toLowerCase()}\nSlot: ${kind}:${index}`
}

async function callKeyApi(body) {
  const token = await getAccessToken()
  const response = await fetch('/api/doc-key', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || `Key request failed (${response.status})`)
  return data
}

async function importKey(base64) {
  const raw = Uint8Array.from(atob(base64), c => c.charCodeAt(0))
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

/** Encrypts a file before upload. Returns a new File containing only ciphertext. */
export async function encryptFile(file) {
  const { keyId, key } = await callKeyApi({ action: 'new' })
  const cryptoKey = await importKey(key)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, cryptoKey, await file.arrayBuffer())

  const header = new Uint8Array(HEADER_SIZE)
  header.set(new TextEncoder().encode(MAGIC), 0)
  header.set(hexToBytes(keyId), 4)
  header.set(iv, 20)

  return new File([header, new Uint8Array(ciphertext)], `${file.name}.lxc`, { type: 'application/octet-stream' })
}

export function isEncrypted(buffer) {
  return new TextDecoder().decode(new Uint8Array(buffer.slice(0, 4))) === MAGIC
}

/**
 * Decrypts a downloaded document. Older, unencrypted documents are returned unchanged.
 * invite (optional): { kind: 'party' | 'member', index, privateKey } — for invitees who haven't joined yet
 */
export async function decryptDocument(buffer, agreementId, invite) {
  if (!isEncrypted(buffer)) return buffer

  const bytes = new Uint8Array(buffer)
  const keyId = bytesToHex(bytes.slice(4, 20))
  const iv = bytes.slice(20, HEADER_SIZE)

  let inviteProof
  if (invite?.privateKey) {
    const signature = await privateKeyToAccount(invite.privateKey).signMessage({
      message: viewAccessMessage(agreementId, invite.kind, invite.index),
    })
    inviteProof = { kind: invite.kind, index: invite.index, signature }
  }

  const { key } = await callKeyApi({ action: 'get', agreementId, keyId, inviteProof })
  const cryptoKey = await importKey(key)
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv }, cryptoKey, bytes.slice(HEADER_SIZE))
}