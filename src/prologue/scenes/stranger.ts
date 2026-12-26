import type { Stage } from '../stage';
export async function stranger(stage: Stage): Promise<void> { await stage.wait(1); }
