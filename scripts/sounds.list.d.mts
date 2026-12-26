export declare const FOLDERS: Readonly<Record<string, string>>;
export declare const SOUNDS: Readonly<Record<string, readonly [folder: string, label: string]>>;
export declare function describe(name: string): { folder: string; label: string; version: number } | null;
