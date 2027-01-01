import { StrictMode } from 'react'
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
import { ErrorBoundary, StartupError } from './components/StartupError.jsx'

// Set VITE_BASE_RPC_URL to a dedicated Base endpoint (Alchemy, QuickNode, Coinbase CDP) for faster reads
const rpcUrl = import.meta.env.VITE_BASE_RPC_URL || undefined

const config = createConfig({
  chains: [base],
  // Many getAgreement reads on one screen go out as a single request
  batch: { multicall: true },
  transports: {
    [base.id]: http(rpcUrl, { batch: true }),
  },
})

const queryClient = new QueryClient()

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => { /* app still works without it */ })
  })
}

// Tolerate stray quotes or whitespace from copy-pasting the value into Vercel
const privyAppId = (import.meta.env.VITE_PRIVY_APP_ID || '').trim().replace(/^['"]|['"]$/g, '')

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