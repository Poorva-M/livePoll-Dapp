// src/wallets.js
// Unified connector for Freighter, Rabet, and xBull Stellar wallets.
//
// IMPORTANT ABOUT DETECTION:
// Browser extension wallets inject their APIs into `window` via a content
// script, which runs AFTER your page's own JS has already started running.
// If you check `window.freighterApi` (etc.) immediately on first render,
// you can get `false` even though the extension is installed, simply
// because it hasn't injected yet. Freighter's own npm package
// (`@stellar/freighter-api`) handles this more reliably than reading the
// raw global, so we use it directly for Freighter. For Rabet/xBull (which
// don't ship a companion npm package), we poll for a short window instead
// of checking once.

import * as freighterApi from '@stellar/freighter-api'

/**
 * Poll for a window global for up to `timeoutMs`, checking every
 * `intervalMs`. Resolves true as soon as it appears, false if it
 * never shows up in time.
 */
function pollForGlobal(key, timeoutMs = 2000, intervalMs = 150) {
  return new Promise((resolve) => {
    const start = Date.now()
    const check = () => {
      if (typeof window !== 'undefined' && window[key]) {
        resolve(true)
        return
      }
      if (Date.now() - start >= timeoutMs) {
        resolve(false)
        return
      }
      setTimeout(check, intervalMs)
    }
    check()
  })
}

/**
 * Check which wallets are installed in the browser.
 * Returns a Promise since Freighter detection is async
 * (via the official API) and the others are polled.
 */
export async function detectWallets() {
  const [freighterInstalled, rabetInstalled, xbullInstalled] = await Promise.all([
    checkFreighterInstalled(),
    pollForGlobal('rabet'),
    pollForGlobal('xBullSDK'),
  ])

  return {
    freighter: freighterInstalled,
    rabet: rabetInstalled,
    xbull: xbullInstalled,
  }
}

/**
 * isConnected() can transiently return false right after a browser/
 * extension restart, before Freighter's content script has fully
 * initialized. Retry a few times with a short delay before giving up.
 */
async function checkFreighterInstalled(retries = 3, delayMs = 300) {
  for (let i = 0; i < retries; i++) {
    const result = await freighterApi.isConnected().catch(() => false)
    if (result) return true
    if (i < retries - 1) await new Promise((r) => setTimeout(r, delayMs))
  }
  return false
}

/**
 * Connect to Freighter wallet using the official @stellar/freighter-api package.
 * Docs: https://docs.freighter.app/
 */
async function connectFreighter() {
  const isInstalled = await freighterApi.isConnected().catch(() => false)

  if (!isInstalled) {
    throw new Error('Freighter extension not found. Please install it from https://freighter.app')
  }

  // requestAccess() opens the Freighter popup and, on approval,
  // resolves directly to the public key string (not a wrapper object).
  let publicKey
  try {
    publicKey = await freighterApi.requestAccess()
  } catch (err) {
    throw new Error(err?.message || 'User rejected Freighter connection request.')
  }

  if (!publicKey || typeof publicKey !== 'string') {
    throw new Error('User rejected Freighter connection request.')
  }

  const network = await freighterApi.getNetwork().catch(() => 'UNKNOWN')

  return {
    provider: 'freighter',
    publicKey,
    network: network || 'UNKNOWN',
  }
}

/**
 * Connect to Rabet wallet.
 * Docs: https://docs.rabet.io/
 */
async function connectRabet() {
  const found = await pollForGlobal('rabet', 1500)
  if (!found) {
    throw new Error('Rabet extension not found. Please install it from https://rabet.io')
  }

  const { rabet } = window

  return new Promise((resolve, reject) => {
    rabet
      .connect()
      .then((result) => {
        if (!result?.publicKey) {
          reject(new Error('User rejected Rabet connection request.'))
          return
        }
        resolve({
          provider: 'rabet',
          publicKey: result.publicKey,
          network: result.network || 'UNKNOWN',
        })
      })
      .catch((err) => {
        reject(new Error(err?.message || 'User rejected Rabet connection request.'))
      })
  })
}

/**
 * Connect to xBull wallet.
 * Docs: https://github.com/Xbull-Wallet/xbull-wallet-connect
 */
async function connectXBull() {
  const found = await pollForGlobal('xBullSDK', 1500)
  if (!found) {
    throw new Error('xBull extension not found. Please install it from https://xbull.app')
  }

  const { xBullSDK } = window

  const result = await xBullSDK.connect({
    canRequestPublicKey: true,
    canRequestSign: true,
  })

  // xBull's SDK has returned different shapes across versions: sometimes
  // a plain string, sometimes { publicKey }, sometimes an array of keys.
  // Normalize whatever comes back into a single string public key.
  let publicKey = null
  if (typeof result === 'string') {
    publicKey = result
  } else if (Array.isArray(result) && typeof result[0] === 'string') {
    publicKey = result[0]
  } else if (result && typeof result.publicKey === 'string') {
    publicKey = result.publicKey
  } else if (result && typeof result.publicKey === 'object' && result.publicKey?.publicKey) {
    publicKey = result.publicKey.publicKey
  }

  if (!publicKey) {
    throw new Error('User rejected xBull connection request.')
  }

  return {
    provider: 'xbull',
    publicKey,
    network: 'UNKNOWN',
  }
}

/**
 * Main entry point: connect to a wallet by id.
 * walletId: 'freighter' | 'rabet' | 'xbull'
 */
export async function connectWallet(walletId) {
  switch (walletId) {
    case 'freighter':
      return connectFreighter()
    case 'rabet':
      return connectRabet()
    case 'xbull':
      return connectXBull()
    default:
      throw new Error(`Unknown wallet: ${walletId}`)
  }
}

/**
 * Prompt the connected wallet to add a trustline for a custom asset,
 * so it's able to receive that asset (e.g. our POLL reward token).
 * This opens the wallet's own approval popup — same as connecting.
 */
export async function addTrustline(walletId, publicKey, assetCode, assetIssuer, network = 'TESTNET') {
  const { TransactionBuilder, Networks, Operation, Asset, BASE_FEE, Horizon } = await import(
    'stellar-sdk'
  )

  const networkPassphrase = network === 'PUBLIC' ? Networks.PUBLIC : Networks.TESTNET
  const horizonUrl =
    network === 'PUBLIC' ? 'https://horizon.stellar.org' : 'https://horizon-testnet.stellar.org'

  const server = new Horizon.Server(horizonUrl)
  const account = await server.loadAccount(publicKey)

  const asset = new Asset(assetCode, assetIssuer)

  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase })
    .addOperation(Operation.changeTrust({ asset }))
    .setTimeout(60)
    .build()

  const signedXdr = await signTransaction(walletId, tx.toXDR(), networkPassphrase)

  const { TransactionBuilder: TB } = await import('stellar-sdk')
  const signedTx = TB.fromXDR(signedXdr, networkPassphrase)

  return server.submitTransaction(signedTx)
}

/**
 * Sign a transaction XDR with the connected wallet.
 * `networkPassphrase` must be the FULL passphrase string (e.g.
 * "Test SDF Network ; September 2015"), not a short label like
 * "TESTNET" — Freighter validates against the real passphrase and
 * will silently refuse to sign if it doesn't recognize the value.
 */
export async function signTransaction(walletId, xdr, networkPassphrase) {
  switch (walletId) {
    case 'freighter': {
      // signTransaction() resolves directly to the signed XDR string.
      return freighterApi.signTransaction(xdr, { networkPassphrase })
    }
    case 'rabet': {
      const { rabet } = window
      const isMainnet = networkPassphrase && networkPassphrase.includes('Public Global')
      const result = await rabet.sign(xdr, isMainnet ? 'mainnet' : 'testnet')
      return result.xdr
    }
    case 'xbull': {
      const { xBullSDK } = window
      const result = await xBullSDK.sign({ xdr, publicKey: undefined, network: networkPassphrase })
      return result
    }
    default:
      throw new Error(`Unknown wallet: ${walletId}`)
  }
}
