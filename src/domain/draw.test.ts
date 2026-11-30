import { describe, expect, it } from 'vitest';
import { drawSeats, secureRandomInt } from './draw';
import { advancePresentation, createRevealOrder, setAutomaticReveal } from './presentation';
import { areSeatsAdjacent, createSeats, initialState, seatId, validateState } from './model';

const fixedDate = () => new Date('2026-01-02T03:04:05.000Z');

describe('drawSeats', () => {
  it('defaults to a centered front row, full middle rows, and a left-aligned final row', () => {
    const { settings } = initialState();
    const seats = createSeats(settings);
    expect(seats).toHaveLength(43);
    expect(settings.participants).toHaveLength(43);
    expect(settings.fixedAssignments['participant-25']).toBe(seatId(0, 3));
    expect(seats[1]).toMatchObject({ id: seatId(0, 3), row: 0, col: 3 });
    expect(seats.filter((seat) => seat.row === 0).map((seat) => seat.col)).toEqual([2, 3, 4, 5]);
    for (let row = 1; row < 5; row += 1) {
      expect(seats.filter((seat) => seat.row === row).map((seat) => seat.col))
        .toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    }
    expect(seats.filter((seat) => seat.row === 5).map((seat) => seat.col))
      .toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('assigns every participant a unique enabled seat and leaves extra seats empty', () => {
    const settings = initialState().settings;
    settings.enabledSeats = ['0-0', '0-2', '1-1'];
    settings.participants = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
    settings.fixedAssignments = {};
    const result = drawSeats(settings, () => 0, fixedDate);
    expect(Object.keys(result.assignments)).toEqual(['a', 'b']);
    expect(new Set(Object.values(result.assignments)).size).toBe(2);
    expect(Object.values(result.assignments).every((id) => settings.enabledSeats.includes(id))).toBe(true);
    expect(result.createdAt).toBe('2026-01-02T03:04:05.000Z');
  });

  it('preserves fixed assignments and shuffles only available seats', () => {
    const settings = initialState().settings;
    settings.enabledSeats = ['0-0', '0-1', '0-2'];
    settings.participants = [
      { id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' },
    ];
    settings.fixedAssignments = { b: '0-1' };
    const result = drawSeats(settings, () => 0, fixedDate);
    expect(result.assignments.b).toBe('0-1');
    expect(result.assignments.a).toBe('0-2');
    expect(result.assignments.c).toBe('0-0');
  });

  it('keeps requested participants in adjacent seats while drawing the rest randomly', () => {
    const settings = initialState().settings;
    settings.rows = 1;
    settings.cols = 4;
    settings.enabledSeats = ['0-0', '0-1', '0-2', '0-3'];
    settings.participants = [
      { id: 'a', name: 'A' }, { id: 'b', name: 'B' },
      { id: 'c', name: 'C' }, { id: 'd', name: 'D' },
    ];
    settings.fixedAssignments = {};
    settings.adjacencyPreferences = [['a', 'b']];
    const result = drawSeats(settings, () => 0, fixedDate);
    expect(areSeatsAdjacent(result.assignments.a!, result.assignments.b!)).toBe(true);
    expect(new Set(Object.values(result.assignments)).size).toBe(4);
  });

  it('treats seats in all four directions as adjacent, but not diagonal seats', () => {
    expect(areSeatsAdjacent('1-1', '0-1')).toBe(true);
    expect(areSeatsAdjacent('1-1', '2-1')).toBe(true);
    expect(areSeatsAdjacent('1-1', '1-0')).toBe(true);
    expect(areSeatsAdjacent('1-1', '1-2')).toBe(true);
    expect(areSeatsAdjacent('1-1', '0-0')).toBe(false);
    expect(areSeatsAdjacent('1-1', '2-2')).toBe(false);
  });

  it('satisfies a front-to-back pair in a one-column classroom', () => {
    const settings = initialState().settings;
    settings.rows = 2;
    settings.cols = 1;
    settings.enabledSeats = ['0-0', '1-0'];
    settings.participants = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
    settings.fixedAssignments = {};
    settings.adjacencyPreferences = [['a', 'b']];
    const result = drawSeats(settings, () => 0, fixedDate);
    expect(areSeatsAdjacent(result.assignments.a!, result.assignments.b!)).toBe(true);
  });

  it('satisfies a configured pair in the default classroom using secure randomness', () => {
    const settings = initialState().settings;
    settings.adjacencyPreferences = [['participant-1', 'participant-2']];
    const result = drawSeats(settings, secureRandomInt, fixedDate);
    expect(areSeatsAdjacent(
      result.assignments['participant-1']!,
      result.assignments['participant-2']!,
    )).toBe(true);
    expect(result.assignments['participant-25']).toBe(seatId(0, 3));
  });

  it('respects adjacency to a fixed seat and rejects preferences split by an aisle', () => {
    const settings = initialState().settings;
    settings.rows = 1;
    settings.cols = 3;
    settings.enabledSeats = ['0-0', '0-1', '0-2'];
    settings.participants = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
    settings.fixedAssignments = { a: '0-0' };
    settings.adjacencyPreferences = [['a', 'b']];
    const result = drawSeats(settings, (max) => max - 1, fixedDate);
    expect(result.assignments).toEqual({ a: '0-0', b: '0-1' });

    settings.enabledSeats = ['0-0', '0-2'];
    settings.fixedAssignments = {};
    expect(() => drawSeats(settings, () => 0, fixedDate)).toThrow(/有効な隣接席がない/);
  });

  it('rejects more than four requested neighbors for one participant', () => {
    const settings = initialState().settings;
    settings.participants = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id, name: id }));
    settings.fixedAssignments = {};
    settings.adjacencyPreferences = [
      ['a', 'b'], ['a', 'c'], ['a', 'd'], ['a', 'e'], ['a', 'f'],
    ];
    expect(() => drawSeats(settings, () => 0, fixedDate)).toThrow(/最大4人/);
  });

  it('allows everyone to be fixed and rejects capacity and duplicate IDs', () => {
    const settings = initialState().settings;
    settings.enabledSeats = ['0-0'];
    settings.participants = [{ id: 'a', name: 'A' }];
    settings.fixedAssignments = { a: '0-0' };
    expect(drawSeats(settings, () => 0, fixedDate).assignments).toEqual({ a: '0-0' });
    settings.participants.push({ id: 'b', name: 'B' });
    expect(() => drawSeats(settings, () => 0, fixedDate)).toThrow(/座席数が少ない/);
    settings.participants[1] = { id: 'a', name: 'duplicate' };
    expect(() => drawSeats(settings, () => 0, fixedDate)).toThrow(/参加者IDが重複/);
  });

  it('rejects conflicting fixed seats', () => {
    const settings = initialState().settings;
    settings.enabledSeats = ['0-0', '0-1'];
    settings.participants = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
    settings.fixedAssignments = { a: '0-0', b: '0-0' };
    expect(() => drawSeats(settings, () => 0, fixedDate)).toThrow(/同じ座席/);
  });

  it('changes reveal order without changing assignments', () => {
    const settings = initialState().settings;
    settings.participants = [
      { id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' },
    ];
    const result = {
      assignments: { a: '0-2', b: '0-0', c: '0-1' },
      createdAt: fixedDate().toISOString(),
    };
    expect(createRevealOrder(settings, result, 'registration', () => 0)).toEqual(['a', 'b', 'c']);
    expect(createRevealOrder(settings, result, 'seat', () => 0)).toEqual(['b', 'c', 'a']);
    expect(result.assignments).toEqual({ a: '0-2', b: '0-0', c: '0-1' });
  });

  it('pauses and resumes automatic reveals without repeating or skipping participants', () => {
    const presentation = {
      mode: 'individual' as const,
      orderMode: 'registration' as const,
      order: ['a', 'b', 'c'],
      revealed: [],
      auto: false,
    };
    const running = setAutomaticReveal(presentation, true);
    const first = advancePresentation(running, true);
    const paused = setAutomaticReveal(first.presentation, false);
    expect(paused.revealed).toEqual(['a']);
    expect(paused.auto).toBe(false);
    const resumed = setAutomaticReveal(paused, true);
    const second = advancePresentation(resumed, true);
    expect(second.participantId).toBe('b');
    expect(second.presentation.revealed).toEqual(['a', 'b']);
    expect(second.presentation.auto).toBe(true);
    const last = advancePresentation(second.presentation, true);
    expect(last.presentation.auto).toBe(false);
  });

  it('validates imports against duplicate participants and inconsistent results', () => {
    const state = initialState();
    expect(validateState(state)).toEqual(state);
    state.settings.participants[1]!.id = state.settings.participants[0]!.id;
    expect(() => validateState(state)).toThrow(/重複/);
  });
});
