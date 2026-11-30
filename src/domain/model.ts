export type Theme = 'system' | 'light' | 'dark';
export type RevealMode = 'all' | 'individual';
export type RevealOrder = 'registration' | 'seat' | 'random';

export interface Participant {
  id: string;
  name: string;
}

export type AdjacencyPair = [string, string];

export interface Seat {
  id: string;
  row: number;
  col: number;
  number: number;
}

export interface AppSettings {
  rows: number;
  cols: number;
  enabledSeats: string[];
  participants: Participant[];
  fixedAssignments: Record<string, string>;
  adjacencyPreferences: AdjacencyPair[];
  theme: Theme;
  animation: boolean;
  intervalMs: number;
}

export interface DrawResult {
  assignments: Record<string, string>;
  createdAt: string;
}

export interface PresentationState {
  mode: RevealMode;
  orderMode: RevealOrder;
  order: string[];
  revealed: string[];
  auto: boolean;
}

export interface AppState {
  version: 1;
  settings: AppSettings;
  result: DrawResult | null;
  presentation: PresentationState;
}

export const MAX_GRID_SIZE = 30;
export const STORAGE_KEY = 'classroom-seat-shuffle-v1';

export function seatId(row: number, col: number): string {
  return `${row}-${col}`;
}

export function neighboringSeatIds(id: string): string[] {
  const coordinates = /^(\d+)-(\d+)$/.exec(id);
  if (!coordinates) return [];
  const row = Number(coordinates[1]);
  const col = Number(coordinates[2]);
  return [
    seatId(row - 1, col),
    seatId(row + 1, col),
    seatId(row, col - 1),
    seatId(row, col + 1),
  ];
}

export function areSeatsAdjacent(firstId: string, secondId: string): boolean {
  return neighboringSeatIds(firstId).includes(secondId);
}

export function createSeats(settings: Pick<AppSettings, 'rows' | 'cols' | 'enabledSeats'>): Seat[] {
  const enabled = new Set(settings.enabledSeats);
  const seats: Seat[] = [];
  for (let row = 0; row < settings.rows; row += 1) {
    for (let col = 0; col < settings.cols; col += 1) {
      const id = seatId(row, col);
      if (enabled.has(id)) seats.push({ id, row, col, number: seats.length + 1 });
    }
  }
  return seats;
}

export function initialState(): AppState {
  const rows = 6;
  const cols = 8;
  return {
    version: 1,
    settings: {
      rows,
      cols,
      enabledSeats: [
        ...Array.from({ length: 4 }, (_, index) => seatId(0, index + 2)),
        ...Array.from({ length: 4 }, (_, row) =>
          Array.from({ length: cols }, (_, col) => seatId(row + 1, col)),
        ).flat(),
        ...Array.from({ length: 7 }, (_, col) => seatId(rows - 1, col)),
      ],
      participants: Array.from({ length: 43 }, (_, index) => ({
        id: `participant-${index + 1}`,
        name: `出席番号 ${String(index + 1).padStart(2, '0')}`,
      })),
      fixedAssignments: { 'participant-25': seatId(0, 3) },
      adjacencyPreferences: [],
      theme: 'system',
      animation: true,
      intervalMs: 1800,
    },
    result: null,
    presentation: {
      mode: 'individual',
      orderMode: 'registration',
      order: [],
      revealed: [],
      auto: false,
    },
  };
}

export function validateState(value: unknown): AppState {
  if (!value || typeof value !== 'object') throw new Error('データ形式が正しくありません。');
  const candidate = value as Partial<AppState>;
  if (candidate.version !== 1 || !candidate.settings || !candidate.presentation) {
    throw new Error('未対応のデータ形式です。');
  }
  const settings = candidate.settings as AppSettings;
  if (
    !Number.isInteger(settings.rows) ||
    !Number.isInteger(settings.cols) ||
    settings.rows < 1 ||
    settings.cols < 1 ||
    settings.rows > MAX_GRID_SIZE ||
    settings.cols > MAX_GRID_SIZE ||
    !Array.isArray(settings.enabledSeats) ||
    !Array.isArray(settings.participants) ||
    settings.participants.length > 500 ||
    !settings.fixedAssignments ||
    typeof settings.fixedAssignments !== 'object' ||
    Array.isArray(settings.fixedAssignments) ||
    !['system', 'light', 'dark'].includes(settings.theme) ||
    typeof settings.animation !== 'boolean' ||
    !Number.isFinite(settings.intervalMs) ||
    settings.intervalMs < 250 ||
    settings.intervalMs > 10000
  ) {
    throw new Error('設定に不正な値があります。');
  }

  const validSeatIds = new Set(
    Array.from({ length: settings.rows * settings.cols }, (_, index) =>
      seatId(Math.floor(index / settings.cols), index % settings.cols),
    ),
  );
  if (
    settings.enabledSeats.some((id) => typeof id !== 'string' || !validSeatIds.has(id)) ||
    new Set(settings.enabledSeats).size !== settings.enabledSeats.length
  ) {
    throw new Error('座席配置に不正な値があります。');
  }
  const participantIds = new Set<string>();
  for (const participant of settings.participants) {
    if (
      !participant ||
      typeof participant.id !== 'string' ||
      !participant.id.trim() ||
      participant.id.length > 200 ||
      typeof participant.name !== 'string' ||
      participant.name.length > 120 ||
      participantIds.has(participant.id)
    ) {
      throw new Error('参加者情報が不正か、内部IDが重複しています。');
    }
    participantIds.add(participant.id);
  }
  const adjacencyPreferences = settings.adjacencyPreferences === undefined
    ? []
    : settings.adjacencyPreferences;
  const adjacencyPairKeys = new Set<string>();
  const adjacencyCounts = new Map<string, number>();
  if (!Array.isArray(adjacencyPreferences) || adjacencyPreferences.length > 500) {
    throw new Error('隣接希望の数が不正です。');
  }
  for (const pair of adjacencyPreferences) {
    if (
      !Array.isArray(pair) ||
      pair.length !== 2 ||
      pair.some((id) => typeof id !== 'string' || !participantIds.has(id)) ||
      pair[0] === pair[1]
    ) {
      throw new Error('隣接希望の参加者番号が不正です。');
    }
    const key = [...pair].sort().join('\0');
    if (adjacencyPairKeys.has(key)) throw new Error('同じ隣接希望が重複しています。');
    adjacencyPairKeys.add(key);
    for (const id of pair) {
      const count = (adjacencyCounts.get(id) ?? 0) + 1;
      if (count > 4) throw new Error('前後左右で希望できる相手は、1人につき最大4人です。');
      adjacencyCounts.set(id, count);
    }
  }
  const fixedParticipants = new Set<string>();
  const fixedSeats = new Set<string>();
  for (const [participantId, fixedSeatId] of Object.entries(settings.fixedAssignments)) {
    if (
      !participantIds.has(participantId) ||
      !settings.enabledSeats.includes(fixedSeatId) ||
      fixedParticipants.has(participantId) ||
      fixedSeats.has(fixedSeatId)
    ) {
      throw new Error('固定席の参加者または座席が重複、もしくは無効です。');
    }
    fixedParticipants.add(participantId);
    fixedSeats.add(fixedSeatId);
  }

  if (candidate.result !== null) {
    const result = candidate.result as DrawResult;
    if (
      !result ||
      typeof result.createdAt !== 'string' ||
      !result.assignments ||
      typeof result.assignments !== 'object' ||
      Array.isArray(result.assignments)
    ) {
      throw new Error('抽選結果が不正です。');
    }
    const assignmentIds = Object.keys(result.assignments);
    const assignedSeats = Object.values(result.assignments);
    if (
      assignmentIds.length !== settings.participants.length ||
      assignmentIds.some((id) => !participantIds.has(id)) ||
      new Set(assignmentIds).size !== assignmentIds.length ||
      assignedSeats.some((id) => !settings.enabledSeats.includes(id)) ||
      new Set(assignedSeats).size !== assignedSeats.length ||
      Object.entries(settings.fixedAssignments).some(
        ([participantId, fixedSeatId]) => result.assignments[participantId] !== fixedSeatId,
      ) ||
      adjacencyPreferences.some(([firstId, secondId]) =>
        !areSeatsAdjacent(result.assignments[firstId]!, result.assignments[secondId]!),
      )
    ) {
      throw new Error('抽選結果の整合性が確認できません。');
    }
  }

  const presentation = candidate.presentation;
  if (
    !['all', 'individual'].includes(presentation.mode) ||
    !['registration', 'seat', 'random'].includes(presentation.orderMode) ||
    !Array.isArray(presentation.order) ||
    !Array.isArray(presentation.revealed) ||
    typeof presentation.auto !== 'boolean'
  ) {
    throw new Error('発表状態が不正です。');
  }
  if (candidate.result) {
    const assignmentIds = Object.keys(candidate.result.assignments);
    if (
      presentation.order.length !== assignmentIds.length ||
      new Set(presentation.order).size !== presentation.order.length ||
      presentation.order.some((id) => !assignmentIds.includes(id)) ||
      new Set(presentation.revealed).size !== presentation.revealed.length ||
      presentation.revealed.some((id) => !assignmentIds.includes(id))
    ) {
      throw new Error('発表順または公開状況の整合性が確認できません。');
    }
  } else if (presentation.order.length || presentation.revealed.length || presentation.auto) {
    throw new Error('抽選前の発表状態が不正です。');
  }
  return {
    ...candidate,
    settings: { ...settings, adjacencyPreferences },
  } as AppState;
}
