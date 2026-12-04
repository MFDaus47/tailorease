import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import SheetEditor, { GARMENTS } from '@/components/apparel/SheetEditor';
import { DEFAULT_MODEL_PATH } from '@/components/apparel/ShirtModel';
import ShirtViewer from '@/components/apparel/ShirtViewer';
import {
    loadPrintLabImage,
    savePrintLabDraft,
    savePrintLabImage,
} from '@/lib/print-lab-image';
import type { StoredPrintImage } from '@/lib/print-lab-image';
import { emptyDesign } from '@/lib/production-doc';
import type { ProductionDesign } from '@/lib/production-doc';

export default function PrintLab() {
    const [record, setRecord] = useState<StoredPrintImage | null>(null);
    const [missing, setMissing] = useState(false);
    const [modelPath, setModelPath] = useState(DEFAULT_MODEL_PATH);
    const [trimColor, setTrimColor] = useState('#ffffff');
    const [source, setSource] = useState<Blob | null>(null);
    const [initialEdit, setInitialEdit] = useState<ProductionDesign | null>(
        null,
    );

    const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pendingEdit = useRef<ProductionDesign | null>(null);
    const modelRef = useRef(modelPath);
    const fileRef = useRef<HTMLInputElement>(null);

    useLayoutEffect(() => {
        modelRef.current = modelPath;
    }, [modelPath]);

    const openFile = (file?: File) => {
        if (!file || !file.type.startsWith('image/')) {
            return;
        }

        const edit = emptyDesign(modelRef.current, file.name);
        setRecord({
            name: file.name,
            modelPath: modelRef.current,
            blob: file,
            orderKey: null,
            edit,
        });
        setSource(file);
        setInitialEdit(edit);
        setMissing(false);
        void savePrintLabImage(file, modelRef.current, null, edit);
    };

    useEffect(() => {
        return () => {
            if (draftTimer.current) {
                clearTimeout(draftTimer.current);
            }

            if (pendingEdit.current) {
                void savePrintLabDraft({
                    edit: pendingEdit.current,
                    modelPath: modelRef.current,
                });
            }
        };
    }, []);

    useEffect(() => {
        let cancelled = false;

        void loadPrintLabImage().then((stored) => {
            if (cancelled) {
                return;
            }

            if (!stored?.blob) {
                setMissing(true);

                return;
            }

            setRecord(stored);
            setSource(stored.blob);
            setInitialEdit(stored.edit);

            if (stored.modelPath) {
                setModelPath(stored.modelPath);
            }
        });

        return () => {
            cancelled = true;
        };
    }, []);

    return (
        <div className="space-y-5">
            <div>
                <h1 className="text-xl font-bold text-foreground">Print lab</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                    The shirt is white. Orange is the front, blue is the back,
                    yellow is the left sleeve, purple is the right sleeve, green
                    is the collar, and red is the neck strip. Black marks
                    buttons.
                </p>
            </div>

            <section className="border border-border bg-card p-4">
                <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                    <h2 className="text-sm font-semibold text-foreground">
                        Mockup
                    </h2>
                    <label className="text-sm text-foreground">
                        Garment
                        <select
                            value={modelPath}
                            onChange={(event) =>
                                setModelPath(event.target.value)
                            }
                            className="ml-2 border border-border bg-background px-2 py-1 text-sm text-foreground"
                        >
                            {GARMENTS.map((garment) => (
                                <option key={garment.path} value={garment.path}>
                                    {garment.label}
                                </option>
                            ))}
                        </select>
                    </label>
                </div>
                <ul className="mb-3 flex flex-wrap gap-3 text-xs text-foreground">
                    <li className="flex items-center gap-1">
                        <span className="inline-block h-3 w-3 border border-border bg-white" />{' '}
                        Shirt
                    </li>
                    <li className="flex items-center gap-1">
                        <span
                            className="inline-block h-3 w-3"
                            style={{ background: '#ff4d00' }}
                        />{' '}
                        Front
                    </li>
                    <li className="flex items-center gap-1">
                        <span
                            className="inline-block h-3 w-3"
                            style={{ background: '#1a56ff' }}
                        />{' '}
                        Back
                    </li>
                    <li className="flex items-center gap-1">
                        <span
                            className="inline-block h-3 w-3"
                            style={{ background: '#f5c400' }}
                        />{' '}
                        Left sleeve
                    </li>
                    <li className="flex items-center gap-1">
                        <span
                            className="inline-block h-3 w-3"
                            style={{ background: '#7c3aed' }}
                        />{' '}
                        Right sleeve
                    </li>
                    <li className="flex items-center gap-1">
                        <span
                            className="inline-block h-3 w-3"
                            style={{ background: '#00a86b' }}
                        />{' '}
                        Collar
                    </li>
                    <li className="flex items-center gap-1">
                        <span
                            className="inline-block h-3 w-3"
                            style={{ background: '#e10600' }}
                        />{' '}
                        Neck strip
                    </li>
                </ul>
                <ShirtViewer
                    color="#ffffff"
                    designUrl={null}
                    modelPath={modelPath}
                    regionPreview
                />
            </section>

            {missing && (
                <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => {
                        event.preventDefault();
                        openFile(event.dataTransfer.files[0]);
                    }}
                    className="block w-full border border-dashed border-border bg-card p-4 text-left text-sm text-muted-foreground"
                >
                    No image yet. Drop a PNG or JPG here, or click to choose
                    one.
                </button>
            )}
            <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg"
                className="hidden"
                onChange={(event) => openFile(event.target.files?.[0])}
            />

            {source && (
                <SheetEditor
                    source={source}
                    fileName={record?.name}
                    modelPath={modelPath}
                    trimColor={trimColor}
                    initialEdit={initialEdit}
                    allowModelPick
                    onModelPath={(path) => {
                        setModelPath(path);
                        void savePrintLabDraft({ modelPath: path });
                    }}
                    onTrimColor={setTrimColor}
                    onEdit={(edit) => {
                        pendingEdit.current = edit;

                        if (draftTimer.current) {
                            clearTimeout(draftTimer.current);
                        }

                        draftTimer.current = setTimeout(() => {
                            pendingEdit.current = null;
                            void savePrintLabDraft({
                                edit,
                                modelPath: modelRef.current,
                            });
                        }, 200);
                    }}
                />
            )}
        </div>
    );
}
