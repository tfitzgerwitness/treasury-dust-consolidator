# Treasury Dust & Yield Consolidator

A non-custodial Safe{Wallet} App that enables DAO treasuries to batch-sweep residual ERC-20 tokens into a single target asset in **one multisig signature** using CoW Protocol batch auctions (`GPv2Settlement`), complete with audit-ready CSV exports.

**Live App URL:** `https://treasury-dust-consolidator.netlify.app`

---

## Security Architecture & Trust Model

* **Zero Custom Smart Contracts:** This app is a stateless, client-side payload builder. It does not deploy, proxy, or interact with any custom contracts.
* **Canonical Protocol Contracts Only:** Every generated Safe batch interacts exclusively with official, audited Safe and CoW Protocol contracts:
  * **Safe MultiSend:** `MultiSendCallOnly` (prevents arbitrary `delegatecall` operations inside the batch)
  * **CoW Settlement:** `GPv2Settlement` (`setPreSignature` for gasless/multisig order authorization)
  * **CoW Allowance Manager:** `GPv2VaultRelayer` (the sole spender authorized for ERC-20 `approve()` calls)
* **Strict Exact-Amount Approvals:** Generated `approve()` calls are capped strictly to the exact token balance selected for consolidation—**never** `uint256.max` or unlimited allowances.
* **Verified Token Filtering:** Unverified airdrops and spam tokens are excluded by default using curated token lists (`CoW Protocol`, `CoinGecko`) to prevent reverted batches or phishing contract interactions.
* **Read-Only Audit Exports:** CSV exports are generated locally in the browser for accounting and month-end close; no wallet keys, signatures, or balance histories leave your session.

---

## How to Add to Safe{Wallet}

Because this app runs natively inside the Safe{Wallet} iframe context, open it directly from your Safe dashboard:

1. Open [app.safe.global](https://app.safe.global) and select your Safe account.
2. In the left sidebar, click **Apps**, then switch to the **My custom apps** tab.
3. Click **Add custom Safe App**.
4. Paste the live app URL:
   `https://treasury-dust-consolidator.netlify.app`
5. Confirm the manifest metadata (name, icon, supported networks) and click **Add**.
6. Launch the app from **My custom apps**.

---

## Verified On-Chain Proof

*(Coming soon — replace with your first public sweep transaction)*

* **Network:** `[e.g., Gnosis Chain / Arbitrum One]`
* **Safe Address:** `[0x...]`
* **Batch Transaction Hash:** `[0x...]`
* **Tokens Consolidated:** `[e.g., 3 residual ERC-20 tokens -> USDC in 1 signature]`
* **Sample Audit Export:** `[./docs/sample-export.csv]`

---

## Local Development

```bash
npm install
npm run dev
npm run build