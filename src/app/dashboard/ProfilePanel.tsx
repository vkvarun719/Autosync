'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { Loader2, Save, UserRound } from 'lucide-react'
import type { User } from '@/types'

interface ProfilePanelProps {
  currentUser: User
  onProfileUpdated: (user: User) => void
}

interface ProfileForm {
  name: string
  phone: string
  gender: string
  parentName: string
  parentPhone: string
}

const emptyForm: ProfileForm = {
  name: '',
  phone: '',
  gender: 'OTHER',
  parentName: '',
  parentPhone: '',
}

export default function ProfilePanel({ currentUser, onProfileUpdated }: ProfilePanelProps) {
  const [form, setForm] = useState<ProfileForm>(emptyForm)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    let active = true
    const loadProfile = async () => {
      try {
        const response = await fetch('/api/user/profile', { cache: 'no-store' })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Could not load your profile.')
        if (active) {
          setForm({
            name: data.user.name || '',
            phone: data.user.phone || '',
            gender: data.user.gender || 'OTHER',
            parentName: data.user.parentName || '',
            parentPhone: data.user.parentPhone || '',
          })
        }
      } catch (loadError) {
        console.error('Failed to load profile form:', loadError)
        if (active) {
          setForm({
            name: currentUser.name || '',
            phone: currentUser.phone || '',
            gender: currentUser.gender || 'OTHER',
            parentName: currentUser.parentName || '',
            parentPhone: currentUser.parentPhone || '',
          })
          setError(loadError instanceof Error ? loadError.message : 'Could not load your profile.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadProfile()
    return () => {
      active = false
    }
  }, [currentUser])

  const updateField = (field: keyof ProfileForm, value: string) => {
    setForm((previous) => ({ ...previous, [field]: value }))
    setSaved(false)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError(null)
    setSaved(false)

    try {
      const response = await fetch('/api/user/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not save your profile.')

      const updatedUser: User = { ...currentUser, ...data.user }
      onProfileUpdated(updatedUser)
      try {
        localStorage.setItem('autosync_user', JSON.stringify(updatedUser))
      } catch (storageError) {
        console.error('Could not update the locally cached profile:', storageError)
      }
      setForm({
        name: updatedUser.name || '',
        phone: updatedUser.phone || '',
        gender: updatedUser.gender || 'OTHER',
        parentName: updatedUser.parentName || '',
        parentPhone: updatedUser.parentPhone || '',
      })
      setSaved(true)
    } catch (saveError) {
      console.error('Failed to save profile:', saveError)
      setError(saveError instanceof Error ? saveError.message : 'Could not save your profile.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="max-w-3xl space-y-6">
      <header>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">Profile</h1>
        <p className="text-sm text-muted mt-1">Update your contact and ride-safety details.</p>
      </header>

      <form onSubmit={handleSubmit} className="bg-surface border border-line rounded-card p-5 sm:p-7 shadow-card space-y-5">
        <div className="flex items-center gap-3 border-b border-line pb-4">
          <div className="w-10 h-10 rounded-btn bg-nav-active-bg text-nav-active-text flex items-center justify-center">
            <UserRound size={20} />
          </div>
          <div className="min-w-0">
            <h2 className="font-extrabold text-ink">Personal information</h2>
            <p className="text-xs text-muted truncate">{currentUser.email}</p>
          </div>
        </div>

        {error && <p role="alert" className="text-sm font-medium text-danger-text bg-danger-bg border border-danger-border rounded-btn p-3">{error}</p>}
        {saved && <p role="status" className="text-sm font-bold text-success-text bg-success-bg border border-success-border rounded-btn p-3">Profile saved successfully.</p>}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="space-y-1.5 text-sm font-bold text-ink">
            Full name
            <input
              required
              maxLength={100}
              value={form.name}
              onChange={(event) => updateField('name', event.target.value)}
              className="w-full min-h-[44px] px-3 rounded-btn border border-line bg-page text-ink font-normal outline-none focus:border-accent"
            />
          </label>

          <label className="space-y-1.5 text-sm font-bold text-ink">
            Phone number
            <input
              type="tel"
              maxLength={20}
              value={form.phone}
              onChange={(event) => updateField('phone', event.target.value)}
              placeholder="+91 98765 43210"
              className="w-full min-h-[44px] px-3 rounded-btn border border-line bg-page text-ink font-normal outline-none focus:border-accent"
            />
          </label>

          <label className="space-y-1.5 text-sm font-bold text-ink">
            Gender
            <select
              required
              value={form.gender}
              onChange={(event) => updateField('gender', event.target.value)}
              className="w-full min-h-[44px] px-3 rounded-btn border border-line bg-page text-ink font-normal outline-none focus:border-accent"
            >
              <option value="FEMALE">Female</option>
              <option value="MALE">Male</option>
              <option value="OTHER">Other</option>
            </select>
            <span className="block text-xs font-normal text-muted">Women-only ride access uses the gender saved to your profile; this is self-reported.</span>
          </label>

          <label className="space-y-1.5 text-sm font-bold text-ink">
            Parent / guardian name
            <input
              maxLength={100}
              value={form.parentName}
              onChange={(event) => updateField('parentName', event.target.value)}
              className="w-full min-h-[44px] px-3 rounded-btn border border-line bg-page text-ink font-normal outline-none focus:border-accent"
            />
          </label>

          <label className="space-y-1.5 text-sm font-bold text-ink sm:col-span-2">
            Parent / guardian phone
            <input
              type="tel"
              maxLength={20}
              value={form.parentPhone}
              onChange={(event) => updateField('parentPhone', event.target.value)}
              placeholder="+91 98765 43210"
              className="w-full min-h-[44px] px-3 rounded-btn border border-line bg-page text-ink font-normal outline-none focus:border-accent"
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={loading || saving}
          className="min-h-[44px] px-5 rounded-btn bg-accent hover:bg-accent-hover text-accent-contrast font-bold text-sm inline-flex items-center justify-center gap-2 shadow-card disabled:opacity-60"
        >
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          <span>{saving ? 'Saving…' : loading ? 'Loading…' : 'Save profile'}</span>
        </button>
      </form>
    </section>
  )
}
