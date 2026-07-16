# Deploying the PollContract to Soroban Testnet

Run these from inside `contracts/hello_world/`.

## 1. Install prerequisites (one-time)

```bash
# Install Rust if you don't have it: https://rustup.rs
rustup target add wasm32-unknown-unknown

# Install the Soroban CLI
cargo install --locked soroban-cli --features opt
```

## 2. Configure a testnet identity (one-time)

```bash
soroban keys generate deployer --network testnet
soroban keys fund deployer --network testnet
```

## 3. Build the contract

```bash
cd contracts/hello_world
soroban contract build
```

This produces a `.wasm` file at:
`target/wasm32-unknown-unknown/release/hello_world.wasm`

## 4. Deploy to testnet

```bash
soroban contract deploy \
  --wasm target/wasm32-unknown-unknown/release/hello_world.wasm \
  --source deployer \
  --network testnet
```

This prints a **Contract ID** — copy it into your README under
"Deployed Contract Address."

## 5. Initialize the contract (one-time)

```bash
soroban contract invoke \
  --id <YOUR_CONTRACT_ID> \
  --source deployer \
  --network testnet \
  -- initialize --reward_rate 1
```

## 6. Call it once to get a transaction hash

```bash
soroban contract invoke \
  --id <YOUR_CONTRACT_ID> \
  --source deployer \
  --network testnet \
  -- submit_score --user <DEPLOYER_ADDRESS> --score 30
```

The CLI output includes a transaction hash — copy that into your README
under "Transaction Hash." You can verify it at:
`https://stellar.expert/explorer/testnet/tx/<TX_HASH>`

You can find your deployer's public address with:

```bash
soroban keys address deployer
```
