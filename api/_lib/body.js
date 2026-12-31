// Reads a raw binary request body. Vercel parses application/octet-stream into a Buffer;
// fall back to reading the stream ourselves if it did not.
export async function readRawBody(req, maxBytes) {
  if (Buffer.isBuffer(req.body)) return req.body

  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > maxBytes) throw Object.assign(new Error('File is too large.'), { status: 413 })
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}
