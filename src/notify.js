import { getAccessToken } from '@privy-io/react-auth'

/** Best-effort: never blocks or breaks the UI */
export async function notify(agreementId, event, extra = {}) {
  try {
    const token = await getAccessToken()
    await fetch('/api/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ agreementId, event, ...extra }),
    })
  } catch {
    /* notifications are optional */
  }
}