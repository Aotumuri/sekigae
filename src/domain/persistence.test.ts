import { describe, expect, it } from 'vitest';
import { drawSeats } from './draw';
import { exportState, importState } from './persistence';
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
});
