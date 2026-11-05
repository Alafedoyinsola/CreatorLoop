import { useState, useId, useEffect, useRef, useCallback } from 'react'
import { getAddress, isAddress, parseUnits, formatUnits } from 'viem'
import './App.css'
import {
  isMetaMaskAvailable,
  connectWallet,
  getActiveWalletState,
  switchNetworkToRobinhood,
  subscribeToWalletEvents,
  shortenAddress,
  parseWalletError,
  ROBINHOOD_CHAIN_ID,
  robinhoodChain,
} from './services/wallet'
import {
  getWifBalance,
  WIF_DEFAULT_DECIMALS,
  sendWifTip,
  waitForWifTransferReceipt,
} from './services/token'
import type { WifBalance, TipReceiptResult } from './services/token'

/**
 * Type Definitions
 */
type NavItemId = 'discover' | 'challenges' | 'creators' | 'leaderboard' | 'settings'

type TipTxStage =
  | 'idle'
  | 'awaiting_signature'
  | 'confirming'
  | 'success'
  | 'reverted'
  | 'pending_timeout'

interface StoredPendingTip {
  hash: `0x${string}`
  recipientName: string
  recipientHandle: string
  recipientAddress: `0x${string}`
  senderAddress: `0x${string}`
  amount: string
  timestamp: number
}

const STORAGE_PENDING_TIP = 'creatorloop_pending_wif_tip'

function getStoredPendingTip(): StoredPendingTip | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(STORAGE_PENDING_TIP)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function saveStoredPendingTip(tip: StoredPendingTip | null) {
  if (typeof window === 'undefined') return
  try {
    if (tip) {
      localStorage.setItem(STORAGE_PENDING_TIP, JSON.stringify(tip))
    } else {
      localStorage.removeItem(STORAGE_PENDING_TIP)
    }
  } catch {
    // Ignore storage quota errors
  }
}

interface Challenge {
  id: string
  title: string
  creator: string
  creatorHandle: string
  description: string
  participants: number
  status: 'Active' | 'Ending Soon' | 'New'
  category: 'Design' | 'Development' | 'AI & Content'
  daysLeft: number
  hasJoined: boolean
  demoParticipationInfo: string
  details: string
}

interface Creator {
  id: string
  name: string
  handle: string
  role: string
  bio: string
  followers: number
  avatarInitials: string
  avatarGradient: string
  isFollowing: boolean
  walletAddress?: `0x${string}`
  ownerAddress?: `0x${string}`
  isUserOwned?: boolean
  isDemo?: boolean
}

interface ActivityItem {
  id: string
  actor: string
  avatarInitials: string
  action: string
  target: string
  time: string
}

interface NotificationItem {
  id: string
  title: string
  text: string
  time: string
  isRead: boolean
}

/**
 * Initial Demonstration Data
 * Note: All metrics, numbers, and activity entries represent demo data
 * for the World Is Flat Hackathon presentation.
 */
const INITIAL_FEATURED_CHALLENGE: Challenge = {
  id: 'featured-1',
  title: 'The 7-Day Creator Challenge',
  creator: 'Elena Vance & CreatorLoop Foundation',
  creatorHandle: '@elenavance',
  description:
    'A high-intensity, week-long creative sprint where global builders, designers, and storytellers prototype and ship a creator-first project in public. Share daily progress logs, receive peer reviews, and showcase your finished demo.',
  participants: 1420,
  status: 'Active',
  category: 'Development',
  daysLeft: 4,
  hasJoined: false,
  demoParticipationInfo: '1,420 registered creators · 4 days remaining · Milestone: Prototype submission',
  details:
    'This challenge is the flagship hackathon showcase for CreatorLoop. Over 7 consecutive days, participants document their creative process, exchange feedback across global timezones, and submit a final demo video. (Demo milestone: Day 4 Prototype Submission active).',
}

const INITIAL_CHALLENGES: Challenge[] = [
  {
    id: 'challenge-1',
    title: 'Global AI Storytellers Sprint',
    creator: 'Maya Lin',
    creatorHandle: '@mayalin',
    description:
      'Write and illustrate an interactive multimedia story using generative tools and community feedback.',
    participants: 864,
    status: 'Active',
    category: 'AI & Content',
    daysLeft: 6,
    hasJoined: false,
    demoParticipationInfo: '864 registered creators · 6 days remaining',
    details:
      'Explore multimodal storytelling combining AI text generation, concept illustrations, and audio voiceover. Submissions are peer-reviewed on narrative depth and creative execution.',
  },
  {
    id: 'challenge-2',
    title: 'Decentralized UI Design System',
    creator: 'Julian Ortiz',
    creatorHandle: '@julianui',
    description:
      'Craft high-fidelity dark-mode design components for cross-border creator applications.',
    participants: 620,
    status: 'Ending Soon',
    category: 'Design',
    daysLeft: 1,
    hasJoined: false,
    demoParticipationInfo: '620 registered creators · Ending in 24 hours',
    details:
      'Focuses on accessibility, responsive component grids, and frictionless community flows. Deliverables include component specs and Figma or CSS tokens.',
  },
  {
    id: 'challenge-3',
    title: 'Open Source Video Micro-Docs',
    creator: 'Sofia Patel',
    creatorHandle: '@sofiacodes',
    description:
      'Produce 90-second educational videos explaining open-source protocols and creative workflows.',
    participants: 312,
    status: 'New',
    category: 'Development',
    daysLeft: 11,
    hasJoined: false,
    demoParticipationInfo: '312 registered creators · 11 days remaining',
    details:
      'Short-form educational micro-documentaries that make intricate creator platforms accessible to newcomers. Community votes determine the top 5 highlights.',
  },
]

const USER_CREATORS_STORAGE_KEY = 'creatorloop_user_creators'
const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000'

const AVATAR_GRADIENTS = [
  'linear-gradient(135deg, #00e599 0%, #059669 100%)',
  'linear-gradient(135deg, #38bdf8 0%, #1d4ed8 100%)',
  'linear-gradient(135deg, #c084fc 0%, #7e22ce 100%)',
  'linear-gradient(135deg, #f59e0b 0%, #b45309 100%)',
  'linear-gradient(135deg, #ec4899 0%, #be185d 100%)',
  'linear-gradient(135deg, #10b981 0%, #047857 100%)',
]

function generateInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'CL'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function getAvatarGradient(seed: string): string {
  let hash = 0
  for (let i = 0; i < seed.length; i++) {
    hash = (hash << 5) - hash + seed.charCodeAt(i)
    hash |= 0
  }
  const index = Math.abs(hash) % AVATAR_GRADIENTS.length
  return AVATAR_GRADIENTS[index]
}

function loadStoredUserCreators(): Creator[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return []
  }
  try {
    const raw = window.localStorage.getItem(USER_CREATORS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []

    const validCreators: Creator[] = []
    for (const item of parsed) {
      if (
        item &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.handle === 'string' &&
        typeof item.walletAddress === 'string' &&
        isAddress(item.walletAddress) &&
        item.walletAddress.toLowerCase() !== ZERO_ADDRESS
      ) {
        try {
          const checksumAddress = getAddress(item.walletAddress)
          const ownerAddress =
            typeof item.ownerAddress === 'string' && isAddress(item.ownerAddress)
              ? getAddress(item.ownerAddress)
              : checksumAddress

          validCreators.push({
            id: item.id,
            name: String(item.name).slice(0, 50),
            handle: item.handle.startsWith('@') ? item.handle : `@${item.handle}`,
            role: typeof item.role === 'string' ? item.role.slice(0, 40) : 'CreatorLoop Creator',
            bio: typeof item.bio === 'string' ? item.bio.slice(0, 300) : '',
            followers: typeof item.followers === 'number' && Number.isFinite(item.followers) ? item.followers : 1,
            avatarInitials:
              typeof item.avatarInitials === 'string' && item.avatarInitials.length > 0
                ? item.avatarInitials.slice(0, 3).toUpperCase()
                : generateInitials(item.name),
            avatarGradient:
              typeof item.avatarGradient === 'string' && item.avatarGradient.includes('gradient')
                ? item.avatarGradient
                : getAvatarGradient(checksumAddress),
            isFollowing: Boolean(item.isFollowing),
            walletAddress: checksumAddress,
            ownerAddress,
            isUserOwned: true,
            isDemo: false,
          })
        } catch {
          // Skip invalid address entry
        }
      }
    }
    return validCreators
  } catch {
    return []
  }
}

function saveStoredUserCreators(userCreators: Creator[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return
  try {
    const sanitized = userCreators.filter(
      (c) => c.isUserOwned && c.walletAddress && isAddress(c.walletAddress)
    )
    window.localStorage.setItem(USER_CREATORS_STORAGE_KEY, JSON.stringify(sanitized))
  } catch (err) {
    console.warn('Failed to persist user creators to localStorage:', err)
  }
}

const INITIAL_CREATORS: Creator[] = [
  {
    id: 'creator-1',
    name: 'Elena Vance',
    handle: '@elenavance',
    role: 'Generative Design Lead',
    bio: 'Creative technologist & generative design lead. Building tools for borderless teams.',
    followers: 3840,
    avatarInitials: 'EV',
    avatarGradient: 'linear-gradient(135deg, #00e599 0%, #059669 100%)',
    isFollowing: false,
    isDemo: true,
    isUserOwned: false,
  },
  {
    id: 'creator-2',
    name: 'Marcus Chen',
    handle: '@marcusdev',
    role: 'Full-Stack Web3',
    bio: 'Full-stack developer building decentralized community tools & hackathon mentor.',
    followers: 2910,
    avatarInitials: 'MC',
    avatarGradient: 'linear-gradient(135deg, #38bdf8 0%, #1d4ed8 100%)',
    isFollowing: false,
    isDemo: true,
    isUserOwned: false,
  },
  {
    id: 'creator-3',
    name: 'Amara Okafor',
    handle: '@amara_creates',
    role: 'Digital Artist',
    bio: 'Digital artist and motion designer exploring collaborative storytelling on-chain.',
    followers: 5200,
    avatarInitials: 'AO',
    avatarGradient: 'linear-gradient(135deg, #c084fc 0%, #7e22ce 100%)',
    isFollowing: false,
    isDemo: true,
    isUserOwned: false,
  },
]

const INITIAL_ACTIVITIES: ActivityItem[] = [
  {
    id: 'act-1',
    actor: 'Elena Vance',
    avatarInitials: 'EV',
    action: 'submitted Day 4 milestone in',
    target: 'The 7-Day Creator Challenge',
    time: '12m ago',
  },
  {
    id: 'act-2',
    actor: 'Marcus Chen',
    avatarInitials: 'MC',
    action: 'joined',
    target: 'Decentralized UI Design System',
    time: '34m ago',
  },
  {
    id: 'act-3',
    actor: 'Amara Okafor',
    avatarInitials: 'AO',
    action: 'published a new creative project update in',
    target: 'Global AI Storytellers Sprint',
    time: '1h ago',
  },
  {
    id: 'act-4',
    actor: 'Sofia Patel',
    avatarInitials: 'SP',
    action: 'reached 300+ participants on',
    target: 'Open Source Video Micro-Docs',
    time: '3h ago',
  },
  {
    id: 'act-5',
    actor: 'Devon Ross',
    avatarInitials: 'DR',
    action: 'started following creator',
    target: 'Elena Vance',
    time: '5h ago',
  },
]

const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif-1',
    title: 'Milestone Progress Update',
    text: 'Elena Vance submitted Day 4 prototype in The 7-Day Creator Challenge.',
    time: '15m ago',
    isRead: false,
  },
  {
    id: 'notif-2',
    title: 'Sprint Alert',
    text: 'Decentralized UI Design System is ending in 24 hours.',
    time: '2h ago',
    isRead: false,
  },
  {
    id: 'notif-3',
    title: 'Hackathon Notice',
    text: 'Welcome to the CreatorLoop World Is Flat Hackathon demo hub!',
    time: '1d ago',
    isRead: false,
  },
]

function App() {
  const searchInputId = useId()
  // Active navigation tab
  const [activeNav, setActiveNav] = useState<NavItemId>('discover')

  // Search and filter state
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<'All' | 'Design' | 'Development' | 'AI & Content'>('All')

  // Interactive challenges state
  const [featuredChallenge, setFeaturedChallenge] = useState<Challenge>(INITIAL_FEATURED_CHALLENGE)
  const [challenges, setChallenges] = useState<Challenge[]>(INITIAL_CHALLENGES)

  // Interactive creators state (persisted user profiles + demo creators)
  const [creators, setCreators] = useState<Creator[]>(() => {
    const stored = loadStoredUserCreators()
    return [...stored, ...INITIAL_CREATORS]
  })

  // Creator profile creation and management modal state (Milestone 2)
  const [createProfileModalOpen, setCreateProfileModalOpen] = useState(false)
  const [newCreatorName, setNewCreatorName] = useState('')
  const [newCreatorHandle, setNewCreatorHandle] = useState('')
  const [newCreatorRole, setNewCreatorRole] = useState('')
  const [newCreatorBio, setNewCreatorBio] = useState('')
  const [createProfileError, setCreateProfileError] = useState<string | null>(null)

  // $WIF Tipping Modal state (Milestone 3.2 & 3.3B)
  const [tipModalOpen, setTipModalOpen] = useState(false)
  const [tipRecipient, setTipRecipient] = useState<Creator | null>(null)
  const [tipAmount, setTipAmount] = useState('')
  const [tipWifBalance, setTipWifBalance] = useState<WifBalance | null>(null)
  const [isLoadingBalance, setIsLoadingBalance] = useState(false)
  const [tipBalanceError, setTipBalanceError] = useState<string | null>(null)
  const [tipValidationError, setTipValidationError] = useState<string | null>(null)
  const [tipReviewStep, setTipReviewStep] = useState(false)

  // Milestone 3.3B: Tip Transaction Lifecycle States
  const [tipTxStage, setTipTxStage] = useState<TipTxStage>('idle')
  const [tipTxHash, setTipTxHash] = useState<`0x${string}` | null>(null)
  const [tipTxError, setTipTxError] = useState<string | null>(null)
  const [tipReceiptResult, setTipReceiptResult] = useState<TipReceiptResult | null>(null)
  const [recoveredPendingTip, setRecoveredPendingTip] = useState<StoredPendingTip | null>(() =>
    getStoredPendingTip()
  )

  // Synchronous lock to prevent duplicate submissions
  const isSubmittingTipRef = useRef(false)
  const tipTxStageRef = useRef<TipTxStage>('idle')

  useEffect(() => {
    tipTxStageRef.current = tipTxStage
  }, [tipTxStage])

  // Notification state
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS)
  const [showNotifications, setShowNotifications] = useState(false)

  // Web3 Wallet state (Milestone 1: MetaMask + Robinhood Chain)
  const [walletAddress, setWalletAddress] = useState<`0x${string}` | null>(null)
  const [walletChainId, setWalletChainId] = useState<number | null>(null)
  const [isConnectingWallet, setIsConnectingWallet] = useState(false)
  const [isSwitchingNetwork, setIsSwitchingNetwork] = useState(false)
  const [walletError, setWalletError] = useState<string | null>(null)

  // Track active subscription cleanup to prevent duplicate listeners
  const walletSubscriptionCleanupRef = useRef<(() => void) | null>(null)
  // Track active chain ID and address refs to avoid stale closures in event listeners
  const activeChainIdRef = useRef<number | null>(null)
  const activeAddressRef = useRef<`0x${string}` | null>(null)

  // Keep refs synchronized with React state
  useEffect(() => {
    activeChainIdRef.current = walletChainId
  }, [walletChainId])

  useEffect(() => {
    activeAddressRef.current = walletAddress
  }, [walletAddress])

  const isRobinhoodChain = walletChainId === ROBINHOOD_CHAIN_ID
  const metaMaskDetected = isMetaMaskAvailable()

  // Wallet notice modal state
  const [walletModalOpen, setWalletModalOpen] = useState(false)

  // Challenge detail modal state
  const [activeChallengeModal, setActiveChallengeModal] = useState<Challenge | null>(null)

  // Mobile menu drawer state
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  // Feedback toast message state
  const [toastMessage, setToastMessage] = useState<string | null>(null)

  // Helper to trigger temporary toast message
  const showToast = (message: string) => {
    setToastMessage(message)
    setTimeout(() => {
      setToastMessage((current) => (current === message ? null : current))
    }, 4000)
  }

  // Fetch actual $WIF balance from Robinhood Chain mainnet
  const fetchWifBalance = useCallback(
    async (account: `0x${string}` | null, chainId: number | null) => {
      if (!account || chainId !== ROBINHOOD_CHAIN_ID) {
        setTipWifBalance(null)
        setTipBalanceError(null)
        return
      }

      setIsLoadingBalance(true)
      setTipBalanceError(null)
      try {
        const bal = await getWifBalance(account, undefined, chainId)
        setTipWifBalance(bal)
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Unable to retrieve $WIF balance from Robinhood Chain.'
        setTipBalanceError(msg)
        setTipWifBalance(null)
      } finally {
        setIsLoadingBalance(false)
      }
    },
    []
  )

  // Ensure wallet event listeners are subscribed safely without duplication
  const ensureWalletSubscribed = useCallback(() => {
    if (walletSubscriptionCleanupRef.current) {
      return
    }

    const cleanup = subscribeToWalletEvents(
      (accounts) => {
        if (accounts.length === 0) {
          setWalletAddress(null)
          setWalletChainId(null)
          activeAddressRef.current = null
          activeChainIdRef.current = null
          setTipWifBalance(null)
          if (tipTxStageRef.current === 'idle') {
            setTipReviewStep(false)
          }
          showToast('Wallet disconnected in MetaMask.')
        } else {
          const nextAccount = accounts[0]
          setWalletAddress(nextAccount)
          activeAddressRef.current = nextAccount
          setWalletError(null)
          if (tipTxStageRef.current === 'idle') {
            setTipReviewStep(false)
            setTipValidationError(null)
          }

          // Read the active network from ref - no hardcoded Robinhood Chain ID assumption
          const currentNetworkId = activeChainIdRef.current
          if (currentNetworkId === ROBINHOOD_CHAIN_ID) {
            fetchWifBalance(nextAccount, currentNetworkId)
          } else {
            // On unsupported networks, do NOT read or display a Robinhood Chain balance
            setTipWifBalance(null)
            setTipBalanceError(null)
          }
          showToast(`Active account changed to ${shortenAddress(nextAccount)}`)
        }
      },
      (newChainId) => {
        activeChainIdRef.current = newChainId
        setWalletChainId(newChainId)
        setWalletError(null)
        if (tipTxStageRef.current === 'idle') {
          setTipReviewStep(false)
          setTipValidationError(null)
        }
        if (newChainId === ROBINHOOD_CHAIN_ID) {
          showToast('Switched to Robinhood Chain Mainnet.')
          const currentAccount = activeAddressRef.current
          if (currentAccount) {
            fetchWifBalance(currentAccount, newChainId)
          }
        } else {
          // On unsupported networks, immediately clear WIF balance
          setTipWifBalance(null)
          setTipBalanceError(null)
          showToast(`Connected to chain ${newChainId}. Switch to Robinhood Chain for full access.`)
        }
      }
    )

    // Store cleanup only if a provider was available and subscribed
    if (isMetaMaskAvailable()) {
      walletSubscriptionCleanupRef.current = cleanup
    }
  }, [fetchWifBalance])

  // Check active wallet connection and handle lifecycle (immediate + late injection)
  useEffect(() => {
    let isMounted = true

    const initWalletState = () => {
      if (!isMounted) return

      // Read current authorization without prompting
      getActiveWalletState()
        .then((state) => {
          if (!isMounted || !state) return
          activeAddressRef.current = state.address
          activeChainIdRef.current = state.chainId
          setWalletAddress(state.address)
          setWalletChainId(state.chainId)
          if (state.chainId === ROBINHOOD_CHAIN_ID) {
            fetchWifBalance(state.address, state.chainId)
          } else {
            setTipWifBalance(null)
            setTipBalanceError(null)
          }
        })
        .catch(() => {
          // Silently ignore background read errors
        })

      // Establish live event listeners
      ensureWalletSubscribed()
    }

    // 1. Immediate initialization if provider is already present
    initWalletState()

    // 2. Handle late MetaMask provider injection via standard ethereum#initialized event
    const handleEthereumInitialized = () => {
      if (isMounted) {
        initWalletState()
      }
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('ethereum#initialized', handleEthereumInitialized, { once: true })
    }

    return () => {
      isMounted = false
      if (typeof window !== 'undefined') {
        window.removeEventListener('ethereum#initialized', handleEthereumInitialized)
      }
      if (walletSubscriptionCleanupRef.current) {
        walletSubscriptionCleanupRef.current()
        walletSubscriptionCleanupRef.current = null
      }
    }
  }, [ensureWalletSubscribed, fetchWifBalance])

  // Check for any recovered pending tip from localStorage on mount (Milestone 3.3B)
  useEffect(() => {
    const pending = getStoredPendingTip()
    if (!pending) return

    let isMounted = true

    // Check status asynchronously on Robinhood Chain
    waitForWifTransferReceipt(pending.hash, 5000)
      .then((result) => {
        if (!isMounted) return
        if (result.status === 'success') {
          saveStoredPendingTip(null)
          setRecoveredPendingTip(null)
          showToast(
            `Previous tip of ${pending.amount} $WIF to ${pending.recipientName} was confirmed at block #${result.blockNumber}!`
          )
        } else if (result.status === 'reverted') {
          saveStoredPendingTip(null)
          setRecoveredPendingTip(null)
          showToast(
            `Previous tip of ${pending.amount} $WIF to ${pending.recipientName} was reverted on-chain.`
          )
        }
      })
      .catch(() => {
        // Silently leave in storage if still unconfirmed
      })

    return () => {
      isMounted = false
    }
  }, [])

  // Connect MetaMask action
  const handleConnectWallet = async () => {
    setIsConnectingWallet(true)
    setWalletError(null)
    try {
      const res = await connectWallet()
      activeAddressRef.current = res.address
      activeChainIdRef.current = res.chainId
      setWalletAddress(res.address)
      setWalletChainId(res.chainId)
      // Ensure listeners are established if not already active
      ensureWalletSubscribed()
      if (res.isRobinhoodChain) {
        fetchWifBalance(res.address, res.chainId)
      } else {
        setTipWifBalance(null)
        setTipBalanceError(null)
      }
      showToast(`Connected: ${shortenAddress(res.address)}`)
      if (!res.isRobinhoodChain) {
        showToast('Please switch to Robinhood Chain.')
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to connect wallet.'
      setWalletError(msg)
      showToast(msg)
    } finally {
      setIsConnectingWallet(false)
    }
  }

  // Switch to Robinhood Chain action
  const handleSwitchNetwork = async () => {
    setIsSwitchingNetwork(true)
    setWalletError(null)
    try {
      await switchNetworkToRobinhood()
      activeChainIdRef.current = ROBINHOOD_CHAIN_ID
      setWalletChainId(ROBINHOOD_CHAIN_ID)
      if (walletAddress) {
        fetchWifBalance(walletAddress, ROBINHOOD_CHAIN_ID)
      }
      showToast('Successfully switched to Robinhood Chain!')
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to switch network.'
      setWalletError(msg)
      showToast(msg)
    } finally {
      setIsSwitchingNetwork(false)
    }
  }

  // Disconnect from application interface
  const handleDisconnectWallet = () => {
    activeAddressRef.current = null
    activeChainIdRef.current = null
    setWalletAddress(null)
    setWalletChainId(null)
    setTipWifBalance(null)
    if (tipTxStageRef.current === 'idle') {
      setTipReviewStep(false)
      setTipModalOpen(false)
    }
    setWalletError(null)
    setWalletModalOpen(false)
    showToast('Disconnected from CreatorLoop session.')
  }

  // Copy address helper
  const handleCopyAddress = (addr: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(addr)
      showToast('Wallet address copied to clipboard!')
    }
  }

  // Active wallet's owned creator profile (reactively updates on account switch)
  const myOwnedProfile = walletAddress
    ? creators.find((c) => c.ownerAddress?.toLowerCase() === walletAddress.toLowerCase())
    : undefined

  // Submit new creator profile
  const handleCreateProfileSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setCreateProfileError(null)

    if (!walletAddress) {
      setCreateProfileError('Please connect your MetaMask wallet before creating a profile.')
      return
    }

    if (!isRobinhoodChain) {
      setCreateProfileError('Robinhood Chain Mainnet (Chain ID 4663) is required to register a profile.')
      return
    }

    if (!isAddress(walletAddress) || walletAddress.toLowerCase() === ZERO_ADDRESS) {
      setCreateProfileError('Invalid wallet address detected. Zero address is not allowed.')
      return
    }

    const trimmedName = newCreatorName.trim()
    if (trimmedName.length < 2) {
      setCreateProfileError('Display name must be at least 2 characters.')
      return
    }

    const cleanHandle = newCreatorHandle.trim().replace(/^@+/, '')
    if (cleanHandle.length < 2) {
      setCreateProfileError('Creator handle must be at least 2 characters.')
      return
    }
    if (!/^[a-zA-Z0-9_]+$/.test(cleanHandle)) {
      setCreateProfileError('Handle can only contain letters, numbers, and underscores.')
      return
    }

    const trimmedBio = newCreatorBio.trim()
    if (trimmedBio.length < 5) {
      setCreateProfileError('Bio must be at least 5 characters.')
      return
    }

    const fullHandle = `@${cleanHandle}`

    // Check if wallet already has a profile
    const walletAlreadyRegistered = creators.some(
      (c) => c.ownerAddress?.toLowerCase() === walletAddress.toLowerCase()
    )
    if (walletAlreadyRegistered) {
      setCreateProfileError('This wallet already has an associated creator profile.')
      return
    }

    // Check if handle is already taken
    const handleTaken = creators.some(
      (c) => c.handle.toLowerCase() === fullHandle.toLowerCase()
    )
    if (handleTaken) {
      setCreateProfileError(`The handle "${fullHandle}" is already taken. Please choose another.`)
      return
    }

    try {
      const checksum = getAddress(walletAddress)
      const newCreator: Creator = {
        id: `user-${Date.now()}-${checksum.slice(2, 8).toLowerCase()}`,
        name: trimmedName,
        handle: fullHandle,
        role: newCreatorRole.trim() || 'CreatorLoop Creator',
        bio: trimmedBio,
        followers: 1,
        avatarInitials: generateInitials(trimmedName),
        avatarGradient: getAvatarGradient(checksum),
        isFollowing: false,
        walletAddress: checksum,
        ownerAddress: checksum,
        isUserOwned: true,
        isDemo: false,
      }

      const updated = [newCreator, ...creators]
      setCreators(updated)
      saveStoredUserCreators(updated.filter((c) => c.isUserOwned))

      setNewCreatorName('')
      setNewCreatorHandle('')
      setNewCreatorRole('')
      setNewCreatorBio('')
      setCreateProfileModalOpen(false)
      showToast(`Creator profile ${fullHandle} created and linked to ${shortenAddress(checksum)}!`)
    } catch (err) {
      setCreateProfileError(err instanceof Error ? err.message : 'Failed to register creator profile.')
    }
  }

  // Delete / remove user's own profile
  const handleDeleteOwnProfile = (creatorId: string) => {
    if (!walletAddress) {
      showToast('Connect wallet to manage this profile.')
      return
    }
    const target = creators.find((c) => c.id === creatorId)
    if (!target || !target.isUserOwned || target.ownerAddress?.toLowerCase() !== walletAddress.toLowerCase()) {
      showToast('Permission denied: You can only remove profiles owned by your active wallet.')
      return
    }

    const updated = creators.filter((c) => c.id !== creatorId)
    setCreators(updated)
    saveStoredUserCreators(updated.filter((c) => c.isUserOwned))
    setCreateProfileModalOpen(false)
    showToast('Creator profile removed from local storage.')
  }

  // Handle Tip $WIF click: opens the Tipping Modal (Milestone 3.2 & 3.3B)
  const handleTipClick = (creator: Creator) => {
    if (!creator.walletAddress) {
      showToast(`Tipping unavailable: Demonstration profile ${creator.name} has no linked payout address.`)
      return
    }
    if (tipTxStage === 'awaiting_signature' || tipTxStage === 'confirming') {
      showToast('A tip transaction is currently in progress. Please wait for confirmation.')
      return
    }
    setTipRecipient(creator)
    setTipAmount('')
    setTipValidationError(null)
    setTipReviewStep(false)
    setTipTxStage('idle')
    setTipTxHash(null)
    setTipTxError(null)
    setTipReceiptResult(null)
    isSubmittingTipRef.current = false
    setTipModalOpen(true)
    if (walletAddress && walletChainId === ROBINHOOD_CHAIN_ID) {
      fetchWifBalance(walletAddress, walletChainId)
    }
  }

  // Close Tipping Modal
  const handleCloseTipModal = () => {
    if (isSubmittingTipRef.current || tipTxStage === 'awaiting_signature' || tipTxStage === 'confirming') {
      return
    }
    setTipModalOpen(false)
    setTipRecipient(null)
    setTipAmount('')
    setTipValidationError(null)
    setTipReviewStep(false)
    setTipTxStage('idle')
    setTipTxHash(null)
    setTipTxError(null)
    setTipReceiptResult(null)
    isSubmittingTipRef.current = false
  }

  // Amount input handler
  const handleAmountChange = (val: string) => {
    setTipAmount(val)
    if (tipValidationError) {
      setTipValidationError(null)
    }
  }

  // Preset amount button handler
  const handleApplyPreset = (preset: string) => {
    setTipAmount(preset)
    if (tipValidationError) {
      setTipValidationError(null)
    }
  }

  // Review Tip validation handler (Milestone 3.2 - strictly no transaction broadcast)
  const handleReviewTip = () => {
    setTipValidationError(null)

    if (!walletAddress) {
      setTipValidationError('MetaMask wallet is not connected. Please connect your wallet to tip.')
      return
    }

    if (!isRobinhoodChain) {
      setTipValidationError('Robinhood Chain Mainnet (Chain ID 4663) is required to tip $WIF.')
      return
    }

    if (!tipRecipient || !tipRecipient.walletAddress || !isAddress(tipRecipient.walletAddress)) {
      setTipValidationError('Recipient does not have a valid payout address.')
      return
    }

    const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000'
    if (tipRecipient.walletAddress.toLowerCase() === ZERO_ADDRESS) {
      setTipValidationError('Cannot send tips to the zero address.')
      return
    }

    if (walletAddress.toLowerCase() === tipRecipient.walletAddress.toLowerCase()) {
      setTipValidationError(
        'Self-tipping is not supported. Your connected wallet is the payout address for this profile.'
      )
      return
    }

    let normalized = tipAmount.trim()
    if (!normalized) {
      setTipValidationError('Please enter an amount of $WIF to tip.')
      return
    }

    // Accept leading dot like ".5" as "0.5"
    if (normalized.startsWith('.')) {
      normalized = `0${normalized}`
      setTipAmount(normalized)
    }

    // Must be positive number (digits with optional single decimal)
    if (!/^\d+(\.\d+)?$/.test(normalized)) {
      setTipValidationError('Invalid amount format. Please enter a valid positive number.')
      return
    }

    // Maximum 18 decimal places precision
    const parts = normalized.split('.')
    if (parts.length > 2) {
      setTipValidationError('Invalid decimal format.')
      return
    }
    if (parts[1] && parts[1].length > 18) {
      setTipValidationError('Amount exceeds maximum supported precision of 18 decimal places.')
      return
    }

    // Parse units with BigInt
    let parsedAmount: bigint
    try {
      parsedAmount = parseUnits(normalized, WIF_DEFAULT_DECIMALS)
    } catch {
      setTipValidationError('Invalid token amount format.')
      return
    }

    if (parsedAmount <= 0n) {
      setTipValidationError('Tip amount must be greater than 0 $WIF.')
      return
    }

    if (isLoadingBalance) {
      setTipValidationError('Fetching latest $WIF balance from Robinhood Chain. Please wait...')
      return
    }

    if (!tipWifBalance) {
      setTipValidationError(
        'Unable to verify your $WIF balance. Please check your connection and retry.'
      )
      return
    }

    // BigInt comparison: cannot exceed balance
    if (parsedAmount > tipWifBalance.raw) {
      setTipValidationError(
        `Insufficient $WIF balance. Available: ${tipWifBalance.formatted} $WIF, required: ${normalized} $WIF.`
      )
      return
    }

    // Advance to review step (strictly no transaction execution)
    setTipReviewStep(true)
  }

  // Milestone 3.3B: Explicit Confirmation and Transfer Broadcast
  const handleConfirmAndSendTip = async () => {
    // 1. Prevent duplicate submission with synchronous ref lock
    if (isSubmittingTipRef.current) return
    isSubmittingTipRef.current = true

    setTipValidationError(null)
    setTipTxError(null)

    // 2. Validate current state
    if (!walletAddress) {
      isSubmittingTipRef.current = false
      setTipValidationError('MetaMask wallet is not connected. Please connect your wallet to tip.')
      return
    }

    if (!isRobinhoodChain) {
      isSubmittingTipRef.current = false
      setTipValidationError('Robinhood Chain Mainnet (Chain ID 4663) is required to tip $WIF.')
      return
    }

    if (!tipRecipient || !tipRecipient.walletAddress || !isAddress(tipRecipient.walletAddress)) {
      isSubmittingTipRef.current = false
      setTipValidationError('Recipient does not have a valid payout address.')
      return
    }

    if (walletAddress.toLowerCase() === tipRecipient.walletAddress.toLowerCase()) {
      isSubmittingTipRef.current = false
      setTipValidationError('Self-tipping is not supported. Your connected wallet is the payout address.')
      return
    }

    let normalized = tipAmount.trim()
    if (normalized.startsWith('.')) {
      normalized = `0${normalized}`
    }

    if (!/^\d+(\.\d+)?$/.test(normalized)) {
      isSubmittingTipRef.current = false
      setTipValidationError('Invalid amount format. Please enter a valid positive number.')
      return
    }

    let parsedAmount: bigint
    try {
      parsedAmount = parseUnits(normalized, WIF_DEFAULT_DECIMALS)
    } catch {
      isSubmittingTipRef.current = false
      setTipValidationError('Failed to parse token amount.')
      return
    }

    if (parsedAmount <= 0n) {
      isSubmittingTipRef.current = false
      setTipValidationError('Tip amount must be greater than 0 $WIF.')
      return
    }

    if (!tipWifBalance || parsedAmount > tipWifBalance.raw) {
      isSubmittingTipRef.current = false
      setTipValidationError(
        `Insufficient $WIF balance. Available: ${tipWifBalance ? tipWifBalance.formatted : '0'} $WIF.`
      )
      return
    }

    // 3. Enter awaiting_signature stage
    setTipTxStage('awaiting_signature')

    let hash: `0x${string}`
    try {
      hash = await sendWifTip({
        senderAddress: walletAddress,
        recipientAddress: tipRecipient.walletAddress,
        amount: parsedAmount,
      })
    } catch (err: unknown) {
      // Rejection or preflight failure
      isSubmittingTipRef.current = false
      setTipTxStage('idle')
      const msg = err instanceof Error ? err.message : parseWalletError(err)
      setTipValidationError(msg)
      setTipTxError(msg)
      return
    }

    // 4. Broadcast succeeded: Store hash immediately and advance to confirming
    setTipTxHash(hash)
    setTipTxStage('confirming')
    const pendingItem: StoredPendingTip = {
      hash,
      recipientName: tipRecipient.name,
      recipientHandle: tipRecipient.handle,
      recipientAddress: tipRecipient.walletAddress,
      senderAddress: walletAddress,
      amount: normalized,
      timestamp: Date.now(),
    }
    saveStoredPendingTip(pendingItem)
    setRecoveredPendingTip(pendingItem)

    // 5. Wait for receipt confirmation
    try {
      const result = await waitForWifTransferReceipt(hash)
      setTipReceiptResult(result)
      isSubmittingTipRef.current = false

      if (result.status === 'success') {
        setTipTxStage('success')
        saveStoredPendingTip(null)
        setRecoveredPendingTip(null)
        showToast(`Tip of ${normalized} $WIF to ${tipRecipient.name} confirmed on Robinhood Chain!`)
        // Refresh sender's actual WIF balance
        const activeAcc = activeAddressRef.current || walletAddress
        if (activeAcc && activeChainIdRef.current === ROBINHOOD_CHAIN_ID) {
          fetchWifBalance(activeAcc, ROBINHOOD_CHAIN_ID)
        }
      } else if (result.status === 'reverted') {
        setTipTxStage('reverted')
        saveStoredPendingTip(null)
        setRecoveredPendingTip(null)
        setTipTxError(result.error || 'Transaction was reverted on-chain.')
      } else if (result.status === 'pending_timeout') {
        setTipTxStage('pending_timeout')
        setTipTxError(
          result.error ||
            'Confirmation timed out. The transaction was broadcast to Robinhood Chain. Check Blockscout before retrying.'
        )
      }
    } catch (waitErr: unknown) {
      isSubmittingTipRef.current = false
      setTipTxStage('pending_timeout')
      const msg = waitErr instanceof Error ? waitErr.message : 'Unknown error while awaiting receipt.'
      setTipTxError(msg)
    }
  }

  // Handler for checking recovered pending tip from banner
  const handleCheckRecoveredPendingTip = async () => {
    if (!recoveredPendingTip) return
    showToast('Checking transaction status on Robinhood Chain...')
    try {
      const result = await waitForWifTransferReceipt(recoveredPendingTip.hash, 10000)
      if (result.status === 'success') {
        saveStoredPendingTip(null)
        setRecoveredPendingTip(null)
        showToast(
          `Tip of ${recoveredPendingTip.amount} $WIF to ${recoveredPendingTip.recipientName} confirmed at block #${result.blockNumber}!`
        )
        const activeAcc = activeAddressRef.current || walletAddress
        if (activeAcc && activeChainIdRef.current === ROBINHOOD_CHAIN_ID) {
          fetchWifBalance(activeAcc, ROBINHOOD_CHAIN_ID)
        }
      } else if (result.status === 'reverted') {
        saveStoredPendingTip(null)
        setRecoveredPendingTip(null)
        showToast(
          `Tip of ${recoveredPendingTip.amount} $WIF to ${recoveredPendingTip.recipientName} was reverted on-chain.`
        )
      } else {
        showToast('Transaction is still pending confirmation on Robinhood Chain.')
      }
    } catch {
      showToast('Transaction is still pending confirmation on Robinhood Chain.')
    }
  }

  // Copy hash helper
  const handleCopyHash = (hash: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(hash).then(
        () => showToast('Transaction hash copied to clipboard!'),
        () => showToast(`Hash: ${hash}`)
      )
    } else {
      showToast(`Hash: ${hash}`)
    }
  }

  // Handle follow toggle with live count update
  const handleToggleFollow = (creatorId: string) => {
    setCreators((prev) =>
      prev.map((creator) => {
        if (creator.id === creatorId) {
          const nextState = !creator.isFollowing
          showToast(
            nextState
              ? `You are now following ${creator.name}! (Demo update)`
              : `You unfollowed ${creator.name}. (Demo update)`
          )
          return {
            ...creator,
            isFollowing: nextState,
            followers: nextState ? creator.followers + 1 : creator.followers - 1,
          }
        }
        return creator
      })
    )
  }

  // Handle challenge participate toggle with live count update
  const handleToggleParticipate = (challengeId: string) => {
    if (challengeId === featuredChallenge.id) {
      const nextJoined = !featuredChallenge.hasJoined
      setFeaturedChallenge((prev) => ({
        ...prev,
        hasJoined: nextJoined,
        participants: nextJoined ? prev.participants + 1 : prev.participants - 1,
      }))
      showToast(
        nextJoined
          ? `Joined "${featuredChallenge.title}"! (Demo Mode)`
          : `Left "${featuredChallenge.title}". (Demo Mode)`
      )
      return
    }

    setChallenges((prev) =>
      prev.map((challenge) => {
        if (challenge.id === challengeId) {
          const nextJoined = !challenge.hasJoined
          showToast(
            nextJoined
              ? `Joined "${challenge.title}"! (Demo Mode)`
              : `Left "${challenge.title}". (Demo Mode)`
          )
          return {
            ...challenge,
            hasJoined: nextJoined,
            participants: nextJoined ? challenge.participants + 1 : challenge.participants - 1,
          }
        }
        return challenge
      })
    )
  }

  // Filter challenges based on search query and category
  const filteredChallenges = challenges.filter((challenge) => {
    const matchesCategory =
      selectedCategory === 'All' || challenge.category === selectedCategory
    const query = searchQuery.trim().toLowerCase()
    if (!query) return matchesCategory

    const matchesSearch =
      challenge.title.toLowerCase().includes(query) ||
      challenge.creator.toLowerCase().includes(query) ||
      challenge.description.toLowerCase().includes(query) ||
      challenge.category.toLowerCase().includes(query)

    return matchesCategory && matchesSearch
  })

  // Mark all notifications as read
  const handleMarkNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })))
    showToast('All notifications marked as read.')
  }

  const unreadCount = notifications.filter((n) => !n.isRead).length

  // Quick navigation handler
  const handleNavClick = (tab: NavItemId) => {
    setActiveNav(tab)
    setMobileMenuOpen(false)
  }

  // Scroll to challenges section
  const handleExploreChallenges = () => {
    setActiveNav('discover')
    const element = document.getElementById('challenges-section')
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' })
    }
  }

  // Titles for active views
  const getViewTitle = () => {
    switch (activeNav) {
      case 'discover':
        return { title: 'Discover Community', subtitle: 'Global Creator Challenges & Spotlight' }
      case 'challenges':
        return { title: 'Challenges Directory', subtitle: 'Browse active sprints and bounties' }
      case 'creators':
        return { title: 'Creator Directory', subtitle: 'Connect with borderless builders' }
      case 'leaderboard':
        return { title: 'Community Leaderboard', subtitle: 'Top participating creators this season' }
      case 'settings':
        return { title: 'Platform Preferences', subtitle: 'Configuration and demo options' }
    }
  }

  const { title: currentTitle, subtitle: currentSubtitle } = getViewTitle()

  return (
    <div className="cl-shell">
      {/* Mobile Backdrop */}
      {mobileMenuOpen && (
        <div
          className="cl-sidebar-backdrop"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* 1. SIDEBAR */}
      <aside className={`cl-sidebar ${mobileMenuOpen ? 'open' : ''}`} aria-label="Main Navigation">
        {/* Brand */}
        <div className="cl-sidebar-brand">
          <a
            href="#home"
            className="cl-brand-link"
            onClick={(e) => {
              e.preventDefault()
              handleNavClick('discover')
            }}
          >
            <div className="cl-brand-logo" aria-hidden="true">
              {/* CreatorLoop Loop Icon */}
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18.178 8c5.096 0 5.096 8 0 8-5.095 0-7.26-8-12.356-8-5.096 0-5.096 8 0 8 5.096 0 7.261-8 12.356-8Z" />
              </svg>
            </div>
            <div className="cl-brand-title">
              Creator<span>Loop</span>
            </div>
          </a>
          <span className="cl-hackathon-badge">HACKATHON</span>
        </div>

        {/* Navigation links */}
        <nav className="cl-sidebar-nav">
          <span className="cl-nav-label">Menu</span>

          {/* Discover */}
          <button
            type="button"
            className={`cl-nav-item ${activeNav === 'discover' ? 'active' : ''}`}
            onClick={() => handleNavClick('discover')}
          >
            <span className="cl-nav-icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
              </svg>
            </span>
            Discover
          </button>

          {/* Challenges */}
          <button
            type="button"
            className={`cl-nav-item ${activeNav === 'challenges' ? 'active' : ''}`}
            onClick={() => handleNavClick('challenges')}
          >
            <span className="cl-nav-icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
                <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
                <path d="M4 22h16" />
                <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
                <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
                <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
              </svg>
            </span>
            Challenges
          </button>

          {/* Creators */}
          <button
            type="button"
            className={`cl-nav-item ${activeNav === 'creators' ? 'active' : ''}`}
            onClick={() => handleNavClick('creators')}
          >
            <span className="cl-nav-icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </span>
            Creators
          </button>

          {/* Leaderboard */}
          <button
            type="button"
            className={`cl-nav-item ${activeNav === 'leaderboard' ? 'active' : ''}`}
            onClick={() => handleNavClick('leaderboard')}
          >
            <span className="cl-nav-icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="20" x2="18" y2="10" />
                <line x1="12" y1="20" x2="12" y2="4" />
                <line x1="6" y1="20" x2="6" y2="14" />
              </svg>
            </span>
            Leaderboard
          </button>

          {/* Settings */}
          <button
            type="button"
            className={`cl-nav-item ${activeNav === 'settings' ? 'active' : ''}`}
            onClick={() => handleNavClick('settings')}
          >
            <span className="cl-nav-icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </span>
            Settings
          </button>
        </nav>

        {/* Sidebar Footer info */}
        <div className="cl-sidebar-footer">
          <div className="cl-demo-banner">
            <div className="cl-demo-status-row">
              <span className="cl-status-pulse" />
              <span>Hackathon Demo</span>
            </div>
            <p className="cl-demo-desc">
              World Is Flat Hackathon edition. All stats & actions run in local demonstration mode.
            </p>
          </div>
        </div>
      </aside>

      {/* Main Container */}
      <div className="cl-main-layout">
        {/* 2. TOP BAR */}
        <header className="cl-topbar">
          <div className="cl-topbar-left">
            <button
              type="button"
              className="cl-menu-toggle"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle navigation menu"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>
            <div className="cl-page-title-group">
              <h1 className="cl-page-title">{currentTitle}</h1>
              <span className="cl-page-subtitle">{currentSubtitle}</span>
            </div>
          </div>

          {/* Search field */}
          <div className="cl-topbar-center">
            <div className="cl-search-container">
              <label htmlFor={searchInputId} className="sr-only">
                Search challenges, creators, or topics
              </label>
              <svg className="cl-search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                id={searchInputId}
                type="text"
                className="cl-search-input"
                placeholder="Search challenges, creators, topics..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="cl-search-clear"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search input"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Right side actions: Notifications & Connect Wallet button */}
          <div className="cl-topbar-right">
            {/* Notification icon & menu */}
            <button
              type="button"
              className="cl-notification-btn"
              onClick={() => setShowNotifications(!showNotifications)}
              aria-label={`Notifications (${unreadCount} unread)`}
              aria-expanded={showNotifications}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              {unreadCount > 0 && <span className="cl-notification-badge" />}
            </button>

            {/* Notification Dropdown */}
            {showNotifications && (
              <div className="cl-notifications-dropdown" role="region" aria-label="Notifications panel">
                <div className="cl-notif-header">
                  <span className="cl-notif-title">Community Updates</span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      className="cl-notif-clear"
                      onClick={handleMarkNotificationsRead}
                    >
                      Mark all as read
                    </button>
                  )}
                </div>
                <ul className="cl-notif-list">
                  {notifications.map((item) => (
                    <li key={item.id} className="cl-notif-item">
                      <span className="cl-notif-item-title">{item.title}</span>
                      <p className="cl-notif-item-text">{item.text}</p>
                      <span className="cl-notif-item-time">{item.time}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Real Wallet Connection Status */}
            {!walletAddress ? (
              <button
                type="button"
                className="cl-wallet-btn"
                onClick={handleConnectWallet}
                disabled={isConnectingWallet}
                aria-label="Connect wallet"
              >
                <svg className="cl-wallet-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" />
                  <path d="M3 5v14a2 2 0 0 0 2 2h16v-5" />
                  <path d="M18 12a2 2 0 0 0 0 4h4v-4Z" />
                </svg>
                {isConnectingWallet ? 'Connecting...' : 'Connect wallet'}
              </button>
            ) : (
              <div className="cl-wallet-group">
                {isRobinhoodChain ? (
                  <span className="cl-network-badge robinhood" title="Connected to Robinhood Chain Mainnet (Chain ID 4663)">
                    <span className="cl-status-pulse" />
                    Robinhood Chain
                  </span>
                ) : (
                  <button
                    type="button"
                    className="cl-network-badge wrong-network"
                    onClick={handleSwitchNetwork}
                    disabled={isSwitchingNetwork}
                    title="Connected to wrong network. Click to switch to Robinhood Chain."
                  >
                    ⚠️ {isSwitchingNetwork ? 'Switching...' : 'Switch Network'}
                  </button>
                )}

                <button
                  type="button"
                  className={`cl-wallet-btn connected ${!isRobinhoodChain ? 'warning' : ''}`}
                  onClick={() => setWalletModalOpen(true)}
                  aria-label={`Wallet connected: ${walletAddress}`}
                >
                  <span className={`cl-wallet-status-dot ${!isRobinhoodChain ? 'warning' : ''}`} />
                  {shortenAddress(walletAddress)}
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Dashboard Content */}
        <main className="cl-content-container">
          {recoveredPendingTip && (
            <div className="cl-pending-recovery-banner">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: 0 }}>
                <span>⏳</span>
                <span>
                  Pending tip: <strong>{recoveredPendingTip.amount} $WIF</strong> to <strong>{recoveredPendingTip.recipientName}</strong>:
                </span>
                <a
                  href={`https://robinhoodchain.blockscout.com/tx/${recoveredPendingTip.hash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="cl-tx-hash-link"
                  title="View on Robinhood Chain Blockscout"
                >
                  {shortenAddress(recoveredPendingTip.hash, 6)} ↗
                </a>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <button
                  type="button"
                  className="cl-btn-secondary"
                  style={{ padding: '2px 8px', fontSize: '11px' }}
                  onClick={handleCheckRecoveredPendingTip}
                >
                  Check Status
                </button>
                <button
                  type="button"
                  className="cl-btn-secondary"
                  style={{ padding: '2px 6px', fontSize: '11px' }}
                  onClick={() => setRecoveredPendingTip(null)}
                  title="Dismiss banner"
                >
                  ✕
                </button>
              </div>
            </div>
          )}
          {/* Mobile search bar if on small screen */}
          <div className="cl-mobile-search">
            <div className="cl-search-container">
              <svg className="cl-search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="text"
                className="cl-search-input"
                placeholder="Search challenges or creators..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Mobile search challenges or creators"
              />
            </div>
          </div>

          {/* VIEW ROUTING */}
          {activeNav === 'discover' && (
            <>
              {/* 3. WELCOME SECTION */}
              <section className="cl-welcome-card" aria-labelledby="welcome-heading">
                <div className="cl-welcome-content">
                  <div className="cl-welcome-tag">
                    <span className="cl-status-pulse" />
                    World Is Flat Hackathon · Creator Community
                  </div>
                  <h2 id="welcome-heading" className="cl-welcome-heading">
                    Welcome to <span>CreatorLoop</span>
                  </h2>
                  <p className="cl-welcome-desc">
                    A borderless creator-community platform where people discover global challenges,
                    participate in collaborative sprints, and directly support independent creators
                    across the world.
                  </p>
                  <div className="cl-welcome-actions">
                    <button
                      type="button"
                      className="cl-btn-primary"
                      onClick={handleExploreChallenges}
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                      </svg>
                      Explore challenges
                    </button>
                    <button
                      type="button"
                      className="cl-btn-secondary"
                      onClick={() => handleNavClick('creators')}
                    >
                      Meet top creators
                    </button>
                  </div>
                  <div className="cl-welcome-stats">
                    <div className="cl-stat-item">
                      <span className="cl-stat-value">3,850+</span>
                      <span className="cl-stat-label">Creators (Demo)</span>
                    </div>
                    <div className="cl-stat-item">
                      <span className="cl-stat-value">12</span>
                      <span className="cl-stat-label">Active Sprints</span>
                    </div>
                    <div className="cl-stat-item">
                      <span className="cl-stat-value">100%</span>
                      <span className="cl-stat-label">Borderless</span>
                    </div>
                  </div>
                </div>
              </section>

              {/* 4. FEATURED CHALLENGE */}
              <section aria-labelledby="featured-challenge-title">
                <div className="cl-section-header">
                  <div className="cl-section-title-wrap">
                    <h2 className="cl-section-title">
                      Featured Challenge
                      <span className="cl-demo-pill">Daily Highlight</span>
                    </h2>
                    <span className="cl-section-subtitle">
                      The flagship community challenge spotlighted for today
                    </span>
                  </div>
                </div>

                <div className="cl-featured-card">
                  <div className="cl-featured-header">
                    <div>
                      <div className="cl-featured-badge-group">
                        <span className="cl-spotlight-pill">
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                          </svg>
                          Daily Spotlight
                        </span>
                        <span className="cl-time-pill">{featuredChallenge.daysLeft} days remaining</span>
                      </div>
                      <h3 id="featured-challenge-title" className="cl-featured-title">
                        {featuredChallenge.title}
                      </h3>
                      <div className="cl-challenge-creator">
                        <span className="cl-creator-dot" />
                        Hosted by {featuredChallenge.creator}
                      </div>
                    </div>
                  </div>

                  <p className="cl-featured-desc">{featuredChallenge.description}</p>

                  {/* Clearly labelled demo participation info */}
                  <div className="cl-featured-meta-box">
                    <div className="cl-featured-meta-header">
                      <span className="cl-demo-data-label">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <rect x="2" y="3" width="20" height="14" rx="2" />
                          <line x1="8" y1="21" x2="16" y2="21" />
                          <line x1="12" y1="17" x2="12" y2="21" />
                        </svg>
                        Demonstration Participation Information
                      </span>
                      <span className="cl-demo-stats-text">
                        {featuredChallenge.participants.toLocaleString()} registered creators · Milestone: Prototype submission
                      </span>
                    </div>
                    <div className="cl-progress-track" role="progressbar" aria-valuenow={57} aria-valuemin={0} aria-valuemax={100} aria-label="Milestone Progress">
                      <div className="cl-progress-fill" style={{ width: '57%' }} />
                    </div>
                  </div>

                  <div className="cl-featured-actions">
                    <button
                      type="button"
                      className="cl-btn-primary"
                      onClick={() => setActiveChallengeModal(featuredChallenge)}
                    >
                      View challenge
                    </button>
                    <button
                      type="button"
                      className={`cl-btn-secondary ${featuredChallenge.hasJoined ? 'joined' : ''}`}
                      onClick={() => handleToggleParticipate(featuredChallenge.id)}
                    >
                      {featuredChallenge.hasJoined ? 'Participating ✓' : 'Quick join (Demo)'}
                    </button>
                  </div>
                </div>
              </section>

              {/* 5. ACTIVE CHALLENGES */}
              <section id="challenges-section" aria-labelledby="active-challenges-heading">
                <div className="cl-section-header">
                  <div className="cl-section-title-wrap">
                    <h2 id="active-challenges-heading" className="cl-section-title">
                      Active Challenges
                      <span className="cl-demo-pill">{filteredChallenges.length} available</span>
                    </h2>
                    <span className="cl-section-subtitle">
                      Browse and filter community sprints. Filter in real-time with the search bar.
                    </span>
                  </div>
                </div>

                {/* Category filters */}
                <div className="cl-challenges-filters" role="tablist" aria-label="Challenge category filters">
                  {(['All', 'Design', 'Development', 'AI & Content'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      role="tab"
                      aria-selected={selectedCategory === cat}
                      className={`cl-filter-chip ${selectedCategory === cat ? 'active' : ''}`}
                      onClick={() => setSelectedCategory(cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {/* Filtered Challenge Cards */}
                {filteredChallenges.length === 0 ? (
                  <div className="cl-notice-box" style={{ textAlign: 'center', padding: '36px' }}>
                    <p style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                      No challenges match your search &quot;{searchQuery}&quot;
                    </p>
                    <p style={{ marginTop: '6px', color: 'var(--text-secondary)' }}>
                      Try adjusting your keywords or category filters.
                    </p>
                    <button
                      type="button"
                      className="cl-btn-secondary"
                      style={{ marginTop: '14px' }}
                      onClick={() => {
                        setSearchQuery('')
                        setSelectedCategory('All')
                      }}
                    >
                      Reset filters
                    </button>
                  </div>
                ) : (
                  <div className="cl-challenges-grid">
                    {filteredChallenges.map((challenge) => (
                      <article key={challenge.id} className="cl-challenge-card">
                        <div className="cl-card-top-row">
                          <span className="cl-category-tag">{challenge.category}</span>
                          <span
                            className={`cl-status-pill ${
                              challenge.status === 'Active'
                                ? 'active'
                                : challenge.status === 'Ending Soon'
                                ? 'ending'
                                : 'new'
                            }`}
                          >
                            <span className="cl-status-pulse" />
                            {challenge.status}
                          </span>
                        </div>

                        <h3 className="cl-challenge-card-title">{challenge.title}</h3>

                        <div className="cl-challenge-creator">
                          <span className="cl-creator-dot" />
                          <span>By {challenge.creator}</span>
                        </div>

                        <p className="cl-challenge-card-desc">{challenge.description}</p>

                        <div className="cl-challenge-stats-strip">
                          <div className="cl-card-participants">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                              <circle cx="9" cy="7" r="4" />
                              <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                            </svg>
                            <span>{challenge.participants.toLocaleString()} creators (Demo)</span>
                          </div>
                          <span>{challenge.daysLeft}d left</span>
                        </div>

                        <div className="cl-card-actions">
                          <button
                            type="button"
                            className="cl-btn-card-secondary"
                            onClick={() => setActiveChallengeModal(challenge)}
                          >
                            View
                          </button>
                          <button
                            type="button"
                            className={`cl-btn-card-participate ${
                              challenge.hasJoined ? 'joined' : ''
                            }`}
                            onClick={() => handleToggleParticipate(challenge.id)}
                            aria-label={`${challenge.hasJoined ? 'Leave' : 'Participate in'} ${challenge.title}`}
                          >
                            {challenge.hasJoined ? 'Joined ✓' : 'Participate'}
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>

              {/* 6 & 7. SPLIT SECTION: TOP CREATORS & COMMUNITY ACTIVITY */}
              <div className="cl-split-grid">
                {/* 6. TOP CREATORS */}
                <section aria-labelledby="creators-heading">
                  <div className="cl-section-header">
                    <div className="cl-section-title-wrap">
                      <h2 id="creators-heading" className="cl-section-title">
                        Top Creators
                        <span className="cl-demo-pill">Spotlight</span>
                      </h2>
                      <span className="cl-section-subtitle">
                        Discover builders and tip wallet-linked creators on Robinhood Chain
                      </span>
                    </div>
                    <button
                      type="button"
                      className="cl-btn-create-creator"
                      onClick={() => {
                        setCreateProfileError(null)
                        setCreateProfileModalOpen(true)
                      }}
                    >
                      {myOwnedProfile ? 'Manage My Profile' : '+ Create Profile'}
                    </button>
                  </div>

                  <div className="cl-creators-list">
                    {creators.map((creator) => {
                      const isOwner = Boolean(
                        walletAddress &&
                        creator.ownerAddress &&
                        creator.ownerAddress.toLowerCase() === walletAddress.toLowerCase()
                      )
                      return (
                        <article
                          key={creator.id}
                          className={`cl-creator-card ${creator.isUserOwned ? 'user-owned' : ''}`}
                        >
                          <div className="cl-creator-info-group">
                            {/* CSS-based avatar with custom gradient & initials */}
                            <div
                              className="cl-creator-avatar"
                              style={{ background: creator.avatarGradient }}
                              aria-label={`Avatar for ${creator.name}`}
                            >
                              {creator.avatarInitials}
                              <span className="cl-avatar-dot" />
                            </div>

                            <div className="cl-creator-details">
                              <div className="cl-creator-name-row">
                                <span className="cl-creator-name">{creator.name}</span>
                                <span className="cl-creator-handle">{creator.handle}</span>
                                <span className="cl-creator-role-tag">{creator.role}</span>
                                {isOwner && (
                                  <span className="cl-owner-pill">You (Owner)</span>
                                )}
                              </div>
                              <p className="cl-creator-bio">{creator.bio}</p>

                              {/* Payout address status row */}
                              <div className="cl-creator-payout-row">
                                {creator.walletAddress ? (
                                  <span
                                    className="cl-payout-badge linked"
                                    title={`Wallet-linked Robinhood Chain recipient address: ${creator.walletAddress}`}
                                  >
                                    <span className="cl-payout-dot" />
                                    Payout: {shortenAddress(creator.walletAddress)}
                                  </span>
                                ) : (
                                  <span
                                    className="cl-payout-badge unlinked"
                                    title="Demonstration creator without on-chain payout address"
                                  >
                                    <span className="cl-payout-dot" />
                                    No payout wallet linked (Demo)
                                  </span>
                                )}
                              </div>

                              <span className="cl-creator-followers">
                                {creator.followers.toLocaleString()} followers {creator.isDemo ? '(Demo metric)' : ''}
                              </span>
                            </div>
                          </div>

                          {/* Card actions: Tip $WIF + Follow */}
                          <div className="cl-creator-card-actions">
                            <button
                              type="button"
                              className={`cl-btn-tip ${!creator.walletAddress ? 'disabled' : ''}`}
                              disabled={!creator.walletAddress}
                              onClick={() => handleTipClick(creator)}
                              title={
                                creator.walletAddress
                                  ? `Tip $WIF to ${creator.name} (${shortenAddress(creator.walletAddress)})`
                                  : 'Tipping unavailable: Demonstration profile has no linked payout address'
                              }
                              aria-label={`Tip $WIF to ${creator.name}`}
                            >
                              <span className="cl-tip-icon">⚡</span>
                              Tip $WIF
                            </button>

                            <button
                              type="button"
                              className={`cl-btn-follow ${
                                creator.isFollowing ? 'following' : 'unfollowed'
                              }`}
                              onClick={() => handleToggleFollow(creator.id)}
                              aria-label={`${creator.isFollowing ? 'Unfollow' : 'Follow'} ${creator.name}`}
                            >
                              {creator.isFollowing ? 'Following ✓' : 'Follow'}
                            </button>
                          </div>
                        </article>
                      )
                    })}
                  </div>
                </section>

                {/* 7. COMMUNITY ACTIVITY */}
                <section aria-labelledby="activity-heading">
                  <div className="cl-section-header">
                    <div className="cl-section-title-wrap">
                      <h2 id="activity-heading" className="cl-section-title">
                        Community Activity
                      </h2>
                      <span className="cl-section-subtitle">
                        Live Demo Feed · Demonstration data
                      </span>
                    </div>
                  </div>

                  <div className="cl-activity-card">
                    <ul className="cl-activity-list">
                      {INITIAL_ACTIVITIES.map((activity) => (
                        <li key={activity.id} className="cl-activity-item">
                          <div className="cl-activity-avatar" aria-hidden="true">
                            {activity.avatarInitials}
                          </div>
                          <div className="cl-activity-content">
                            <p>
                              <span className="cl-activity-actor">{activity.actor}</span>{' '}
                              {activity.action}{' '}
                              <span className="cl-activity-target">{activity.target}</span>
                            </p>
                            <span className="cl-activity-time">{activity.time}</span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                </section>
              </div>
            </>
          )}

          {/* VIEW: CHALLENGES HUB */}
          {activeNav === 'challenges' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
              <div className="cl-notice-box">
                <strong>Challenges Directory:</strong> Discover open sprints, submit milestones, and
                earn peer recognition across borderless creator pods.
              </div>

              {/* Category filters */}
              <div className="cl-challenges-filters" role="tablist">
                {(['All', 'Design', 'Development', 'AI & Content'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={selectedCategory === cat}
                    className={`cl-filter-chip ${selectedCategory === cat ? 'active' : ''}`}
                    onClick={() => setSelectedCategory(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {/* Grid with all challenges */}
              <div className="cl-challenges-grid">
                {[featuredChallenge, ...challenges].map((challenge) => (
                  <article key={challenge.id} className="cl-challenge-card">
                    <div className="cl-card-top-row">
                      <span className="cl-category-tag">{challenge.category}</span>
                      <span
                        className={`cl-status-pill ${
                          challenge.status === 'Active' ? 'active' : 'ending'
                        }`}
                      >
                        <span className="cl-status-pulse" />
                        {challenge.status}
                      </span>
                    </div>
                    <h3 className="cl-challenge-card-title">{challenge.title}</h3>
                    <div className="cl-challenge-creator">Hosted by {challenge.creator}</div>
                    <p className="cl-challenge-card-desc">{challenge.description}</p>
                    <div className="cl-challenge-stats-strip">
                      <span>{challenge.participants.toLocaleString()} creators</span>
                      <span>{challenge.daysLeft}d remaining</span>
                    </div>
                    <div className="cl-card-actions">
                      <button
                        type="button"
                        className="cl-btn-card-secondary"
                        onClick={() => setActiveChallengeModal(challenge)}
                      >
                        View
                      </button>
                      <button
                        type="button"
                        className={`cl-btn-card-participate ${
                          challenge.hasJoined ? 'joined' : ''
                        }`}
                        onClick={() => handleToggleParticipate(challenge.id)}
                      >
                        {challenge.hasJoined ? 'Joined ✓' : 'Participate'}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}

          {/* VIEW: CREATORS DIRECTORY */}
          {activeNav === 'creators' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              <div className="cl-section-header" style={{ marginBottom: 0 }}>
                <div className="cl-section-title-wrap">
                  <h2 className="cl-section-title">Creator Directory</h2>
                  <span className="cl-section-subtitle">
                    Wallet-linked builders on Robinhood Chain and community showcase profiles
                  </span>
                </div>
                <button
                  type="button"
                  className="cl-btn-create-creator"
                  onClick={() => {
                    setCreateProfileError(null)
                    setCreateProfileModalOpen(true)
                  }}
                >
                  {myOwnedProfile ? 'Manage My Profile' : '+ Create Profile'}
                </button>
              </div>

              <div className="cl-notice-box">
                <strong>Creator Directory (MVP Preview):</strong> Follow standout builders, tip wallet-linked creators on Robinhood Chain,
                and link your own creator profile. Note: User-created profiles are persisted locally in your browser storage (<code>localStorage</code>) for this hackathon milestone.
              </div>

              <div className="cl-creators-list">
                {creators.map((creator) => {
                  const isOwner = Boolean(
                    walletAddress &&
                    creator.ownerAddress &&
                    creator.ownerAddress.toLowerCase() === walletAddress.toLowerCase()
                  )
                  return (
                    <article
                      key={creator.id}
                      className={`cl-creator-card ${creator.isUserOwned ? 'user-owned' : ''}`}
                    >
                      <div className="cl-creator-info-group">
                        <div
                          className="cl-creator-avatar"
                          style={{ background: creator.avatarGradient }}
                          aria-label={`Avatar for ${creator.name}`}
                        >
                          {creator.avatarInitials}
                          <span className="cl-avatar-dot" />
                        </div>
                        <div className="cl-creator-details">
                          <div className="cl-creator-name-row">
                            <span className="cl-creator-name">{creator.name}</span>
                            <span className="cl-creator-handle">{creator.handle}</span>
                            <span className="cl-creator-role-tag">{creator.role}</span>
                            {isOwner && (
                              <span className="cl-owner-pill">You (Owner)</span>
                            )}
                          </div>
                          <p className="cl-creator-bio">{creator.bio}</p>

                          {/* Payout address status row */}
                          <div className="cl-creator-payout-row">
                            {creator.walletAddress ? (
                              <span
                                className="cl-payout-badge linked"
                                title={`Wallet-linked Robinhood Chain recipient address: ${creator.walletAddress}`}
                              >
                                <span className="cl-payout-dot" />
                                Payout: {shortenAddress(creator.walletAddress)}
                              </span>
                            ) : (
                              <span
                                className="cl-payout-badge unlinked"
                                title="Demonstration creator without on-chain payout address"
                              >
                                <span className="cl-payout-dot" />
                                No payout wallet linked (Demo)
                              </span>
                            )}
                          </div>

                          <span className="cl-creator-followers">
                            {creator.followers.toLocaleString()} followers {creator.isDemo ? '(Demo metric)' : ''}
                          </span>
                        </div>
                      </div>

                      {/* Card actions: Tip $WIF + Follow */}
                      <div className="cl-creator-card-actions">
                        <button
                          type="button"
                          className={`cl-btn-tip ${!creator.walletAddress ? 'disabled' : ''}`}
                          disabled={!creator.walletAddress}
                          onClick={() => handleTipClick(creator)}
                          title={
                            creator.walletAddress
                              ? `Tip $WIF to ${creator.name} (${shortenAddress(creator.walletAddress)})`
                              : 'Tipping unavailable: Demonstration profile has no linked payout address'
                          }
                          aria-label={`Tip $WIF to ${creator.name}`}
                        >
                          <span className="cl-tip-icon">⚡</span>
                          Tip $WIF
                        </button>

                        <button
                          type="button"
                          className={`cl-btn-follow ${
                            creator.isFollowing ? 'following' : 'unfollowed'
                          }`}
                          onClick={() => handleToggleFollow(creator.id)}
                          aria-label={`${creator.isFollowing ? 'Unfollow' : 'Follow'} ${creator.name}`}
                        >
                          {creator.isFollowing ? 'Following ✓' : 'Follow'}
                        </button>
                      </div>
                    </article>
                  )
                })}
              </div>
            </div>
          )}

          {/* VIEW: LEADERBOARD */}
          {activeNav === 'leaderboard' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div className="cl-notice-box">
                <strong>Hackathon Season Leaderboard (Demo):</strong> Ranks and points reflect sample
                demonstration metrics for milestone participation.
              </div>
              <div className="cl-leaderboard-card">
                <table className="cl-table">
                  <thead>
                    <tr>
                      <th>Rank</th>
                      <th>Creator</th>
                      <th>Points (Demo)</th>
                      <th>Milestones Completed</th>
                      <th>Current Streak</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      { rank: 1, name: 'Elena Vance', handle: '@elenavance', points: '14,250', milestones: 18, streak: '7 days' },
                      { rank: 2, name: 'Amara Okafor', handle: '@amara_creates', points: '12,890', milestones: 15, streak: '5 days' },
                      { rank: 3, name: 'Marcus Chen', handle: '@marcusdev', points: '11,400', milestones: 13, streak: '4 days' },
                      { rank: 4, name: 'Julian Ortiz', handle: '@julianui', points: '9,820', milestones: 10, streak: '3 days' },
                      { rank: 5, name: 'Sofia Patel', handle: '@sofiacodes', points: '8,450', milestones: 8, streak: '2 days' },
                    ].map((entry) => (
                      <tr key={entry.rank}>
                        <td>
                          <span
                            className={`cl-rank-badge ${
                              entry.rank === 1
                                ? 'top-1'
                                : entry.rank === 2
                                ? 'top-2'
                                : entry.rank === 3
                                ? 'top-3'
                                : ''
                            }`}
                          >
                            {entry.rank}
                          </span>
                        </td>
                        <td>
                          <strong style={{ color: 'var(--text-primary)' }}>{entry.name}</strong>{' '}
                          <span style={{ color: 'var(--text-muted)', fontSize: '12px' }}>{entry.handle}</span>
                        </td>
                        <td style={{ color: 'var(--accent-green)', fontWeight: 600 }}>{entry.points} XP</td>
                        <td>{entry.milestones} completed</td>
                        <td>{entry.streak}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* VIEW: SETTINGS */}
          {activeNav === 'settings' && (
            <div className="cl-settings-grid">
              <div className="cl-settings-card">
                <h3 className="cl-settings-card-title">Community Preferences</h3>
                <div className="cl-settings-item">
                  <div>
                    <span className="cl-settings-item-label">Demo Simulation Mode</span>
                    <p className="cl-settings-item-desc">Keep client interactions within sample demonstration state</p>
                  </div>
                  <span className="cl-demo-pill" style={{ color: 'var(--accent-green)' }}>Active</span>
                </div>
                <div className="cl-settings-item">
                  <div>
                    <span className="cl-settings-item-label">Notifications</span>
                    <p className="cl-settings-item-desc">Receive popups for peer challenge milestones</p>
                  </div>
                  <span className="cl-demo-pill">Enabled</span>
                </div>
              </div>

              <div className="cl-settings-card">
                <h3 className="cl-settings-card-title">Hackathon Information</h3>
                <div className="cl-settings-item">
                  <div>
                    <span className="cl-settings-item-label">Project</span>
                    <p className="cl-settings-item-desc">CreatorLoop for World Is Flat Hackathon</p>
                  </div>
                  <span className="cl-demo-pill">v0.1.0</span>
                </div>
                <div className="cl-settings-item">
                  <div>
                    <span className="cl-settings-item-label">Web3 Wallet Integration</span>
                    <p className="cl-settings-item-desc">
                      {walletAddress
                        ? `Connected (${shortenAddress(walletAddress)}) · ${isRobinhoodChain ? 'Robinhood Chain' : 'Wrong Network'}`
                        : 'MetaMask on Robinhood Chain Mainnet (Chain ID: 4663)'}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="cl-btn-card-secondary"
                    onClick={() => setWalletModalOpen(true)}
                  >
                    {walletAddress ? 'Manage wallet' : 'Connect wallet'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* MODAL: Real MetaMask Wallet Status Modal */}
      {walletModalOpen && (
        <div
          className="cl-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="wallet-modal-title"
          onClick={() => setWalletModalOpen(false)}
        >
          <div
            className="cl-modal-dialog"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="cl-modal-header">
              <div className="cl-modal-title" id="wallet-modal-title">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" />
                  <path d="M3 5v14a2 2 0 0 0 2 2h16v-5" />
                  <path d="M18 12a2 2 0 0 0 0 4h4v-4Z" />
                </svg>
                MetaMask Wallet Status
              </div>
              <button
                type="button"
                className="cl-modal-close-btn"
                onClick={() => setWalletModalOpen(false)}
                aria-label="Close dialog"
              >
                ✕
              </button>
            </div>

            <div className="cl-modal-body">
              {walletError && (
                <div className="cl-error-box" role="alert">
                  <div>
                    <strong>Wallet Notice:</strong> {walletError}
                  </div>
                  <button
                    type="button"
                    className="cl-error-close"
                    onClick={() => setWalletError(null)}
                    aria-label="Dismiss error"
                  >
                    ✕
                  </button>
                </div>
              )}

              {!walletAddress ? (
                <>
                  <div className="cl-notice-box">
                    Connect your MetaMask wallet to interact with CreatorLoop on Robinhood Chain mainnet.
                  </div>

                  <div className="cl-wallet-card">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                        Extension Status
                      </span>
                      <span
                        className="cl-demo-pill"
                        style={{ color: metaMaskDetected ? 'var(--accent-green)' : 'var(--status-ending)' }}
                      >
                        {metaMaskDetected ? 'MetaMask Detected' : 'MetaMask Not Detected'}
                      </span>
                    </div>
                    <p style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                      {metaMaskDetected
                        ? 'Ready to connect. Clicking below will open the MetaMask authorization prompt.'
                        : 'MetaMask was not found in your browser. Please install the MetaMask extension from metamask.io.'}
                    </p>

                    {metaMaskDetected ? (
                      <button
                        type="button"
                        className="cl-btn-primary"
                        style={{ width: '100%', justifyContent: 'center', marginTop: '6px' }}
                        onClick={handleConnectWallet}
                        disabled={isConnectingWallet}
                      >
                        {isConnectingWallet ? 'Connecting...' : 'Connect with MetaMask'}
                      </button>
                    ) : (
                      <a
                        href="https://metamask.io"
                        target="_blank"
                        rel="noreferrer"
                        className="cl-btn-secondary"
                        style={{ width: '100%', justifyContent: 'center', marginTop: '6px', textAlign: 'center' }}
                      >
                        Download MetaMask
                      </a>
                    )}
                  </div>

                  <div className="cl-wallet-details-grid">
                    <div className="cl-wallet-detail-item">
                      <span className="cl-wallet-detail-label">Target Network</span>
                      <span className="cl-wallet-detail-value">{robinhoodChain.name}</span>
                    </div>
                    <div className="cl-wallet-detail-item">
                      <span className="cl-wallet-detail-label">Chain ID</span>
                      <span className="cl-wallet-detail-value">4663 (0x1237)</span>
                    </div>
                    <div className="cl-wallet-detail-item">
                      <span className="cl-wallet-detail-label">Currency</span>
                      <span className="cl-wallet-detail-value">ETH (18 Decimals)</span>
                    </div>
                    <div className="cl-wallet-detail-item">
                      <span className="cl-wallet-detail-label">Block Explorer</span>
                      <a
                        href={robinhoodChain.blockExplorers.default.url}
                        target="_blank"
                        rel="noreferrer"
                        className="cl-wallet-detail-value"
                        style={{ color: 'var(--accent-green)', textDecoration: 'underline' }}
                      >
                        Blockscout
                      </a>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="cl-wallet-card">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.6px', fontWeight: 600 }}>
                        Connected Account
                      </span>
                      <span className="cl-demo-pill" style={{ color: 'var(--accent-green)' }}>
                        Active
                      </span>
                    </div>
                    <div className="cl-address-box">
                      <span>{walletAddress}</span>
                      <button
                        type="button"
                        className="cl-copy-btn"
                        onClick={() => handleCopyAddress(walletAddress)}
                        aria-label="Copy address"
                      >
                        Copy
                      </button>
                    </div>
                  </div>

                  <div className="cl-wallet-card">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                        Network Status
                      </span>
                      <span
                        className={`cl-status-pill ${isRobinhoodChain ? 'active' : 'ending'}`}
                      >
                        <span className={`cl-wallet-status-dot ${!isRobinhoodChain ? 'warning' : ''}`} />
                        {isRobinhoodChain ? 'Robinhood Chain (4663)' : `Unsupported Chain (${walletChainId ?? 'Unknown'})`}
                      </span>
                    </div>

                    {isRobinhoodChain ? (
                      <div style={{ fontSize: '13px', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <p>
                          Your wallet is configured and connected to <strong>Robinhood Chain Mainnet</strong>.
                        </p>
                        <a
                          href={`${robinhoodChain.blockExplorers.default.url}/address/${walletAddress}`}
                          target="_blank"
                          rel="noreferrer"
                          style={{ color: 'var(--accent-green)', fontSize: '12px', textDecoration: 'underline' }}
                        >
                          View account on Robinhood Chain Blockscout ↗
                        </a>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <p style={{ fontSize: '13px', color: '#fbbf24', lineHeight: 1.5 }}>
                          Your wallet is currently on an unsupported network (Chain ID: {walletChainId ?? 'Unknown'}).
                          Switch to Robinhood Chain to interact on mainnet.
                        </p>
                        <button
                          type="button"
                          className="cl-btn-primary"
                          style={{ width: '100%', justifyContent: 'center' }}
                          onClick={handleSwitchNetwork}
                          disabled={isSwitchingNetwork}
                        >
                          {isSwitchingNetwork ? 'Switching Network...' : 'Switch to Robinhood Chain'}
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="cl-wallet-details-grid">
                    <div className="cl-wallet-detail-item">
                      <span className="cl-wallet-detail-label">Network Name</span>
                      <span className="cl-wallet-detail-value">{isRobinhoodChain ? 'Robinhood Chain' : 'External Network'}</span>
                    </div>
                    <div className="cl-wallet-detail-item">
                      <span className="cl-wallet-detail-label">Chain ID</span>
                      <span className="cl-wallet-detail-value">{walletChainId ?? 'N/A'}</span>
                    </div>
                    <div className="cl-wallet-detail-item">
                      <span className="cl-wallet-detail-label">RPC Endpoint</span>
                      <span className="cl-wallet-detail-value" style={{ fontSize: '11px' }}>
                        {isRobinhoodChain ? 'rpc.mainnet.chain.robinhood.com' : 'External RPC'}
                      </span>
                    </div>
                    <div className="cl-wallet-detail-item">
                      <span className="cl-wallet-detail-label">Explorer</span>
                      <span className="cl-wallet-detail-value" style={{ fontSize: '11px' }}>
                        {isRobinhoodChain ? 'robinhoodchain.blockscout.com' : 'External Explorer'}
                      </span>
                    </div>
                  </div>

                  <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
                    <button
                      type="button"
                      className="cl-btn-secondary"
                      style={{ width: '100%', justifyContent: 'center', color: '#f87171' }}
                      onClick={handleDisconnectWallet}
                    >
                      Disconnect from app
                    </button>
                    <p style={{ fontSize: '11px', color: 'var(--text-muted)', textAlign: 'center', marginTop: '6px' }}>
                      Disconnecting resets your session in CreatorLoop. To fully revoke site permissions, use Connected Sites in MetaMask.
                    </p>
                  </div>
                </>
              )}
            </div>

            <div className="cl-modal-footer">
              <button
                type="button"
                className="cl-btn-secondary"
                onClick={() => setWalletModalOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Creator Profile Creation and Management */}
      {createProfileModalOpen && (
        <div
          className="cl-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="creator-profile-modal-title"
          onClick={() => setCreateProfileModalOpen(false)}
        >
          <div
            className="cl-modal-dialog"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="cl-modal-header">
              <div className="cl-modal-title" id="creator-profile-modal-title">
                {myOwnedProfile ? 'Manage Creator Profile' : 'Create My Creator Profile'}
              </div>
              <button
                type="button"
                className="cl-modal-close-btn"
                onClick={() => setCreateProfileModalOpen(false)}
                aria-label="Close creator profile modal"
              >
                ✕
              </button>
            </div>

            <div className="cl-modal-body">
              {!walletAddress ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    An active MetaMask wallet connection is required to create a creator profile and automatically link your non-custodial payout address.
                  </p>
                  <button
                    type="button"
                    className="cl-btn-primary"
                    style={{ width: '100%', justifyContent: 'center' }}
                    onClick={() => {
                      setCreateProfileModalOpen(false)
                      handleConnectWallet()
                    }}
                    disabled={isConnectingWallet}
                  >
                    {isConnectingWallet ? 'Connecting...' : 'Connect MetaMask Wallet'}
                  </button>
                </div>
              ) : !isRobinhoodChain ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div className="cl-form-error">
                    Your wallet is currently on chain {walletChainId ?? 'Unknown'}. Robinhood Chain Mainnet (Chain ID 4663) is required to associate and register your creator profile.
                  </div>
                  <button
                    type="button"
                    className="cl-btn-primary"
                    style={{ width: '100%', justifyContent: 'center' }}
                    onClick={handleSwitchNetwork}
                    disabled={isSwitchingNetwork}
                  >
                    {isSwitchingNetwork ? 'Switching Network...' : 'Switch to Robinhood Chain'}
                  </button>
                </div>
              ) : myOwnedProfile ? (
                /* Manage existing profile view */
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div
                      className="cl-creator-avatar"
                      style={{ background: myOwnedProfile.avatarGradient }}
                      aria-label={`Avatar for ${myOwnedProfile.name}`}
                    >
                      {myOwnedProfile.avatarInitials}
                      <span className="cl-avatar-dot" />
                    </div>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '16px' }}>
                          {myOwnedProfile.name}
                        </span>
                        <span className="cl-owner-pill">You (Owner)</span>
                      </div>
                      <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                        {myOwnedProfile.handle} · {myOwnedProfile.role}
                      </span>
                    </div>
                  </div>

                  <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                    {myOwnedProfile.bio}
                  </p>

                  <div className="cl-form-group">
                    <label className="cl-form-label">Linked Payout Address (Robinhood Chain)</label>
                    <div className="cl-readonly-wallet-box">
                      <span className="cl-readonly-addr">{myOwnedProfile.walletAddress}</span>
                      <span className="cl-locked-badge">Active Wallet</span>
                    </div>
                    <span className="cl-form-hint">
                      This address receives direct, peer-to-peer $WIF tips from supporters on Robinhood Chain mainnet.
                    </span>
                  </div>

                  <div className="cl-storage-disclaimer">
                    ℹ️ <strong>Hackathon MVP Note:</strong> This profile is saved locally in your browser storage (<code>localStorage</code>) and linked to your active wallet address.
                  </div>

                  <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <button
                      type="button"
                      className="cl-btn-secondary"
                      style={{ color: '#f87171', borderColor: 'rgba(239, 68, 68, 0.3)' }}
                      onClick={() => handleDeleteOwnProfile(myOwnedProfile.id)}
                    >
                      Remove Profile
                    </button>
                    <button
                      type="button"
                      className="cl-btn-secondary"
                      onClick={() => setCreateProfileModalOpen(false)}
                    >
                      Close
                    </button>
                  </div>
                </div>
              ) : (
                /* Profile creation form */
                <form onSubmit={handleCreateProfileSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {createProfileError && (
                    <div className="cl-form-error">{createProfileError}</div>
                  )}

                  <div className="cl-form-group">
                    <label className="cl-form-label" htmlFor="creator-display-name">
                      Display Name *
                    </label>
                    <input
                      id="creator-display-name"
                      className="cl-form-input"
                      type="text"
                      placeholder="e.g. Alex Rivera"
                      value={newCreatorName}
                      onChange={(e) => setNewCreatorName(e.target.value)}
                      maxLength={50}
                      required
                    />
                  </div>

                  <div className="cl-form-group">
                    <label className="cl-form-label" htmlFor="creator-handle">
                      Creator Handle *
                    </label>
                    <input
                      id="creator-handle"
                      className="cl-form-input"
                      type="text"
                      placeholder="e.g. alexrivera (letters, numbers, _)"
                      value={newCreatorHandle}
                      onChange={(e) => setNewCreatorHandle(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))}
                      maxLength={30}
                      required
                    />
                    <span className="cl-form-hint">
                      Will be registered as @{newCreatorHandle.trim() || 'handle'}
                    </span>
                  </div>

                  <div className="cl-form-group">
                    <label className="cl-form-label" htmlFor="creator-role">
                      Role or Craft
                    </label>
                    <input
                      id="creator-role"
                      className="cl-form-input"
                      type="text"
                      placeholder="e.g. Web3 Creative Developer, 3D Animator"
                      value={newCreatorRole}
                      onChange={(e) => setNewCreatorRole(e.target.value)}
                      maxLength={40}
                    />
                  </div>

                  <div className="cl-form-group">
                    <label className="cl-form-label" htmlFor="creator-bio">
                      Short Biography *
                    </label>
                    <textarea
                      id="creator-bio"
                      className="cl-form-textarea"
                      placeholder="Describe your creative work, background, or hackathon project focus..."
                      value={newCreatorBio}
                      onChange={(e) => setNewCreatorBio(e.target.value)}
                      maxLength={300}
                      required
                    />
                    <span className="cl-form-hint">
                      {newCreatorBio.length}/300 characters (minimum 5)
                    </span>
                  </div>

                  <div className="cl-form-group">
                    <label className="cl-form-label">
                      Payout Wallet Address (Locked)
                    </label>
                    <div className="cl-readonly-wallet-box">
                      <span className="cl-readonly-addr">{walletAddress}</span>
                      <span className="cl-locked-badge">🔒 Locked</span>
                    </div>
                    <span className="cl-form-hint">
                      Automatically locked to your connected Robinhood Chain address ({shortenAddress(walletAddress)}). Manual input is disabled to guarantee non-custodial payouts.
                    </span>
                  </div>

                  <div className="cl-storage-disclaimer">
                    ℹ️ <strong>Hackathon MVP Note:</strong> User creator profiles are stored locally in your browser for this milestone.
                  </div>

                  <div className="cl-modal-footer" style={{ padding: '12px 0 0 0', marginTop: '6px' }}>
                    <button
                      type="button"
                      className="cl-btn-secondary"
                      onClick={() => setCreateProfileModalOpen(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="cl-btn-primary"
                    >
                      Create Profile
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: $WIF Tipping Modal (Milestone 3.2) */}
      {tipModalOpen && tipRecipient && (
        <div
          className="cl-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tip-modal-title"
          onClick={() => {
            if (tipTxStage !== 'awaiting_signature' && tipTxStage !== 'confirming') {
              handleCloseTipModal()
            }
          }}
        >
          <div
            className="cl-modal-dialog"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '480px' }}
          >
            <div className="cl-modal-header">
              <div className="cl-modal-title" id="tip-modal-title">
                {tipTxStage === 'awaiting_signature'
                  ? 'MetaMask Approval'
                  : tipTxStage === 'confirming'
                  ? 'Confirming Transaction'
                  : tipTxStage === 'success'
                  ? 'Tip Confirmed'
                  : tipTxStage === 'reverted'
                  ? 'Transaction Reverted'
                  : tipTxStage === 'pending_timeout'
                  ? 'Transaction Pending'
                  : tipReviewStep
                  ? 'Review Tip Details'
                  : `Tip $WIF to ${tipRecipient.name}`}
              </div>
              <button
                type="button"
                className="cl-modal-close-btn"
                onClick={handleCloseTipModal}
                aria-label="Close tip modal"
                disabled={tipTxStage === 'awaiting_signature' || tipTxStage === 'confirming'}
                style={
                  tipTxStage === 'awaiting_signature' || tipTxStage === 'confirming'
                    ? { opacity: 0.3, cursor: 'not-allowed', pointerEvents: 'none' }
                    : undefined
                }
              >
                ✕
              </button>
            </div>

            <div className="cl-modal-body">
              {!walletAddress ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    An active MetaMask wallet connection is required to send $WIF tips to creators on Robinhood Chain.
                  </p>
                  <button
                    type="button"
                    className="cl-btn-primary"
                    style={{ width: '100%', justifyContent: 'center' }}
                    onClick={() => {
                      handleCloseTipModal()
                      handleConnectWallet()
                    }}
                    disabled={isConnectingWallet}
                  >
                    {isConnectingWallet ? 'Connecting...' : 'Connect MetaMask Wallet'}
                  </button>
                </div>
              ) : !isRobinhoodChain ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div className="cl-form-error">
                    Your wallet is currently on chain {walletChainId ?? 'Unknown'}. Robinhood Chain Mainnet (Chain ID 4663) is required to tip $WIF tokens.
                  </div>
                  <button
                    type="button"
                    className="cl-btn-primary"
                    style={{ width: '100%', justifyContent: 'center' }}
                    onClick={handleSwitchNetwork}
                    disabled={isSwitchingNetwork}
                  >
                    {isSwitchingNetwork ? 'Switching Network...' : 'Switch to Robinhood Chain'}
                  </button>
                </div>
              ) : tipRecipient.walletAddress && walletAddress.toLowerCase() === tipRecipient.walletAddress.toLowerCase() ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div className="cl-form-error">
                    <strong>Self-tipping not supported:</strong> Your currently connected wallet ({shortenAddress(walletAddress)}) is the payout address for {tipRecipient.name}. Please switch accounts in MetaMask to tip this creator.
                  </div>
                  <div className="cl-readonly-wallet-box">
                    <span className="cl-readonly-addr">{walletAddress}</span>
                    <span className="cl-locked-badge">Your Payout Wallet</span>
                  </div>
                  <button
                    type="button"
                    className="cl-btn-secondary"
                    onClick={handleCloseTipModal}
                    style={{ marginTop: '8px', alignSelf: 'flex-end' }}
                  >
                    Close
                  </button>
                </div>
              ) : tipReviewStep ? (
                /* REVIEW & TRANSACTION LIFECYCLE STEP (Milestone 3.3B) */
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {tipTxStage === 'idle' ? (
                    <>
                      <div className="cl-review-card">
                        <div className="cl-review-row">
                          <span className="cl-review-label">Creator</span>
                          <span className="cl-review-value">{tipRecipient.name} ({tipRecipient.handle})</span>
                        </div>
                        <div className="cl-review-row">
                          <span className="cl-review-label">Recipient Payout Address</span>
                          <span className="cl-review-value mono" title={tipRecipient.walletAddress}>
                            {shortenAddress(tipRecipient.walletAddress || '')}
                          </span>
                        </div>
                        <div className="cl-review-row">
                          <span className="cl-review-label">Sender Wallet</span>
                          <span className="cl-review-value mono" title={walletAddress}>
                            {shortenAddress(walletAddress)}
                          </span>
                        </div>
                        <div className="cl-review-row" style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '10px' }}>
                          <span className="cl-review-label">Tip Amount</span>
                          <span className="cl-review-value highlight">
                            {tipAmount.trim().startsWith('.') ? `0${tipAmount.trim()}` : tipAmount.trim()} $WIF
                          </span>
                        </div>
                        <div className="cl-review-row">
                          <span className="cl-review-label">Remaining $WIF Balance</span>
                          <span className="cl-review-value mono">
                            {tipWifBalance
                              ? `${formatUnits(
                                  tipWifBalance.raw - parseUnits(
                                    tipAmount.trim().startsWith('.') ? `0${tipAmount.trim()}` : tipAmount.trim(),
                                    WIF_DEFAULT_DECIMALS
                                  ),
                                  WIF_DEFAULT_DECIMALS
                                )} $WIF`
                              : 'N/A'}
                          </span>
                        </div>
                      </div>

                      <div className="cl-gas-notice">
                        <span className="cl-gas-notice-icon">⛽</span>
                        <span>
                          Estimated network gas fee is paid in Robinhood Chain ETH. Ensure you have native ETH to broadcast.
                        </span>
                      </div>

                      {tipValidationError && (
                        <div className="cl-form-error">{tipValidationError}</div>
                      )}

                      <div className="cl-modal-footer" style={{ padding: '12px 0 0 0', marginTop: '4px' }}>
                        <button
                          type="button"
                          className="cl-btn-secondary"
                          onClick={() => {
                            setTipReviewStep(false)
                            setTipValidationError(null)
                            setTipTxError(null)
                          }}
                        >
                          Back to Edit
                        </button>
                        <button
                          type="button"
                          className="cl-btn-primary"
                          onClick={handleConfirmAndSendTip}
                        >
                          Confirm & Send Tip
                        </button>
                      </div>
                    </>
                  ) : tipTxStage === 'awaiting_signature' ? (
                    <div className="cl-tx-status-card awaiting">
                      <div className="cl-tx-spinner" />
                      <div className="cl-tx-status-title">Confirm in MetaMask</div>
                      <p className="cl-tx-status-desc">
                        Please review and confirm the $WIF tip transaction in your MetaMask wallet extension.
                      </p>
                      <div className="cl-tx-summary-mini">
                        Sending <strong>{tipAmount.trim().startsWith('.') ? `0${tipAmount.trim()}` : tipAmount.trim()} $WIF</strong> to <strong>{tipRecipient.name}</strong>
                      </div>
                      <div className="cl-tx-warning-box">
                        ⚠️ Please respond to the MetaMask prompt. Do not close or refresh this window.
                      </div>
                    </div>
                  ) : tipTxStage === 'confirming' ? (
                    <div className="cl-tx-status-card confirming">
                      <div className="cl-tx-spinner" />
                      <div className="cl-tx-status-title">Broadcasting to Robinhood Chain</div>
                      <p className="cl-tx-status-desc">
                        Your transaction has been submitted to Robinhood Chain Mainnet. Waiting for block confirmation...
                      </p>
                      <div className="cl-tx-hash-box">
                        <span className="cl-tx-hash-label">Transaction Hash</span>
                        <div className="cl-tx-hash-row">
                          <a
                            href={`https://robinhoodchain.blockscout.com/tx/${tipTxHash}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="cl-tx-hash-link"
                            title="View on Robinhood Chain Blockscout"
                          >
                            {tipTxHash ? shortenAddress(tipTxHash, 8) : ''} ↗
                          </a>
                          <button
                            type="button"
                            className="cl-copy-hash-btn"
                            onClick={() => tipTxHash && handleCopyHash(tipTxHash)}
                            title="Copy full transaction hash"
                          >
                            Copy
                          </button>
                        </div>
                      </div>
                      <div className="cl-tx-warning-box">
                        ⏳ Transaction in progress. Please keep this window open until confirmation completes.
                      </div>
                    </div>
                  ) : tipTxStage === 'success' ? (
                    <div className="cl-tx-status-card success">
                      <div className="cl-tx-icon-circle success">✓</div>
                      <div className="cl-tx-status-title">Tip Confirmed!</div>
                      <p className="cl-tx-status-desc">
                        Successfully transferred <strong>{tipAmount.trim().startsWith('.') ? `0${tipAmount.trim()}` : tipAmount.trim()} $WIF</strong> to <strong>{tipRecipient.name}</strong> on Robinhood Chain Mainnet.
                      </p>
                      <div className="cl-tx-details-box">
                        <div className="cl-tx-detail-row">
                          <span className="cl-tx-detail-label">Recipient</span>
                          <span className="cl-tx-detail-val">{tipRecipient.name}</span>
                        </div>
                        {tipReceiptResult?.blockNumber && (
                          <div className="cl-tx-detail-row">
                            <span className="cl-tx-detail-label">Block Number</span>
                            <span className="cl-tx-detail-val">#{tipReceiptResult.blockNumber.toString()}</span>
                          </div>
                        )}
                        <div className="cl-tx-detail-row">
                          <span className="cl-tx-detail-label">Transaction Hash</span>
                          <div className="cl-tx-hash-row">
                            <a
                              href={`https://robinhoodchain.blockscout.com/tx/${tipTxHash}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="cl-tx-hash-link"
                              title="View on Robinhood Chain Blockscout"
                            >
                              {tipTxHash ? shortenAddress(tipTxHash, 8) : ''} ↗
                            </a>
                            <button
                              type="button"
                              className="cl-copy-hash-btn"
                              onClick={() => tipTxHash && handleCopyHash(tipTxHash)}
                              title="Copy full transaction hash"
                            >
                              Copy
                            </button>
                          </div>
                        </div>
                      </div>
                      <div className="cl-modal-footer" style={{ padding: '12px 0 0 0', marginTop: '4px', width: '100%' }}>
                        <button
                          type="button"
                          className="cl-btn-primary"
                          style={{ width: '100%', justifyContent: 'center' }}
                          onClick={handleCloseTipModal}
                        >
                          Done
                        </button>
                      </div>
                    </div>
                  ) : tipTxStage === 'reverted' ? (
                    <div className="cl-tx-status-card reverted">
                      <div className="cl-tx-icon-circle reverted">✕</div>
                      <div className="cl-tx-status-title">Transaction Reverted</div>
                      <p className="cl-tx-status-desc">
                        The transaction was included in a block but reverted on-chain.
                      </p>
                      {tipTxError && <div className="cl-form-error">{tipTxError}</div>}
                      <div className="cl-tx-details-box">
                        {tipReceiptResult?.blockNumber && (
                          <div className="cl-tx-detail-row">
                            <span className="cl-tx-detail-label">Block Number</span>
                            <span className="cl-tx-detail-val">#{tipReceiptResult.blockNumber.toString()}</span>
                          </div>
                        )}
                        <div className="cl-tx-detail-row">
                          <span className="cl-tx-detail-label">Transaction Hash</span>
                          <div className="cl-tx-hash-row">
                            <a
                              href={`https://robinhoodchain.blockscout.com/tx/${tipTxHash}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="cl-tx-hash-link"
                              title="View on Robinhood Chain Blockscout"
                            >
                              {tipTxHash ? shortenAddress(tipTxHash, 8) : ''} ↗
                            </a>
                            <button
                              type="button"
                              className="cl-copy-hash-btn"
                              onClick={() => tipTxHash && handleCopyHash(tipTxHash)}
                              title="Copy full transaction hash"
                            >
                              Copy
                            </button>
                          </div>
                        </div>
                      </div>
                      <div className="cl-modal-footer" style={{ padding: '12px 0 0 0', marginTop: '4px', width: '100%' }}>
                        <button
                          type="button"
                          className="cl-btn-secondary"
                          style={{ width: '100%', justifyContent: 'center' }}
                          onClick={handleCloseTipModal}
                        >
                          Close
                        </button>
                      </div>
                    </div>
                  ) : tipTxStage === 'pending_timeout' ? (
                    <div className="cl-tx-status-card pending_timeout">
                      <div className="cl-tx-icon-circle pending">⏳</div>
                      <div className="cl-tx-status-title">Confirmation Pending</div>
                      <p className="cl-tx-status-desc">
                        Confirmation has not yet been received within 60 seconds. The transaction was broadcast to Robinhood Chain and may still confirm on-chain.
                      </p>
                      <div className="cl-tx-warning-box">
                        ⚠️ <strong>Do not resend immediately.</strong> Check Robinhood Chain Blockscout to verify your transaction status before submitting another tip.
                      </div>
                      <div className="cl-tx-details-box">
                        <div className="cl-tx-detail-row">
                          <span className="cl-tx-detail-label">Transaction Hash</span>
                          <div className="cl-tx-hash-row">
                            <a
                              href={`https://robinhoodchain.blockscout.com/tx/${tipTxHash}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="cl-tx-hash-link"
                              title="View on Robinhood Chain Blockscout"
                            >
                              {tipTxHash ? shortenAddress(tipTxHash, 8) : ''} ↗
                            </a>
                            <button
                              type="button"
                              className="cl-copy-hash-btn"
                              onClick={() => tipTxHash && handleCopyHash(tipTxHash)}
                              title="Copy full transaction hash"
                            >
                              Copy
                            </button>
                          </div>
                        </div>
                      </div>
                      <div className="cl-modal-footer" style={{ padding: '12px 0 0 0', marginTop: '4px', width: '100%' }}>
                        <button
                          type="button"
                          className="cl-btn-secondary"
                          style={{ width: '100%', justifyContent: 'center' }}
                          onClick={handleCloseTipModal}
                        >
                          Close Dialog
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : (
                /* TIP FORM STEP */
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    handleReviewTip()
                  }}
                  style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}
                >
                  {/* Recipient summary card */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      padding: '12px',
                      background: 'var(--bg-card)',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div
                      className="cl-creator-avatar"
                      style={{ background: tipRecipient.avatarGradient, width: '40px', height: '40px', fontSize: '13px' }}
                    >
                      {tipRecipient.avatarInitials}
                      <span className="cl-avatar-dot" />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '14px' }}>
                          {tipRecipient.name}
                        </span>
                        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                          {tipRecipient.handle}
                        </span>
                      </div>
                      <div style={{ marginTop: '3px' }}>
                        <span className="cl-payout-badge linked" style={{ fontSize: '10px', padding: '2px 6px' }}>
                          <span className="cl-payout-dot" />
                          Wallet Linked: {shortenAddress(tipRecipient.walletAddress || '')}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Connected wallet & live balance */}
                  <div className="cl-balance-row">
                    <span>From: <code>{shortenAddress(walletAddress)}</code></span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span>Balance:</span>
                      {isLoadingBalance ? (
                        <span className="cl-balance-pill loading">Loading...</span>
                      ) : tipBalanceError ? (
                        <span
                          style={{ color: '#f87171', cursor: 'pointer', textDecoration: 'underline', fontSize: '11px' }}
                          onClick={() => fetchWifBalance(walletAddress, walletChainId)}
                          title="Click to retry loading balance"
                        >
                          Retry load
                        </span>
                      ) : (
                        <span className="cl-balance-pill">
                          {tipWifBalance ? tipWifBalance.formatted : '0'} $WIF
                        </span>
                      )}
                    </div>
                  </div>

                  {tipBalanceError && (
                    <div className="cl-form-error" style={{ fontSize: '11px' }}>
                      {tipBalanceError}
                    </div>
                  )}

                  {/* Amount input */}
                  <div className="cl-form-group">
                    <label className="cl-form-label" htmlFor="tip-amount-input">
                      Tip Amount ($WIF) *
                    </label>
                    <div className="cl-input-with-badge">
                      <input
                        id="tip-amount-input"
                        className="cl-form-input"
                        type="text"
                        placeholder="0.0"
                        value={tipAmount}
                        onChange={(e) => handleAmountChange(e.target.value)}
                        autoComplete="off"
                        required
                      />
                      <span className="cl-input-suffix-badge">$WIF</span>
                    </div>
                    <span className="cl-form-hint">
                      Max precision: 18 decimals. Direct peer-to-peer transfer.
                    </span>
                  </div>

                  {/* Preset chips */}
                  <div className="cl-form-group">
                    <span className="cl-form-label">Quick Amounts</span>
                    <div className="cl-preset-chips">
                      {['5', '25', '50', '100'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          className={`cl-preset-chip ${tipAmount === preset ? 'active' : ''}`}
                          onClick={() => handleApplyPreset(preset)}
                        >
                          {preset} WIF
                        </button>
                      ))}
                      {tipWifBalance && tipWifBalance.raw > 0n && (
                        <button
                          type="button"
                          className={`cl-preset-chip ${tipAmount === tipWifBalance.formatted ? 'active' : ''}`}
                          onClick={() => handleApplyPreset(tipWifBalance.formatted)}
                          title="Use maximum available $WIF balance"
                        >
                          MAX
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Gas notice */}
                  <div className="cl-gas-notice">
                    <span className="cl-gas-notice-icon">⛽</span>
                    <span>
                      Robinhood Chain gas is paid in native ETH. Ensure your wallet has sufficient ETH for network fees.
                    </span>
                  </div>

                  {/* Validation error */}
                  {tipValidationError && (
                    <div className="cl-form-error">{tipValidationError}</div>
                  )}

                  {/* Footer buttons */}
                  <div className="cl-modal-footer" style={{ padding: '12px 0 0 0', marginTop: '4px' }}>
                    <button
                      type="button"
                      className="cl-btn-secondary"
                      onClick={handleCloseTipModal}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="cl-btn-primary"
                      disabled={isLoadingBalance}
                    >
                      Review Tip
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Challenge Detail Modal */}
      {activeChallengeModal && (
        <div
          className="cl-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="challenge-modal-title"
          onClick={() => setActiveChallengeModal(null)}
        >
          <div
            className="cl-modal-dialog"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="cl-modal-header">
              <div className="cl-modal-title" id="challenge-modal-title">
                {activeChallengeModal.title}
              </div>
              <button
                type="button"
                className="cl-modal-close-btn"
                onClick={() => setActiveChallengeModal(null)}
                aria-label="Close challenge details"
              >
                ✕
              </button>
            </div>
            <div className="cl-modal-body">
              <div className="cl-card-top-row">
                <span className="cl-category-tag">{activeChallengeModal.category}</span>
                <span className="cl-time-pill">{activeChallengeModal.daysLeft} days remaining</span>
              </div>

              <div className="cl-challenge-creator">
                <span className="cl-creator-dot" />
                Hosted by {activeChallengeModal.creator} ({activeChallengeModal.creatorHandle})
              </div>

              <p>{activeChallengeModal.details}</p>

              <div className="cl-featured-meta-box">
                <span className="cl-demo-data-label">
                  Demo Participation Info
                </span>
                <span className="cl-demo-stats-text">
                  {activeChallengeModal.participants.toLocaleString()} active creators currently participating (Demo data)
                </span>
              </div>
            </div>
            <div className="cl-modal-footer">
              <button
                type="button"
                className="cl-btn-secondary"
                onClick={() => setActiveChallengeModal(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="cl-btn-primary"
                onClick={() => {
                  handleToggleParticipate(activeChallengeModal.id)
                  setActiveChallengeModal(null)
                }}
              >
                {activeChallengeModal.hasJoined ? 'Leave challenge (Demo)' : 'Join challenge (Demo)'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Demo Feedback Toast */}
      {toastMessage && (
        <div className="cl-toast" role="status" aria-live="polite">
          <span className="cl-toast-dot" />
          <span>{toastMessage}</span>
          <button
            type="button"
            className="cl-toast-close"
            onClick={() => setToastMessage(null)}
            aria-label="Dismiss message"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  )
}

export default App
