const STORE = 'files';

function open(name: string): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(name, 1);
        request.onupgradeneeded = () => {
            if (!request.result.objectStoreNames.contains(STORE)) {
                request.result.createObjectStore(STORE);
            }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

/** A key-value store in this browser for things too big for sessionStorage, such as pictures. */
export function browserStore<T>(name: string) {
    const run = async <R>(
        mode: IDBTransactionMode,
        action: (store: IDBObjectStore) => IDBRequest<R>,
    ): Promise<R> => {
        const db = await open(name);

        try {
            return await new Promise<R>((resolve, reject) => {
                const transaction = db.transaction(STORE, mode);
                const request = action(transaction.objectStore(STORE));
                transaction.oncomplete = () => resolve(request.result);
                transaction.onerror = () => reject(transaction.error);
                transaction.onabort = () => reject(transaction.error);
            });
        } finally {
            db.close();
        }
    };

    return {
        read: (key: string) =>
            run<T | undefined>('readonly', (store) => store.get(key)),
        write: (key: string, value: T) =>
            run('readwrite', (store) => store.put(value, key)),
        remove: (key: string) => run('readwrite', (store) => store.delete(key)),
    };
}
