import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowLeft, ArrowRight, Check, Download, Expand, FileDown, LockKeyhole,
  Plus, Printer, RotateCcw, Shuffle, Sparkles, Trash2, Upload, Users, X,
} from 'lucide-react';
import { drawSeats, secureRandomInt } from '../domain/draw';
import { advancePresentation, createRevealOrder, setAutomaticReveal } from '../domain/presentation';
import { exportState, importConfiguration, loadState, saveState } from '../domain/persistence';
import {
  createSeats, initialState, MAX_GRID_SIZE, seatId, type AppSettings, type AppState,
  type RevealMode, type RevealOrder, type Seat,
} from '../domain/model';

function makeId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `participant-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [screen, setScreen] = useState<'setup' | 'presentation'>(state.result ? 'presentation' : 'setup');
  const [seatTool, setSeatTool] = useState<'toggle' | 'fix'>('toggle');
  const [selectedSeat, setSelectedSeat] = useState<string | null>(null);
  const [selectedParticipant, setSelectedParticipant] = useState('');
  const [selectedAdjacencyFirst, setSelectedAdjacencyFirst] = useState('');
  const [selectedAdjacencySecond, setSelectedAdjacencySecond] = useState('');
  const [bulkText, setBulkText] = useState('');
  const [autoCount, setAutoCount] = useState(() => String(state.settings.participants.length));
  const [message, setMessage] = useState('');
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const seats = useMemo(() => createSeats(state.settings), [state.settings]);
  const participantById = useMemo(
    () => new Map(state.settings.participants.map((person) => [person.id, person])),
    [state.settings.participants],
  );
  const seatById = useMemo(() => new Map(seats.map((seat) => [seat.id, seat])), [seats]);
  const assignments = state.result?.assignments ?? {};
  const assignedSeatToParticipant = useMemo(
    () => new Map(Object.entries(assignments).map(([personId, seat]) => [seat, personId])),
    [assignments],
  );
  const fixedParticipantBySeat = useMemo(
    () => new Map(Object.entries(state.settings.fixedAssignments).map(([personId, seat]) => [seat, personId])),
    [state.settings.fixedAssignments],
  );
  const revealedSet = useMemo(
    () => new Set(state.presentation.mode === 'all' ? Object.keys(assignments) : state.presentation.revealed),
    [assignments, state.presentation.mode, state.presentation.revealed],
  );
  const unrevealed = useMemo(
    () => state.presentation.order.filter((id) => !revealedSet.has(id)),
    [revealedSet, state.presentation.order],
  );
  const nextId = unrevealed[0];
  const fixedIds = Object.keys(state.settings.fixedAssignments);
  const preferredNeighborCounts = new Map<string, number>();
  for (const [firstId, secondId] of state.settings.adjacencyPreferences) {
    preferredNeighborCounts.set(firstId, (preferredNeighborCounts.get(firstId) ?? 0) + 1);
    preferredNeighborCounts.set(secondId, (preferredNeighborCounts.get(secondId) ?? 0) + 1);
  }
  const adjacencyPairExists = state.settings.adjacencyPreferences.some(([firstId, secondId]) =>
    (firstId === selectedAdjacencyFirst && secondId === selectedAdjacencySecond) ||
    (firstId === selectedAdjacencySecond && secondId === selectedAdjacencyFirst),
  );
  const adjacencyLimitReached = [selectedAdjacencyFirst, selectedAdjacencySecond].some(
    (id) => (preferredNeighborCounts.get(id) ?? 0) >= 4,
  );
  const canAddAdjacency = Boolean(
    selectedAdjacencyFirst &&
    selectedAdjacencySecond &&
    selectedAdjacencyFirst !== selectedAdjacencySecond &&
    !adjacencyPairExists &&
    !adjacencyLimitReached,
  );
  const canDraw = state.settings.participants.length > 0 &&
    state.settings.participants.length <= seats.length &&
    state.settings.participants.every(({ name }) => name.trim().length > 0);

  useEffect(() => {
    try {
      saveState(state);
    } catch (error) {
      console.error('保存に失敗しました。', error);
      setMessage('ブラウザーへの保存に失敗しました。空き容量やプライベートブラウズ設定をご確認ください。');
    }
  }, [state]);

  useEffect(() => {
    document.documentElement.dataset.theme = state.settings.theme;
  }, [state.settings.theme]);

  useEffect(() => {
    if (screen !== 'presentation' || !state.presentation.auto || !state.result ||
        state.presentation.mode !== 'individual') return;
    const revealId = unrevealed[0];
    if (!revealId) return;
    timer.current = window.setTimeout(() => {
      setHighlighted(assignments[revealId]!);
      setState((current) => {
        const next = advancePresentation(current.presentation, true);
        return {
          ...current,
          presentation: next.presentation,
        };
      });
    }, state.settings.intervalMs);
    return () => window.clearTimeout(timer.current);
  }, [
    assignments, state.presentation.auto, state.presentation.mode,
    state.presentation.revealed, state.result, screen,
    state.settings.intervalMs, unrevealed,
  ]);

  useEffect(() => {
    if (!state.result) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.target instanceof HTMLInputElement ||
          event.target instanceof HTMLSelectElement || event.target instanceof HTMLTextAreaElement) return;
      if (event.key === ' ' || event.key.toLowerCase() === 'n') {
        event.preventDefault();
        revealNext();
      }
      if (event.key.toLowerCase() === 'a' &&
          state.presentation.mode === 'individual' &&
          (state.presentation.auto || unrevealed.length > 0)) {
        event.preventDefault();
        toggleAutoReveal();
      }
      if (event.key.toLowerCase() === 'f') void toggleFullscreen();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  useEffect(() => {
    if (!highlighted) return;
    const timeout = window.setTimeout(() => setHighlighted(null), state.settings.animation ? 1300 : 0);
    return () => window.clearTimeout(timeout);
  }, [highlighted, state.settings.animation]);

  function updateSettings(updater: (settings: AppSettings) => AppSettings) {
    if (state.result && !window.confirm('設定を変更すると、現在の抽選結果と公開状況が消えます。続けますか？')) return;
    setState((current) => ({
      ...current,
      settings: updater(current.settings),
      result: null,
      presentation: { mode: 'individual', orderMode: 'registration', order: [], revealed: [], auto: false },
    }));
    setScreen('setup');
  }

  function updatePreferences(updater: (settings: AppSettings) => AppSettings) {
    setState((current) => ({ ...current, settings: updater(current.settings) }));
  }

  function revealNext() {
    if (!state.result || state.presentation.mode !== 'individual' || !nextId) return;
    setState((current) => ({
      ...current,
      presentation: advancePresentation(current.presentation).presentation,
    }));
    setHighlighted(assignments[nextId]!);
  }

  function revealAll() {
    setState((current) => ({
      ...current,
      presentation: {
        ...setAutomaticReveal(current.presentation, false),
        revealed: current.presentation.order,
      },
    }));
  }

  function startDraw() {
    if (!canDraw) {
      setMessage(state.settings.participants.some(({ name }) => !name.trim())
        ? '参加者名を入力してください。'
        : '参加者数と有効な座席数を確認してください。');
      return;
    }
    if (state.result && !window.confirm('現在の抽選結果と公開状況を破棄して、再抽選しますか？')) return;
    try {
      const result = drawSeats(state.settings);
      const order = createRevealOrder(state.settings, result, state.presentation.orderMode, secureRandomInt);
      const fixedRevealed = Object.keys(state.settings.fixedAssignments);
      setState((current) => ({
        ...current,
        result,
        presentation: { ...current.presentation, mode: 'individual', order, revealed: fixedRevealed, auto: false },
      }));
      setScreen('presentation');
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '抽選に失敗しました。');
    }
  }

  function changeRevealOrder(orderMode: RevealOrder) {
    if (!state.result) return;
    try {
      const order = createRevealOrder(state.settings, state.result, orderMode, secureRandomInt);
      setState((current) => ({ ...current, presentation: { ...current.presentation, orderMode, order } }));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '発表順を変更できませんでした。');
    }
  }

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
      else await document.exitFullscreen();
    } catch (error) {
      console.error('全画面表示を切り替えられませんでした。', error);
      setMessage('全画面表示を利用できません。このブラウザーの設定をご確認ください。');
    }
  }, []);

  useEffect(() => {
    const sync = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  function toggleSeat(id: string) {
    updateSettings((settings) => ({
      ...settings,
      enabledSeats: settings.enabledSeats.includes(id)
        ? settings.enabledSeats.filter((seat) => seat !== id)
        : [...settings.enabledSeats, id],
    }));
  }

  function setGridSize(field: 'rows' | 'cols', value: number) {
    if (!Number.isInteger(value) || value < 1 || value > MAX_GRID_SIZE) return;
    updateSettings((settings) => {
      const next = { ...settings, [field]: value };
      const allowed = new Set(
        Array.from({ length: next.rows * next.cols }, (_, index) =>
          seatId(Math.floor(index / next.cols), index % next.cols),
        ),
      );
      return { ...next, enabledSeats: settings.enabledSeats.filter((id) => allowed.has(id)) };
    });
  }

  function addParticipant() {
    const nextName = `出席番号 ${String(state.settings.participants.length + 1).padStart(2, '0')}`;
    updateSettings((settings) => ({
      ...settings,
      participants: [...settings.participants, { id: makeId(), name: nextName }],
    }));
  }

  function updateParticipant(id: string, name: string) {
    updateSettings((settings) => ({
      ...settings,
      participants: settings.participants.map((person) => person.id === id ? { ...person, name } : person),
    }));
  }

  function removeParticipant(id: string) {
    updateSettings((settings) => {
      const fixedAssignments = { ...settings.fixedAssignments };
      delete fixedAssignments[id];
      return {
        ...settings,
        participants: settings.participants.filter((person) => person.id !== id),
        fixedAssignments,
        adjacencyPreferences: settings.adjacencyPreferences.filter(([firstId, secondId]) =>
          firstId !== id && secondId !== id,
        ),
      };
    });
  }

  function generateParticipants() {
    const count = Number(autoCount);
    if (!Number.isInteger(count) || count < 0 || count > 500) {
      setMessage('人数は0〜500の整数で指定してください。');
      return;
    }
    updateSettings((settings) => {
      const participants = Array.from({ length: count }, (_, index) => ({
        id: `participant-${index + 1}`,
        name: `出席番号 ${String(index + 1).padStart(2, '0')}`,
      }));
      const participantIds = new Set(participants.map(({ id }) => id));
      return {
        ...settings,
        participants,
        fixedAssignments: Object.fromEntries(
          Object.entries(settings.fixedAssignments).filter(([id]) => participantIds.has(id)),
        ),
        adjacencyPreferences: settings.adjacencyPreferences.filter(([firstId, secondId]) =>
          participantIds.has(firstId) && participantIds.has(secondId),
        ),
      };
    });
    setMessage('');
  }

  function importBulk() {
    const names = bulkText.split(/\r?\n/).map((name) => name.trim()).filter(Boolean);
    if (!names.length) {
      setMessage('参加者名を1行ずつ入力してください。');
      return;
    }
    updateSettings((settings) => ({
      ...settings,
      participants: names.map((name) => ({ id: makeId(), name })),
      fixedAssignments: {},
      adjacencyPreferences: [],
    }));
    setBulkText('');
    setMessage(`${names.length}人を登録しました。`);
  }

  function assignFixedSeat() {
    if (!selectedSeat || !selectedParticipant) return;
    updateSettings((settings) => {
      const fixedAssignments = { ...settings.fixedAssignments };
      for (const [personId, seat] of Object.entries(fixedAssignments)) {
        if (personId === selectedParticipant || seat === selectedSeat) delete fixedAssignments[personId];
      }
      fixedAssignments[selectedParticipant] = selectedSeat;
      return { ...settings, fixedAssignments };
    });
    setSelectedSeat(null);
    setSelectedParticipant('');
  }

  function removeFixed(participantId: string) {
    updateSettings((settings) => {
      const fixedAssignments = { ...settings.fixedAssignments };
      delete fixedAssignments[participantId];
      return { ...settings, fixedAssignments };
    });
  }

  function addAdjacencyPreference() {
    if (!canAddAdjacency) return;
    const pair: [string, string] = [selectedAdjacencyFirst, selectedAdjacencySecond];
    updateSettings((settings) => ({
      ...settings,
      adjacencyPreferences: [...settings.adjacencyPreferences, pair],
    }));
    setSelectedAdjacencyFirst('');
    setSelectedAdjacencySecond('');
  }

  function removeAdjacencyPreference(firstId: string, secondId: string) {
    updateSettings((settings) => ({
      ...settings,
      adjacencyPreferences: settings.adjacencyPreferences.filter(([pairFirst, pairSecond]) =>
        !(
          (pairFirst === firstId && pairSecond === secondId) ||
          (pairFirst === secondId && pairSecond === firstId)
        ),
      ),
    }));
  }

  function newRevealOrder(orderMode: RevealOrder) {
    if (state.result) changeRevealOrder(orderMode);
    else setState((current) => ({
      ...current,
      presentation: { ...current.presentation, orderMode },
    }));
  }

  function exportJson() {
    const blob = new Blob([exportState(state)], { type: 'application/json' });
    downloadBlob(blob, 'classroom-seat-shuffle.json');
  }

  function downloadBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  async function handleImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const imported = importConfiguration(await file.text(), state);
      const prompt = imported.kind === 'adjacency-preferences'
        ? 'この隣接希望を読み込み、現在の抽選結果を破棄しますか？'
        : '現在の設定・抽選結果を読み込んだデータに置き換えますか？';
      if (!window.confirm(prompt)) return;
      setState(imported.state);
      setScreen(imported.state.result ? 'presentation' : 'setup');
      setSelectedSeat(null);
      setSeatTool('toggle');
      setMessage(imported.kind === 'adjacency-preferences'
        ? '隣接希望を読み込みました。'
        : '設定を読み込みました。');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '設定を読み込めませんでした。');
    }
  }

  function resetAll() {
    if (!window.confirm('設定、参加者、固定席、抽選結果をすべて初期化します。よろしいですか？')) return;
    setState(initialState());
    setScreen('setup');
    setAutoCount('43');
    setSelectedSeat(null);
    setSeatTool('toggle');
    setBulkText('');
    setMessage('');
  }

  function exportPng() {
    const scale = 2;
    const cellW = 150;
    const cellH = 84;
    const gap = 12;
    const margin = 40;
    const width = state.settings.cols * cellW + (state.settings.cols - 1) * gap + margin * 2;
    const height = state.settings.rows * cellH + (state.settings.rows - 1) * gap + margin * 2 + 76;
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const context = canvas.getContext('2d');
    if (!context) {
      setMessage('PNG画像を作成できませんでした。');
      return;
    }
    context.scale(scale, scale);
    context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--canvas-bg').trim() || '#f6f7f8';
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#343a40';
    context.textAlign = 'center';
    context.font = '600 18px system-ui, sans-serif';
    context.fillText('黒板 / 教室前方', width / 2, 36);
    context.fillStyle = '#fff';
    context.fillRect(margin, 52, width - margin * 2, 1);
    for (let row = 0; row < state.settings.rows; row += 1) {
      for (let col = 0; col < state.settings.cols; col += 1) {
        const id = seatId(row, col);
        const seat = seatById.get(id);
        if (!seat) continue;
        const x = margin + col * (cellW + gap);
        const y = 76 + row * (cellH + gap);
        context.fillStyle = highlighted === id ? '#d9f0e7' : '#fff';
        context.strokeStyle = '#d8dde1';
        context.lineWidth = 1;
        context.beginPath();
        context.roundRect(x, y, cellW, cellH, 10);
        context.fill();
        context.stroke();
        context.textAlign = 'left';
        context.fillStyle = '#68727c';
        context.font = '12px system-ui, sans-serif';
        context.fillText(`席 ${seat.number}`, x + 12, y + 22);
        const personId = assignedSeatToParticipant.get(id) ?? fixedParticipantBySeat.get(id);
        const revealedPerson = personId && (revealedSet.has(personId) || !state.result);
        const displayName = personId
          ? revealedPerson ? participantById.get(personId)?.name ?? '' : ''
          : state.result ? '空席' : '';
        context.textAlign = 'center';
        context.fillStyle = '#171a1c';
        context.font = '600 14px system-ui, sans-serif';
        context.fillText(displayName, x + cellW / 2, y + 53);
      }
    }
    canvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, 'classroom-seat-plan.png');
      else setMessage('PNG画像を保存できませんでした。');
    });
  }

  function cellContent(seat: Seat, gridColumn: string) {
    const personId = assignedSeatToParticipant.get(seat.id) ??
      (screen === 'setup' ? fixedParticipantBySeat.get(seat.id) : undefined);
    const person = personId ? participantById.get(personId) : undefined;
    const isRevealed = Boolean(personId && revealedSet.has(personId));
    const isFixed = Boolean(personId && state.settings.fixedAssignments[personId] === seat.id);
    const isSelected = selectedSeat === seat.id;
    const isHighlighted = highlighted === seat.id;
    const isEditor = screen === 'setup';
    const attendanceNumber = person?.name.match(/^出席番号\s*(.+)$/u)?.[1];
    return (
      <button
        className={`seat ${isSelected ? 'selected' : ''} ${isHighlighted ? 'highlighted' : ''} ${isFixed ? 'fixed' : ''} ${!isEditor && !personId ? 'empty' : ''}`}
        key={seat.id}
        type="button"
        style={{ gridColumn }}
        aria-label={`座席 ${seat.number}${person && (isRevealed || isEditor) ? ` ${person.name}` : !isEditor && !personId ? ' 空席' : ''}${isFixed ? ' 固定席' : ''}`}
        onClick={() => {
          if (!isEditor) return;
          if (seatTool === 'toggle') {
            if (isFixed) {
              setMessage('固定席を変更するには、先に固定を解除してください。');
              return;
            }
            toggleSeat(seat.id);
            setSelectedSeat(null);
          } else {
            setSelectedSeat(seat.id);
          }
        }}
        disabled={!isEditor}
      >
        {isEditor && <span className="seat-number">席 {seat.number}</span>}
        {isFixed && <LockKeyhole className="seat-lock" size={13} aria-label="固定席" />}
        <span className={`seat-name ${!isEditor && !personId ? 'empty' : ''} ${!isEditor && isRevealed && attendanceNumber ? 'attendance' : ''}`}>
          {isEditor ? person?.name ?? '' :
            !personId ? '空席' :
              !isRevealed ? '？' :
                attendanceNumber ? <>
                  <span className="seat-attendance-label">出席番号</span>
                  <strong className="seat-attendance-number">{attendanceNumber}</strong>
                </> : person?.name}
        </span>
      </button>
    );
  }

  function renderGrid() {
    const byCoordinate = new Map(seats.map((seat) => [seat.id, seat]));
    return (
      <div className={`classroom ${screen === 'presentation' ? 'large-classroom' : ''}`}>
        <div className="blackboard"><span />黒板・教室前方<span /></div>
        <div className="seat-grid" style={{
          gridTemplateColumns: `repeat(${state.settings.cols * 2}, ${screen === 'presentation' ? 'minmax(0, 1fr)' : 'minmax(37px, 1fr)'})`,
          ...(screen === 'presentation' && {
            gridTemplateRows: `repeat(${state.settings.rows}, minmax(0, 1fr))`,
          }),
        }}>
          {Array.from({ length: state.settings.rows * state.settings.cols }, (_, index) => {
            const row = Math.floor(index / state.settings.cols);
            const col = index % state.settings.cols;
            const id = seatId(row, col);
            const gridColumn = `${col * 2 + 1} / span 2`;
            const seat = byCoordinate.get(id);
            return seat ? cellContent(seat, gridColumn) : (
              <button
                type="button"
                key={id}
                className={`empty-cell ${selectedSeat === id ? 'selected' : ''}`}
                style={{ gridColumn }}
                aria-label={`通路・座席なし ${row + 1}行 ${col + 1}列`}
                onClick={() => screen === 'setup' && seatTool === 'toggle' && toggleSeat(id)}
              >
                {screen === 'setup' && <span>＋</span>}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  function setRevealMode(mode: RevealMode) {
    setState((current) => ({
      ...current,
      presentation: { ...current.presentation, mode, auto: false },
    }));
    if (mode === 'all') revealAll();
  }

  function toggleAutoReveal() {
    const starting = !state.presentation.auto;
    setState((current) => ({
      ...current,
      presentation: setAutomaticReveal(current.presentation, !current.presentation.auto),
    }));
    if (starting) {
      requestAnimationFrame(() => window.scrollTo({
        top: 0,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      }));
    }
  }

  function openSetup() {
    setState((current) => ({
      ...current,
      presentation: setAutomaticReveal(current.presentation, false),
    }));
    setSelectedSeat(null);
    setSeatTool('toggle');
    setScreen('setup');
  }

  const nextPerson = nextId ? participantById.get(nextId) : undefined;

  return (
    <main className={screen === 'presentation' ? 'app presentation-app' : 'app'}>
      <header className="topbar">
        <a className="brand" href="#" onClick={(event) => event.preventDefault()} aria-label="Classroom Seat Shuffle">
          <span className="brand-mark"><Shuffle size={17} /></span>
          <span><strong>SEAT SHUFFLE</strong><small>CLASSROOM DRAW</small></span>
        </a>
        <div className="header-actions">
          <label className="theme-control">
            <span className="sr-only">テーマ</span>
            <select
              aria-label="テーマ"
              value={state.settings.theme}
              onChange={(event) => updatePreferences((settings) => ({ ...settings, theme: event.target.value as AppSettings['theme'] }))}
            >
              <option value="system">システム</option><option value="light">ライト</option><option value="dark">ダーク</option>
            </select>
          </label>
          {screen === 'presentation' ? (
            <button className="button quiet" onClick={openSetup}><ArrowLeft size={16} /> 設定</button>
          ) : state.result ? (
            <button className="button quiet" onClick={() => setScreen('presentation')}>発表へ <ArrowRight size={16} /></button>
          ) : null}
          <button className="icon-button" onClick={exportJson} aria-label="設定をJSONにエクスポート" title="JSONを書き出す"><Download size={18} /></button>
          <button className="icon-button" onClick={() => fileInput.current?.click()} aria-label="JSON設定をインポート" title="JSONを読み込む"><Upload size={18} /></button>
          <input ref={fileInput} className="sr-only" type="file" accept="application/json,.json" onChange={handleImport} />
        </div>
      </header>

      <div className="page-heading">
        <div>
          <p className="eyebrow">{screen === 'setup' ? 'ROOM SETUP' : 'THE DRAW'}</p>
          <h1>{screen === 'setup' ? '席替えの準備' : '新しい席を発表'}</h1>
          <p className="subtitle">{screen === 'setup' ? '座席と参加者を設定して、抽選を始めましょう。' : '抽選結果は確定済みです。さあ、発表しましょう。'}</p>
        </div>
        {screen === 'presentation' && state.result && (
          <div className="presentation-actions">
            <button className="button quiet" onClick={() => window.print()}><Printer size={16} /> 印刷</button>
            <button className="button quiet" onClick={exportPng}><FileDown size={16} /> PNG</button>
            <button className="button quiet" onClick={() => void toggleFullscreen()}><Expand size={16} /> {fullscreen ? '全画面を終了' : '全画面'}</button>
          </div>
        )}
      </div>

      {message && <div className="notice" role="status">{message}<button aria-label="閉じる" onClick={() => setMessage('')}><X size={15} /></button></div>}

      {screen === 'setup' ? (
        <div className="setup-layout">
          <section className="room-panel" aria-label="座席配置">
            <div className="section-head">
              <div><h2>教室の座席</h2><p>座席表で配置と固定席を設定</p></div>
              <div className="seat-total"><strong>{seats.length}</strong><span>有効な席</span></div>
            </div>
            {renderGrid()}
            <div className="seat-tools" role="group" aria-label="座席表の操作">
              <button
                type="button"
                aria-pressed={seatTool === 'toggle'}
                className={seatTool === 'toggle' ? 'active' : ''}
                onClick={() => { setSeatTool('toggle'); setSelectedSeat(null); }}
              >座席を編集</button>
              <button
                type="button"
                aria-pressed={seatTool === 'fix'}
                className={seatTool === 'fix' ? 'active' : ''}
                onClick={() => setSeatTool('fix')}
              >固定席を指定</button>
            </div>
            <div className="grid-hint">
              <span className="hint-seat" />座席 <span className="hint-empty" />通路・座席なし
              <span className="tool-hint">{seatTool === 'toggle' ? '座席の有効 / 無効を切替' : '固定する席を選択'}</span>
            </div>
            <div className="room-footer">
              <span>{state.settings.participants.length} 人の参加者</span>
              <span>{Math.max(0, seats.length - state.settings.participants.length)} 席の空席</span>
              <span>{fixedIds.length} 席を固定</span>
            </div>
          </section>
          <aside className="settings-panel">
            <section className="settings-section">
              <div className="section-title"><span className="section-icon">01</span><h2>教室</h2></div>
              <div className="dimension-controls">
                <label>行数<input aria-label="行数" type="number" min="1" max={MAX_GRID_SIZE} value={state.settings.rows} onChange={(e) => setGridSize('rows', Number(e.target.value))} /></label>
                <span>×</span>
                <label>列数<input aria-label="列数" type="number" min="1" max={MAX_GRID_SIZE} value={state.settings.cols} onChange={(e) => setGridSize('cols', Number(e.target.value))} /></label>
              </div>
              <p className="help-text">最大 {MAX_GRID_SIZE} 行 × {MAX_GRID_SIZE} 列。空きマスをクリックして通路にできます。</p>
            </section>
            <section className="settings-section participants-section">
              <div className="section-title"><span className="section-icon">02</span><h2>参加者 <span className="count-pill">{state.settings.participants.length}</span></h2></div>
              <div className="generate-row">
                <label htmlFor="participant-count">人数から作成</label>
                <input id="participant-count" aria-label="生成する人数" type="number" min="0" max="500" value={autoCount} onChange={(e) => setAutoCount(e.target.value)} />
                <button className="button small" onClick={generateParticipants}>作成</button>
              </div>
              <details className="bulk-entry">
                <summary>名前をまとめて入力</summary>
                <textarea aria-label="参加者名を改行区切りで入力" rows={4} value={bulkText} onChange={(e) => setBulkText(e.target.value)} placeholder={'青木 花子\n伊藤 太郎\n...'} />
                <button className="button small" onClick={importBulk}>参加者を置き換える</button>
              </details>
              <div className="participant-list" aria-label="参加者一覧">
                {state.settings.participants.map((person, index) => (
                  <div className="participant-row" key={person.id}>
                    <span className="participant-index">{String(index + 1).padStart(2, '0')}</span>
                    <input aria-label={`${person.name}の名前`} value={person.name} onChange={(e) => updateParticipant(person.id, e.target.value)} />
                    {state.settings.fixedAssignments[person.id] && <LockKeyhole size={14} className="muted-icon" aria-label="固定席" />}
                    <button className="tiny-icon" aria-label={`${person.name}を削除`} onClick={() => removeParticipant(person.id)}><Trash2 size={15} /></button>
                  </div>
                ))}
                <button className="add-participant" onClick={addParticipant}><Plus size={15} /> 参加者を追加</button>
              </div>
            </section>
            <section className="settings-section fixed-section">
              <div className="section-title"><span className="section-icon">03</span><h2>座席を固定 <LockKeyhole size={15} /></h2></div>
              <p className="help-text">{selectedSeat ? `席 ${seatById.get(selectedSeat)?.number ?? '—'} を選択中。固定する参加者を選んでください。` : '座席表で席を選んでから、参加者を指定してください。'}</p>
              <div className="fixed-assignment-controls">
                <select aria-label="固定する参加者" value={selectedParticipant} onChange={(e) => setSelectedParticipant(e.target.value)}>
                  <option value="">参加者を選択</option>
                  {state.settings.participants.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
                </select>
                <button className="button small" disabled={!selectedSeat || !selectedParticipant} onClick={assignFixedSeat}>固定</button>
              </div>
              {fixedIds.length > 0 && <ul className="fixed-list">
                {Object.entries(state.settings.fixedAssignments).map(([personId, seatIdValue]) => (
                  <li key={personId}><LockKeyhole size={13} /><span>{participantById.get(personId)?.name}</span><span>席 {seatById.get(seatIdValue)?.number}</span><button aria-label={`${participantById.get(personId)?.name}の固定を解除`} className="tiny-icon" onClick={() => removeFixed(personId)}><X size={15} /></button></li>
                ))}
              </ul>}
            </section>
            <section className="settings-section adjacency-section">
              <div className="section-title">
                <span className="section-icon">04</span>
                <h2>近くにする希望 <span className="count-pill">{state.settings.adjacencyPreferences.length}</span></h2>
              </div>
              <p className="help-text">2人を選ぶと、抽選で前後左右の隣の席にします。斜めは含みません。</p>
              <div className="adjacency-controls">
                <select
                  aria-label="隣接希望する参加者1"
                  value={participantById.has(selectedAdjacencyFirst) ? selectedAdjacencyFirst : ''}
                  onChange={(event) => setSelectedAdjacencyFirst(event.target.value)}
                >
                  <option value="">1人目を選択</option>
                  {state.settings.participants.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
                </select>
                <select
                  aria-label="隣接希望する参加者2"
                  value={participantById.has(selectedAdjacencySecond) ? selectedAdjacencySecond : ''}
                  onChange={(event) => setSelectedAdjacencySecond(event.target.value)}
                >
                  <option value="">2人目を選択</option>
                  {state.settings.participants.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
                </select>
                <button className="button small" disabled={!canAddAdjacency} onClick={addAdjacencyPreference}>
                  隣接希望を追加
                </button>
              </div>
              {adjacencyPairExists && <p className="validation-error">この組み合わせは既に登録されています。</p>}
              {adjacencyLimitReached && <p className="validation-error">1人が希望できる相手は最大4人です。</p>}
              {state.settings.adjacencyPreferences.length > 0 ? (
                <ul className="fixed-list adjacency-list">
                  {state.settings.adjacencyPreferences.map(([firstId, secondId]) => (
                    <li key={[firstId, secondId].sort().join(':')}>
                      <Users size={14} />
                      <span>{participantById.get(firstId)?.name} ↔ {participantById.get(secondId)?.name}</span>
                      <button
                        aria-label={`${participantById.get(firstId)?.name}と${participantById.get(secondId)?.name}の隣接希望を削除`}
                        className="tiny-icon"
                        onClick={() => removeAdjacencyPreference(firstId, secondId)}
                      ><X size={15} /></button>
                    </li>
                  ))}
                </ul>
              ) : <p className="help-text">まだ希望は登録されていません。</p>}
            </section>
            <section className="settings-section display-section">
              <div className="section-title"><span className="section-icon">05</span><h2>発表</h2></div>
              <label className="select-label">公開順
                <select aria-label="公開順" value={state.presentation.orderMode} onChange={(e) => newRevealOrder(e.target.value as RevealOrder)}>
                  <option value="registration">参加者の登録順</option><option value="seat">座席順</option><option value="random">ランダム順</option>
                </select>
              </label>
              <label className="select-label">自動発表の間隔
                <select aria-label="自動発表の間隔" value={state.settings.intervalMs} onChange={(e) => updatePreferences((settings) => ({ ...settings, intervalMs: Number(e.target.value) }))}>
                  <option value="800">0.8 秒</option><option value="1200">1.2 秒</option><option value="1800">1.8 秒</option><option value="2500">2.5 秒</option><option value="4000">4 秒</option>
                </select>
              </label>
              <label className="toggle-row"><span>公開時の強調表示</span><input type="checkbox" checked={state.settings.animation} onChange={(e) => updatePreferences((settings) => ({ ...settings, animation: e.target.checked }))} /></label>
              <div className="export-row">
                <button className="button small" onClick={exportPng}><FileDown size={15} /> PNG</button>
                <button className="button small" onClick={() => window.print()}><Printer size={15} /> 印刷</button>
                <button className="button small danger" onClick={resetAll}><RotateCcw size={15} /> 初期化</button>
              </div>
            </section>
            <div className="draw-area">
              {!canDraw && <p className="validation-error">
                {state.settings.participants.length > seats.length
                  ? '参加者数が座席数を上回っています。座席を増やすか参加者を減らしてください。'
                  : state.settings.participants.some(({ name }) => !name.trim())
                    ? '空欄の参加者名を入力してください。'
                    : '参加者を1人以上登録してください。'}
              </p>}
              <button className="draw-button" disabled={!canDraw} onClick={startDraw}>
                <Sparkles size={18} /> {state.result ? '再抽選する' : '抽選をはじめる'} <ArrowRight size={17} />
              </button>
              <p>抽選開始後、結果はすぐに確定・保存されます。</p>
            </div>
          </aside>
        </div>
      ) : (
        <div className="reveal-layout">
          <section className="reveal-room">
            <div className="reveal-status">
              <div><span className="eyebrow">発表済み</span><strong>{revealedSet.size}<small> / {state.settings.participants.length} 人</small></strong></div>
              <span className="remaining-count">残り <b>{unrevealed.length}</b> 人</span>
            </div>
            {renderGrid()}
          </section>
          <aside className="reveal-panel">
            <div className="next-card">
              <span className="eyebrow">{unrevealed.length ? '次の発表' : '発表完了'}</span>
              {nextPerson ? <strong>{nextPerson.name}</strong> :
                <><strong>発表完了</strong><span>みんなの座席が決まりました。</span><Check className="complete-check" size={24} /></>}
            </div>
            <label className="select-label">公開順
              <select aria-label="公開順" value={state.presentation.orderMode} onChange={(e) => changeRevealOrder(e.target.value as RevealOrder)}>
                <option value="registration">参加者の登録順</option><option value="seat">座席順</option><option value="random">ランダム順</option>
              </select>
            </label>
            <div className="reveal-mode">
              <button className={state.presentation.mode === 'individual' ? 'active' : ''} onClick={() => setRevealMode('individual')}>一人ずつ発表</button>
              <button className={state.presentation.mode === 'all' ? 'active' : ''} onClick={() => setRevealMode('all')}>一括発表</button>
            </div>
            {state.presentation.mode === 'individual' && (
              <div className="reveal-controls">
                <button className="button primary wide" disabled={!nextId} onClick={revealNext}><ArrowRight size={18} /> 次の人を発表</button>
                <button className="button wide" disabled={!unrevealed.length && !state.presentation.auto} onClick={toggleAutoReveal}>
                  {state.presentation.auto ? '一時停止' : '自動発表'} {state.presentation.auto ? 'Ⅱ' : '▶'}
                </button>
                <button className="button wide" disabled={!unrevealed.length} onClick={revealAll}>残り全員を発表</button>
                <p className="keyboard-hint">Space / N 次を発表　 A 自動・停止　 F 全画面</p>
              </div>
            )}
            {state.presentation.mode === 'all' && <p className="all-revealed-note"><Users size={16} /> 全員の座席を公開しています。</p>}
            <div className="presentation-footer">
              <label className="toggle-row"><span>演出アニメーション</span><input type="checkbox" checked={state.settings.animation} onChange={(e) => updatePreferences((settings) => ({ ...settings, animation: e.target.checked }))} /></label>
              <button className="text-button" onClick={() => {
                if (!window.confirm('現在の結果を破棄して、設定を編集しますか？')) return;
                setState((current) => ({ ...current, result: null, presentation: { mode: 'individual', orderMode: current.presentation.orderMode, order: [], revealed: [], auto: false } }));
                setScreen('setup');
              }}>設定を編集する</button>
            </div>
          </aside>
        </div>
      )}
      <footer className="site-footer"><span>Classroom Seat Shuffle</span><span>結果はこのブラウザー内に保存されます。外部へ送信されません。</span></footer>
    </main>
  );
}

export default App;
