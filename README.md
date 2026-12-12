# Treasury Dust & Yield Consolidator

A non-custodial **Safe{Wallet} App** that enables DAO treasuries and multisig operators to batch-sweep multiple low-value ERC-20 tokens ("dust") into ETH, USDC, or yield-bearing tokens in a single multisig signature.

### Launch App
👉 **[Open in Safe{Wallet}](https://app.safe.global/apps/open?appUrl=https%3A%2F%2Ftreasury-dust-consolidator.netlify.app)**

*(Or visit [treasury-dust-consolidator.netlify.app](https://treasury-dust-consolidator.netlify.app) for standalone overview and launch instructions.)*

### Key Features
- **1-Signature Batch Sweeps:** Combines ERC-20 token approvals and CoW Protocol presign orders into a single Safe batch transaction—eliminating repetitive signer fatigue.
- **MEV-Protected Execution:** All swaps settle natively through CoW Protocol's audited `GPv2Settlement` contracts (`0x9008D19f58AAbD9eD0D60971565AA8510560ab41`), protecting treasury swaps from sandwich attacks and front-running.
- **Accounting & Tax Export:** Generates an immediate, downloadable CSV ledger of swept tokens, amounts, and output proceeds for treasury bookkeeping and tax reconciliation.
- **Multi-Chain Support:** Ethereum Mainnet, Arbitrum, Base, Optimism, Polygon, and Gnosis Chain.

### Security & Architecture
- **100% Non-Custodial:** The application acts purely as a Safe transaction builder. Funds never leave the user's Safe{Wallet} until all required multisig owners sign and execute the batch transaction on-chain.
- **Canonical Settlement:** Uses CoW Protocol's batch auction infrastructure (`setPreSignature`) for deterministic, gasless-execution settlement.
