export type Photo = {
  id: string;
  createdAt: number;
  image: Blob;
  width: number;
  height: number;
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error("This browser does not support local photo storage."));
      return;
    }
    const request = indexedDB.open("paskong-paslit", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("photos", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open photo storage."));
    request.onblocked = () => reject(new Error("Photo storage is blocked by another tab."));
  });
}

async function transaction<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("photos", mode);
    const request = action(tx.objectStore("photos"));
    tx.oncomplete = () => { db.close(); resolve(request.result); };
    tx.onabort = () => { db.close(); reject(tx.error ?? new Error("Photo storage failed.")); };
    tx.onerror = () => { /* onabort reports the failure */ };
  });
}

export async function listPhotos(): Promise<Photo[]> {
  const photos = await transaction("readonly", store => store.getAll());
  return photos.sort((a: Photo, b: Photo) => b.createdAt - a.createdAt);
}
export async function savePhoto(photo: Photo): Promise<void> {
  await transaction("readwrite", store => store.put(photo));
}
export async function deletePhoto(id: string): Promise<void> {
  await transaction("readwrite", store => store.delete(id));
}
