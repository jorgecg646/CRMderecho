import { apiRequest } from "./api";

export interface BulkDeleteResult {
  deletedCount: number;
  failedCount: number;
}

/**
 * Elimina en paralelo un conjunto de registros mediante DELETE y devuelve
 * cuántos se borraron correctamente y cuántos fallaron sin abortar el lote.
 */
export async function bulkDeleteByEndpoint(
  baseEndpoint: string,
  ids: Iterable<string>,
): Promise<BulkDeleteResult> {
  const results = await Promise.allSettled(
    Array.from(ids, (id) =>
      apiRequest<{ ok: boolean }>(`${baseEndpoint}/${id}`, { method: "DELETE" }),
    ),
  );

  let deletedCount = 0;
  let failedCount = 0;
  for (const res of results) {
    if (res.status === "fulfilled") deletedCount += 1;
    else failedCount += 1;
  }

  return { deletedCount, failedCount };
}
