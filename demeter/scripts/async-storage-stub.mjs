const mem = new Map();

const AsyncStorage = {
  async getItem(key) {
    return mem.has(key) ? mem.get(key) : null;
  },
  async setItem(key, value) {
    mem.set(key, String(value));
  },
  async removeItem(key) {
    mem.delete(key);
  },
  async getAllKeys() {
    return [...mem.keys()];
  },
  async multiRemove(keys) {
    for (const key of keys) mem.delete(key);
  },
  async clear() {
    mem.clear();
  },
};

export default AsyncStorage;
