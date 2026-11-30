import {
  initialState, STORAGE_KEY, validateState, type AdjacencyPair, type AppState,
} from './model';

export const ADJACENCY_PROFILE_FORMAT = 'classroom-seat-shuffle-adjacency-preferences';

export function loadState(storage: Storage = localStorage): AppState {
  const serialized = storage.getItem(STORAGE_KEY);
  if (!serialized) return initialState();
  try {
    return validateState(JSON.parse(serialized) as unknown);
  } catch (error) {
    console.error('保存データを読み込めませんでした。', error);
    return initialState();
  }
}

export function saveState(state: AppState, storage: Storage = localStorage): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function exportState(state: AppState): string {
  return JSON.stringify(state, null, 2);
}

export function importState(serialized: string): AppState {
  return validateState(parseJson(serialized));
}

export function importConfiguration(
  serialized: string,
  currentState: AppState,
): { state: AppState; kind: 'state' | 'adjacency-preferences' } {
  const parsed = parseJson(serialized);
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    (parsed as Record<string, unknown>).format !== ADJACENCY_PROFILE_FORMAT
  ) {
    return { state: validateState(parsed), kind: 'state' };
  }

  const profile = parsed as Record<string, unknown>;
  if (
    profile.version !== 1 ||
    !Array.isArray(profile.adjacencyPairs) ||
    profile.adjacencyPairs.length > 500
  ) {
    throw new Error('隣接希望ファイルの形式が正しくありません。');
  }
  const adjacencyPreferences: AdjacencyPair[] = profile.adjacencyPairs.map((pair) => {
    if (
      !Array.isArray(pair) ||
      pair.length !== 2 ||
      !pair.every((number) =>
        typeof number === 'number' &&
        Number.isSafeInteger(number) &&
        number >= 1 &&
        number <= currentState.settings.participants.length,
      )
    ) {
      throw new Error('隣接希望ファイルには、登録済みの出席番号を2つずつ指定してください。');
    }
    return [
      currentState.settings.participants[pair[0] - 1]!.id,
      currentState.settings.participants[pair[1] - 1]!.id,
    ] as AdjacencyPair;
  });
  const state = validateState({
    ...currentState,
    settings: { ...currentState.settings, adjacencyPreferences },
    result: null,
    presentation: {
      ...currentState.presentation,
      mode: 'individual',
      order: [],
      revealed: [],
      auto: false,
    },
  });
  return { state, kind: 'adjacency-preferences' };
}

function parseJson(serialized: string): unknown {
  try {
    return JSON.parse(serialized) as unknown;
  } catch {
    throw new Error('JSONを読み込めませんでした。ファイルの内容を確認してください。');
  }
}
