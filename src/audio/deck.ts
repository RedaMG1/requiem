import { readFile } from '../files';

/** Une boucle quittée continue sans bruit un moment : revenir sur ses pas ne la reprend pas du début. Ensuite, elle rend sa mémoire. */
const LINGER_MS = 15_000;

/** Fréquence d'un fichier Ogg Vorbis. Décoder à cette fréquence exacte garde les boucles sans couture. */
function rateOf(bytes: Uint8Array<ArrayBuffer>): number {
  const rate = bytes.length > 44 ? new DataView(bytes.buffer, bytes.byteOffset).getUint32(40, true) : 0;
  return rate >= 8000 && rate <= 96_000 ? rate : 44_100;
}
/** Prépare un son sans attendre que le navigateur autorise à le jouer. */
export async function decode(name: string): Promise<AudioBuffer> {
  const bytes = await readFile(`audio/${name}.ogg`);
  return new OfflineAudioContext(1, 1, rateOf(bytes)).decodeAudioData(bytes.buffer);
}

/** Un morceau en train de tourner : ses couches partent ensemble et restent calées. */
interface Voice { sources: AudioBufferSourceNode[]; gains: GainNode[] }
interface Track {
  buffers: Promise<(AudioBuffer | null)[]>;
  voice: Voice | null;
  levels: readonly number[];
  fadeS: number;
  leaving: ReturnType<typeof setTimeout> | null;
}

/** Des boucles chargées quand on en a besoin, fondues l'une dans l'autre, et rendues quand on ne les entend plus. */
export interface Deck<Id extends string> {
  /** Où jouer. Avant, on peut déjà tout demander : ça partira à ce moment-là. */
  connect(context: AudioContext, output: AudioNode): void;
  /** Garde ces morceaux prêts à partir. Tenu quand ils sont chargés. */
  keep(ids: readonly Id[]): Promise<void>;
  /** Volume de chaque couche. Tout à zéro : le morceau s'éteint, puis libère sa mémoire. */
  mix(id: Id, levels: readonly number[], fadeS: number): void;
  /** Le prochain volume non nul le fera partir de sa première note. */
  rewind(id: Id, fadeS: number): void;
  /** Ce qui est en mémoire en ce moment, pour les essais. */
  readonly held: readonly Id[];
  dispose(): void;
}

const heard = (levels: readonly number[]) => levels.some(level => level > 0);

export function createDeck<Id extends string>(layersOf: (id: Id) => readonly string[]): Deck<Id> {
  let context: AudioContext | null = null;
  let output: AudioNode | null = null;
  let kept: readonly Id[] = [];
  const tracks = new Map<Id, Track>();

  const stop = (voice: Voice, fadeS: number) => {
    if (!context) return;
    const now = context.currentTime;
    for (const gain of voice.gains) gain.gain.setTargetAtTime(0, now, fadeS / 3);
    for (const source of voice.sources) source.stop(now + fadeS * 1.6 + 0.05);
  };
  const settle = (id: Id) => {
    const track = tracks.get(id);
    if (!track || heard(track.levels) || track.leaving !== null) return;
    if (!track.voice && kept.includes(id)) return;
    track.leaving = setTimeout(() => {
      track.leaving = null;
      if (track.voice) stop(track.voice, 0.05);
      track.voice = null;
      if (!kept.includes(id)) tracks.delete(id);
    }, LINGER_MS + track.fadeS * 1000);
  };
  const stay = (track: Track) => {
    if (track.leaving !== null) clearTimeout(track.leaving);
    track.leaving = null;
  };
  const open = (id: Id): Track => {
    let track = tracks.get(id);
    if (track) return track;
    // Un fichier absent laisse sa couche muette, sans gêner les autres.
    const buffers = Promise.all(layersOf(id).map(name => decode(name).catch((error: unknown) => (console.warn(`Boucle ${name} non chargée`, error), null))));
    track = { buffers, voice: null, levels: [], fadeS: 0, leaving: null };
    tracks.set(id, track);
    return track;
  };
  const start = async (id: Id, track: Track) => {
    const buffers = await track.buffers;
    // Pendant le chargement, on a pu changer d'avis, ou déjà la lancer.
    if (!context || !output || track.voice || tracks.get(id) !== track || !heard(track.levels)) return;
    const at = context.currentTime + 0.03, voice: Voice = { sources: [], gains: [] };
    for (const buffer of buffers) {
      const gain = context.createGain();
      gain.gain.value = 0;
      gain.connect(output);
      voice.gains.push(gain);
      if (!buffer) continue;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(gain);
      source.start(at);
      voice.sources.push(source);
    }
    track.voice = voice;
    ramp(track);
  };
  const ramp = ({ voice, levels, fadeS }: Track) => {
    if (!context || !voice) return;
    const now = context.currentTime;
    voice.gains.forEach((gain, i) => {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(levels[i] ?? 0, now, Math.max(0.004, fadeS / 3));
    });
  };

  return {
    connect(ctx, node) {
      context = ctx;
      output = node;
      for (const [id, track] of tracks) if (heard(track.levels)) void start(id, track);
    },
    async keep(ids) {
      kept = ids;
      for (const id of ids) open(id);
      for (const id of tracks.keys()) settle(id);
      await Promise.all(ids.map(id => tracks.get(id)!.buffers));
    },
    mix(id, levels, fadeS) {
      if (!heard(levels) && !tracks.has(id)) return;
      const track = open(id);
      track.levels = levels;
      track.fadeS = fadeS;
      if (heard(levels)) stay(track);
      if (track.voice) ramp(track);
      else if (heard(levels)) void start(id, track);
      settle(id);
    },
    rewind(id, fadeS) {
      const track = tracks.get(id);
      if (!track?.voice) return;
      stop(track.voice, fadeS);
      track.voice = null;
      track.levels = [];
    },
    get held() {
      return [...tracks.keys()];
    },
    dispose() {
      for (const track of tracks.values()) stay(track);
      tracks.clear();
      context = output = null;
    },
  };
}
