import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Small JSON files in DATA_DIR (a mounted volume). Without DATA_DIR nothing survives a restart. */
export function readData<T>(name: string, fallback: T): T {
  const dir = process.env.DATA_DIR;
  if (!dir || !existsSync(join(dir, name))) return fallback;
  // A damaged file must stop the server rather than be overwritten with an empty list
  return JSON.parse(readFileSync(join(dir, name), 'utf8')) as T;
}

export function writeData(name: string, value: unknown): void {
  const dir = process.env.DATA_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  const file = join(dir, name);
  writeFileSync(`${file}.tmp`, JSON.stringify(value), { mode: 0o600 });
  renameSync(`${file}.tmp`, file);
}
