import { open, readFile, rename, unlink, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

/**
 * Single-node store. addIfAbsent is serialized with a lock file so two
 * requests in this process cannot accept the same nonce. Not a multi-host store.
 */
export class FileStore {
  constructor(dir) {
    this.dir = dir;
    this.file = join(dir, "store.json");
    this.lock = join(dir, "store.lock");
  }

  async ready() {
    await mkdir(this.dir, { recursive: true });
  }

  async withLock(fn) {
    await this.ready();
    for (let attempt = 0; attempt < 100; attempt += 1) {
      try {
        const handle = await open(this.lock, "wx");
        try {
          return await fn();
        } finally {
          await handle.close();
          await unlink(this.lock).catch(() => {});
        }
      } catch (error) {
        if (error.code !== "EEXIST") throw error;
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
    }
    throw new Error("store_lock");
  }

  async read(now) {
    let rows = {};
    try {
      rows = JSON.parse(await readFile(this.file, "utf8"));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    for (const [id, row] of Object.entries(rows)) {
      if (!row || row.expiresAt <= now) delete rows[id];
    }
    return rows;
  }

  async write(rows) {
    const tmp = `${this.file}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(rows));
    await rename(tmp, this.file);
  }

  async get(bucket, key, now) {
    return this.withLock(async () => {
      const rows = await this.read(now);
      return rows[`${bucket}\0${key}`]?.value ?? null;
    });
  }

  async set(bucket, key, value, expiresAt) {
    await this.withLock(async () => {
      const rows = await this.read(expiresAt);
      rows[`${bucket}\0${key}`] = { value, expiresAt };
      await this.write(rows);
    });
  }

  async addIfAbsent(bucket, key, value, expiresAt, now) {
    return this.withLock(async () => {
      const rows = await this.read(now);
      const id = `${bucket}\0${key}`;
      if (rows[id]) return false;
      rows[id] = { value, expiresAt };
      await this.write(rows);
      return true;
    });
  }

  async delete(bucket, key) {
    await this.withLock(async () => {
      const rows = await this.read(0);
      delete rows[`${bucket}\0${key}`];
      await this.write(rows);
    });
  }
}
