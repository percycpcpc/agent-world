import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function renameWithRetry(src, dest) {
  let lastError;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      await fs.rename(src, dest);
      return;
    } catch (error) {
      lastError = error;
      if (error && (error.code === 'EPERM' || error.code === 'EBUSY' || error.code === 'EACCES')) {
        await sleep(25 * (attempt + 1));
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}

export class StatePersistence {
  constructor(dataDir) {
    this.dataDir = path.resolve(dataDir);
    this.statePath = path.join(this.dataDir, 'state.json');
    this.writeQueue = Promise.resolve();
  }

  async load() {
    try {
      const raw = await fs.readFile(this.statePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        (parsed.source !== 'demo' && parsed.source !== 'live') ||
        !parsed.machines ||
        typeof parsed.machines !== 'object' ||
        !Array.isArray(parsed.activity)
      ) {
        throw new Error('Persisted state failed structural check');
      }
      return { status: 'loaded', state: parsed };
    } catch (error) {
      if (error && error.code === 'ENOENT') {
        return { status: 'missing', state: null };
      }

      const backupName = `state.corrupt.${Date.now()}.json`;
      const backupPath = path.join(this.dataDir, backupName);
      try {
        await fs.copyFile(this.statePath, backupPath);
      } catch {
        // Ignore backup failure if file cannot be read
      }
      return { status: 'corrupt', state: null, error, backupPath };
    }
  }

  save(state) {
    const serialized = JSON.stringify(state, null, 2) + '\n';
    const task = this.writeQueue.then(() => this.#writeAtomic(serialized));
    this.writeQueue = task.catch(() => {});
    return task;
  }

  async flush() {
    await this.writeQueue;
  }

  async #writeAtomic(serialized) {
    await fs.mkdir(this.dataDir, { recursive: true });
    const token = crypto.randomBytes(6).toString('hex');
    const tmpPath = path.join(this.dataDir, `.state.${process.pid}.${token}.tmp`);
    const handle = await fs.open(tmpPath, 'w', 0o600);
    try {
      await handle.writeFile(serialized, 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }

    try {
      await renameWithRetry(tmpPath, this.statePath);
    } catch (error) {
      await fs.unlink(tmpPath).catch(() => {});
      throw error;
    }
  }
}
