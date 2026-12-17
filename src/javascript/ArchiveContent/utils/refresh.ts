interface FlushableCache {
  flushNodeEntryByPath?: (path: string) => void;
}

export const refreshAfterMove = (client: unknown, paths: string[]) => {
  const cache = (client as { cache?: FlushableCache } | undefined)?.cache;
  try {
    paths.forEach((path) => cache?.flushNodeEntryByPath?.(path));
  } catch (error) {
    console.warn("[ArchiveContent] Cache flush failed, the refetch below still runs:", error);
  }

  // The old paths of moved nodes no longer exist: a selection naming them offers actions on nothing
  globalThis.jahia?.reduxStore?.dispatch?.({ type: "CM_REMOVE_SELECTION", payload: paths });
  globalThis.jahia?.jcontent?.refetches?.triggerRefetchAll?.();
};
