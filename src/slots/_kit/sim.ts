// RTP run for one slot package.
// node --experimental-strip-types src/slots/_kit/sim.ts <slot-id> [spins] [seed]

import { simulate, volatilityScore } from './mathKit.ts';

const [id, spinsArg, seedArg] = process.argv.slice(2);
const spins = Number(spinsArg || 1_000_000);
const seed = Number(seedArg || 12345);
const mod = await import(`../${id}/math.ts`);
const feature = (res: { steps: { event: string }[] }) => res.steps.some((s) => s.event === 'fs_trigger' || s.event === 'bonus_trigger');
const started = Date.now();
const stats = simulate(mod.play, feature, spins, seed, mod.MAX_WIN);
console.log(JSON.stringify({ id, seed, ...stats, volatility: volatilityScore(stats.sd), seconds: (Date.now() - started) / 1000 }));
