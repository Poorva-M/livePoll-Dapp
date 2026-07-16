// scripts/setup-token.mjs
//
// Run this ONCE to set up your reward token on Stellar Testnet.
//
// Usage:
//   node scripts/setup-token.mjs
//
// It will:
//   1. Generate an ISSUER keypair (mints the token)
//   2. Generate a DISTRIBUTOR keypair (holds tokens, pays them out to users)
//   3. Fund both accounts via Testnet Friendbot
//   4. Create a trustline from distributor -> issuer for asset "POLL"
//   5. Issuer sends a large supply of POLL tokens to the distributor
//   6. Print out the .env values you need to paste into your backend
//
// SAVE THE PRINTED SECRET KEYS SOMEWHERE SAFE. Do not commit them to git.

import {
  Keypair,
  TransactionBuilder,
  Networks,
  Operation,
  Asset,
  BASE_FEE,
} from 'stellar-sdk'
import { Horizon } from 'stellar-sdk'

const HORIZON_URL = 'https://horizon-testnet.stellar.org'
const server = new Horizon.Server(HORIZON_URL)
const ASSET_CODE = 'POLL'
const INITIAL_SUPPLY = '1000000' // 1,000,000 POLL tokens minted to distributor

async function fundAccount(publicKey) {
  const res = await fetch(`https://friendbot.stellar.org?addr=${publicKey}`)
  if (!res.ok) {
    throw new Error(`Friendbot funding failed for ${publicKey}`)
  }
  console.log(`Funded ${publicKey}`)
}

async function main() {
  console.log('Generating keypairs...')
  const issuer = Keypair.random()
  const distributor = Keypair.random()

  console.log('Issuer public key:    ', issuer.publicKey())
  console.log('Distributor public key:', distributor.publicKey())

  console.log('\nFunding both accounts via Friendbot (testnet only)...')
  await fundAccount(issuer.publicKey())
  await fundAccount(distributor.publicKey())

  // Wait a moment for ledger to settle
  await new Promise((r) => setTimeout(r, 2000))

  const pollAsset = new Asset(ASSET_CODE, issuer.publicKey())

  console.log('\nCreating trustline (distributor -> issuer) and minting supply...')
  const distributorAccount = await server.loadAccount(distributor.publicKey())

  const trustTx = new TransactionBuilder(distributorAccount, {
    fee: BASE_FEE,
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(
      Operation.changeTrust({
        asset: pollAsset,
        limit: '10000000',
      })
    )
    .setTimeout(60)
    .build()

  trustTx.sign(distributor)
  await server.submitTransaction(trustTx)
  console.log('Trustline established.')

  const issuerAccount = await server.loadAccount(issuer.publicKey())

  const mintTx = new TransactionBuilder(issuerAccount, {
    fee: BASE_FEE,
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(
      Operation.payment({
        destination: distributor.publicKey(),
        asset: pollAsset,
        amount: INITIAL_SUPPLY,
      })
    )
    .setTimeout(60)
    .build()

  mintTx.sign(issuer)
  await server.submitTransaction(mintTx)
  console.log(`Minted ${INITIAL_SUPPLY} ${ASSET_CODE} to distributor.`)

  console.log('\n=========================================')
  console.log('SETUP COMPLETE. Add these to your .env file')
  console.log('(and to your Vercel project environment variables):')
  console.log('=========================================\n')
  console.log(`STELLAR_NETWORK=TESTNET`)
  console.log(`ASSET_CODE=${ASSET_CODE}`)
  console.log(`ISSUER_PUBLIC_KEY=${issuer.publicKey()}`)
  console.log(`DISTRIBUTOR_PUBLIC_KEY=${distributor.publicKey()}`)
  console.log(`DISTRIBUTOR_SECRET_KEY=${distributor.secret()}`)
  console.log('\nKeep ISSUER secret key safe offline too (not needed by the server after setup):')
  console.log(`ISSUER_SECRET_KEY=${issuer.secret()}`)
  console.log('\n⚠️  Never commit these secret keys to git or expose them in frontend code.')
}

main().catch((err) => {
  console.error('Setup failed:', err)
  process.exit(1)
})
