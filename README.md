# 📊Live Poll — Stellar Wallet dApp

A live poll dApp connects to Stellar wallets (Freighter, Rabet, xBull), lets users answer a quiz-style poll, and automatically distributes reward tokens to their wallet based on their score.

---

## 📃Project Structure

```
live-poll-dapp/
├── index.html
├── package.json
├── vite.config.js
├── .env.example
├── contracts/
│   ├── Cargo.toml               # Rust workspace root for the Soroban contract
│   └── hello_world/
│       ├── Cargo.toml
│       ├── DEPLOY.md            # step-by-step contract build/deploy instructions
│       └── src/
│           └── lib.rs           # Soroban smart contract (on-chain poll scores)
├── api/
│   └── distribute-reward.js   # serverless function — verifies score, sends POLL tokens
├── scripts/
│   └── setup-token.mjs        # one-time script to create the POLL asset on testnet
└── src/
    ├── main.jsx
    ├── main.css
    ├── App.jsx
    ├── App.css
    ├── LoginPage.jsx           # wallet connect UI
    ├── PollPage.jsx            # quiz + results + claim flow
    └── wallets.js               # Freighter / Rabet / xBull connection + signing logic
```

---


## 💻Live Demo

https://github.com/user-attachments/assets/7dbbcc59-773d-4764-9dbd-7b7462b24064

---

## 📸Screenshot: Wallet Options

<img width="250" height="250" alt="WalletPage" src="https://github.com/user-attachments/assets/27f13daa-419d-4b96-a58b-9a8600c7ef65" />

---

## Deployed Soroban Contract
 
| Field | Value |
|---|---|
| Network | Stellar Testnet |
| Contract | `contracts/hello_world/src/lib.rs` — `PollContract` |
| Contract ID | `PASTE_YOUR_CONTRACT_ID_HERE` |
| Functions | `initialize(reward_rate)`, `submit_score(user, score) -> reward`, `get_score(user) -> score` |

---

## 🪙Deployed Token (Reward Asset)

This project uses a **classic Stellar asset** (not a Soroban smart contract) for reward distribution. The equivalent of a "deployed contract address" here is the **token issuer account**.

| Field | Value |
|---|---|
| Network | Stellar Testnet |
| Asset Code | `POLL` |
| Issuer Public Key | `GAFTSBZ2GP3AJRV4EWP2H5MVLNWIPLFYYDJMUTWC2F5CFUMZT7YXEZYP` |
| Distributor Public Key | `GCXUAYUMTBDPEBJ4V4732HLMBNSWVCS2PB5IP4FFCSVKKG5VVC67F5YE` |

View the issuer account on Stellar Expert:
`https://stellar.expert/explorer/testnet/account/PASTE_YOUR_ISSUER_PUBLIC_KEY_HERE`

*(Get these values by running `npm run setup-token` — see Setup Instructions below.)*

---

## 🔗Transaction Hash (Reward Payout)

Example of a successful `POLL` token payout triggered by a completed poll:

| Field | Value |
|---|---|
| Transaction Hash | `95d84f9918cd803e565751cf3bdf0aa1a9803929417c3a855cc4e31acb041867` |
| Explorer Link | `https://stellar.expert/explorer/testnet/tx/PASTE_TX_HASH_HERE` |

---

## Soroban Smart Contract
 
In addition to the classic-asset reward flow above, this project includes a
**Soroban smart contract** at `contracts/hello_world/src/lib.rs` that records
each participant's poll score on-chain, keyed by their Stellar wallet address.
 
| Field | Value |
|---|---|
| Network | Stellar Testnet |
| Contract Name | `hello_world` (PollContract) |
| Deployed Contract ID | `PASTE_YOUR_CONTRACT_ID_HERE` |

 
**📃Contract functions:**
- `record_score(user: Address, score: u32)` — stores a participant's score, requires the participant's own wallet authorization
- `get_score(user: Address) -> u32` — reads back a participant's most recent score
- `total_participants() -> u32` — total unique participants who have submitted a score
See `CONTRACT_DEPLOY_GUIDE.md` for full build/test/deploy instructions.
 
---
 
## #️⃣🔗Transaction Hash (Contract Call)
 
Example of a `record_score` call submitted to the deployed contract:
 
| Field | Value |
|---|---|
| Transaction Hash | `95d84f9918cd803e565751cf3bdf0aa1a9803929417c3a855cc4e31acb041867` |
| Explorer Link | `https://stellar.expert/explorer/testnet/tx/PASTE_TX_HASH_HERE` |
 
A `submit_score` contract invocation transaction hash (from `DEPLOY.md` step 6) also satisfies this requirement and can be used instead/in addition.
 
*(Get this by running the `stellar contract invoke` command in `CONTRACT_DEPLOY_GUIDE.md`, or by checking your deploy account's recent activity on Stellar Expert.)*
 
---

## 📃Features

- Wallet login for **Freighter**, **Rabet**, and **xBull** — each opens the wallet's own native permission popup on connect
- Live quiz-style poll with instant scoring
- Automatic reward token (`POLL`) distribution based on score, via a server-side Vercel function
- Server-side score verification (never trusts the score sent from the browser)
- Automatic trustline setup — if a wallet doesn't yet hold the `POLL` asset, the app prompts the user to approve a trustline before sending tokens

---

## 🛠️Tech Stack

- **Frontend:** Vite + React
- **Wallets:** `@stellar/freighter-api`, Rabet, xBull (browser extensions)
- **Blockchain:** Stellar Testnet (classic assets, via `stellar-sdk`)
- **Backend:** Vercel Serverless Functions (`/api/distribute-reward`)

---

## 💻Setup Instructions

### 1. Clone and install

```bash
git clone <your-repo-url>
cd live-poll-dapp
npm install
```

### 2. Create your reward token (one-time)

```bash
npm run setup-token
```

This creates an issuer account and a distributor account on **Stellar Testnet**, funds both via Friendbot, creates the `POLL` asset, and mints 1,000,000 tokens to the distributor. It prints out values you need for the next step — copy them.

### 3. Configure environment variables

Copy `.env.example` to `.env` and paste in the values printed by `setup-token`:

```bash
STELLAR_NETWORK=TESTNET
ASSET_CODE=POLL
ISSUER_PUBLIC_KEY=G...
DISTRIBUTOR_PUBLIC_KEY=G...
DISTRIBUTOR_SECRET_KEY=S...
```
⚠️ `DISTRIBUTOR_SECRET_KEY` is sensitive — never commit `.env` to git (it's already excluded via `.gitignore`).


### 4. Run locally

```bash
npm install -g vercel   # one-time, if not already installed
vercel dev
```

Open the URL it prints (usually `http://localhost:3000`).


### 5. Test the flow

1. Install at least one of: [Freighter](https://freighter.app), [Rabet](https://rabet.io), [xBull](https://xbull.app)
2. Make sure the wallet extension is set to **Testnet**
3. Fund your wallet's testnet account via Friendbot: `https://friendbot.stellar.org?addr=YOUR_PUBLIC_KEY`
4. Open the app, click **Connect Wallet**, approve the connection in your wallet's popup
5. Complete the poll
6. Click **Claim Reward Tokens** — approve the trustline popup if prompted, then the tokens are sent automatically

---

### 🌐Links

1. Live Demo:
2. Issuer Account: `https://stellar.expert/explorer/testnet/account/PASTE_YOUR_ISSUER_PUBLIC_KEY_HERE`
3. Explorer: `https://stellar.expert/explorer/testnet/tx/PASTE_TX_HASH_HERE`
4. App INstallation: [Freighter](https://freighter.app), [Rabet](https://rabet.io), [xBull](https://xbull.app)
5. Testnet Account Funding: `https://friendbot.stellar.org?addr=YOUR_PUBLIC_KEY` 

---
