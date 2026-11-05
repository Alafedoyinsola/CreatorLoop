import { useState, useId } from 'react'
import './App.css'

/**
 * Type Definitions
 */
type NavItemId = 'discover' | 'challenges' | 'creators' | 'leaderboard' | 'settings'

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

  // Interactive creators state
  const [creators, setCreators] = useState<Creator[]>(INITIAL_CREATORS)

  // Notification state
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS)
  const [showNotifications, setShowNotifications] = useState(false)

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

            {/* Wallet connection button - labelled strictly "Connect wallet" */}
            <button
              type="button"
              className="cl-wallet-btn"
              onClick={() => setWalletModalOpen(true)}
              aria-label="Connect wallet notice"
            >
              <svg className="cl-wallet-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" />
                <path d="M3 5v14a2 2 0 0 0 2 2h16v-5" />
                <path d="M18 12a2 2 0 0 0 0 4h4v-4Z" />
              </svg>
              Connect wallet
            </button>
          </div>
        </header>

        {/* Dashboard Content */}
        <main className="cl-content-container">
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
                        Discover builders and toggle follow state in demo mode
                      </span>
                    </div>
                  </div>

                  <div className="cl-creators-list">
                    {creators.map((creator) => (
                      <article key={creator.id} className="cl-creator-card">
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
                            </div>
                            <p className="cl-creator-bio">{creator.bio}</p>
                            <span className="cl-creator-followers">
                              {creator.followers.toLocaleString()} followers (Demo metric)
                            </span>
                          </div>
                        </div>

                        {/* Follow Button: Toggles between Follow and Following */}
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
                      </article>
                    ))}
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
              <div className="cl-notice-box">
                <strong>Creator Directory:</strong> Follow standout builders, view their contributions,
                and collaborate on hackathon submissions.
              </div>
              <div className="cl-creators-list">
                {creators.map((creator) => (
                  <article key={creator.id} className="cl-creator-card">
                    <div className="cl-creator-info-group">
                      <div
                        className="cl-creator-avatar"
                        style={{ background: creator.avatarGradient }}
                      >
                        {creator.avatarInitials}
                        <span className="cl-avatar-dot" />
                      </div>
                      <div className="cl-creator-details">
                        <div className="cl-creator-name-row">
                          <span className="cl-creator-name">{creator.name}</span>
                          <span className="cl-creator-handle">{creator.handle}</span>
                          <span className="cl-creator-role-tag">{creator.role}</span>
                        </div>
                        <p className="cl-creator-bio">{creator.bio}</p>
                        <span className="cl-creator-followers">
                          {creator.followers.toLocaleString()} followers (Demo metric)
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className={`cl-btn-follow ${
                        creator.isFollowing ? 'following' : 'unfollowed'
                      }`}
                      onClick={() => handleToggleFollow(creator.id)}
                    >
                      {creator.isFollowing ? 'Following ✓' : 'Follow'}
                    </button>
                  </article>
                ))}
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
                    <span className="cl-settings-item-label">Web3 Wallet Roadmap</span>
                    <p className="cl-settings-item-desc">Non-custodial integration planned for Milestone 2</p>
                  </div>
                  <button
                    type="button"
                    className="cl-btn-card-secondary"
                    onClick={() => setWalletModalOpen(true)}
                  >
                    View notice
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* MODAL: Wallet Connection Roadmap Notice */}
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
                Web3 Wallet Integration Roadmap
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
              <div className="cl-notice-box">
                <strong>Notice:</strong> Wallet connectivity is scheduled for the next development milestone of the CreatorLoop project.
              </div>
              <p>
                In alignment with our hackathon submission criteria, real blockchain transactions,
                token balances, and wallet signatures (e.g., MetaMask, Phantom, WalletConnect) are
                intentionally not simulated in this demo build.
              </p>
              <p>
                All current community interactions, following actions, and challenge registrations
                run locally in demonstration mode for a smooth and transparent preview experience.
              </p>
            </div>
            <div className="cl-modal-footer">
              <button
                type="button"
                className="cl-btn-primary"
                onClick={() => setWalletModalOpen(false)}
              >
                Understood, back to preview
              </button>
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
