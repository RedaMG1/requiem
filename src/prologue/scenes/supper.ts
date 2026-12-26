import type { Stage } from '../stage';
export async function supper(stage: Stage): Promise<void> { await stage.wait(1); }
