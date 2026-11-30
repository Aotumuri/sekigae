import { describe, expect, it } from 'vitest';
import { drawSeats } from './draw';
import {
  ADJACENCY_PROFILE_FORMAT, exportState, importConfiguration, importState,
} from './persistence';
import { initialState } from './model';

describe('settings import and export', () => {
  it('round-trips a draw with its partially revealed progress', () => {
    const state = initialState();
    state.result = drawSeats(state.settings, () => 0);
    const ids = state.settings.participants.map(({ id }) => id);
    state.presentation.order = ids;
    state.presentation.revealed = ids.slice(0, 4);
    state.presentation.auto = true;
    expect(importState(exportState(state))).toEqual(state);
  });

  it('rejects invalid JSON and conflicting imported fixed seats', () => {
    expect(() => importState('{')).toThrow(/JSON/);
    const state = initialState();
    state.settings.participants = [
      { id: 'a', name: 'A' },
      { id: 'b', name: 'B' },
    ];
    state.settings.fixedAssignments = { a: '0-0', b: '0-0' };
    expect(() => importState(JSON.stringify(state))).toThrow(/固定席/);
  });

  it('imports an attendance-number adjacency profile without replacing the class', () => {
    const state = initialState();
    const result = drawSeats(state.settings, () => 0);
    state.result = result;
    state.presentation.order = Object.keys(result.assignments);
    const imported = importConfiguration(JSON.stringify({
      format: ADJACENCY_PROFILE_FORMAT,
      version: 1,
      adjacencyPairs: [[1, 2], [25, 26]],
    }), state);

    expect(imported.kind).toBe('adjacency-preferences');
    expect(imported.state.settings.participants).toEqual(state.settings.participants);
    expect(imported.state.settings.fixedAssignments).toEqual(state.settings.fixedAssignments);
    expect(imported.state.settings.adjacencyPreferences).toEqual([
      ['participant-1', 'participant-2'],
      ['participant-25', 'participant-26'],
    ]);
    expect(imported.state.result).toBeNull();
    expect(imported.state.presentation.order).toEqual([]);
  });

  it('rejects an adjacency profile with an unknown attendance number', () => {
    expect(() => importConfiguration(JSON.stringify({
      format: ADJACENCY_PROFILE_FORMAT,
      version: 1,
      adjacencyPairs: [[1, 44]],
    }), initialState())).toThrow(/登録済みの出席番号/);
  });
});
