import { useState, useEffect } from 'react'
import { connectWallet, detectWallets } from './wallets'

const WALLET_OPTIONS = [
  {
    id: 'freighter',
    name: 'Freighter',
    icon: '🚀',
    installUrl: 'https://freighter.app',
  },
  {
    id: 'rabet',
    name: 'Rabet',
    icon: '🐇',
    installUrl: 'https://rabet.io',
  },
  {
    id: 'xbull',
    name: 'xBull',
    icon: '🐂',
    installUrl: 'https://xbull.app',
  },
]

export default function LoginPage({ onConnected }) {
  const [showModal, setShowModal] = useState(false)
  const [connecting, setConnecting] = useState(null) // walletId currently connecting
  const [error, setError] = useState('')
  const [installed, setInstalled] = useState({ freighter: false, rabet: false, xbull: false })
  const [checking, setChecking] = useState(false)

  // Re-check installed wallets every time the modal opens, since
  // extensions can take a moment to inject themselves into the page.
  useEffect(() => {
    if (!showModal) return
    let cancelled = false
    setChecking(true)
    detectWallets().then((result) => {
      if (!cancelled) {
        setInstalled(result)
        setChecking(false)
      }
    })
    return () => {
      cancelled = true
    }
  }, [showModal])

  const handleSelectWallet = async (walletId) => {
    setError('')
    const walletInfo = WALLET_OPTIONS.find((w) => w.id === walletId)

    if (!installed[walletId]) {
      setError(`${walletInfo.name} is not installed. Opening install page...`)
      window.open(walletInfo.installUrl, '_blank')
      return
    }

    setConnecting(walletId)
    try {
      // This call triggers the wallet extension's own popup,
      // which asks the user for permission to connect.
      const result = await connectWallet(walletId)
      onConnected(result)
    } catch (err) {
      setError(err.message || 'Connection failed. Please try again.')
    } finally {
      setConnecting(null)
    }
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <h1 className="login-heading">Live Poll</h1>
        <p className="login-subheading">
          Connect your Stellar wallet to join the live poll and earn reward tokens
        </p>

        <button className="connect-btn" onClick={() => setShowModal(true)}>
          Connect Wallet
        </button>

        {error && <p className="login-error">{error}</p>}
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Choose a wallet</h2>
              <button className="modal-close" onClick={() => setShowModal(false)}>
                ✕
              </button>
            </div>

            <div className="wallet-list">
              {WALLET_OPTIONS.map((wallet) => (
                <button
                  key={wallet.id}
                  className="wallet-option"
                  disabled={connecting !== null || checking}
                  onClick={() => handleSelectWallet(wallet.id)}
                >
                  <span className="wallet-icon">{wallet.icon}</span>
                  <span className="wallet-name">{wallet.name}</span>
                  <span className="wallet-status">
                    {connecting === wallet.id
                      ? 'Connecting...'
                      : checking
                      ? 'Checking...'
                      : installed[wallet.id]
                      ? 'Detected'
                      : 'Not installed'}
                  </span>
                </button>
              ))}
            </div>

            {error && <p className="login-error">{error}</p>}
          </div>
        </div>
      )}
    </div>
  )
}
