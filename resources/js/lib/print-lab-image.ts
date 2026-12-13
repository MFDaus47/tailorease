import { emptyDesign, normalizeDesign } from '@/lib/production-doc';
import type { ProductionDesign } from '@/lib/production-doc';

const DB_NAME = 'tailorease-print-lab';
const STORE = 'files';
const KEY = 'current';

export type StoredPrintImage = {
    name: string;
    modelPath: string | null;
    blob: Blob;
    orderKey: string | null;
    edit: ProductionDesign;
};

function openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = () => {
            const database = request.result;

            if (!database.objectStoreNames.contains(STORE)) {
                database.createObjectStore(STORE);
            }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

async function put(record: StoredPrintImage): Promise<void> {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(record, KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
    db.close();
}

export async function savePrintLabImage(
    file: File,
    modelPath: string | null,
    orderKey: string | null,
    edit: ProductionDesign | null = null,
): Promise<void> {
    await put({
        name: file.name,
        modelPath,
        blob: file,
        orderKey,
        edit: normalizeDesign(
            edit ?? emptyDesign(modelPath ?? ''),
            modelPath ?? '',
        ),
    });
}

export async function savePrintLabDraft(
    patch: Partial<StoredPrintImage>,
): Promise<void> {
    const current = await loadPrintLabImage();

    if (!current && !patch.blob) {
        return;
    }

    const blob = patch.blob ?? current?.blob;

    if (!blob) {
        return;
    }

    await put({
        name: patch.name ?? current?.name ?? 'design',
        modelPath:
            patch.modelPath === undefined
                ? (current?.modelPath ?? null)
                : patch.modelPath,
        blob,
        orderKey:
            patch.orderKey === undefined
                ? (current?.orderKey ?? null)
                : patch.orderKey,
        edit: normalizeDesign(
            patch.edit ??
                current?.edit ??
                emptyDesign(patch.modelPath ?? current?.modelPath ?? ''),
            patch.modelPath ?? current?.modelPath ?? '',
        ),
    });
}

export async function loadPrintLabImage(): Promise<StoredPrintImage | null> {
    const db = await openDb();
    const record = await new Promise<StoredPrintImage | null>(
        (resolve, reject) => {
            const tx = db.transaction(STORE, 'readonly');
            const request = tx.objectStore(STORE).get(KEY);
            request.onsuccess = () => {
                const stored = request.result as StoredPrintImage | undefined;

                if (!stored?.blob) {
                    resolve(null);

                    return;
                }

                resolve({
                    name: stored.name,
                    modelPath: stored.modelPath ?? null,
                    blob: stored.blob,
                    orderKey: stored.orderKey ?? null,
                    edit: normalizeDesign(stored.edit, stored.modelPath ?? ''),
                });
            };
            request.onerror = () => reject(request.error);
        },
    );
    db.close();

    return record;
}

export async function clearPrintLabImage(): Promise<void> {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).delete(KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
    db.close();
}
