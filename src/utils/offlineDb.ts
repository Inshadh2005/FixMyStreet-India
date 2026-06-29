import { CreateReportPayload } from "../api";

export interface PendingReport {
  id: string; // locally generated unique id (e.g., local_170000000)
  payload: CreateReportPayload;
  createdAt: string;
}

const DB_NAME = "fixmystreet_offline_db";
const STORE_NAME = "pending_reports";
const DRAFT_STORE_NAME = "draft_reports";
const TILE_STORE_NAME = "cached_map_tiles";
const DB_VERSION = 3;

// Initialize and get the database connection
function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => {
      console.error("IndexedDB failed to open:", request.error);
      reject(request.error);
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(DRAFT_STORE_NAME)) {
        db.createObjectStore(DRAFT_STORE_NAME, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(TILE_STORE_NAME)) {
        db.createObjectStore(TILE_STORE_NAME, { keyPath: "id" });
      }
    };
  });
}

// Map Tile Caching accessors
export async function getCachedMapTile(z: number, x: number, y: number): Promise<string | null> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(TILE_STORE_NAME, "readonly");
      const store = transaction.objectStore(TILE_STORE_NAME);
      const key = `${z}_${x}_${y}`;
      const request = store.get(key);

      request.onsuccess = () => {
        resolve(request.result ? request.result.dataUrl : null);
      };

      request.onerror = () => {
        reject(request.error);
      };
    });
  } catch (error) {
    console.warn("Failed to get cached tile from IndexedDB:", error);
    return null;
  }
}

export async function saveCachedMapTile(z: number, x: number, y: number, dataUrl: string): Promise<void> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(TILE_STORE_NAME, "readwrite");
      const store = transaction.objectStore(TILE_STORE_NAME);
      const key = `${z}_${x}_${y}`;
      const request = store.put({ id: key, dataUrl, fetchedAt: new Date().toISOString() });

      request.onsuccess = () => {
        resolve();
      };

      request.onerror = () => {
        reject(request.error);
      };
    });
  } catch (error) {
    console.warn("Failed to save tile to IndexedDB:", error);
  }
}

export async function getCachedTilesCount(): Promise<number> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(TILE_STORE_NAME, "readonly");
      const store = transaction.objectStore(TILE_STORE_NAME);
      const request = store.count();

      request.onsuccess = () => {
        resolve(request.result || 0);
      };

      request.onerror = () => {
        reject(request.error);
      };
    });
  } catch (error) {
    console.warn("Failed to get cached tiles count:", error);
    return 0;
  }
}

export async function clearCachedMapTiles(): Promise<void> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(TILE_STORE_NAME, "readwrite");
      const store = transaction.objectStore(TILE_STORE_NAME);
      const request = store.clear();

      request.onsuccess = () => {
        resolve();
      };

      request.onerror = () => {
        reject(request.error);
      };
    });
  } catch (error) {
    console.warn("Failed to clear cached tiles:", error);
  }
}

// Save draft report progress
export async function saveDraftReport(draft: any): Promise<void> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(DRAFT_STORE_NAME, "readwrite");
      const store = transaction.objectStore(DRAFT_STORE_NAME);
      const request = store.put({ id: "current_draft", ...draft, updatedAt: new Date().toISOString() });

      request.onsuccess = () => {
        resolve();
      };

      request.onerror = () => {
        reject(request.error);
      };
    });
  } catch (error) {
    console.warn("Failed to save draft to IndexedDB:", error);
  }
}

// Retrieve draft report progress
export async function getDraftReport(): Promise<any | null> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(DRAFT_STORE_NAME, "readonly");
      const store = transaction.objectStore(DRAFT_STORE_NAME);
      const request = store.get("current_draft");

      request.onsuccess = () => {
        resolve(request.result || null);
      };

      request.onerror = () => {
        reject(request.error);
      };
    });
  } catch (error) {
    console.warn("Failed to get draft from IndexedDB:", error);
    return null;
  }
}

// Clear draft report progress
export async function clearDraftReport(): Promise<void> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(DRAFT_STORE_NAME, "readwrite");
      const store = transaction.objectStore(DRAFT_STORE_NAME);
      const request = store.delete("current_draft");

      request.onsuccess = () => {
        resolve();
      };

      request.onerror = () => {
        reject(request.error);
      };
    });
  } catch (error) {
    console.warn("Failed to clear draft from IndexedDB:", error);
  }
}

// Save a new pending report to IndexedDB
export async function savePendingReport(payload: CreateReportPayload): Promise<PendingReport> {
  const db = await openDB();
  const pendingReport: PendingReport = {
    id: `local_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    payload,
    createdAt: new Date().toISOString()
  };

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const request = store.add(pendingReport);

    request.onsuccess = () => {
      resolve(pendingReport);
    };

    request.onerror = () => {
      reject(request.error);
    };
  });
}

// Retrieve all pending reports
export async function getPendingReports(): Promise<PendingReport[]> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, "readonly");
      const store = transaction.objectStore(STORE_NAME);
      const request = store.getAll();

      request.onsuccess = () => {
        resolve(request.result || []);
      };

      request.onerror = () => {
        reject(request.error);
      };
    });
  } catch (error) {
    console.warn("IndexedDB not fully supported in this environment, falling back to empty array", error);
    return [];
  }
}

// Delete a pending report after successful sync
export async function deletePendingReport(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const request = store.delete(id);

    request.onsuccess = () => {
      resolve();
    };

    request.onerror = () => {
      reject(request.error);
    };
  });
}
