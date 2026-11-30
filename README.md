# CreatorLoop

**CreatorLoop** is a creator-focused community platform featuring creator discovery, profiles, daily challenges, community activity, leaderboards, and direct **$WIF** tipping on **Robinhood Chain Mainnet**.

Built for the **World Is Flat Hackathon 2026**, CreatorLoop enables borderless creator recognition and engagement through non-custodial Web3 tipping.

**▶ Live app: https://creator-loop-one.vercel.app**

---

## Intended Problem Area (CreatorLoop Scope)

> **Note:** This section describes CreatorLoop's intended problem space and design objectives. It does not represent an official hackathon-issued problem statement.

Traditional creator platforms frequently gate monetization behind high platform take-rates, restrictive payout schedules, geographic barriers, and centralized payment intermediaries. For emerging creators collaborating in sprints or hackathons, peer micro-tipping and direct recognition often face payment processing hurdles or excessive administrative friction.

CreatorLoop explores a solution to this challenge by combining a collaborative creator hub with direct blockchain-based tipping:
- Creators participate in community challenges, share progress, and establish a wallet-linked creator identity.
- Community members and peers can directly recognize creators by sending micro-tips in **$WIF** from their own wallet to the creator's wallet.
- Direct ERC-20 transfers settle on Robinhood Chain Mainnet without intermediary holding funds, requiring native ETH only for network transaction fees.

---

## Implemented Features

Every feature listed below is verified in the current application implementation:

1. **Creator Discovery & Directory:**
   - Explore creator cards with biographies, roles, follower metrics, and avatar styling.
   - Filter creators and challenges by categories: *Design*, *Development*, and *AI & Content*.
   - Search across creators and challenges in real time.
   - Distinct badges distinguishing demo profiles from user-created, wallet-linked creator profiles.

2. **Wallet-Linked Creator Profile Registration:**
   - In-app modal enabling users to register a creator profile (name, handle, role, bio).
   - Automatically binds the creator profile to the user's active, checksummed MetaMask wallet address.
   - Stores user-registered profiles locally in browser storage (`localStorage`) for demonstration.

3. **Community Challenges & Collaborative Sprints (Demonstration Data):**
   - Interactive challenges including *The 7-Day Creator Challenge* and *Global AI Storytellers Sprint*.
   - Pre-seeded challenge entries represent demonstration data to showcase sprint workflows.
   - Filter by status (*Active*, *Ending Soon*, *New*) with countdown timers.
   - Detail modal for inspecting sprint guidelines, milestones, and simulated participation.

4. **Community Activity Feed & Leaderboard (Demonstration Data):**
   - Demonstration activity timeline displaying simulated milestone submissions, creator follows, and sprint participation for presentation purposes.
   - Community leaderboard showcasing ranked creators by community engagement.

5. **Direct On-Chain $WIF Tipping:**
   - **Direct ERC-20 Transfer:** Executes standard `transfer(recipient, amount)` without requiring deposit contracts or token approvals.
   - **Balance & Gas Preflight:** Queries real-time $WIF token balance via the Robinhood Chain public client when the modal opens; checks native ETH balance during preflight to ensure ETH is available for network transaction fees.
   - **Robust Decimal Handling:** Supports leading decimals (e.g., `.5` normalizes to `0.5`) and enforces exact 18-decimal precision.
   - **Review Step:** Displays a confirmation review card before transaction submission with sender, recipient, and amount.
   - **Pre-Flight Simulation:** Simulates the contract call using `simulateContract` and validates that `simulation.result === true` before requesting user confirmation.
   - **MetaMask Account & Chain Verification:** Re-checks `eth_accounts` and `eth_chainId` immediately before invoking `writeContract` to guard against mid-prompt wallet changes.
   - **Transaction State Machine:** Tracks transaction stages: `idle` → `awaiting_signature` → `confirming` → `success` / `reverted` / `pending_timeout`.
   - **Blockscout Link:** Displays direct links to the transaction on Robinhood Chain Blockscout explorer upon broadcast.
   - **Persistence Recovery:** Saves pending transaction details to `localStorage` so confirmation polling resumes seamlessly if the page is reloaded.

---

## Technology Stack

- **Framework:** React 19
- **Language:** TypeScript
- **Build Tool:** Vite 8
- **Web3 Library:** [viem](https://viem.sh/) (v2.57)
- **Supported Wallet:** MetaMask (EIP-1193 standard provider)
- **Target Network:** Robinhood Chain Mainnet

---

## Blockchain Integration

CreatorLoop is integrated with **Robinhood Chain Mainnet** for all on-chain operations.

| Parameter | Value |
| :--- | :--- |
| **Network Name** | Robinhood Chain Mainnet |
| **Chain ID** | `4663` (hex: `0x1237`) |
| **Native Gas Currency** | Ether (ETH) |
| **Public RPC URL** | `https://rpc.mainnet.chain.robinhood.com` |
| **Block Explorer** | [https://robinhoodchain.blockscout.com](https://robinhoodchain.blockscout.com) |
| **Token Name / Symbol** | World is Flat ($WIF) |
| **Token Decimals** | `18` |
| **Verified Token Contract** | [`0x5173b8eA6923c2d40267890D45C46a3480954773`](https://robinhoodchain.blockscout.com/address/0x5173b8eA6923c2d40267890D45C46a3480954773) |
| **Verified Mainnet Transaction** | [`0xe3a0b8576a39469d44a67f0b3a1c8b30aba78e458ac0f420bdf58bbd5f57f0c4`](https://robinhoodchain.blockscout.com/tx/0xe3a0b8576a39469d44a67f0b3a1c8b30aba78e458ac0f420bdf58bbd5f57f0c4) |

---

## Architecture

The application is structured into modular layers:

```
src/
├── App.tsx             # Application state, UI components, modals, and transaction views
├── App.css             # Component styling, layouts, badges, and responsive design
├── services/
│   ├── wallet.ts       # EIP-1193 provider abstraction, Robinhood Chain config, event listeners
│   └── token.ts        # ERC-20 ABI, balance fetchers, simulation, sendWifTip, receipt polling
├── assets/             # Static graphics and icons
└── main.tsx            # React application entry point
```

### Transaction Execution Flow
1. **Balance Query:** When opening the tip modal, `getWifBalance()` queries the Robinhood Chain public client for the sender's live $WIF token balance.
2. **Input Validation:** User enters amount. Leading decimals (`.5`) are normalized to `0.5`, positive amount validated, and parsed with `parseUnits(amount, 18)`. Self-tipping is rejected.
3. **Review Card:** User reviews recipient handle, recipient wallet address, sender wallet address, and tip amount.
4. **Pre-flight Simulation & Gas Check:** Inside `sendWifTip()`, the service estimates gas (with a 20% safety margin) and calls `getNativeEthBalance()` to verify the sender holds sufficient native ETH for network transaction fees. It then simulates the `transfer()` call via `publicClient.simulateContract()` and asserts `simulation.result === true`.
5. **Wallet & Network Re-verification:** Immediately before triggering `writeContract()`, the provider is queried for `eth_accounts` and `eth_chainId` to confirm identity and network.
6. **Execution & Confirmation:** `walletClient.writeContract()` prompts MetaMask. Upon submission, the transaction hash is returned, stored in `localStorage`, and `waitForWifTransferReceipt()` polls for the on-chain receipt.

---

## Local Installation & Setup

### Prerequisites
- [Node.js](https://nodejs.org/) (`20.19+` or `22.12+` recommended)
- [npm](https://www.npmjs.com/)
- [MetaMask](https://metamask.io/) browser extension (only needed for wallet features; the app adds or switches to Robinhood Chain Mainnet using the parameters above)

### 1. Clone & Install Dependencies
```bash
git clone https://github.com/Alafedoyinsola/CreatorLoop.git
cd CreatorLoop
npm install
```

### 2. Start the Local Development Server
```bash
npm run dev
```
The application will be accessible at `http://localhost:5173`.

### 3. Run Linter
```bash
npm run lint
```

### 4. Build for Production
```bash
npm run build
```
The production bundle is generated in the `dist/` directory.

### 5. Preview Production Build
```bash
npm run preview
```

---

## Important Limitations

- **Local Storage for Profiles:** User-created creator profiles are stored in the browser's `localStorage`. They are not synchronized across devices via a decentralized registry or backend server.
- **Demo vs. On-Chain Content:** Featured challenges, activity feed entries, and pre-seeded creator profiles (e.g., Elena Vance, Marcus Chen) are demonstration UI mockups designed to showcase the platform's vision. Only user-initiated $WIF tips execute on the real Robinhood Chain Mainnet.
- **MetaMask & Network Dependency:** While browsing discovery tabs and challenges works in any modern browser, wallet connection, creator profile creation, and tipping require MetaMask connected to Robinhood Chain Mainnet (`4663`) with ETH (for gas) and $WIF tokens.
- **Client-Side Architecture:** The application is a client-side single-page application without a dedicated backend server or hosted database. No environment variables are required.
- **No Automated Tests:** Quality checks are currently limited to ESLint and the TypeScript production build.
