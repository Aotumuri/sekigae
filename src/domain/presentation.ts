import type {
  AppSettings, DrawResult, PresentationState, RevealOrder,
} from './model';
import { createSeats } from './model';
import type { RandomInt } from './draw';

export function createRevealOrder(
  settings: AppSettings,
  result: DrawResult,
  orderMode: RevealOrder,
  randomInt: RandomInt,
): string[] {
  const ids = settings.participants.map(({ id }) => id);
  if (orderMode === 'seat') {
    const seatNumbers = new Map(createSeats(settings).map(({ id, number }) => [id, number]));
    return ids.sort((left, right) =>
      (seatNumbers.get(result.assignments[left]!) ?? 0) -
      (seatNumbers.get(result.assignments[right]!) ?? 0),
    );
  }
  if (orderMode === 'random') {
    for (let index = ids.length - 1; index > 0; index -= 1) {
      const swapIndex = randomInt(index + 1);
      if (!Number.isInteger(swapIndex) || swapIndex < 0 || swapIndex > index) {
        throw new Error('乱数生成器が不正な値を返しました。');
      }
      [ids[index], ids[swapIndex]] = [ids[swapIndex]!, ids[index]!];
    }
  }
  return ids;
}

export function advancePresentation(
  presentation: PresentationState,
  continueAutomatic = false,
): { presentation: PresentationState; participantId: string | null } {
  if (presentation.mode !== 'individual') {
    return {
      presentation: { ...presentation, auto: false },
      participantId: null,
    };
  }
  const participantId = presentation.order.find((id) => !presentation.revealed.includes(id));
  if (!participantId) {
    return {
      presentation: { ...presentation, auto: false },
      participantId: null,
    };
  }
  const revealed = [...presentation.revealed, participantId];
  return {
    presentation: {
      ...presentation,
      revealed,
      auto: continueAutomatic && presentation.order.some((id) => !revealed.includes(id)),
    },
    participantId,
  };
}

export function setAutomaticReveal(
  presentation: PresentationState,
  enabled: boolean,
): PresentationState {
  const hasRemaining = presentation.order.some((id) => !presentation.revealed.includes(id));
  return {
    ...presentation,
    auto: enabled && presentation.mode === 'individual' && hasRemaining,
  };
}
