import { PinataSDK } from 'pinata'
import { requireUser } from './_lib/auth.js'
import { readRawBody } from './_lib/body.js'
import { encryptDocument, MAX_DOCUMENT_BYTES } from './_lib/docCrypto.js'

const pinata = new PinataSDK({
  pinataJwt: process.env.PINATA_JWT,
  pinataGateway: process.env.PINATA_GATEWAY,
})

// Encrypts an agreement document and pins only the encrypted bytes to IPFS.
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const user = await requireUser(req, res)
  if (!user) return

  try {
    const plain = await readRawBody(req, MAX_DOCUMENT_BYTES)
    if (!plain.length) return res.status(400).json({ error: 'The file is empty.' })
    if (plain.length > MAX_DOCUMENT_BYTES) {
      return res.status(413).json({ error: 'File is too large. The limit is 4 MB.' })
    }

    const encrypted = encryptDocument(plain)
    const file = new File([encrypted], 'agreement.lxc', { type: 'application/octet-stream' })
    const upload = await pinata.upload.public.file(file).keyvalues({ app: 'smarantic', kind: 'document' })

    return res.status(200).json({ cid: upload.cid })
  } catch (err) {
    console.error('Upload error:', err)
    const status = err.status === 413 ? 413 : 500
    return res.status(status).json({
      error: status === 413 ? 'File is too large. The limit is 4 MB.' : 'Could not upload the document. Please try again.',
    })
  }
}
