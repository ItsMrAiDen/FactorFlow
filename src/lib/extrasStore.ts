import type { DeletedEntry, StorageMode, SuggestionItem } from '../types';
import { idbStore } from './idbStore';
import { getLang } from './i18n';

function suggestionsKey(ownerId: string) {
  return `suggestions:${ownerId}`;
}

function deletedKey(ownerId: string) {
  return `deleted:${ownerId}`;
}

export async function loadExtras(
  mode: StorageMode,
  ownerId: string
): Promise<{ suggestions: SuggestionItem[]; deletedItems: DeletedEntry[] }> {
  const [localSuggestions, localDeleted] = await Promise.all([
    idbStore.getMeta<SuggestionItem[]>(suggestionsKey(ownerId)),
    idbStore.getMeta<DeletedEntry[]>(deletedKey(ownerId)),
  ]);

  const fallback = {
    suggestions: Array.isArray(localSuggestions) ? localSuggestions : [],
    deletedItems: Array.isArray(localDeleted) ? localDeleted : [],
  };

  if (mode !== 'cloud') return fallback;

  try {
    const res = await fetch('/api/extras', {
      method: 'GET',
      credentials: 'same-origin',
      headers: { 'X-App-Lang': getLang() },
    });
    if (!res.ok) return fallback;
    const data = (await res.json()) as {
      suggestions?: SuggestionItem[];
      deletedItems?: DeletedEntry[];
    };
    const suggestions = Array.isArray(data.suggestions) ? data.suggestions : fallback.suggestions;
    const deletedItems = Array.isArray(data.deletedItems) ? data.deletedItems : fallback.deletedItems;
    await Promise.all([
      idbStore.putMeta(suggestionsKey(ownerId), suggestions),
      idbStore.putMeta(deletedKey(ownerId), deletedItems),
    ]);
    return { suggestions, deletedItems };
  } catch {
    return fallback;
  }
}

async function postExtra(body: Record<string, unknown>): Promise<void> {
  try {
    await fetch('/api/extras', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-App-Lang': getLang(),
      },
      body: JSON.stringify(body),
    });
  } catch {
    // Offline fallback: local IndexedDB copy is already updated.
  }
}

export async function saveSuggestionList(
  mode: StorageMode,
  ownerId: string,
  all: SuggestionItem[],
  changed: SuggestionItem
): Promise<void> {
  await idbStore.putMeta(suggestionsKey(ownerId), all);
  if (mode === 'cloud') {
    await postExtra({ kind: 'save_suggestion', item: changed });
  }
}

export async function deleteSuggestionItem(
  mode: StorageMode,
  ownerId: string,
  all: SuggestionItem[],
  id: string
): Promise<void> {
  await idbStore.putMeta(suggestionsKey(ownerId), all);
  if (mode === 'cloud') {
    await postExtra({ kind: 'delete_suggestion', id });
  }
}

export async function saveDeletedEntry(
  mode: StorageMode,
  ownerId: string,
  all: DeletedEntry[],
  entry: DeletedEntry
): Promise<void> {
  await idbStore.putMeta(deletedKey(ownerId), all);
  if (mode === 'cloud') {
    await postExtra({ kind: 'save_deleted', entry });
  }
}

export async function removeDeletedEntry(
  mode: StorageMode,
  ownerId: string,
  all: DeletedEntry[],
  id: string
): Promise<void> {
  await idbStore.putMeta(deletedKey(ownerId), all);
  if (mode === 'cloud') {
    await postExtra({ kind: 'remove_deleted', id });
  }
}

export async function clearDeletedEntries(
  mode: StorageMode,
  ownerId: string
): Promise<void> {
  await idbStore.putMeta(deletedKey(ownerId), []);
  if (mode === 'cloud') {
    await postExtra({ kind: 'clear_deleted' });
  }
}
