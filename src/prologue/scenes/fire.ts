import type { Stage } from '../stage';
export async function fire(stage: Stage): Promise<void> { await stage.wait(1); }
