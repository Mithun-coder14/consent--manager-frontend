import { getAccessToken } from '@privy-io/react-auth'

async function post(body) {
  const token = await getAccessToken().catch(() => null)
  const response = await fetch('/api/notify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'Could not send the email.')
  return data
}

let statusPromise
export function emailEnabled() {
  statusPromise ||= post({ action: 'status' }).then(r => !!r.enabled).catch(() => false)
  return statusPromise
}

export const emailInvite = (agreementId, email, link) => post({ action: 'invite', agreementId, email, link })

// Fire-and-forget: a failed email must never block signing
export function announce(action, agreementId) {
  emailEnabled().then(on => on && post({ action, agreementId }).catch(err => console.warn('Email not sent:', err.message)))
}
