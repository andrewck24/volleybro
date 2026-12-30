import { Position } from "@/entities/team";
import { withLineupPlayerRemoved } from "@/lib/features/team/lineup";
import {
  LineupOptionMode,
  type LineupView,
  type ReduxLineupState,
  type ReduxLineupStatus,
} from "@/lib/features/team/types";
import {
  createSlice,
  type CaseReducer,
  type PayloadAction,
} from "@reduxjs/toolkit";

const initialState: ReduxLineupState = {
  status: {
    edited: false,
    lineupIndex: 0,
    optionMode: LineupOptionMode.NONE,
    editingMember: { id: null, list: "", index: null },
  },
  lineups: [],
};

const initialize: CaseReducer<ReduxLineupState, PayloadAction<LineupView[]>> = (
  state,
  action,
) => {
  const lineups = action.payload;
  return {
    ...state,
    status: initialState.status,
    lineups,
  };
};

const rotateLineup: CaseReducer<ReduxLineupState> = (state) => {
  const { lineupIndex } = state.status;
  const lineup = state.lineups[lineupIndex];
  if (!lineup) return;
  state.status.edited = true;
  const newStarting = lineup.starting.slice(1);
  newStarting.push(lineup.starting[0]!);
  lineup.starting = newStarting;
};

const setLineupIndex: CaseReducer<ReduxLineupState, PayloadAction<number>> = (
  state,
  action,
) => {
  state.status.lineupIndex = action.payload;
};

const setOptionMode: CaseReducer<
  ReduxLineupState,
  PayloadAction<LineupOptionMode>
> = (state, action) => {
  const mode = action.payload;
  state.status.optionMode = mode;
  if (!mode) {
    state.status.editingMember = initialState.status.editingMember;
  }
};

const setLiberoReplace: CaseReducer<
  ReduxLineupState,
  PayloadAction<LineupView["options"]>
> = (state, action) => {
  const { lineupIndex } = state.status;
  const lineup = state.lineups[lineupIndex];
  if (!lineup) return;
  const { liberoReplaceMode, liberoReplacePosition } = action.payload;
  lineup.options.liberoReplaceMode = liberoReplaceMode;
  lineup.options.liberoReplacePosition = liberoReplacePosition;
  state.status.edited = true;
};

const setEditingPlayer: CaseReducer<
  ReduxLineupState,
  PayloadAction<ReduxLineupStatus["editingMember"]>
> = (state, action) => {
  const { id, list, index } = action.payload;
  if (
    list === state.status.editingMember.list &&
    index === state.status.editingMember.index
  ) {
    state.status.editingMember = initialState.status.editingMember;
    state.status.optionMode = LineupOptionMode.NONE;
  } else {
    state.status.editingMember = { id, list, index };
    state.status.optionMode = id
      ? LineupOptionMode.PLAYERINFO
      : LineupOptionMode.SUBSTITUTES;
  }
};

const removeEditingPlayer: CaseReducer<ReduxLineupState> = (state) => {
  const { lineupIndex } = state.status;
  const { list, index } = state.status.editingMember;
  if (index == null) return;
  const lineup = state.lineups[lineupIndex];
  if (!lineup) return;
  state.lineups[lineupIndex] = withLineupPlayerRemoved(
    lineup,
    list === "starting" ? "starting" : "liberos",
    index,
  );
  state.status = {
    ...state.status,
    edited: true,
    editingMember: initialState.status.editingMember,
    optionMode: initialState.status.optionMode,
  };
};

const replaceEditingPlayer: CaseReducer<
  ReduxLineupState,
  PayloadAction<
    | { id: string; list: "" }
    | { id: string; list: "substitutes"; index: number }
  >
> = (state, action) => {
  const { lineupIndex } = state.status;
  const { id, list } = action.payload;
  const editingMember = state.status.editingMember;
  const lineup = state.lineups[lineupIndex];
  if (!lineup) return;
  if (action.payload.list)
    lineup[action.payload.list].splice(action.payload.index, 1);
  if (list && editingMember.id) {
    lineup[list].push({ id: editingMember.id });
  }
  if (editingMember.list && editingMember.index != null) {
    lineup[editingMember.list][editingMember.index] = {
      ...lineup[editingMember.list][editingMember.index],
      id,
    };
  }
  state.status.edited = true;
  state.status.editingMember.id = id;
  state.status.optionMode = LineupOptionMode.PLAYERINFO;
};

const addSubstitutePlayer: CaseReducer<
  ReduxLineupState,
  PayloadAction<string>
> = (state, action) => {
  const { lineupIndex } = state.status;
  const id = action.payload;
  const lineup = state.lineups[lineupIndex];
  if (!lineup) return;
  lineup.substitutes.push({ id });
  state.status.edited = true;
};

const removeSubstitutePlayer: CaseReducer<
  ReduxLineupState,
  PayloadAction<string>
> = (state, action) => {
  const { lineupIndex } = state.status;
  const id = action.payload;
  const lineup = state.lineups[lineupIndex];
  if (!lineup) return;
  const index = lineup.substitutes.findIndex((player) => player.id === id);
  state.lineups[lineupIndex] = withLineupPlayerRemoved(
    lineup,
    "substitutes",
    index,
  );
  state.status.edited = true;
};

const setPlayerPosition: CaseReducer<
  ReduxLineupState,
  PayloadAction<Position>
> = (state, action) => {
  const { lineupIndex, editingMember } = state.status;
  const position = action.payload;
  const lineup = state.lineups[lineupIndex];
  if (lineup && editingMember.list && editingMember.index != null) {
    const target = lineup[editingMember.list][editingMember.index];
    if (target) {
      lineup[editingMember.list][editingMember.index] = {
        ...target,
        position,
      };
    }
  }
  state.status = {
    ...state.status,
    edited: true,
    lineupIndex: state.status.lineupIndex,
    optionMode: LineupOptionMode.PLAYERINFO,
  };
};

const lineupSlice = createSlice({
  name: "lineup",
  initialState,
  reducers: {
    initialize,
    replaceDraftLineups(state, action: PayloadAction<LineupView[]>) {
      state.lineups = action.payload;
    },
    rotateLineup,
    setLineupIndex,
    setOptionMode,
    setLiberoReplace,
    setEditingPlayer,
    removeEditingPlayer,
    replaceEditingPlayer,
    addSubstitutePlayer,
    removeSubstitutePlayer,
    setPlayerPosition,
  },
});

export const lineupActions = lineupSlice.actions;

export default lineupSlice.reducer;
