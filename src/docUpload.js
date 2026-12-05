import { uploadToPinata, generateContentHash, fetchFromIPFS, checkFileSize } from './pinata'
import { encryptFile, decryptDocument } from './docCrypto'

/** Hash the original, encrypt it, upload the ciphertext. Returns { cid, hash } */
export async function prepareDocument(file, onProgress) {
  checkFileSize(file)
  const hash = await generateContentHash(file)
  const encrypted = await encryptFile(file)
  const { cid } = await uploadToPinata(encrypted, onProgress)
  return { cid, hash }
}

/** Download + decrypt a document. invite is optional (for people who haven't joined yet) */
export async function loadDocument(cid, agreementId, invite) {
  const response = await fetchFromIPFS(cid)
  return decryptDocument(await response.arrayBuffer(), agreementId, invite)
}

export function documentBlobUrl(buffer) {
  const head = new Uint8Array(buffer.slice(0, 4))
  const isPdf = head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46
  const isZip = head[0] === 0x50 && head[1] === 0x4B
  const type = isPdf
    ? 'application/pdf'
    : isZip
      ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      : 'text/plain'
  return URL.createObjectURL(new Blob([buffer], { type }))
}

/** Opens a document in a new tab. Call directly from a click (avoids popup blockers). */
export async function openDocumentInNewTab(cid, agreementId, invite) {
  const win = window.open('', '_blank')
  try {
    const buffer = await loadDocument(cid, agreementId, invite)
    const url = documentBlobUrl(buffer)
    if (win) win.location.href = url
    else window.open(url, '_blank')
    setTimeout(() => URL.revokeObjectURL(url), 120_000)
  } catch (err) {
    win?.close()
    throw err
  }
}