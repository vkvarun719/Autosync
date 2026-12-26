import modelArtifact from './commuteModel.json'
import { haversineDistance } from './haversine'

export type VehicleType = 'AUTO' | 'CAB'
export type DemandLevel = 'QUIET' | 'MODERATE' | 'PEAK_RUSH'

export interface CommutePredictionInput {
  pickupLat: number
  pickupLng: number
  dropLat: number
  dropLng: number
  vehicleType: VehicleType
  activePoolsCount: number
  date: Date
}

export interface CommutePrediction {
  expectedWaitMinutes: number
  fairFareInr: number
  perStudentShare: number
  demandLevel: DemandLevel
  confidence: number
}

interface SerializedTree {
  left: number[]
  right: number[]
  feature: number[]
  threshold: number[]
  value: number[]
}

interface SerializedForest {
  trees: SerializedTree[]
}

const forest = modelArtifact as {
  waitModel: SerializedForest
  fareModel: SerializedForest
}

function predictTree(tree: SerializedTree, features: number[]): number {
  let node = 0
  while (tree.left[node] !== -1) {
    const featureIndex = tree.feature[node]
    node = features[featureIndex] <= tree.threshold[node]
      ? tree.left[node]
      : tree.right[node]
  }
  return tree.value[node]
}

function predictForest(model: SerializedForest, features: number[]): {
  mean: number
  deviation: number
} {
  const predictions = model.trees.map((tree) => predictTree(tree, features))
  const mean = predictions.reduce((sum, prediction) => sum + prediction, 0) / predictions.length
  const variance = predictions.reduce(
    (sum, prediction) => sum + (prediction - mean) ** 2,
    0
  ) / predictions.length
  return { mean, deviation: Math.sqrt(variance) }
}

function isLectureRush(date: Date): boolean {
  if (date.getDay() === 0 || date.getDay() === 6) return false
  const minuteOfDay = date.getHours() * 60 + date.getMinutes()
  return (
    (minuteOfDay >= 8 * 60 && minuteOfDay < 9 * 60 + 30) ||
    (minuteOfDay >= 13 * 60 + 15 && minuteOfDay < 14 * 60 + 15) ||
    (minuteOfDay >= 16 * 60 + 15 && minuteOfDay < 17 * 60 + 30)
  )
}

export function predictCommuteMetrics({
  pickupLat,
  pickupLng,
  dropLat,
  dropLng,
  vehicleType,
  activePoolsCount,
  date,
}: CommutePredictionInput): CommutePrediction {
  const coordinates = [pickupLat, pickupLng, dropLat, dropLng]
  if (!coordinates.every(Number.isFinite)) {
    throw new TypeError('Pickup and destination coordinates must be finite numbers.')
  }
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new TypeError('date must be a valid Date.')
  }
  if (vehicleType !== 'AUTO' && vehicleType !== 'CAB') {
    throw new TypeError('vehicleType must be AUTO or CAB.')
  }
  if (!Number.isFinite(activePoolsCount) || activePoolsCount < 0) {
    throw new TypeError('activePoolsCount must be a non-negative number.')
  }

  const distanceKm = haversineDistance(pickupLat, pickupLng, dropLat, dropLng) / 1000
  const hour = date.getHours()
  const weekend = date.getDay() === 0 || date.getDay() === 6
  const rush = isLectureRush(date)
  const features = [
    Math.sin((2 * Math.PI * hour) / 24),
    Math.cos((2 * Math.PI * hour) / 24),
    Number(weekend),
    Number(rush),
    distanceKm,
    Math.floor(activePoolsCount),
    Number(vehicleType === 'CAB'),
  ]
  const wait = predictForest(forest.waitModel, features)
  const fare = predictForest(forest.fareModel, features)
  const expectedWaitMinutes = Math.max(0.5, Math.round(wait.mean * 10) / 10)
  const fairFareInr = Math.max(30, Math.round(fare.mean))
  const passengerCount = vehicleType === 'AUTO' ? 3 : 4
  const relativeDisagreement = (
    wait.deviation / Math.max(1, wait.mean) +
    fare.deviation / Math.max(1, fare.mean)
  ) / 2
  const confidence = Math.round(
    Math.max(0.5, Math.min(0.98, 1 - relativeDisagreement)) * 100
  ) / 100

  const demandLevel: DemandLevel = rush || activePoolsCount >= 7
    ? 'PEAK_RUSH'
    : activePoolsCount >= 3 || expectedWaitMinutes >= 3
    ? 'MODERATE'
    : 'QUIET'

  return {
    expectedWaitMinutes,
    fairFareInr,
    perStudentShare: Math.ceil(fairFareInr / passengerCount),
    demandLevel,
    confidence,
  }
}
