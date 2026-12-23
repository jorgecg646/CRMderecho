import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";
import { sanitizeFilename } from "./validation/documents";

const STORE_NAME = "crm-documentos";

function getDocumentStore() {
  const siteID = process.env.NETLIFY_SITE_ID?.trim();
  const token = process.env.NETLIFY_AUTH_TOKEN?.trim();

  if (siteID && token) {
    return getStore({ name: STORE_NAME, consistency: "strong", siteID, token });
  }
  return getStore({ name: STORE_NAME, consistency: "strong" });
}

export function buildBlobKey(clientId: string, filename: string): string {
  const safeName = sanitizeFilename(filename).replace(/[^a-zA-Z0-9._-]/g, "_");
  const uuid = crypto.randomUUID();
  return `clientes/${clientId}/${uuid}-${safeName}`;
}

export async function putDocumentBlob(
  key: string,
  data: ArrayBuffer,
  contentType: string,
): Promise<void> {
  const store = getDocumentStore();
  await store.set(key, data, { metadata: { contentType } });
}

export async function getDocumentBlob(key: string): Promise<ArrayBuffer | null> {
  const store = getDocumentStore();
  const result = await store.get(key, { type: "arrayBuffer" });
  return result ?? null;
}

export async function deleteDocumentBlob(key: string): Promise<void> {
  const store = getDocumentStore();
  await store.delete(key);
}
