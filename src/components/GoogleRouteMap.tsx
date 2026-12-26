'use client'

import React, { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { Loader2 } from 'lucide-react'
import type { LocationPoint } from '@/lib/locations'

const LeafletMapView = dynamic(() => import('@/components/MapView'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[320px] bg-subtle rounded-card flex flex-col items-center justify-center text-muted text-xs gap-2 border border-line">
      <Loader2 size={22} className="animate-spin text-accent" />
      <span>Loading route map...</span>
    </div>
  ),
})

interface GoogleRouteMapProps {
  pickup: LocationPoint | null
  destination: LocationPoint
  routeGeometry?: [number, number][]
  distanceKm?: number | null
  durationMin?: number | null
}

declare global {
  interface Window {
    google?: any
    initGoogleMapCallback?: () => void
  }
}

export default function GoogleRouteMap({
  pickup,
  destination,
  routeGeometry,
}: GoogleRouteMapProps) {
  const mapRef = useRef<HTMLDivElement>(null)
  const directionsUrl = pickup
    ? `https://www.google.com/maps/dir/?api=1&origin=${pickup.lat},${pickup.lng}&destination=${destination.lat},${destination.lng}&travelmode=driving`
    : null
  const browserKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY?.trim()
  const [googleLoaded, setGoogleLoaded] = useState(false)
  const [googleLoadError, setGoogleLoadError] = useState(false)

  useEffect(() => {
    if (!browserKey) return

    if (window.google?.maps) {
      setGoogleLoaded(true)
      return
    }

    const scriptId = 'google-maps-script'
    if (document.getElementById(scriptId)) {
      setGoogleLoaded(true)
      return
    }

    const script = document.createElement('script')
    script.id = scriptId
    script.src = `https://maps.googleapis.com/maps/api/js?key=${browserKey}&libraries=places,geometry`
    script.async = true
    script.defer = true
    script.onload = () => setGoogleLoaded(true)
    script.onerror = () => {
      console.warn('Google Maps JS API failed to load (check key or referrer restriction). Using Leaflet fallback.')
      setGoogleLoadError(true)
    }
    document.head.appendChild(script)
  }, [browserKey])

  useEffect(() => {
    if (!googleLoaded || googleLoadError || !mapRef.current || !window.google?.maps) return

    try {
      const styles = getComputedStyle(document.documentElement)
      const accentColor = styles.getPropertyValue('--accent').trim()
      const inkColor = styles.getPropertyValue('--text-primary').trim()
      const surfaceColor = styles.getPropertyValue('--bg-surface').trim()

      const center = pickup
        ? { lat: (pickup.lat + destination.lat) / 2, lng: (pickup.lng + destination.lng) / 2 }
        : { lat: destination.lat, lng: destination.lng }

      const map = new window.google.maps.Map(mapRef.current, {
        center,
        zoom: pickup ? 13 : 14,
        disableDefaultUI: false,
        zoomControl: true,
        streetViewControl: false,
        mapTypeControl: false,
      })

      new window.google.maps.Marker({
        position: { lat: destination.lat, lng: destination.lng },
        map,
        title: destination.name,
        icon: {
          path: window.google.maps.SymbolPath.CIRCLE,
          scale: 9,
          fillColor: inkColor,
          fillOpacity: 1,
          strokeColor: surfaceColor,
          strokeWeight: 2
        }
      })

      if (pickup) {
        new window.google.maps.Marker({
          position: { lat: pickup.lat, lng: pickup.lng },
          map,
          title: pickup.name,
          icon: {
            path: window.google.maps.SymbolPath.CIRCLE,
            scale: 8,
            fillColor: accentColor,
            fillOpacity: 1,
            strokeColor: surfaceColor,
            strokeWeight: 2
          }
        })

        const directionsService = new window.google.maps.DirectionsService()
        const directionsRenderer = new window.google.maps.DirectionsRenderer({
          map,
          suppressMarkers: true,
          polylineOptions: {
            strokeColor: accentColor,
            strokeOpacity: 0.9,
            strokeWeight: 4
          }
        })

        directionsService.route(
          {
            origin: { lat: pickup.lat, lng: pickup.lng },
            destination: { lat: destination.lat, lng: destination.lng },
            travelMode: window.google.maps.TravelMode.DRIVING
          },
          (result: any, status: any) => {
            if (status === window.google.maps.DirectionsStatus.OK) {
              directionsRenderer.setDirections(result)
            }
          }
        )
      }
    } catch (e) {
      console.warn('Google Map rendering error, fallback active:', e)
      setGoogleLoadError(true)
    }
  }, [googleLoaded, googleLoadError, pickup, destination])

  if (!browserKey || googleLoadError) {
    const leafletHubs = pickup
      ? [
          {
            id: pickup.id,
            name: pickup.name,
            type: pickup.type,
            lat: pickup.lat,
            lng: pickup.lng,
            radiusM: 300,
            activeCount: 1
          }
        ]
      : []

    const leafletDests = [
      {
        id: destination.id,
        name: destination.name,
        lat: destination.lat,
        lng: destination.lng,
        radiusM: 500
      }
    ]

    return (
      <div className="w-full h-full relative">
        <LeafletMapView
          hubs={leafletHubs as any}
          destinations={leafletDests as any}
          selectedHub={leafletHubs[0] as any}
          selectedDest={leafletDests[0] as any}
          routeCoords={routeGeometry}
        />
      </div>
    )
  }

  return (
    <div className="w-full h-full relative rounded-card overflow-hidden border border-line">
      <div ref={mapRef} className="w-full h-full min-h-[360px]" />
      {directionsUrl && (
        <a
          href={directionsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="absolute top-3 right-3 z-10 min-h-[40px] px-3 rounded-btn bg-surface border border-line text-nav-active-text text-xs font-bold flex items-center gap-1.5 shadow-card"
        >
          <span>Open Route in Google Maps</span>
        </a>
      )}
      <div className="absolute top-3 left-3 z-10 px-2.5 py-1 rounded-btn bg-surface border border-line text-[11px] font-bold text-nav-active-text flex items-center gap-1.5 shadow-card">
        <span className="w-2 h-2 rounded-full bg-accent animate-pulse" />
        <span>Google Maps</span>
      </div>
    </div>
  )
}
