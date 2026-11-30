import { initialState, STORAGE_KEY, validateState, type AppState } from './model';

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
  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized) as unknown;
  } catch {
    throw new Error('JSONを読み込めませんでした。ファイルの内容を確認してください。');
  }
  return validateState(parsed);
}
