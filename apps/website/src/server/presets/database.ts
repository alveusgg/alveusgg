import { type Prisma, prisma } from "@alveusgg/database";

export type Transaction = Prisma.TransactionClient;
export const dbCode = (error: unknown) =>
  error !== null && typeof error === "object" && "code" in error
    ? error.code
    : undefined;
// MySQL deadlocks from SELECT ... FOR UPDATE surface as raw-query errors. With
// the MariaDB driver adapter, the MySQL error number is on the adapter error.
function isRawDeadlock(error: unknown) {
  if (dbCode(error) !== "P2010") return false;
  const meta = (
    error as {
      meta?: { driverAdapterError?: { cause?: { originalCode?: unknown } } };
    }
  ).meta;
  return meta?.driverAdapterError?.cause?.originalCode === "1213";
}
export async function presetTransaction<T>(
  fn: (tx: Transaction) => Promise<T>,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await prisma.$transaction(fn, {
        isolationLevel: "Serializable",
        timeout: 15_000,
      });
    } catch (error) {
      if ((dbCode(error) !== "P2034" && !isRawDeadlock(error)) || attempt >= 2)
        throw error;
    }
  }
}
