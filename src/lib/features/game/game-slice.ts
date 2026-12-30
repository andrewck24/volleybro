import {
  EntryType,
  isHomeServingAtEntry,
  deriveSetPhase,
  isManuallyEnded,
  lineupAtEntry,
  rowOfCourtPosition,
  scoreAfter,
  scoreAt,
  winnerOf,
  type ScoringAction,
  type TeamSide,
} from "@/entities/game";
import {
  autoCauseOf,
  canClearCause,
  draftOfRally,
  draftSides,
  preselectedCauseOf,
} from "@/lib/features/game/helpers";
import type {
  GameDraftMode,
  GameView,
  ReduxEntryDraft,
  ReduxGameState,
  ReduxStatus,
  SideAction,
} from "@/lib/features/game/types";
import {
  createSlice,
  type CaseReducer,
  type PayloadAction,
} from "@reduxjs/toolkit";

const statusState: ReduxStatus = {
  scores: { home: 0, away: 0 },
  entryIndex: 0,
  isServing: false,
  isSetInProgress: false,
  isSetPoint: false,
  panel: "home",
};

const entryDraftState: ReduxEntryDraft = {
  id: "",
  seq: 0,
  player: null,
  loser: null,
  choice: null,
  cause: null,
};

const initialState: ReduxGameState = {
  id: "",
  setIndex: 0,
  general: { status: statusState, entryDraft: entryDraftState },
  editing: {
    status: statusState,
    entryDraft: entryDraftState,
    editWriteKey: null,
  },
};

const initialize: CaseReducer<
  ReduxGameState,
  PayloadAction<{ game: GameView; setIndex: number }>
> = (state, action) => {
  const { game, setIndex } = action.payload;
  const set = game.sets[setIndex];
  const entryIndex = set?.entries?.length || 0;
  const { isSetInProgress, isSetPoint } = deriveSetPhase(set, entryIndex);
  const isServing = isHomeServingAtEntry(set, entryIndex);
  const isSameSet = state.id === game.id && state.setIndex === setIndex;
  state.id = game.id;
  state.setIndex = setIndex;
  state.general.status = {
    scores: scoreAt(set?.entries, entryIndex),
    entryIndex,
    isServing,
    isSetInProgress: isSetInProgress && !isManuallyEnded(game.result),
    isSetPoint,
    panel: state.general.status.panel,
  };
  if (!isSameSet) {
    state.editing = initialState.editing;
    resetEntryDraft(state, action);
  }
};

const closeEntryEdit: CaseReducer<ReduxGameState> = (state) => {
  state.editing = initialState.editing;
};

const editWriteStaged: CaseReducer<ReduxGameState, PayloadAction<string>> = (
  state,
  action,
) => {
  state.editing.editWriteKey = action.payload;
};

const setEntryDraftPlayer: CaseReducer<
  ReduxGameState,
  PayloadAction<{ mode: GameDraftMode; id: string; courtPosition: number }>
> = (state, action) => {
  const { mode, id, courtPosition } = action.payload;
  const draft = state[mode];
  const isSamePlayer = id === draft.entryDraft.player?.id;

  draft.status.panel = "home";
  const { id: entryId, seq } = draft.entryDraft;
  draft.entryDraft = {
    ...entryDraftState,
    id: entryId,
    seq,
    player: isSamePlayer
      ? null
      : { id, row: rowOfCourtPosition(courtPosition) },
  };
};

const setEntryDraftChoice: CaseReducer<
  ReduxGameState,
  PayloadAction<{
    mode: GameDraftMode;
    choice: ScoringAction;
    isPreselecting?: boolean;
  }>
> = (state, action) => {
  const { mode, choice, isPreselecting } = action.payload;
  const draft = state[mode];
  draft.status.panel = "away";
  if (draft.entryDraft.choice === choice) return;
  draft.entryDraft.choice = choice;
  draft.entryDraft.cause =
    autoCauseOf(choice) ?? (isPreselecting ? preselectedCauseOf(choice) : null);
};

const setEntryDraftLoser: CaseReducer<
  ReduxGameState,
  PayloadAction<{ mode: GameDraftMode; loser: TeamSide }>
> = (state, action) => {
  const { mode, loser } = action.payload;
  const draft = state[mode];
  draft.status.panel = "away";
  if (draft.entryDraft.loser === loser) return;
  draft.entryDraft.loser = loser;
  draft.entryDraft.cause = null;
};

const setEntryDraftCause: CaseReducer<
  ReduxGameState,
  PayloadAction<{ mode: GameDraftMode; cause: SideAction }>
> = (state, action) => {
  const { mode, cause } = action.payload;
  const { entryDraft } = state[mode];
  const isSameCause =
    entryDraft.cause?.side === cause.side &&
    entryDraft.cause.action === cause.action;
  if (!isSameCause) entryDraft.cause = cause;
  else if (canClearCause(entryDraft)) entryDraft.cause = null;
};

const confirmEntryDraftRally: CaseReducer<
  ReduxGameState,
  PayloadAction<{ isSetInProgress: boolean; isSetPoint: boolean }>
> = (state, action) => {
  const { isSetInProgress, isSetPoint } = action.payload;
  const draft = state.general;
  const { entryIndex, scores } = draft.status;
  const winner = winnerOf(draftSides(draft.entryDraft));

  draft.status = {
    ...draft.status,
    scores: scoreAfter(scores, winner),
    entryIndex: entryIndex + 1,
    isServing: winner === "home",
    isSetInProgress,
    isSetPoint,
    panel: "home",
  };

  draft.entryDraft = entryDraftState;
};

const setEntryDraftSubstitution: CaseReducer<
  ReduxGameState,
  PayloadAction<{ mode: GameDraftMode; playerId: string }>
> = (state, action) => {
  const { mode, playerId } = action.payload;
  const draft = state[mode];
  const outPlayer = draft.entryDraft.player?.id;
  if (!outPlayer) return;
  draft.entryDraft = {
    ...draft.entryDraft,
    substitution: {
      team: "home",
      players: { in: playerId, out: outPlayer },
    },
  };
};

const resetEntryDraftSubstitution: CaseReducer<
  ReduxGameState,
  PayloadAction<{ mode: GameDraftMode }>
> = (state, action) => {
  const { mode } = action.payload;
  const draft = state[mode];
  const { substitution: _substitution, ...rest } = draft.entryDraft;
  draft.entryDraft = { ...rest };
  draft.status.panel = "home";
};

const confirmEntryDraftSubstitution: CaseReducer<ReduxGameState> = (state) => {
  const draft = state.general;
  draft.status.panel = "home";
  draft.status.entryIndex += 1;
  draft.entryDraft = entryDraftState;
};

const setPanel: CaseReducer<
  ReduxGameState,
  PayloadAction<{ mode: GameDraftMode; panel: ReduxStatus["panel"] }>
> = (state, action) => {
  const { mode, panel } = action.payload;
  state[mode].status.panel = panel;
};

const resetEntryDraft: CaseReducer<ReduxGameState> = (state) => {
  const draft = state.general;
  draft.status.panel = "home";
  draft.entryDraft = entryDraftState;
};

const rowOfPlayer = (
  starting: readonly { gamePlayerId: string | null }[],
  gamePlayerId: string | undefined,
) => {
  const index = starting.findIndex((p) => p.gamePlayerId === gamePlayerId);
  return index === -1 ? undefined : rowOfCourtPosition(index + 1);
};

const setEditingEntryStatus: CaseReducer<
  ReduxGameState,
  PayloadAction<{ game: GameView; entryIndex: number }>
> = (state, action) => {
  const { setIndex } = state;
  const { game, entryIndex } = action.payload;
  const set = game.sets[setIndex];
  const entry = set?.entries[entryIndex];
  if (!entry) return;
  const { isSetInProgress, isSetPoint } = deriveSetPhase(set, entryIndex);
  const isServing = isHomeServingAtEntry(set, entryIndex);

  state.editing.editWriteKey = null;
  state.editing.entryDraft = {
    ...entryDraftState,
    id: entry.id,
    seq: entry.seq,
    ...(entry.type === EntryType.RALLY
      ? draftOfRally(
          entry,
          rowOfPlayer(
            lineupAtEntry(set, entryIndex, isServing).starting,
            entry.home?.gamePlayerId,
          ),
        )
      : entry.type === EntryType.SUBSTITUTION
        ? { player: { id: entry.players.out }, substitution: entry }
        : entry.type === EntryType.TIMEOUT
          ? { timeout: entry }
          : { challenge: entry }),
  };
  state.editing.status = {
    isServing,
    scores: scoreAt(set.entries, entryIndex),
    entryIndex,
    isSetInProgress,
    isSetPoint: isSetPoint,
    panel: entry.type === EntryType.SUBSTITUTION ? "substitutes" : "away",
  };
};

const gameSlice = createSlice({
  name: "game",
  initialState,
  reducers: {
    initialize,
    closeEntryEdit,
    editWriteStaged,
    setEntryDraftPlayer,
    setEntryDraftChoice,
    setEntryDraftLoser,
    setEntryDraftCause,
    confirmEntryDraftRally,
    setEntryDraftSubstitution,
    resetEntryDraftSubstitution,
    confirmEntryDraftSubstitution,
    setPanel,
    resetEntryDraft,
    setEditingEntryStatus,
  },
});

export const gameActions = gameSlice.actions;

export default gameSlice.reducer;
