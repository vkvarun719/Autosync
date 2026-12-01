import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import './globals.css'

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '700', '800'],
  variable: '--font-inter',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'AutoSync • Share the auto. Split the fare.',
  description: 'Smart campus ride-sharing for RVITM students. Coordinate shared autos and cabs from transit hubs with zero fees and direct UPI splits.',
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className={inter.variable}>
      <head>
        <link
          rel="stylesheet"
          href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
          integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="
          crossOrigin=""
        />
      </head>
      <body className={`${inter.className} bg-page text-ink antialiased selection:bg-accent selection:text-accent-contrast min-h-screen flex flex-col font-sans`}>
        <main className="w-full min-h-screen flex flex-col bg-page">
          {children}
        </main>
        <Analytics />
      </body>
    </html>
  )
}
