import type { Stage } from '../stage';
export async function ashes(stage: Stage): Promise<void> { await stage.wait(1); }
