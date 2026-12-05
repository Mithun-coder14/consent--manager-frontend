import { Component } from 'react'

class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('LexChain crashed:', error, info)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="empty-state" style={{ paddingTop: '100px' }}>
        <div className="icon">⚠️</div>
        <p style={{ fontSize: '18px', fontWeight: '700', color: 'var(--text)', marginBottom: '8px' }}>Something went wrong</p>
        <p style={{ marginBottom: '20px' }}>Your agreements are safe on the blockchain. Reloading usually fixes this.</p>
        <button className="btn btn-primary" onClick={() => window.location.reload()}>Reload</button>
        <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '16px', fontFamily: 'monospace' }}>
          {String(this.state.error?.message || this.state.error)}
        </p>
      </div>
    )
  }
}

export default ErrorBoundary
