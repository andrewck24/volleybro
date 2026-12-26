export const API_CACHE_NAME = "apis";

export const clearApiCache = async (): Promise<void> => {
  try {
    await caches.delete(API_CACHE_NAME);
  } catch {
    return;
  }
};
