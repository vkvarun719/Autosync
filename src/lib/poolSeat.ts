import type { Prisma } from '@prisma/client'

export async function reservePoolSeat(
  tx: Pick<Prisma.TransactionClient, 'pool'>,
  poolId: string
): Promise<void> {
  const result = await tx.pool.updateMany({
    where: { id: poolId, status: 'WAITING', seatsAvailable: { gt: 0 } },
    data: { seatsAvailable: { decrement: 1 } },
  })

  if (result.count !== 1) throw new Error('Pool is full')
}