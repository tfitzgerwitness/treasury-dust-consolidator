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

## Live Safe{Wallet} Simulation Proof

When loaded inside Safe{Wallet}, the generated multisig batch is independently decoded and verified by Safe's native transaction UI before any signer approves it:

* **Strict Exact-Amount Allowances:** Every ERC-20 `approve()` call is capped to the exact balance selected for consolidation—never `uint256.max` or unlimited allowances.
* **Canonical Spender Verification:** The decoded spender resolves strictly to CoW Protocol's official `GPv2VaultRelayer` (`0xC92E8bdf79f0507f65a392b0ab4667716BFE0110`).
* **Zero Custom Contracts:** The batched call list alternates exclusively between ERC-20 `approve()` calls and `GPv2Settlement: setPreSignature()` calls (`0x9008D19f58AAbD9eD0D60971565AA8510560ab41`).

![Exact-amount ERC-20 allowances in Safe{Wallet}](docs/safe-allowances-preview.png)
![Canonical GPv2VaultRelayer spender and batch action list](docs/safe-batch-actions.png)
![Safe{Wallet} batch simulation and gas details](docs/safe-batch-actions2.png)

> **Note on Safe warnings:** Safe{Wallet} displays a standard informational notice (*"Swap bundled with other actions"*) because token approvals and `setPreSignature` calls are combined into a single atomic multisig batch.

### On-Chain Verification & Audit Sample
* **Unit Tests:** Run `npx vitest run` to verify exact-amount `approve()` and `setPreSignature()` calldata encoding (`src/approve.test.ts`).
* **Sample Sweep Tx:** *(Pending first live test Safe execution)*
* **Sample Audit CSV:** *(Pending upload)*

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