// Aadhaar eSign through a licensed eSign provider (Digio, Leegality, eMudhra, Setu, …).
//
// The feature switches on when ESIGN_PROVIDER names an adapter registered below and that
// adapter's own credentials are set. Until then the app hides every eSign control.
//
// An adapter is an object with four async functions:
//
//   createSignRequest({ pdf, fileName, signers, reference })
//     pdf:       Buffer of the agreement PDF
//     signers:   [{ name, identifier }]  identifier = email or mobile number, as the provider expects
//     reference: the agreement ID, for the provider's records
//     → { requestId }   the provider sends each signer their signing link
//
//   getStatus(requestId)
//     → { state: 'pending' | 'completed' | 'failed' | 'expired', signed: [names who have signed] }
//
//   downloadSigned(requestId)
//     → Buffer of the final PDF carrying every signer's eSign certificate
//
//   isConfigured()
//     → true when the adapter's credentials are present
//
// Fill in an adapter from the provider's API reference (they share it once you have an account),
// add it to PROVIDERS, and set ESIGN_PROVIDER to its key.

const PROVIDERS = {
  // digio: digioAdapter,
}

export function getEsignProvider() {
  const name = process.env.ESIGN_PROVIDER
  const adapter = name && PROVIDERS[name]
  if (!adapter || !adapter.isConfigured()) return null
  return { name, ...adapter }
}
