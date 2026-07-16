import { useState } from 'react'
import { addTrustline } from './wallets'

// Placeholder poll questions — replace with your real questions,
// or fetch them from a backend/live poll service.
const QUESTIONS = [
  {
    id: 'q1',
    text: 'What is the native token of the Stellar network?',
    options: ['ETH', 'XLM', 'BTC', 'SOL'],
    correctIndex: 1,
    points: 10,
  },
  {
    id: 'q2',
    text: 'Which consensus protocol does Stellar use?',
    options: ['Proof of Work', 'Proof of Stake', 'Stellar Consensus Protocol', 'Proof of Authority'],
    correctIndex: 2,
    points: 10,
  },
  {
    id: 'q3',
    text: 'What do you need to hold a custom token on Stellar?',
    options: ['A trustline', 'A validator', 'A smart contract', 'Nothing'],
    correctIndex: 0,
    points: 10,
  },
]

export default function PollPage({ wallet, onFinish }) {
  const [currentIndex, setCurrentIndex] = useState(0)
  const [selected, setSelected] = useState(null)
  const [score, setScore] = useState(0)
  const [answers, setAnswers] = useState([])
  const [finished, setFinished] = useState(false)

  const currentQuestion = QUESTIONS[currentIndex]

  const handleSelect = (index) => {
    if (selected !== null) return // lock after answering
    setSelected(index)

    const isCorrect = index === currentQuestion.correctIndex
    const earnedPoints = isCorrect ? currentQuestion.points : 0

    setScore((prev) => prev + earnedPoints)
    setAnswers((prev) => [
      ...prev,
      { questionId: currentQuestion.id, selected: index, correct: isCorrect, points: earnedPoints },
    ])
  }

  const handleNext = () => {
    if (currentIndex + 1 < QUESTIONS.length) {
      setCurrentIndex((prev) => prev + 1)
      setSelected(null)
    } else {
      setFinished(true)
    }
  }

  if (finished) {
    return (
      <ResultScreen
        wallet={wallet}
        score={score}
        totalPossible={QUESTIONS.reduce((sum, q) => sum + q.points, 0)}
        answers={answers}
        onFinish={onFinish}
      />
    )
  }

  return (
    <div className="poll-page">
      <div className="poll-topbar">
        <span className="poll-wallet-chip">
          {wallet.provider.toUpperCase()} · {wallet.publicKey.slice(0, 4)}...{wallet.publicKey.slice(-4)}
        </span>
        <span className="poll-progress">
          Question {currentIndex + 1} / {QUESTIONS.length}
        </span>
      </div>

      <div className="poll-card">
        <h2 className="poll-question">{currentQuestion.text}</h2>

        <div className="poll-options">
          {currentQuestion.options.map((option, index) => {
            let className = 'poll-option'
            if (selected !== null) {
              if (index === currentQuestion.correctIndex) className += ' correct'
              else if (index === selected) className += ' incorrect'
            }
            return (
              <button
                key={index}
                className={className}
                onClick={() => handleSelect(index)}
                disabled={selected !== null}
              >
                {option}
              </button>
            )
          })}
        </div>

        {selected !== null && (
          <button className="poll-next-btn" onClick={handleNext}>
            {currentIndex + 1 < QUESTIONS.length ? 'Next Question' : 'See Results'}
          </button>
        )}
      </div>

      <div className="poll-score-tracker">Current score: {score} pts</div>
    </div>
  )
}

function ResultScreen({ wallet, score, totalPossible, answers, onFinish }) {
  const [status, setStatus] = useState('idle') // idle | sending | sent | error
  const [txMessage, setTxMessage] = useState('')

  const callDistributeEndpoint = async () => {
    const response = await fetch('/api/distribute-reward', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ publicKey: wallet.publicKey, score, answers }),
    })

    const rawText = await response.text()
    let data
    try {
      data = rawText ? JSON.parse(rawText) : null
    } catch {
      data = null
    }

    if (!data) {
      // This means the /api route returned nothing parseable — almost
      // always because the serverless function isn't actually running
      // (e.g. you're on `npm run dev`, which only serves the frontend,
      // or the function hasn't been deployed/started yet).
      throw new Error(
        'No response from the reward server. If you are running "npm run dev", ' +
          'that only starts the frontend — run "vercel dev" instead (or deploy to ' +
          'Vercel) so /api/distribute-reward is actually served.'
      )
    }

    return { ok: response.ok, data }
  }

  const handleClaimTokens = async () => {
    setStatus('sending')
    setTxMessage('')
    try {
      let { ok, data } = await callDistributeEndpoint()

      // Stellar requires the RECEIVING wallet to opt in to a custom asset
      // via a "trustline" before any payment of that asset can reach it.
      // If the backend reports this is missing, prompt the user's wallet
      // to add the trustline (their own approval popup), then retry.
      if (!ok && data.error === 'MISSING_TRUSTLINE') {
        setTxMessage('Approve the trustline request in your wallet to receive POLL tokens...')
        await addTrustline(wallet.provider, wallet.publicKey, data.assetCode, data.assetIssuer, wallet.network)
        ;({ ok, data } = await callDistributeEndpoint())
      }

      if (!ok) {
        throw new Error(data.error || 'Failed to distribute tokens.')
      }

      setStatus('sent')
      setTxMessage(`${data.amount} ${data.assetCode} sent! Tx hash: ${data.txHash}`)
    } catch (err) {
      setStatus('error')
      setTxMessage(err.message || 'Failed to distribute tokens.')
    }
  }

  return (
    <div className="poll-page">
      <div className="poll-card result-card">
        <h2 className="poll-question">Poll Complete!</h2>
        <p className="result-score">
          You scored <strong>{score}</strong> out of <strong>{totalPossible}</strong> points
        </p>

        <button
          className="connect-btn"
          onClick={handleClaimTokens}
          disabled={status === 'sending' || status === 'sent'}
        >
          {status === 'sending'
            ? 'Sending tokens...'
            : status === 'sent'
            ? 'Tokens Claimed'
            : 'Claim Reward Tokens'}
        </button>

        {txMessage && (
          <p className={status === 'error' ? 'login-error' : 'result-success'}>{txMessage}</p>
        )}

        <button className="poll-restart-btn" onClick={onFinish}>
          Disconnect &amp; Exit
        </button>
      </div>
    </div>
  )
}
