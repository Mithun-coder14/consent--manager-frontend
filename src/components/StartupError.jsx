import { Component } from 'react'

// Shown instead of a blank page when the app can't start
export function StartupError({ title, detail }) {
  return (
    <div style={{ maxWidth: 520, margin: '80px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ fontSize: 22, marginBottom: 10 }}>{title}</h1>
      <p style={{ color: '#555', lineHeight: 1.5 }}>{detail}</p>
    </div>
  )
}

export class ErrorBoundary extends Component {
  state = { error: null }
  static getDerivedStateFromError(error) { return { error } }
  render() {
    if (this.state.error) {
      return <StartupError title="Something went wrong" detail={`${this.state.error.message || this.state.error}. Try reloading the page.`} />
    }
    return this.props.children
  }
}

