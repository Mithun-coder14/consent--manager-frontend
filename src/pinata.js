import { PinataSDK } from 'pinata'
import { getAccessToken } from '@privy-io/react-auth'

const GATEWAY = import.meta.env.VITE_PINATA_GATEWAY
export const MAX_UPLOAD_MB = 15
const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024

const pinata = new PinataSDK({ pinataJwt: '', pinataGateway: GATEWAY })

export function ipfsUrl(cid) {
  return GATEWAY ? `https://${GATEWAY}/ipfs/${cid}` : `https://ipfs.io/ipfs/${cid}`
}

const FALLBACK_GATEWAYS = [
  (cid) => ipfsUrl(cid),
  (cid) => `https://ipfs.io/ipfs/${cid}`,
  (cid) => `https://dweb.link/ipfs/${cid}`,
]

export async function fetchFromIPFS(cid) {
  let lastError = null
  for (const build of FALLBACK_GATEWAYS) {
    const url = build(cid)
    try {
      const response = await fetch(url)
      if (response.ok) return response
      lastError = new Error(`${url} → ${response.status}`)
    } catch (err) {
      lastError = err
    }
  }
  throw new Error(`Could not load document from IPFS. Last error: ${lastError?.message}`)
}

export function checkFileSize(file) {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error(`This file is ${(file.size / 1024 / 1024).toFixed(1)} MB. The maximum is ${MAX_UPLOAD_MB} MB.`)
  }
}

async function getSignedUploadUrl() {
  const token = await getAccessToken()
  const response = await fetch('/api/upload-url', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'Could not prepare the upload.')
  return data.url
}

function uploadWithProgress(url, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', url)
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100))
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const cid = JSON.parse(xhr.responseText)?.data?.cid
          cid ? resolve(cid) : reject(new Error('Upload finished but no CID was returned.'))
        } catch {
          reject(new Error('Unexpected response from the upload service.'))
        }
      } else {
        reject(new Error(`Upload failed (${xhr.status}).`))
      }
    }
    xhr.onerror = () => reject(new Error('Network error during upload. Please check your connection.'))
    const form = new FormData()
    form.append('file', file)
    form.append('network', 'public')
    xhr.send(form)
  })
}

/** Uploads an (already encrypted) file. onProgress(percent) is optional. */
export async function uploadToPinata(file, onProgress) {
  checkFileSize(file)
  try {
    const cid = await uploadWithProgress(await getSignedUploadUrl(), file, onProgress)
    return { cid, url: ipfsUrl(cid) }
  } catch (err) {
    // Fallback: Pinata's own SDK (no progress bar, but robust)
    console.warn('Progress upload failed, falling back to SDK:', err)
    const upload = await pinata.upload.public.file(file).url(await getSignedUploadUrl())
    onProgress?.(100)
    return { cid: upload.cid, url: ipfsUrl(upload.cid) }
  }
}

export async function generateContentHash(file) {
  const buffer = await file.arrayBuffer()
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return '0x' + hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
}