/** Process-local store. Production entrypoints refuse this when NODE_ENV=production. */
export class MemoryStore {
  constructor() {
    this.rows = new Map();
  }

  async get(bucket, key, now) {
    const row = this.rows.get(`${bucket}\0${key}`);
    if (!row || row.expiresAt <= now) {
      this.rows.delete(`${bucket}\0${key}`);
      return null;
    }
    return row.value;
  }

  async set(bucket, key, value, expiresAt) {
    this.rows.set(`${bucket}\0${key}`, { value, expiresAt });
  }

  async addIfAbsent(bucket, key, value, expiresAt, now) {
    const id = `${bucket}\0${key}`;
    const row = this.rows.get(id);
    if (row && row.expiresAt > now) return false;
    this.rows.set(id, { value, expiresAt });
    return true;
  }

  async delete(bucket, key) {
    this.rows.delete(`${bucket}\0${key}`);
  }
}
