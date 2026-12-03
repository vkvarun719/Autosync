'use client'

import React from 'react'
import Link from 'next/link'
import {
  Compass,
  PlusCircle,
  Car,
  QrCode,
  LogOut,
  ShieldCheck,
  History,
  UserRound,
} from 'lucide-react'
import AutoSyncLogo from '@/components/Logo'
import type { User } from '@/types'

export type NavTab = 'find' | 'post' | 'my-rides' | 'history' | 'payments' | 'profile'

interface AppShellProps {
  activeTab: NavTab
  onSelectTab: (tab: NavTab) => void
  currentUser: User | null
  onLogout: () => void
  children: React.ReactNode
}

const NAV_ITEMS: { id: NavTab; label: string; mobileLabel: string; icon: React.ComponentType<{ size?: number }> }[] = [
  { id: 'find', label: 'Find a ride', mobileLabel: 'Find', icon: Compass },
  { id: 'post', label: 'Post a ride', mobileLabel: 'Post', icon: PlusCircle },
  { id: 'my-rides', label: 'My rides', mobileLabel: 'My rides', icon: Car },
  { id: 'history', label: 'History', mobileLabel: 'History', icon: History },
  { id: 'profile', label: 'Profile', mobileLabel: 'Profile', icon: UserRound },
  { id: 'payments', label: 'UPI payments', mobileLabel: 'Payments', icon: QrCode },
]

export default function AppShell({
  activeTab,
  onSelectTab,
  currentUser,
  onLogout,
  children,
}: AppShellProps) {
  return (
    <div className="min-h-screen bg-page text-ink flex flex-col md:flex-row">
      {/* Desktop Left Sidebar (230px fixed) */}
      <aside className="hidden md:flex md:w-[230px] md:shrink-0 md:flex-col md:justify-between bg-surface border-r border-line sticky top-0 h-screen p-4">
        <div className="space-y-6">
          <div className="px-2 pt-1 space-y-2">
            <Link href="/dashboard" className="inline-flex items-center rounded-btn min-h-[44px]">
              <AutoSyncLogo size={32} />
            </Link>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-btn bg-nav-active-bg text-nav-active-text text-[11px] font-bold">
              <ShieldCheck size={13} />
              <span>RVITM Campus</span>
            </div>
          </div>

          <nav aria-label="Main navigation" className="space-y-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon
              const isActive = activeTab === item.id

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full min-h-[44px] px-3.5 rounded-btn flex items-center gap-3 text-sm transition-all duration-150 cursor-pointer ${
                    isActive
                      ? 'bg-nav-active-bg text-nav-active-text font-bold'
                      : 'text-muted hover:text-ink hover:bg-subtle font-normal'
                  }`}
                >
                  <Icon size={18} />
                  <span>{item.label}</span>
                </button>
              )
            })}
          </nav>
        </div>

        {/* User Profile & Sign Out */}
        <div className="pt-4 border-t border-line space-y-2.5">
          {currentUser && (
            <div className="px-2.5 py-2 rounded-card bg-page border border-line">
              <div className="text-xs font-bold text-ink truncate">
                {currentUser.name}
              </div>
              <div className="text-[11px] text-muted truncate mt-0.5">
                {currentUser.rollId || currentUser.email}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onLogout}
            className="w-full min-h-[44px] px-3.5 rounded-btn border border-line bg-surface hover:bg-danger-bg hover:border-danger-border text-muted hover:text-danger-text text-sm font-bold flex items-center gap-2.5 transition-all duration-150 cursor-pointer"
          >
            <LogOut size={16} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="md:hidden sticky top-0 z-30 bg-surface border-b border-line px-4 min-h-[60px] flex items-center justify-between">
        <Link href="/dashboard" className="inline-flex items-center min-h-[44px]">
          <AutoSyncLogo size={28} />
        </Link>

        <div className="flex items-center gap-2">
          {currentUser && (
            <span className="text-xs font-bold text-ink bg-page border border-line px-2.5 py-1.5 rounded-btn max-w-[140px] truncate">
              {currentUser.rollId || currentUser.name}
            </span>
          )}
          <button
            type="button"
            onClick={onLogout}
            aria-label="Sign out"
            title="Sign out"
            className="min-w-[44px] min-h-[44px] rounded-btn border border-line bg-surface hover:bg-danger-bg hover:border-danger-border text-muted hover:text-danger-text flex items-center justify-center transition-all duration-150 cursor-pointer"
          >
            <LogOut size={16} />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 pb-24 md:pb-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {children}
        </div>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-surface border-t border-line px-1 py-1.5 grid grid-cols-6 gap-0.5 shadow-card"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const isActive = activeTab === item.id

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-h-[44px] py-1.5 px-1 rounded-btn flex flex-col items-center justify-center gap-0.5 text-[11px] transition-all duration-150 cursor-pointer ${
                isActive
                  ? 'bg-nav-active-bg text-nav-active-text font-bold'
                  : 'text-muted hover:text-ink hover:bg-subtle font-normal'
              }`}
            >
              <Icon size={18} />
              <span className="truncate max-w-full">{item.mobileLabel}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}
