'use client'

import { useEffect, useState } from 'react'
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet'
import L from 'leaflet'
import type { Hub, Destination, Pool } from '@/types'

const createCustomIcon = (symbol: string, isHub: boolean = true) => {
  return L.divIcon({
    className: 'autosync-map-marker',
    html: `
      <div style="
        position: relative;
        width: 36px;
        height: 36px;
        display: flex;
        align-items: center;
        justify-content: center;
      ">
        <div style="
          position: absolute;
          width: 100%;
          height: 100%;
          border-radius: 50%;
          background: ${isHub ? 'var(--nav-active-bg)' : 'var(--bg-surface-subtle)'};
          opacity: 0.9;
        "></div>
        <div style="
          background: ${isHub ? 'var(--accent)' : 'var(--text-primary)'};
          color: var(--accent-contrast);
          width: 30px;
          height: 30px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 13px;
          font-weight: 700;
          box-shadow: var(--shadow-popover), 0 0 0 2px var(--bg-surface);
          position: relative;
          z-index: 2;
          cursor: pointer;
        ">
          ${symbol}
        </div>
      </div>
    `,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    popupAnchor: [0, -18],
  })
}

const metroIcon = createCustomIcon('🚊', true)
const busIcon = createCustomIcon('🚌', true)
const trainIcon = createCustomIcon('🚉', true)
const campusIcon = createCustomIcon('🏫', false)

function MapBoundsController({
  startLat,
  startLng,
  endLat,
  endLng,
}: { startLat: number; startLng: number; endLat: number; endLng: number }) {
  const map = useMap()
  useEffect(() => {
    map.fitBounds(
      [[startLat, startLng], [endLat, endLng]],
      { padding: [40, 40], maxZoom: 15 }
    )
  }, [startLat, startLng, endLat, endLng, map])
  return null
}

interface MapViewProps {
  hubs: Hub[]
  destinations: Destination[]
  selectedHub?: Hub | null
  selectedDest?: Destination | null
  pools?: Pool[]
  routeCoords?: [number, number][]
}

export default function MapView({
  hubs,
  destinations,
  selectedHub,
  selectedDest,
  pools = [],
  routeCoords
}: MapViewProps) {
  const defaultCenter: [number, number] = [12.8731, 77.5789]
  const [fetchedRouteCoords, setFetchedRouteCoords] = useState<[number, number][]>([])
  const [routeUnavailable, setRouteUnavailable] = useState(false)
  const currentCenter: [number, number] = selectedHub
    ? [selectedHub.lat, selectedHub.lng]
    : selectedDest
    ? [selectedDest.lat, selectedDest.lng]
    : defaultCenter

  const startCoords: [number, number] | null = selectedHub
    ? [selectedHub.lat, selectedHub.lng]
    : null
  const endCoords: [number, number] | null = selectedDest
    ? [selectedDest.lat, selectedDest.lng]
    : null
  const startLat = selectedHub?.lat ?? null
  const startLng = selectedHub?.lng ?? null
  const endLat = selectedDest?.lat ?? null
  const endLng = selectedDest?.lng ?? null

  useEffect(() => {
    if (startLat === null || startLng === null || endLat === null || endLng === null) {
      setFetchedRouteCoords([])
      setRouteUnavailable(false)
      return
    }

    const controller = new AbortController()
    setFetchedRouteCoords([])
    setRouteUnavailable(false)
    const params = new URLSearchParams({
      startLat: String(startLat),
      startLng: String(startLng),
      endLat: String(endLat),
      endLng: String(endLng),
    })

    fetch(`/api/distance?${params}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Route lookup failed')
        return response.json()
      })
      .then((data) => {
        const geometry = data.routeGeometry
        if (Array.isArray(geometry) && geometry.length >= 2) {
          setFetchedRouteCoords(geometry)
        } else {
          setRouteUnavailable(true)
        }
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === 'AbortError') return
        setRouteUnavailable(true)
      })

    return () => controller.abort()
  }, [startLat, startLng, endLat, endLng])

  const roadRoute = routeCoords && routeCoords.length >= 2
    ? routeCoords
    : fetchedRouteCoords
  const isRoadRoute = roadRoute.length >= 2
  const polylineCoords: [number, number][] = isRoadRoute
    ? roadRoute
    : startCoords && endCoords
    ? [startCoords, endCoords]
    : []

  const googleMapsUrl = selectedHub && selectedDest
    ? `https://www.google.com/maps/dir/?api=1&origin=${selectedHub.lat},${selectedHub.lng}&destination=${selectedDest.lat},${selectedDest.lng}&travelmode=driving`
    : selectedHub
    ? `https://www.google.com/maps/search/?api=1&query=${selectedHub.lat},${selectedHub.lng}`
    : selectedDest
    ? `https://www.google.com/maps/search/?api=1&query=${selectedDest.lat},${selectedDest.lng}`
    : 'https://www.google.com/maps'

  return (
    <div className="w-full h-full relative rounded-card overflow-hidden border border-line shadow-card bg-subtle">
      {selectedHub && (
        <a
          href={googleMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          title="Open in Google Maps"
          className="absolute top-3 right-3 z-[1000] min-h-[44px] px-3.5 rounded-btn bg-surface border border-line hover:border-line-strong hover:bg-nav-active-bg text-nav-active-text text-xs font-bold shadow-card flex items-center gap-1.5 transition duration-150 cursor-pointer group"
        >
          <span>Open in Google Maps</span>
          <span className="text-[11px] group-hover:translate-x-0.5 transition-transform duration-150">↗</span>
        </a>
      )}

      <MapContainer
        center={currentCenter}
        zoom={14}
        scrollWheelZoom={false}
        className="w-full h-full min-h-[220px]"
        zoomControl={false}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {startCoords && endCoords && (
          <MapBoundsController
            startLat={startCoords[0]}
            startLng={startCoords[1]}
            endLat={endCoords[0]}
            endLng={endCoords[1]}
          />
        )}

        {hubs.map((hub) => {
          const isSelected = hub.id === selectedHub?.id
          const icon = isSelected
            ? createCustomIcon('S', true)
            : hub.type === 'METRO'
            ? metroIcon
            : hub.type === 'BUS'
            ? busIcon
            : trainIcon
          return (
            <Marker
              key={`hub-${hub.id}`}
              position={[hub.lat, hub.lng]}
              icon={icon}
            >
              <Popup>
                <div>
                  <div className="font-bold text-ink text-xs">
                    {isSelected ? `Start: ${hub.name}` : hub.name}
                  </div>
                  <div className="text-[11px] text-nav-active-text font-semibold mt-0.5">
                    Pickup Stop • 300m radius
                  </div>
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&origin=${hub.lat},${hub.lng}&destination=${selectedDest?.lat || 12.8731},${selectedDest?.lng || 77.5789}&travelmode=driving`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 min-h-[44px] flex items-center justify-center px-3 rounded-btn bg-nav-active-bg hover:bg-subtle border border-line text-nav-active-text text-xs font-bold transition duration-150"
                  >
                    Open in Google Maps ↗
                  </a>
                </div>
              </Popup>
            </Marker>
          )
        })}

        {destinations.map((dest) => (
          <Marker
            key={`dest-${dest.id}`}
            position={[dest.lat, dest.lng]}
            icon={dest.id === selectedDest?.id ? createCustomIcon('E', false) : campusIcon}
          >
            <Popup>
              <div>
                <div className="font-bold text-ink text-xs">
                  {dest.id === selectedDest?.id ? `End: ${dest.name}` : dest.name}
                </div>
                <div className="text-[11px] text-muted font-semibold mt-0.5">
                  Campus Drop-Off
                </div>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&origin=${selectedHub?.lat || 12.8850},${selectedHub?.lng || 77.5730}&destination=${dest.lat},${dest.lng}&travelmode=driving`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 min-h-[44px] flex items-center justify-center px-3 rounded-btn bg-nav-active-bg hover:bg-subtle border border-line text-nav-active-text text-xs font-bold transition duration-150"
                >
                  Open in Google Maps ↗
                </a>
              </div>
            </Popup>
          </Marker>
        ))}

        {polylineCoords.length >= 2 && (
          <>
            {isRoadRoute && <Polyline
              positions={polylineCoords}
              pathOptions={{ className: 'autosync-route-halo', weight: 7, opacity: 0.22 }}
            />}
            <Polyline
              positions={polylineCoords}
              pathOptions={{
                className: 'autosync-route-line',
                weight: isRoadRoute ? 4 : 3,
                dashArray: isRoadRoute ? undefined : '6, 8',
                opacity: 0.95,
              }}
            />
          </>
        )}
      </MapContainer>

      <div className="absolute bottom-2.5 right-2.5 z-[400] bg-surface/95 backdrop-blur-sm px-3 py-1.5 rounded-card border border-line text-[11px] shadow-card flex items-center gap-3 text-ink">
        <span className="flex items-center gap-1.5 font-medium">
          <span className="w-2 h-2 rounded-full bg-accent inline-block" />
          <span>Pickup Stop</span>
        </span>
        <span className="flex items-center gap-1.5 font-medium">
          <span className="w-2 h-2 rounded-full bg-ink inline-block" />
          <span>Campus Gate</span>
        </span>
        {pools.length > 0 && (
          <span className="text-nav-active-text font-bold border-l border-line pl-2 text-[11px]">
            {pools.length} open {pools.length === 1 ? 'ride' : 'rides'}
          </span>
        )}
        {routeUnavailable && !isRoadRoute && (
          <span className="text-muted border-l border-line pl-2 text-[11px]">Direct route fallback</span>
        )}
      </div>
    </div>
  )
}
