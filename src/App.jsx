import { useState } from 'react'
import LoginPage from './LoginPage.jsx'
import PollPage from './PollPage.jsx'

export default function App() {
  const [wallet, setWallet] = useState(null) // { provider, publicKey, network }

  const handleConnected = (walletInfo) => {
    setWallet(walletInfo)
  }

  const handleFinish = () => {
    setWallet(null)
  }

  return (
    <div className="app-shell">
      {wallet ? (
        <PollPage wallet={wallet} onFinish={handleFinish} />
      ) : (
        <LoginPage onConnected={handleConnected} />
      )}
    </div>
  )
}
