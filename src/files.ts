declare global {
  /** Fichiers emballés en base64 par `scripts/pack.mjs`, dans la version à partager. */
  var requiemFiles: Record<string, string> | undefined;
}

/** Contenu d'un fichier de `public/`, emballé avec le jeu ou téléchargé. */
export async function readFile(path: string): Promise<Uint8Array<ArrayBuffer>> {
  const packed = globalThis.requiemFiles?.[path];
  if (packed !== undefined) return Uint8Array.from(atob(packed), char => char.charCodeAt(0));
  const response = await fetch(`${import.meta.env.BASE_URL}${path}`);
  if (!response.ok) throw new Error(`${path} : ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}
