// api/distribute-reward.js
//
// Vercel serverless function. Deploy this file as-is inside an `/api`
// folder at your project root — Vercel auto-detects it as an endpoint
// at POST /api/distribute-reward.
//
// This is the ONLY place that touches the distributor's secret key.
// That key lives in Vercel's environment variables, never in the
// frontend or in git.
//
// Required environment variables (set in Vercel dashboard):
//   STELLAR_NETWORK          = TESTNET
//   ASSET_CODE                = POLL
//   ISSUER_PUBLIC_KEY         = G... (from scripts/setup-token.mjs output)
//   DISTRIBUTOR_PUBLIC_KEY    = G...
//   DISTRIBUTOR_SECRET_KEY    = S...   <-- SENSITIVE, server-side only

import {
  Keypair,
  TransactionBuilder,
  Networks,
  Operation,
  Asset,
  BASE_FEE,
  Horizon,
} from 'stellar-sdk'

const HORIZON_URL = 'https://horizon-testnet.stellar.org'
const server = new Horizon.Server(HORIZON_URL)

// 1 point earned in the poll = 1 POLL token. Adjust as you like.
const POINTS_TO_TOKEN_RATE = 1

// Simple in-memory replay guard for this demo. In production, back this
// with a real database (e.g. a "rewards" table keyed by publicKey + pollId)
// so a user can't repeatedly call this endpoint to drain the distributor.
const alreadyPaidOut = new Set()

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' })
    return
  }

  try {
    const { publicKey, score, answers } = req.body || {}
    console.log('distribute-reward request body:', JSON.stringify(req.body))

    if (!publicKey || typeof publicKey !== 'string' || !publicKey.startsWith('G')) {
      res.status(400).json({ error: 'Invalid or missing publicKey.' })
      return
    }

    if (typeof score !== 'number' || score < 0) {
      res.status(400).json({ error: 'Invalid score.' })
      return
    }

    // --- Server-side score verification ---
    // NEVER trust the score sent from the browser as-is. Recompute it
    // from the submitted answers against your real question bank, so a
    // user can't fake a high score by editing frontend requests.
    const verifiedScore = verifyScore(answers)
    if (verifiedScore !== score) {
      res.status(400).json({
        error: 'Score verification failed. Reported score does not match submitted answers.',
      })
      return
    }

    // --- Replay protection (swap for a real DB in production) ---
    const payoutKey = `${publicKey}`
    if (alreadyPaidOut.has(payoutKey)) {
      res.status(409).json({ error: 'Reward already claimed for this wallet.' })
      return
    }

    const rewardAmount = verifiedScore * POINTS_TO_TOKEN_RATE
    if (rewardAmount <= 0) {
      res.status(400).json({ error: 'No reward earned for this score.' })
      return
    }

    const {
      STELLAR_NETWORK = 'TESTNET',
      ASSET_CODE,
      ISSUER_PUBLIC_KEY,
      DISTRIBUTOR_PUBLIC_KEY,
      DISTRIBUTOR_SECRET_KEY,
    } = process.env

    if (!ASSET_CODE || !ISSUER_PUBLIC_KEY || !DISTRIBUTOR_SECRET_KEY) {
      res.status(500).json({ error: 'Server is missing token configuration.' })
      return
    }

    const networkPassphrase = STELLAR_NETWORK === 'PUBLIC' ? Networks.PUBLIC : Networks.TESTNET
    const rewardAsset = new Asset(ASSET_CODE, ISSUER_PUBLIC_KEY)
    const distributorKeypair = Keypair.fromSecret(DISTRIBUTOR_SECRET_KEY)

    // Check the user has a trustline for this asset already. If not, we
    // can't send it to them — Stellar requires the RECEIVER to opt in to
    // holding a custom asset via a trustline before any payment can land.
    const destinationAccount = await server.loadAccount(publicKey).catch(() => null)
    if (!destinationAccount) {
      res.status(400).json({ error: 'Destination account does not exist on the network.' })
      return
    }

    const hasTrustline = destinationAccount.balances.some(
      (b) => b.asset_code === ASSET_CODE && b.asset_issuer === ISSUER_PUBLIC_KEY
    )

    if (!hasTrustline) {
      res.status(400).json({
        error: 'MISSING_TRUSTLINE',
        message:
          'Your wallet needs to add a trustline for the POLL asset before tokens can be sent. ' +
          'The frontend should prompt you to approve this first.',
        assetCode: ASSET_CODE,
        assetIssuer: ISSUER_PUBLIC_KEY,
      })
      return
    }

    const distributorAccount = await server.loadAccount(DISTRIBUTOR_PUBLIC_KEY)

    const paymentTx = new TransactionBuilder(distributorAccount, {
      fee: BASE_FEE,
      networkPassphrase,
    })
      .addOperation(
        Operation.payment({
          destination: publicKey,
          asset: rewardAsset,
          amount: String(rewardAmount),
        })
      )
      .setTimeout(60)
      .build()

    paymentTx.sign(distributorKeypair)
    const result = await server.submitTransaction(paymentTx)

    alreadyPaidOut.add(payoutKey)

    res.status(200).json({
      success: true,
      txHash: result.hash,
      amount: rewardAmount,
      assetCode: ASSET_CODE,
    })
  } catch (err) {
    console.error('distribute-reward error:', err?.response?.data || err)
    res.status(500).json({ error: err.message || 'Failed to distribute reward.' })
  }
}

/**
 * Recompute the score server-side from submitted answers, using the
 * same question bank as the frontend. Keep this in sync with
 * src/PollPage.jsx's QUESTIONS array (or better: load both from one
 * shared source / database so they can never drift apart).
 */
const QUESTIONS = [
  { id: 'q1', correctIndex: 1, points: 10 },
  { id: 'q2', correctIndex: 2, points: 10 },
  { id: 'q3', correctIndex: 0, points: 10 },
]

function verifyScore(answers) {
  if (!Array.isArray(answers)) return 0
  let total = 0
  for (const answer of answers) {
    const question = QUESTIONS.find((q) => q.id === answer.questionId)
    if (question && answer.selected === question.correctIndex) {
      total += question.points
    }
  }
  return total
}
