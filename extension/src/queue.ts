/** Captures waiting for the server. IndexedDB, because chrome.storage.local is limited to 10 MB. */
export type QueuedCapture = { id?: number; body: Blob };

let opening: Promise<IDBDatabase> | undefined;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("pinne", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("captures", { keyPath: "id", autoIncrement: true });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      opening = undefined;
      reject(request.error);
    };
  });
  return opening;
}

async function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await open();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction("captures", mode);
    const request = action(transaction.objectStore("captures"));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
  });
}

export const addCapture = (body: Blob) =>
  run("readwrite", (store) => store.add({ body })) as Promise<number>;
export const getCapture = (id: number) =>
  run<QueuedCapture | undefined>("readonly", (store) => store.get(id));
export const listCaptures = () =>
  run("readonly", (store) => store.getAllKeys()) as Promise<number[]>;
export const countCaptures = () => run("readonly", (store) => store.count());
export const removeCapture = (id: number) => run("readwrite", (store) => store.delete(id));
