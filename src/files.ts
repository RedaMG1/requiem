declare global {
  /** Fichiers emballés en base64 par `scripts/pack.mjs`, dans la version à partager. */
  var requiemFiles: Record<string, string> | undefined;
}

/** Une boucle simple : quinze fois plus rapide que `Uint8Array.from` sur les quatre mégaoctets du jeu. */
function unpack(base64: string): Uint8Array<ArrayBuffer> {
  const text = atob(base64);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return bytes;
}

/** Contenu d'un fichier de `public/`, emballé avec le jeu ou téléchargé. */
export async function readFile(path: string): Promise<Uint8Array<ArrayBuffer>> {
  const packed = globalThis.requiemFiles?.[path];
  if (packed !== undefined) return unpack(packed);
  const response = await fetch(`${import.meta.env.BASE_URL}${path}`);
  if (!response.ok) throw new Error(`${path} : ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}
