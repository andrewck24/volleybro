const localStorageDescriptor = Object.getOwnPropertyDescriptor(
  window,
  "localStorage",
)!;

afterEach(() =>
  Object.defineProperty(window, "localStorage", localStorageDescriptor),
);

async function storageInBrowser(
  getStorage: () => Pick<Storage, "getItem" | "setItem" | "removeItem">,
) {
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    get: getStorage,
  });
  vi.resetModules();
  const imported =
    await import("@/lib/features/team/active-team-preference-storage");
  return imported.localStorageActiveTeamPreference;
}

const preference = { userId: "user-1", teamId: "team-1" };

const memoryStorage = (initial: Record<string, string> = {}) => {
  const items = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
    items,
  };
};

const throwingStorage = () => {
  const fail = () => {
    throw new Error("storage denied");
  };
  return { getItem: fail, setItem: fail, removeItem: fail };
};

describe("active team preference storage", () => {
  it("migrates a legacy choice and stores one team per account", async () => {
    const backing = memoryStorage({
      "active-team-preference": JSON.stringify({ version: 1, ...preference }),
    });
    const storage = await storageInBrowser(() => backing);

    expect(storage.load()).toEqual({
      userId: "user-1",
      teams: { "user-1": "team-1" },
    });

    storage.save({ userId: "user-2", teamId: "team-2" });
    storage.rememberAccount("user-2");
    storage.forgetAccount("user-1");
    expect(storage.load()?.userId).toBe("user-2");

    storage.discard({ ...preference, teamId: "stale" });
    storage.forgetAccount("user-2");
    expect(storage.load()).toEqual({
      teams: { "user-1": "team-1", "user-2": "team-2" },
    });

    storage.discard(preference);
    expect(storage.load()).toEqual({ teams: { "user-2": "team-2" } });
  });

  it("returns the same reference until the stored value changes", async () => {
    const backing = memoryStorage();
    const storage = await storageInBrowser(() => backing);
    storage.save(preference);

    const first = storage.load();
    expect(storage.load()).toBe(first);

    storage.save({ ...preference, teamId: "team-2" });
    expect(storage.load()).not.toBe(first);
  });

  it("does not touch localStorage at module import on the server", async () => {
    const original = Object.getOwnPropertyDescriptor(window, "localStorage");
    let reads = 0;
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get: () => {
        reads += 1;
        throw new ReferenceError("localStorage is not defined");
      },
    });

    try {
      vi.resetModules();
      const storageModule =
        await import("@/lib/features/team/active-team-preference-storage");
      const imported = storageModule.localStorageActiveTeamPreference;

      expect(reads).toBe(0);
      expect(imported.load()).toBeNull();
      expect(reads).toBeGreaterThan(0);
    } finally {
      if (original) {
        Object.defineProperty(window, "localStorage", original);
      } else {
        delete (window as unknown as { localStorage?: Storage }).localStorage;
      }
    }
  });

  it("notifies subscribers on save and discard, but not when a save changes nothing", async () => {
    const backing = memoryStorage();
    const storage = await storageInBrowser(() => backing);
    const listener = vi.fn();
    const unsubscribe = storage.subscribe(listener);

    storage.save(preference);
    storage.save(preference);
    expect(listener).toHaveBeenCalledTimes(1);

    storage.discard(preference);
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    storage.save(preference);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["is not JSON", "{not json"],
    ["has an unknown version", JSON.stringify({ version: 999, ...preference })],
    ["lacks a team", JSON.stringify({ version: 1, userId: "user-1" })],
  ])(
    "treats a stored value that %s as absent and removes it",
    async (_, raw) => {
      const backing = memoryStorage({ "active-team-preference": raw });
      const storage = await storageInBrowser(() => backing);

      expect(storage.load()).toBeNull();
      expect(backing.items.size).toBe(0);
    },
  );

  it("behaves as an empty store when the storage throws, without throwing", async () => {
    const storage = await storageInBrowser(throwingStorage);
    const listener = vi.fn();
    storage.subscribe(listener);

    expect(storage.load()).toBeNull();
    expect(() => storage.save(preference)).not.toThrow();
    expect(() => storage.discard(preference)).not.toThrow();
    expect(storage.load()).toBeNull();
  });

  it("behaves as an empty store when the storage cannot be reached at all", async () => {
    const storage = await storageInBrowser(() => {
      throw new ReferenceError("localStorage is not defined");
    });

    expect(storage.load()).toBeNull();
    expect(() => storage.save(preference)).not.toThrow();
  });
});
