import { useState } from 'react'
import { usePrivy } from '@privy-io/react-auth'
import { Routes, Route, useNavigate, useLocation, Link } from 'react-router-dom'
import RegisterBusiness from './components/RegisterBusiness'
import CreateAgreement from './components/CreateAgreement'
import AgreementsList from './components/AgreementsList'
import AgreementView from './components/AgreementView'
import { TermsPage, PrivacyPage } from './components/LegalPages'
import VerifyPage from './components/VerifyPage'
import InstallPrompt from './components/InstallPrompt'
import { useLexWallet } from './useLexWallet'
import { NETWORK } from './contracts/config'
import './index.css'

function Header() {
  const { login, logout, authenticated, user } = usePrivy()
  const { address } = useLexWallet()
  const navigate = useNavigate()
  const [copied, setCopied] = useState(false)

  const displayName = user?.email?.address || user?.google?.email || ''

  const copyAddress = () => {
    if (!address) return
    navigator.clipboard.writeText(address)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="header">
      <div className="header-inner">
        <div style={{ cursor: 'pointer', minWidth: 0 }} onClick={() => navigate('/')}>
          <h1>
            ⚡ LexChain{' '}
            {NETWORK === 'sepolia' && (
              <span className="badge badge-amber" style={{ fontSize: '10px', verticalAlign: 'middle' }}>TESTNET</span>
            )}
          </h1>
          <p className="header-tagline">Agreements on Blockchain — If anyone changes, everyone knows.</p>
        </div>
        {authenticated ? (
          <div className="header-user">
            <div style={{ textAlign: 'right', minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'flex-end' }}>
                <span className="glow-dot"></span>
                <span className="header-email">{displayName}</span>
              </div>
              {address && (
                <span
                  onClick={copyAddress}
                  title="Click to copy"
                  style={{ fontSize: '10px', color: 'var(--text-muted)', fontFamily: 'monospace', cursor: 'pointer' }}
                >
                  {copied ? 'Copied!' : `${address.slice(0, 8)}...${address.slice(-6)}`}
                </span>
              )}
            </div>
            <button className="btn btn-danger" style={{ padding: '6px 12px', fontSize: '12px' }} onClick={logout}>
              Sign out
            </button>
          </div>
        ) : (
          <button className="btn btn-primary" onClick={login}>Get Started</button>
        )}
      </div>
    </div>
  )
}

function Footer() {
  return (
    <div className="footer">
      <Link to="/terms">Terms</Link>
      <span>·</span>
      <Link to="/privacy">Privacy</Link>
      <span>·</span>
      <Link to="/verify">Verify a document</Link>
      <span>·</span>
      <span>Records secured on Base</span>
    </div>
  )
}

function Welcome() {
  const { login } = usePrivy()
  return (
    <div className="empty-state">
      <div className="icon">⚡</div>
      <p style={{ fontSize: '22px', fontWeight: '700', color: 'var(--text)', marginBottom: '8px' }}>
        Welcome to LexChain
      </p>
      <p style={{ marginBottom: '8px', color: 'var(--text-dim)' }}>
        Agreements on Blockchain — If anyone changes, everyone knows.
      </p>
      <p style={{ marginBottom: '24px', fontSize: '13px', color: 'var(--text-muted)' }}>
        Rental agreements · Employment contracts · NDAs · T&Cs · Partnerships
      </p>
      <button className="btn btn-primary" style={{ padding: '12px 32px', fontSize: '15px' }} onClick={login}>
        Get Started — it's free
      </button>
      <p style={{ marginTop: '16px', fontSize: '12px', color: 'var(--text-muted)' }}>
        Sign in with Google or email · No crypto needed
      </p>
    </div>
  )
}

function SignInForAgreement() {
  const { login } = usePrivy()
  return (
    <div className="card" style={{ maxWidth: '420px', margin: '40px auto', textAlign: 'center' }}>
      <p style={{ fontSize: '32px', marginBottom: '16px' }}>📄</p>
      <p style={{ fontSize: '18px', fontWeight: '700', marginBottom: '8px' }}>You've been sent an agreement</p>
      <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '24px' }}>
        Sign in to review it. No crypto or fees needed.
      </p>
      <button className="btn btn-primary" style={{ width: '100%' }} onClick={login}>
        Sign in to continue
      </button>
    </div>
  )
}

function App() {
  const { authenticated, ready } = usePrivy()
  const navigate = useNavigate()
  const location = useLocation()

  const path = location.pathname
  const isAgreementPage = path.startsWith('/agreement/')
  const isPublicPage = path === '/terms' || path === '/privacy' || path.startsWith('/verify')

  const activeTab =
    path.startsWith('/create') ? 'create'
    : path.startsWith('/business') ? 'business'
    : path === '/' ? 'agreements'
    : ''

  if (!ready) {
    return (
      <div className="empty-state" style={{ paddingTop: '120px' }}>
        <p className="pulse">Loading LexChain...</p>
      </div>
    )
  }

  return (
    <div className="app-shell">
      <Header />

      {authenticated && !isAgreementPage && !isPublicPage && (
        <div className="tabs">
          <button className={`tab ${activeTab === 'agreements' ? 'active' : ''}`} onClick={() => navigate('/')}>
            My Agreements
          </button>
          <button className={`tab ${activeTab === 'create' ? 'active' : ''}`} onClick={() => navigate('/create')}>
            + Create
          </button>
          <button className={`tab ${activeTab === 'business' ? 'active' : ''}`} onClick={() => navigate('/business')}>
            Business
          </button>
        </div>
      )}

      <div className="content">
        {isPublicPage ? (
          // Pages anyone can open without signing in
          <Routes>
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/verify" element={<VerifyPage />} />
            <Route path="/verify/:id" element={<VerifyPage />} />
          </Routes>
        ) : !authenticated ? (
          isAgreementPage ? <SignInForAgreement /> : <Welcome />
        ) : (
          <Routes>
            <Route path="/" element={<AgreementsList />} />
            <Route path="/create" element={<CreateAgreement />} />
            <Route path="/business" element={<RegisterBusiness />} />
            <Route path="/agreement/:id" element={<AgreementView />} />
            <Route path="*" element={<AgreementsList />} />
          </Routes>
        )}
      </div>

      <Footer />
      <InstallPrompt />
    </div>
  )
}

export default App