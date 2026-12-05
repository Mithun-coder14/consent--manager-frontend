import { useEffect, useState } from 'react'

const DISMISS_KEY = 'lexchain-install-dismissed'

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true

const isIOS = () => /iphone|ipad|ipod/i.test(window.navigator.userAgent)

function InstallPrompt() {
  const [deferred, setDeferred] = useState(null)
  const [show, setShow] = useState(false)
  const [iosHelp, setIosHelp] = useState(false)

  useEffect(() => {
    let dismissed = false
    try { dismissed = localStorage.getItem(DISMISS_KEY) === '1' } catch { /* storage unavailable */ }
    if (isStandalone() || dismissed) return

    // Android / Chrome / Edge: the browser tells us when install is possible
    const onPrompt = (e) => {
      e.preventDefault()
      setDeferred(e)
      setShow(true)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)

    // iPhone: no automatic prompt, so show instructions instead
    if (isIOS()) setShow(true)

    return () => window.removeEventListener('beforeinstallprompt', onPrompt)
  }, [])

  const dismiss = () => {
    try { localStorage.setItem(DISMISS_KEY, '1') } catch { /* storage unavailable */ }
    setShow(false)
  }

  const install = async () => {
    if (deferred) {
      deferred.prompt()
      await deferred.userChoice
      setDeferred(null)
      setShow(false)
    } else if (isIOS()) {
      setIosHelp(true)
    }
  }

  if (!show) return null

  return (
    <div className="install-banner">
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
        <img src="/icons/icon-192.png" alt="" width="36" height="36" style={{ borderRadius: '8px' }} />
        <div style={{ minWidth: 0 }}>
          <p style={{ fontSize: '13px', fontWeight: '600' }}>Install LexChain</p>
          <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            {iosHelp
              ? 'Tap the Share button ⬆️ in Safari, then "Add to Home Screen".'
              : 'Open agreements faster, right from your home screen.'}
          </p>
        </div>
      </div>
      <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
        {!iosHelp && (
          <button className="btn btn-primary" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={install}>Install</button>
        )}
        <button className="btn btn-outline" style={{ padding: '6px 10px', fontSize: '12px' }} onClick={dismiss}>✕</button>
      </div>
    </div>
  )
}

export default InstallPrompt
