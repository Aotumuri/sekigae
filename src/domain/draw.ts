import {
  areSeatsAdjacent, horizontalNeighborIds, MAX_GRID_SIZE, seatId,
  type AppSettings, type DrawResult,
} from './model';

export type RandomInt = (maxExclusive: number) => number;

const RANDOM_BUFFER_SIZE = 1024;
const randomBuffer = new Uint32Array(RANDOM_BUFFER_SIZE);
let randomBufferOffset = RANDOM_BUFFER_SIZE;
const MAX_DRAW_ATTEMPTS = 100_000;

export function secureRandomInt(maxExclusive: number): number {
  if (!Number.isSafeInteger(maxExclusive) || maxExclusive < 1 || maxExclusive > 0x100000000) {
    throw new Error('乱数の範囲が不正です。');
  }
  if (!globalThis.crypto?.getRandomValues) {
    throw new Error('安全な乱数を利用できないため、抽選を実行できません。');
  }
  const range = 0x100000000;
  const limit = Math.floor(range / maxExclusive) * maxExclusive;
  let value: number;
  do {
    if (randomBufferOffset === randomBuffer.length) {
      globalThis.crypto.getRandomValues(randomBuffer);
      randomBufferOffset = 0;
    }
    value = randomBuffer[randomBufferOffset++]!;
  } while (value >= limit);
  return value % maxExclusive;
}

function shuffle<T>(items: T[], randomInt: RandomInt): T[] {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(index + 1);
    if (!Number.isInteger(swapIndex) || swapIndex < 0 || swapIndex > index) {
      throw new Error('乱数生成器が不正な値を返しました。');
    }
    [items[index], items[swapIndex]] = [items[swapIndex]!, items[index]!];
  }
  return items;
}

export function drawSeats(
  settings: AppSettings,
  randomInt: RandomInt = secureRandomInt,
  now: () => Date = () => new Date(),
): DrawResult {
  if (
    !Number.isInteger(settings.rows) ||
    !Number.isInteger(settings.cols) ||
    settings.rows < 1 ||
    settings.cols < 1 ||
    settings.rows > MAX_GRID_SIZE ||
    settings.cols > MAX_GRID_SIZE
  ) {
    throw new Error('教室の行数または列数が不正です。');
  }
  const allowedSeatIds = new Set(
    Array.from({ length: settings.rows * settings.cols }, (_, index) =>
      seatId(Math.floor(index / settings.cols), index % settings.cols),
    ),
  );
  if (settings.enabledSeats.some((id) => !allowedSeatIds.has(id))) {
    throw new Error('無効な座席が座席配置に含まれています。');
  }
  const seats = [...new Set(settings.enabledSeats)];
  if (seats.length !== settings.enabledSeats.length) throw new Error('座席IDが重複しています。');
  const participantIds = settings.participants.map(({ id }) => id);
  if (new Set(participantIds).size !== participantIds.length) {
    throw new Error('参加者IDが重複しています。');
  }
  if (settings.participants.some(({ id, name }) => !id.trim() || !name.trim())) {
    throw new Error('参加者の内部IDまたは表示名が空です。');
  }
  if (settings.participants.length > 500) throw new Error('参加者は500人まで登録できます。');
  if (participantIds.length > seats.length) throw new Error('参加者数より有効な座席数が少ないため、抽選できません。');

  const participantSet = new Set(participantIds);
  const assignedSeats = new Set<string>();
  for (const [participantId, fixedSeatId] of Object.entries(settings.fixedAssignments)) {
    if (!participantSet.has(participantId)) throw new Error('固定席の参加者が登録されていません。');
    if (!seats.includes(fixedSeatId)) throw new Error('固定席が無効な座席です。');
    if (assignedSeats.has(fixedSeatId)) throw new Error('同じ座席に複数人を固定できません。');
    assignedSeats.add(fixedSeatId);
  }

  const assignments: Record<string, string> = { ...settings.fixedAssignments };
  const openParticipants = participantIds.filter((id) => !(id in assignments));
  const openSeats = seats.filter((id) => !assignedSeats.has(id));
  if (openParticipants.length > openSeats.length) {
    throw new Error('固定席を除くと、参加者数より有効な座席数が少ないため抽選できません。');
  }

  const adjacencyPreferences = settings.adjacencyPreferences === undefined
    ? []
    : settings.adjacencyPreferences;
  if (!Array.isArray(adjacencyPreferences) || adjacencyPreferences.length > 500) {
    throw new Error('隣接希望の数が不正です。');
  }
  const preferencePairs = new Set<string>();
  const preferredNeighbors = new Map<string, number>();
  const openSeatSet = new Set(openSeats);
  const hasOpenAdjacentSeat = (id: string) =>
    horizontalNeighborIds(id).some((neighbor) => openSeatSet.has(neighbor));
  const hasOpenAdjacentPair = openSeats.some(hasOpenAdjacentSeat);
  for (const pair of adjacencyPreferences) {
    if (
      !Array.isArray(pair) ||
      pair.length !== 2 ||
      pair.some((id) => !participantSet.has(id)) ||
      pair[0] === pair[1]
    ) {
      throw new Error('隣接希望の参加者番号が不正です。');
    }
    const key = [...pair].sort().join('\0');
    if (preferencePairs.has(key)) throw new Error('同じ隣接希望が重複しています。');
    preferencePairs.add(key);
    for (const participantId of pair) {
      preferredNeighbors.set(participantId, (preferredNeighbors.get(participantId) ?? 0) + 1);
    }
    const firstSeat = assignments[pair[0]];
    const secondSeat = assignments[pair[1]];
    if (firstSeat && secondSeat && !areSeatsAdjacent(firstSeat, secondSeat)) {
      throw new Error('固定席が隣接希望と両立していません。');
    }
    if (firstSeat && !secondSeat && !hasOpenAdjacentSeat(firstSeat)) {
      throw new Error('固定席の隣に有効な座席がなく、隣接希望を満たせません。');
    }
    if (secondSeat && !firstSeat && !hasOpenAdjacentSeat(secondSeat)) {
      throw new Error('固定席の隣に有効な座席がなく、隣接希望を満たせません。');
    }
    if (!firstSeat && !secondSeat && !hasOpenAdjacentPair) {
      throw new Error('有効な隣接席がないため、隣接希望を満たせません。');
    }
  }
  if ([...preferredNeighbors.values()].some((count) => count > 2)) {
    throw new Error('横並びで希望できる相手は、1人につき最大2人です。');
  }

  for (let attempt = 0; attempt < MAX_DRAW_ATTEMPTS; attempt += 1) {
    const shuffledSeats = shuffle([...openSeats], randomInt);
    const candidateAssignments = { ...assignments };
    openParticipants.forEach((participantId, index) => {
      candidateAssignments[participantId] = shuffledSeats[index]!;
    });
    if (adjacencyPreferences.every(([firstId, secondId]) =>
      areSeatsAdjacent(candidateAssignments[firstId]!, candidateAssignments[secondId]!),
    )) {
      return { assignments: candidateAssignments, createdAt: now().toISOString() };
    }
  }
  throw new Error('隣接希望を満たす配置を見つけられませんでした。希望の組み合わせを減らすか、固定席を見直してください。');
}
