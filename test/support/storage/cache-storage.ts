export const stubCacheStorage = (...names: string[]) => {
  const stored = new Set(names);
  vi.stubGlobal("caches", {
    delete: async (name: string) => stored.delete(name),
    keys: async () => [...stored],
  });
};

export const stubBrokenCacheStorage = () =>
  vi.stubGlobal("caches", {
    delete: () => Promise.reject(new DOMException("denied", "SecurityError")),
  });
