import { usePrivy } from '@privy-io/react-auth'
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom'
import { lazy, Suspense } from 'react'
import Landing from './components/Landing'
import Icon, { Logo } from './components/Icon'
import './index.css'

// Each screen loads only when it's opened, so the first page appears faster
const AgreementsList = lazy(() => import('./components/AgreementsList'))
const CreateAgreement = lazy(() => import('./components/CreateAgreement'))
const AgreementView = lazy(() => import('./components/AgreementView'))
const RegisterBusiness = lazy(() => import('./components/RegisterBusiness'))

const screenFallback = <div className="empty-state"><p className="pulse">Loading…</p></div>

const NAV = [
  { path: '/', label: 'Agreements', icon: 'list' },
  { path: '/create', label: 'New agreement', short: 'New', icon: 'plus' },
  { path: '/business', label: 'Business profile', short: 'Business', icon: 'building' },
]

function isActive(item, pathname) {
  return item.path === '/' ? pathname === '/' : pathname.startsWith(item.path)
}

function Header() {
  const { login, logout, authenticated, user } = usePrivy()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const email = user?.email?.address || user?.google?.email || ''

  return (
    <header className="header">
      <div className="header-inner">
        <button className="brand" onClick={() => navigate('/')} aria-label="Smarantic home">
          <Logo />
          <span className="brand-name">Smarantic</span>
        </button>

        {authenticated && (
          <nav className="nav" aria-label="Main">
            {NAV.map(item => (
              <button key={item.path} className={`nav-link ${isActive(item, pathname) ? 'active' : ''}`}
                onClick={() => navigate(item.path)}>
                <Icon name={item.icon} size={16} /> {item.label}
              </button>
            ))}
          </nav>
        )}

        {authenticated ? (
          <div className="account">
            <span className="account-email" title={email}>{email}</span>
            <button className="btn btn-ghost btn-sm" onClick={logout} title="Sign out">
              <Icon name="logout" size={16} /> <span className="hide-sm">Sign out</span>
            </button>
          </div>
        ) : (
          <button className="btn btn-primary btn-sm" onClick={login}>Sign in</button>
        )}
      </div>
    </header>
  )
}

function BottomNav() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  return (
    <nav className="bottom-nav" aria-label="Main">
      {NAV.map(item => (
        <button key={item.path} className={`bottom-link ${isActive(item, pathname) ? 'active' : ''}`}
          onClick={() => navigate(item.path)}>
          <Icon name={item.icon} size={22} />
          {item.short || item.label}
        </button>
      ))}
    </nav>
  )
}

function SignInForAgreement() {
  const { login } = usePrivy()
  return (
    <div className="card" style={{ maxWidth: 440, margin: '48px auto', textAlign: 'center', padding: 32 }}>
      <div className="empty-state" style={{ padding: 0 }}>
        <div className="icon"><Icon name="file" size={26} /></div>
      </div>
      <h1 className="page-title" style={{ fontSize: 24 }}>You've been sent an agreement</h1>
      <p className="muted" style={{ margin: '10px 0 24px' }}>
        Sign in with Google or email to read it and sign. It's free, and you don't need crypto or an app.
      </p>
      <button className="btn btn-primary btn-lg btn-block" onClick={login}>Sign in to continue</button>
    </div>
  )
}

function App() {
  const { authenticated, ready, login } = usePrivy()
  const { pathname } = useLocation()
  const isAgreementPage = pathname.startsWith('/agreement/')

  if (!ready) {
    return (
      <div className="empty-state" style={{ paddingTop: 140 }}>
        <Logo size={40} />
        <p className="pulse" style={{ marginTop: 14 }}>Loading Smarantic…</p>
      </div>
    )
  }

  const showLanding = !authenticated && !isAgreementPage

  return (
    <div>
      <Header />

      <main className={`content ${showLanding ? 'wide' : ''}`}>
        {!authenticated ? (
          isAgreementPage ? <SignInForAgreement /> : <Landing onStart={login} />
        ) : (
          <Suspense fallback={screenFallback}>
          <Routes>
            <Route path="/" element={<AgreementsList />} />
            <Route path="/create" element={<CreateAgreement />} />
            <Route path="/business" element={<RegisterBusiness />} />
            <Route path="/agreement/:id" element={<AgreementView />} />
            <Route path="*" element={<AgreementsList />} />
          </Routes>
          </Suspense>
        )}
      </main>

      {authenticated && <BottomNav />}
    </div>
  )
}

export default App
