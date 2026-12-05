import { createHash } from 'node:crypto'
import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as typeof globalThis & {
  prisma?: PrismaClient
  prismaDatabaseUrlHash?: string
}

function getPrismaClient(): PrismaClient {
  return new PrismaClient()
}

const databaseUrlHash = createHash('sha256')
  .update(process.env.DATABASE_URL?.trim() ?? '')
  .digest('hex')
const cachedPrisma = globalForPrisma.prisma
const canReuseCachedPrisma =
  cachedPrisma !== undefined && globalForPrisma.prismaDatabaseUrlHash === databaseUrlHash

export const prisma = canReuseCachedPrisma ? cachedPrisma : getPrismaClient()

if (cachedPrisma && !canReuseCachedPrisma) {
  void cachedPrisma.$disconnect().catch(() => {})
}

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma
  globalForPrisma.prismaDatabaseUrlHash = databaseUrlHash
}
