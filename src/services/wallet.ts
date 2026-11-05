import { defineChain, getAddress, isAddress } from 'viem'

/**
 * Robinhood Chain Mainnet Configuration
 */
export const ROBINHOOD_CHAIN_ID = 4663
export const ROBINHOOD_CHAIN_HEX_ID = '0x1237'

export const robinhoodChain = defineChain({
  id: ROBINHOOD_CHAIN_ID,
  name: 'Robinhood Chain',
  nativeCurrency: {
    decimals: 18,
    name: 'Ether',
    symbol: 'ETH',
  },
  rpcUrls: {
    default: {
      http: ['https://rpc.mainnet.chain.robinhood.com'],
    },
  },
  blockExplorers: {
    default: {
      name: 'Robinhood Chain Blockscout',
      url: 'https://robinhoodchain.blockscout.com',
    },
  },
})

/**
 * EIP-1193 Provider Interface for MetaMask
 */
export interface EIP1193Provider {
  isMetaMask?: boolean
  request: (args: { method: string; params?: unknown[] | Record<string, unknown> }) => Promise<unknown>
  on?: (event: string, listener: (...args: unknown[]) => void) => void
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void
  off?: (event: string, listener: (...args: unknown[]) => void) => void
}

declare global {
  interface Window {
    ethereum?: EIP1193Provider & { providers?: EIP1193Provider[] }
  }
}

export interface WalletConnection {
  address: `0x${string}`
  chainId: number
  isRobinhoodChain: boolean
}

/**
 * Get the injected Ethereum provider, targeting MetaMask if multiple providers exist
 */
export function getEthereumProvider(): EIP1193Provider | null {
  if (typeof window === 'undefined') return null
  const eth = window.ethereum
  if (!eth) return null

  // If multiple wallet extensions are installed, locate the MetaMask provider
  if (Array.isArray(eth.providers) && eth.providers.length > 0) {
    const metaMaskProvider = eth.providers.find((p) => Boolean(p.isMetaMask))
    if (metaMaskProvider) {
      return metaMaskProvider
    }
  }

  return eth
}

/**
 * Detect whether MetaMask is available in the browser
 */
export function isMetaMaskAvailable(): boolean {
  const provider = getEthereumProvider()
  if (!provider) return false
  return Boolean(provider.isMetaMask || typeof provider.request === 'function')
}

/**
 * Helper to shorten a 0x address for display
 */
export function shortenAddress(address: string, chars = 4): string {
  if (!isAddress(address)) return address
  const checksummed = getAddress(address)
  return `${checksummed.slice(0, chars + 2)}...${checksummed.slice(-chars)}`
}

/**
 * Request account connection via eth_requestAccounts
 */
export async function connectWallet(): Promise<WalletConnection> {
  const provider = getEthereumProvider()
  if (!provider) {
    throw new Error('MetaMask is not installed. Please install MetaMask to connect your wallet.')
  }

  try {
    const accounts = (await provider.request({
      method: 'eth_requestAccounts',
    })) as string[]

    if (!accounts || accounts.length === 0) {
      throw new Error('No accounts authorized from your wallet.')
    }

    const chainIdHex = (await provider.request({
      method: 'eth_chainId',
    })) as string

    const chainId = parseInt(chainIdHex, 16)
    const formattedAddress = getAddress(accounts[0])

    return {
      address: formattedAddress,
      chainId,
      isRobinhoodChain: chainId === ROBINHOOD_CHAIN_ID,
    }
  } catch (error: unknown) {
    throw new Error(parseWalletError(error), { cause: error })
  }
}

/**
 * Read current wallet state without triggering a prompt (eth_accounts)
 */
export async function getActiveWalletState(): Promise<WalletConnection | null> {
  const provider = getEthereumProvider()
  if (!provider) return null

  try {
    const accounts = (await provider.request({
      method: 'eth_accounts',
    })) as string[]

    if (!accounts || accounts.length === 0) {
      return null
    }

    const chainIdHex = (await provider.request({
      method: 'eth_chainId',
    })) as string

    const chainId = parseInt(chainIdHex, 16)
    const formattedAddress = getAddress(accounts[0])

    return {
      address: formattedAddress,
      chainId,
      isRobinhoodChain: chainId === ROBINHOOD_CHAIN_ID,
    }
  } catch {
    return null
  }
}

/**
 * Request network switch to Robinhood Chain mainnet
 * Fallback to wallet_addEthereumChain if chain is not added (error 4902)
 */
export async function switchNetworkToRobinhood(): Promise<void> {
  const provider = getEthereumProvider()
  if (!provider) {
    throw new Error('MetaMask is not available.')
  }

  try {
    await provider.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: ROBINHOOD_CHAIN_HEX_ID }],
    })
  } catch (switchError: unknown) {
    // 4902 means the chain has not been added to MetaMask
    const err = switchError as { code?: number; message?: string }
    if (err?.code === 4902 || err?.message?.toLowerCase().includes('unrecognized chain')) {
      try {
        await provider.request({
          method: 'wallet_addEthereumChain',
          params: [
            {
              chainId: ROBINHOOD_CHAIN_HEX_ID,
              chainName: robinhoodChain.name,
              nativeCurrency: robinhoodChain.nativeCurrency,
              rpcUrls: [robinhoodChain.rpcUrls.default.http[0]],
              blockExplorerUrls: [robinhoodChain.blockExplorers.default.url],
            },
          ],
        })
      } catch (addError: unknown) {
        throw new Error(parseWalletError(addError), { cause: addError })
      }
    } else {
      throw new Error(parseWalletError(switchError), { cause: switchError })
    }
  }
}

/**
 * Subscribe to accountsChanged and chainChanged events
 * Supports .removeListener() or .off() for cleanup
 * Normalizes accounts with getAddress safely
 */
export function subscribeToWalletEvents(
  onAccountsChange: (accounts: `0x${string}`[]) => void,
  onChainChange: (chainId: number) => void
): () => void {
  const provider = getEthereumProvider()
  if (!provider || typeof provider.on !== 'function') {
    return () => {}
  }

  const handleAccounts = (rawAccounts: unknown) => {
    if (Array.isArray(rawAccounts)) {
      const normalizedAccounts: `0x${string}`[] = []
      for (const account of rawAccounts) {
        if (typeof account === 'string' && isAddress(account)) {
          try {
            normalizedAccounts.push(getAddress(account))
          } catch {
            // Skip invalid address string
          }
        }
      }
      onAccountsChange(normalizedAccounts)
    }
  }

  const handleChain = (chainIdHex: unknown) => {
    if (typeof chainIdHex === 'string') {
      const parsedId = parseInt(chainIdHex, 16)
      onChainChange(parsedId)
    }
  }

  provider.on('accountsChanged', handleAccounts)
  provider.on('chainChanged', handleChain)

  return () => {
    if (typeof provider.removeListener === 'function') {
      provider.removeListener('accountsChanged', handleAccounts)
      provider.removeListener('chainChanged', handleChain)
    } else if (typeof provider.off === 'function') {
      provider.off('accountsChanged', handleAccounts)
      provider.off('chainChanged', handleChain)
    }
  }
}

/**
 * Human-readable error message parser
 */
export function parseWalletError(error: unknown): string {
  if (!error) return 'An unknown wallet error occurred.'
  if (typeof error === 'string') return error

  const err = error as { code?: number | string; message?: string }

  // User rejected request (EIP-1193 code 4001)
  if (err.code === 4001 || err.message?.toLowerCase().includes('user rejected')) {
    return 'Action was rejected by user in MetaMask.'
  }

  // Already pending request (code -32002)
  if (err.code === -32002 || err.message?.toLowerCase().includes('already pending')) {
    return 'A MetaMask request is already pending. Please open your extension to respond.'
  }

  // Chain switch error (code 4902)
  if (err.code === 4902) {
    return 'Robinhood Chain is not configured in MetaMask yet.'
  }

  if (err.message) {
    return err.message
  }

  return 'Failed to complete wallet operation.'
}
