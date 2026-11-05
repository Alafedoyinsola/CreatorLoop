import {
  createPublicClient,
  createWalletClient,
  custom,
  http,
  formatUnits,
  getAddress,
  isAddress,
  WaitForTransactionReceiptTimeoutError,
} from 'viem'
import type { TransactionReceipt } from 'viem'
import {
  robinhoodChain,
  ROBINHOOD_CHAIN_ID,
  getEthereumProvider,
  parseWalletError,
} from './wallet'

/**
 * $WIF Token Configuration on Robinhood Chain Mainnet
 */
export const WIF_TOKEN_ADDRESS = getAddress('0x5173b8eA6923c2d40267890D45C46a3480954773')
export const WIF_DEFAULT_DECIMALS = 18

/**
 * Minimal ERC-20 ABI containing only read-only view methods:
 * - name()
 * - symbol()
 * - decimals()
 * - balanceOf(address)
 */
export const ERC20_READ_ABI = [
  {
    name: 'name',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'string' }],
  },
  {
    name: 'symbol',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'string' }],
  },
  {
    name: 'decimals',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint8' }],
  },
  {
    name: 'balanceOf',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
] as const

/**
 * Standard ERC-20 ABI containing read methods and direct transfer:
 * - name()
 * - symbol()
 * - decimals()
 * - balanceOf(address)
 * - transfer(address recipient, uint256 amount) returns (bool)
 */
export const ERC20_ABI = [
  ...ERC20_READ_ABI,
  {
    name: 'transfer',
    type: 'function',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'recipient', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
] as const

/**
 * Read-only Public Client targeting Robinhood Chain Mainnet RPC
 */
export const publicClient = createPublicClient({
  chain: robinhoodChain,
  transport: http(robinhoodChain.rpcUrls.default.http[0]),
})

export interface TokenMetadata {
  name: string
  symbol: string
  decimals: number
  contractAddress: `0x${string}`
  chainId: number
}

export interface WifBalance {
  raw: bigint
  formatted: string
  decimals: number
  symbol: string
  walletAddress: `0x${string}`
}

export interface EthBalance {
  raw: bigint
  formatted: string
  decimals: number
  symbol: string
  walletAddress: `0x${string}`
}

export interface SendWifTipParams {
  senderAddress: string
  recipientAddress: string
  amount: bigint
  tokenAddress?: `0x${string}`
}

export type TipReceiptStatus = 'success' | 'reverted' | 'pending_timeout'

export interface TipReceiptResult {
  status: TipReceiptStatus
  transactionHash: `0x${string}`
  blockNumber?: bigint
  receipt?: TransactionReceipt
  error?: string
}

/**
 * Validate that the caller or active connection is operating on Robinhood Chain Mainnet.
 * Throws an explicit error if an unsupported chainId is provided.
 */
export function validateRobinhoodChain(chainId?: number): void {
  if (chainId !== undefined && chainId !== ROBINHOOD_CHAIN_ID) {
    throw new Error(
      `Unsupported network (Chain ID: ${chainId}). $WIF token service requires Robinhood Chain Mainnet (Chain ID: ${ROBINHOOD_CHAIN_ID}).`
    )
  }
}

/**
 * Read $WIF token metadata (name, symbol, decimals) from Robinhood Chain Mainnet.
 * Rejects unsupported chain configurations and invalid token addresses.
 */
export async function getWifMetadata(
  tokenAddress: `0x${string}` = WIF_TOKEN_ADDRESS,
  chainId?: number
): Promise<TokenMetadata> {
  validateRobinhoodChain(chainId)

  if (!isAddress(tokenAddress)) {
    throw new Error(`Invalid token contract address: ${tokenAddress}`)
  }

  const checksummedToken = getAddress(tokenAddress)

  try {
    const [name, symbol, decimals] = await Promise.all([
      publicClient.readContract({
        address: checksummedToken,
        abi: ERC20_READ_ABI,
        functionName: 'name',
      }),
      publicClient.readContract({
        address: checksummedToken,
        abi: ERC20_READ_ABI,
        functionName: 'symbol',
      }),
      publicClient.readContract({
        address: checksummedToken,
        abi: ERC20_READ_ABI,
        functionName: 'decimals',
      }),
    ])

    return {
      name,
      symbol,
      decimals,
      contractAddress: checksummedToken,
      chainId: ROBINHOOD_CHAIN_ID,
    }
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Unknown RPC error'
    throw new Error(`Failed to read $WIF token metadata from Robinhood Chain: ${msg}`, { cause: error })
  }
}

/**
 * Read the actual $WIF token balance for a given wallet address on Robinhood Chain Mainnet.
 *
 * Requirements met:
 * 1. Validates wallet address and rejects invalid or zero addresses.
 * 2. Rejects unsupported chain configurations.
 * 3. Reads balanceOf() directly from the configured contract.
 * 4. Reads decimals() dynamically from the contract.
 * 5. Formats the balance using viem's formatUnits().
 * 6. Returns both raw bigint and formatted human-readable balance.
 * 7. Handles RPC failures with clear error messages.
 */
export async function getWifBalance(
  walletAddress: string,
  tokenAddress: `0x${string}` = WIF_TOKEN_ADDRESS,
  chainId?: number
): Promise<WifBalance> {
  validateRobinhoodChain(chainId)

  if (!walletAddress || typeof walletAddress !== 'string') {
    throw new Error('A wallet address string is required to read $WIF balance.')
  }

  if (!isAddress(walletAddress)) {
    throw new Error(`Invalid wallet address: ${walletAddress}`)
  }

  const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000'
  if (walletAddress.toLowerCase() === ZERO_ADDRESS) {
    throw new Error('Cannot query token balance for the zero address.')
  }

  const checksummedWallet = getAddress(walletAddress)
  const checksummedToken = getAddress(tokenAddress)

  try {
    const [rawBalance, decimals, symbol] = await Promise.all([
      publicClient.readContract({
        address: checksummedToken,
        abi: ERC20_READ_ABI,
        functionName: 'balanceOf',
        args: [checksummedWallet],
      }),
      publicClient.readContract({
        address: checksummedToken,
        abi: ERC20_READ_ABI,
        functionName: 'decimals',
      }),
      publicClient.readContract({
        address: checksummedToken,
        abi: ERC20_READ_ABI,
        functionName: 'symbol',
      }),
    ])

    const formatted = formatUnits(rawBalance, decimals)

    return {
      raw: rawBalance,
      formatted,
      decimals,
      symbol,
      walletAddress: checksummedWallet,
    }
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Unknown RPC error'
    throw new Error(
      `Failed to read $WIF balance for ${checksummedWallet} on Robinhood Chain: ${msg}`,
      { cause: error }
    )
  }
}

/**
 * Read the native ETH balance for a given wallet address on Robinhood Chain Mainnet.
 * Validates wallet address and rejects invalid or zero addresses.
 */
export async function getNativeEthBalance(
  walletAddress: string,
  chainId?: number
): Promise<EthBalance> {
  validateRobinhoodChain(chainId)

  if (!walletAddress || typeof walletAddress !== 'string') {
    throw new Error('A wallet address string is required to read native ETH balance.')
  }

  if (!isAddress(walletAddress)) {
    throw new Error(`Invalid wallet address: ${walletAddress}`)
  }

  const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000'
  if (walletAddress.toLowerCase() === ZERO_ADDRESS) {
    throw new Error('Cannot query native ETH balance for the zero address.')
  }

  const checksummedWallet = getAddress(walletAddress)

  try {
    const rawBalance = await publicClient.getBalance({
      address: checksummedWallet,
    })

    const formatted = formatUnits(rawBalance, 18)

    return {
      raw: rawBalance,
      formatted,
      decimals: 18,
      symbol: 'ETH',
      walletAddress: checksummedWallet,
    }
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Unknown RPC error'
    throw new Error(
      `Failed to read native ETH balance for ${checksummedWallet} on Robinhood Chain: ${msg}`,
      { cause: error }
    )
  }
}

/**
 * Execute a direct peer-to-peer $WIF ERC-20 transfer on Robinhood Chain Mainnet.
 *
 * Pre-execution Verifications:
 * 1. Recipient address validity (non-empty, checksummed, non-zero).
 * 2. Sender address validity (non-empty, checksummed, non-zero).
 * 3. Self-transfer prevention (sender !== recipient).
 * 4. Amount positivity (> 0n).
 * 5. Token contract validity.
 * 6. MetaMask injected provider availability.
 * 7. Active MetaMask account matches senderAddress.
 * 8. Active MetaMask network matches Robinhood Chain Mainnet (4663).
 * 9. Sufficient $WIF token balance.
 * 10. Sufficient native ETH balance for estimated gas fees.
 * 11. Pre-flight contract simulation via publicClient.simulateContract (ensuring result === true).
 * 12. Final atomic check of MetaMask active account and network immediately before writeContract.
 *
 * Submission:
 * - walletClient.writeContract triggers MetaMask prompt.
 * - Returns transaction hash (0x${string}).
 */
export async function sendWifTip(params: SendWifTipParams): Promise<`0x${string}`> {
  const { senderAddress, recipientAddress, amount, tokenAddress = WIF_TOKEN_ADDRESS } = params

  // 1. Validate recipient
  if (!recipientAddress || typeof recipientAddress !== 'string' || !isAddress(recipientAddress)) {
    throw new Error(`Invalid recipient payout address: ${recipientAddress}`)
  }
  const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000'
  if (recipientAddress.toLowerCase() === ZERO_ADDRESS) {
    throw new Error('Cannot transfer tokens to the zero address.')
  }
  const checksummedRecipient = getAddress(recipientAddress)

  // 2. Validate sender
  if (!senderAddress || typeof senderAddress !== 'string' || !isAddress(senderAddress)) {
    throw new Error(`Invalid sender wallet address: ${senderAddress}`)
  }
  if (senderAddress.toLowerCase() === ZERO_ADDRESS) {
    throw new Error('Cannot transfer tokens from the zero address.')
  }
  const checksummedSender = getAddress(senderAddress)

  // 3. Prevent self-tipping
  if (checksummedSender.toLowerCase() === checksummedRecipient.toLowerCase()) {
    throw new Error('Self-tipping is not supported: sender and recipient addresses are identical.')
  }

  // 4. Validate amount is positive
  if (typeof amount !== 'bigint' || amount <= 0n) {
    throw new Error('Tip amount must be a positive BigInt greater than 0.')
  }

  // 5. Validate token contract address
  if (!isAddress(tokenAddress)) {
    throw new Error(`Invalid token contract address: ${tokenAddress}`)
  }
  const checksummedToken = getAddress(tokenAddress)

  // 6. Verify MetaMask injected provider
  const provider = getEthereumProvider()
  if (!provider) {
    throw new Error('MetaMask is not available. Please install or enable MetaMask to send tips.')
  }

  // 7. Verify active MetaMask account matches intended sender
  let accounts: string[]
  try {
    accounts = (await provider.request({ method: 'eth_accounts' })) as string[]
  } catch (error: unknown) {
    throw new Error('Failed to verify active account in MetaMask.', { cause: error })
  }

  if (!accounts || accounts.length === 0) {
    throw new Error('No active account connected in MetaMask. Please connect and unlock your wallet.')
  }

  const activeAccount = getAddress(accounts[0])
  if (activeAccount.toLowerCase() !== checksummedSender.toLowerCase()) {
    throw new Error(
      `Active MetaMask account (${activeAccount}) does not match intended sender address (${checksummedSender}). Please switch accounts in MetaMask.`
    )
  }

  // 8. Verify active MetaMask network is Robinhood Chain Mainnet (4663)
  let chainIdHex: string
  try {
    chainIdHex = (await provider.request({ method: 'eth_chainId' })) as string
  } catch (error: unknown) {
    throw new Error('Failed to verify active network in MetaMask.', { cause: error })
  }

  const activeChainId = parseInt(chainIdHex, 16)
  if (activeChainId !== ROBINHOOD_CHAIN_ID) {
    throw new Error(
      `MetaMask is currently on Chain ID ${activeChainId}. Robinhood Chain Mainnet (Chain ID: ${ROBINHOOD_CHAIN_ID}) is required to tip $WIF. Please switch networks in MetaMask.`
    )
  }

  // 9. Verify sender has sufficient $WIF token balance
  try {
    const rawBalance = await publicClient.readContract({
      address: checksummedToken,
      abi: ERC20_ABI,
      functionName: 'balanceOf',
      args: [checksummedSender],
    })

    if (rawBalance < amount) {
      const decimals = await publicClient.readContract({
        address: checksummedToken,
        abi: ERC20_ABI,
        functionName: 'decimals',
      })
      const avail = formatUnits(rawBalance, decimals)
      const req = formatUnits(amount, decimals)
      throw new Error(
        `Insufficient $WIF balance. Available: ${avail} $WIF, required: ${req} $WIF.`
      )
    }
  } catch (balanceError: unknown) {
    if (balanceError instanceof Error && balanceError.message.includes('Insufficient $WIF balance')) {
      throw balanceError
    }
    const msg = balanceError instanceof Error ? balanceError.message : 'Unknown balance error'
    throw new Error(`Failed to verify $WIF balance for sender: ${msg}`, { cause: balanceError })
  }

  // 10. Verify sender has sufficient native ETH for network gas
  try {
    const [senderEthBalance, gasPrice] = await Promise.all([
      publicClient.getBalance({ address: checksummedSender }),
      publicClient.getGasPrice(),
    ])

    let estimatedGas: bigint
    try {
      estimatedGas = await publicClient.estimateContractGas({
        address: checksummedToken,
        abi: ERC20_ABI,
        functionName: 'transfer',
        args: [checksummedRecipient, amount],
        account: checksummedSender,
      })
    } catch {
      // Conservative fallback for standard ERC-20 transfer
      estimatedGas = 100_000n
    }

    // Include 20% safety buffer for gas fluctuations
    const bufferedGas = (estimatedGas * 120n) / 100n
    const estimatedGasFeeWei = bufferedGas * gasPrice

    if (senderEthBalance < estimatedGasFeeWei) {
      const availEth = formatUnits(senderEthBalance, 18)
      const reqEth = formatUnits(estimatedGasFeeWei, 18)
      throw new Error(
        `Insufficient native ETH on Robinhood Chain for network gas fees. Estimated preflight requirement (including a 20% safety buffer): ~${reqEth} ETH; Available: ${availEth} ETH. Note: MetaMask determines the final transaction gas requirements and fee upon signing. Please fund your wallet with native ETH.`
      )
    }
  } catch (gasError: unknown) {
    if (gasError instanceof Error && gasError.message.includes('Insufficient native ETH')) {
      throw gasError
    }
    const msg = gasError instanceof Error ? gasError.message : 'Unknown gas verification error'
    throw new Error(`Failed to verify native ETH gas balance: ${msg}`, { cause: gasError })
  }

  // 11. Pre-flight simulation
  let simulationRequest
  try {
    const simulation = await publicClient.simulateContract({
      address: checksummedToken,
      abi: ERC20_ABI,
      functionName: 'transfer',
      args: [checksummedRecipient, amount],
      account: checksummedSender,
    })

    if (simulation.result !== true) {
      throw new Error(
        'Transaction pre-flight simulation failed: contract transfer function returned false.'
      )
    }

    simulationRequest = simulation.request
  } catch (simError: unknown) {
    if (simError instanceof Error && simError.message.includes('simulation failed:')) {
      throw simError
    }
    const msg = simError instanceof Error ? simError.message : 'Contract simulation failed'
    throw new Error(`Transaction pre-flight simulation failed: ${msg}`, { cause: simError })
  }

  // 12. Final MetaMask account and network verification immediately before writeContract
  let finalAccounts: string[]
  let finalChainIdHex: string
  try {
    const [accountsRes, chainRes] = await Promise.all([
      provider.request({ method: 'eth_accounts' }),
      provider.request({ method: 'eth_chainId' }),
    ])
    finalAccounts = accountsRes as string[]
    finalChainIdHex = chainRes as string
  } catch (providerError: unknown) {
    throw new Error(
      'Failed to re-verify MetaMask account and network prior to signing. Transaction cancelled.',
      { cause: providerError }
    )
  }

  if (!finalAccounts || finalAccounts.length === 0) {
    throw new Error(
      'No active account connected in MetaMask. Please unlock and connect your wallet before signing.'
    )
  }

  const currentAuthorizedAccount = getAddress(finalAccounts[0])
  if (currentAuthorizedAccount.toLowerCase() !== checksummedSender.toLowerCase()) {
    throw new Error(
      `MetaMask active account changed to ${currentAuthorizedAccount} prior to signing. Expected ${checksummedSender}. Transaction cancelled.`
    )
  }

  const currentActiveChainId = parseInt(finalChainIdHex, 16)
  if (currentActiveChainId !== ROBINHOOD_CHAIN_ID) {
    throw new Error(
      `MetaMask network changed to chain ID ${currentActiveChainId} prior to signing. Robinhood Chain Mainnet (Chain ID: ${ROBINHOOD_CHAIN_ID}) is required. Transaction cancelled.`
    )
  }

  // 13. Submit transaction via MetaMask wallet client
  try {
    const walletClient = createWalletClient({
      account: checksummedSender,
      chain: robinhoodChain,
      transport: custom(provider),
    })

    const txHash = await walletClient.writeContract(simulationRequest)
    return txHash
  } catch (writeError: unknown) {
    const parsed = parseWalletError(writeError)
    throw new Error(`Failed to broadcast $WIF tip via MetaMask: ${parsed}`, { cause: writeError })
  }
}

/**
 * Wait for a $WIF tip transaction receipt on Robinhood Chain Mainnet.
 *
 * Characteristics:
 * - Polls for transaction receipt with confirmations: 1.
 * - Distinguishes:
 *   - 'success': Transaction included and confirmed successfully.
 *   - 'reverted': Transaction was included but reverted on-chain.
 *   - 'pending_timeout': Timeout reached without confirmation; preserves hash and reports pending.
 * - NEVER automatically rebroadcasts or retries submission.
 */
export async function waitForWifTransferReceipt(
  transactionHash: `0x${string}`,
  timeoutMs: number = 60_000
): Promise<TipReceiptResult> {
  if (!transactionHash || !transactionHash.startsWith('0x')) {
    throw new Error('A valid transaction hash (0x...) is required to wait for confirmation.')
  }

  try {
    const receipt = await publicClient.waitForTransactionReceipt({
      hash: transactionHash,
      confirmations: 1,
      timeout: timeoutMs,
    })

    if (receipt.status === 'reverted') {
      return {
        status: 'reverted',
        transactionHash,
        blockNumber: receipt.blockNumber,
        receipt,
        error: `Transaction reverted on Robinhood Chain at block ${receipt.blockNumber.toString()}.`,
      }
    }

    return {
      status: 'success',
      transactionHash,
      blockNumber: receipt.blockNumber,
      receipt,
    }
  } catch (error: unknown) {
    if (
      error instanceof WaitForTransactionReceiptTimeoutError ||
      (error instanceof Error && error.message.toLowerCase().includes('timed out'))
    ) {
      return {
        status: 'pending_timeout',
        transactionHash,
        error:
          'Transaction confirmation timed out. The transaction was broadcast to Robinhood Chain but not yet confirmed within the timeout window. Check Robinhood Chain explorer before retrying.',
      }
    }

    const msg = error instanceof Error ? error.message : 'Unknown error while waiting for transaction receipt'
    throw new Error(`Failed to retrieve receipt for transaction ${transactionHash}: ${msg}`, { cause: error })
  }
}
