import { Component, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { PrivyProvider } from '@privy-io/react-auth'
import { SmartWalletsProvider } from '@privy-io/react-auth/smart-wallets'
import { WagmiProvider, createConfig } from '@privy-io/wagmi'
import { http } from 'wagmi'
import { base } from 'wagmi/chains'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.jsx'

const config = createConfig({
  chains: [base],
  transports: {
    [base.id]: http(),
  },
})

const queryClient = new QueryClient()

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => { /* app still works without it */ })
  })
}

// Shown instead of a blank page when the app can't start
function StartupError({ title, detail }) {
  return (
    <div style={{ maxWidth: 520, margin: '80px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ fontSize: 22, marginBottom: 10 }}>{title}</h1>
      <p style={{ color: '#555', lineHeight: 1.5 }}>{detail}</p>
    </div>
  )
}

class ErrorBoundary extends Component {
  state = { error: null }
  static getDerivedStateFromError(error) { return { error } }
  render() {
    if (this.state.error) {
      return <StartupError title="Something went wrong" detail={`${this.state.error.message || this.state.error}. Try reloading the page.`} />
    }
    return this.props.children
  }
}

const privyAppId = import.meta.env.VITE_PRIVY_APP_ID

if (!privyAppId) {
  createRoot(document.getElementById('root')).render(
    <StartupError title="Setup needed"
      detail="VITE_PRIVY_APP_ID is not set for this deployment. Add it in Vercel → Settings → Environment Variables (for Production and Preview), then redeploy." />,
  )
} else createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
    <BrowserRouter>
      <PrivyProvider
        appId={privyAppId}
        config={{
          loginMethods: ['email', 'google', 'wallet'],
          appearance: {
            theme: 'light',
            accentColor: '#0f6e56',
            landingHeader: 'Sign in to Smarantic',
          },
          defaultChain: base,
          supportedChains: [base],
          embeddedWallets: {
            ethereum: {
              createOnLogin: 'all-users',
            },
          },
        }}
      >
        <SmartWalletsProvider>
          <QueryClientProvider client={queryClient}>
            <WagmiProvider config={config}>
              <App />
            </WagmiProvider>
          </QueryClientProvider>
        </SmartWalletsProvider>
      </PrivyProvider>
    </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)