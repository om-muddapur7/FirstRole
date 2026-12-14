import type { Profile } from './application-workspace';

export type SavedResume = { file: Blob; name: string; links: string[] };
export type SavedProfile = { profile: Profile; resume?: SavedResume };

export function storedProfile(key: string, update?: (previous?: SavedProfile) => SavedProfile): Promise<SavedProfile | undefined> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('firstrole-profiles', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('profiles');
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Profile storage is open in another tab.'));
    request.onsuccess = () => {
      const database = request.result;
      const transaction = database.transaction('profiles', update ? 'readwrite' : 'readonly');
      const store = transaction.objectStore('profiles');
      const read = store.get(key);
      let result: SavedProfile | undefined;
      read.onsuccess = () => {
        result = read.result as SavedProfile | undefined;
        if (update) {
          result = update(result);
          store.put(result, key);
        }
      };
      transaction.oncomplete = () => { database.close(); resolve(result); };
      transaction.onabort = () => { database.close(); reject(transaction.error); };
    };
  });
}
