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

    expect(storage.loadAccountHint()).toBeUndefined();
    expect(storage.loadTeam("user-1")).toBe("team-1");
    expect(storage.loadTeam("user-2")).toBeUndefined();

    storage.save({ userId: "user-2", teamId: "team-2" });
    await storage.setAccountHint("user-2", await storage.startAccountLookup());
    expect(storage.loadAccountHint()).toBe("user-2");
    expect(backing.getItem("active-team-preference")).toBeNull();
    expect(backing.getItem("active-team-preference:user-1")).toBe("team-1");

    storage.discard({ ...preference, teamId: "stale" });
    storage.clearAccountHint();
    expect(storage.loadAccountHint()).toBeUndefined();
    expect(storage.loadTeam("user-1")).toBe("team-1");
    expect(storage.loadTeam("user-2")).toBe("team-2");

    storage.discard(preference);
    expect(storage.loadTeam("user-1")).toBeUndefined();
    expect(storage.loadTeam("user-2")).toBe("team-2");
  });

  it("keeps an explicit team choice when an already resolved default is written afterward", async () => {
    const memory = memoryStorage();
    const storage = await storageInBrowser(() => memory);

    expect(storage.loadTeam(preference.userId)).toBeUndefined();
    await storage.save({ ...preference, teamId: "team-picked" });
    await storage.saveDefault(preference);

    expect(storage.loadTeam(preference.userId)).toBe("team-picked");
  });

  it("keeps a second account's concurrent team choice when discarding the first account's choice", async () => {
    const backing = memoryStorage();
    const storage = await storageInBrowser(() => backing);
    storage.save(preference);
    storage.save({ userId: "user-2", teamId: "team-2" });

    const read = backing.getItem;
    vi.spyOn(backing, "getItem").mockImplementationOnce((key) => {
      const value = read(key);
      storage.save({ userId: "user-2", teamId: "changed-team-2" });
      return value;
    });
    storage.discard(preference);

    expect(storage.loadTeam("user-1")).toBeUndefined();
    expect(storage.loadTeam("user-2")).toBe("changed-team-2");
  });

  it("retries a legacy migration when the hint had already been saved", async () => {
    const backing = memoryStorage({
      "active-team-preference": JSON.stringify({ version: 1, ...preference }),
    });
    const storage = await storageInBrowser(() => backing);
    const write = backing.setItem;
    const migration = vi
      .spyOn(backing, "setItem")
      .mockImplementation((key, value) => {
        if (key === "active-team-preference:user-1")
          throw new Error("storage denied");
        write(key, value);
      });

    const marker = await storage.startAccountLookup();
    await storage.setAccountHint(preference.userId, marker);
    expect(storage.loadTeam(preference.userId)).toBe(preference.teamId);
    expect(backing.getItem("active-team-preference:user-1")).toBeNull();

    migration.mockRestore();
    await storage.setAccountHint(preference.userId, marker);
    expect(backing.getItem("active-team-preference")).toBeNull();
    expect(backing.getItem("active-team-preference:user-1")).toBe(
      preference.teamId,
    );
  });

  it("clears a previous account hint even if updating the sign-in marker fails", async () => {
    const backing = memoryStorage();
    const storage = await storageInBrowser(() => backing);
    storage.clearAccountHint();
    const marker = await storage.startAccountLookup();
    storage.setAccountHint("user-1", marker);
    expect(storage.loadAccountHint()).toBe("user-1");

    const write = backing.setItem;
    vi.spyOn(backing, "setItem").mockImplementation((key, value) => {
      if (key === "active-team-sign-in") throw new Error("storage denied");
      write(key, value);
    });
    storage.clearAccountHint();
    storage.setAccountHint("user-1", marker);

    expect(storage.loadAccountHint()).toBeUndefined();
  });

  it("serializes a discard with a new choice for the same account", async () => {
    const backing = memoryStorage();
    const storage = await storageInBrowser(() => backing);
    const otherTab = await storageInBrowser(() => backing);
    let queue = Promise.resolve();
    const previous = Object.getOwnPropertyDescriptor(navigator, "locks");
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: {
        request: (_name: string, operation: () => void) => {
          const result = queue.then(operation);
          queue = result;
          return result;
        },
      },
    });

    try {
      await storage.save(preference);
      const read = backing.getItem;
      vi.spyOn(backing, "getItem").mockImplementationOnce((key) => {
        const value = read(key);
        void otherTab.save({ ...preference, teamId: "team-2" });
        return value;
      });
      await storage.discard(preference);
      await queue;

      expect(storage.loadTeam(preference.userId)).toBe("team-2");
    } finally {
      if (previous) Object.defineProperty(navigator, "locks", previous);
      else Reflect.deleteProperty(navigator, "locks");
    }
  });

  it("keeps a legacy choice but no cold-start hint after an interrupted sign-out cleanup", async () => {
    const backing = memoryStorage({
      "active-team-preference": JSON.stringify({ version: 1, ...preference }),
    });
    const storage = await storageInBrowser(() => backing);
    vi.spyOn(backing, "setItem").mockImplementation(() => {
      throw new Error("storage denied");
    });

    await storage.clearAccountHint();
    const nextTab = await storageInBrowser(() => backing);

    expect(nextTab.loadAccountHint()).toBeUndefined();
    expect(nextTab.loadTeam(preference.userId)).toBe(preference.teamId);
  });

  it("does not use an account hint when the sign-in marker is malformed", async () => {
    const storage = await storageInBrowser(() =>
      memoryStorage({
        "active-team-sign-in": "corrupt",
        "active-team-account": "corrupt:user-1",
      }),
    );

    expect(storage.loadAccountHint()).toBeUndefined();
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
      expect(imported.loadTeam("user-1")).toBeUndefined();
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
  ])("treats a stored value that %s as absent", async (_, raw) => {
    const backing = memoryStorage({ "active-team-preference": raw });
    const storage = await storageInBrowser(() => backing);

    expect(storage.loadTeam("user-1")).toBeUndefined();
    expect(storage.loadAccountHint()).toBeUndefined();
  });

  it("behaves as an empty store when the storage throws, without throwing", async () => {
    const storage = await storageInBrowser(throwingStorage);
    const listener = vi.fn();
    storage.subscribe(listener);

    expect(storage.loadTeam("user-1")).toBeUndefined();
    expect(() => storage.save(preference)).not.toThrow();
    expect(() => storage.discard(preference)).not.toThrow();
    expect(storage.loadTeam("user-1")).toBeUndefined();
  });

  it("behaves as an empty store when the storage cannot be reached at all", async () => {
    const storage = await storageInBrowser(() => {
      throw new ReferenceError("localStorage is not defined");
    });

    expect(storage.loadTeam("user-1")).toBeUndefined();
    expect(() => storage.save(preference)).not.toThrow();
  });
});
