import { PlayerStatus } from "@/entities/player";
import type { User } from "@/entities/user";
import { apiClient, ApiClientError } from "@/lib/api/api-client";
import { isRefused } from "@/lib/api/read-error";
import { mergePendingEntries } from "@/lib/features/game/pending-writes";
import type { GameSummaryView, GameView } from "@/lib/features/game/types";
import type {
  PlayerView,
  TeamView,
  UserPlayerView,
} from "@/lib/features/team/types";
import { useAppSelector } from "@/lib/redux/hooks";
import { useActiveTeamPreference } from "@/hooks/use-active-team-preference";
import {
  decidePreferenceAction,
  resolveActiveTeam,
  type PreferenceAction,
  type PreferenceState,
} from "@/lib/features/team/active-team-preference";
import { localStorageActiveTeamPreference } from "@/lib/features/team/active-team-preference-storage";
import { useEffect, useMemo } from "react";
import useSWR, { useSWRConfig, type SWRConfiguration } from "swr";
import useSWRInfinite from "swr/infinite";

export { ApiClientError };

const fetcher = <Data>(url: string) => apiClient<Data>(url);

type GameSummaryPage = {
  gameSummaries: GameSummaryView[];
  hasMore: boolean;
  lastId: string;
};

const useHasCache = (key: string) => {
  const { cache } = useSWRConfig();
  return cache.get(key) !== undefined;
};

const SWR_CONFIG = {
  DEFAULT: {
    dedupingInterval: 5 * 60 * 1000,
    focusThrottleInterval: 5 * 60 * 1000,
    errorRetryInterval: 5000,
  },
  LIST: {
    dedupingInterval: 2 * 60 * 1000,
    focusThrottleInterval: 3 * 60 * 1000,
    errorRetryInterval: 5000,
  },
  INFINITE: {
    dedupingInterval: 2 * 60 * 1000,
    focusThrottleInterval: 3 * 60 * 1000,
    errorRetryInterval: 5000,
  },
} as const;

export const useUser = () => {
  const { data, error, isLoading, isValidating, mutate } = useSWR<
    User,
    ApiClientError
  >("/api/users", fetcher, SWR_CONFIG.DEFAULT);

  return { user: data, error, isLoading, isValidating, mutate };
};

export const userPlayersKey = (userId: string) =>
  `/api/users/${userId}/players`;

export const useUserPlayers = (userId: string | undefined) => {
  const key = userId ? userPlayersKey(userId) : null;
  const { data, error, isLoading, isValidating, mutate } = useSWR<
    UserPlayerView[],
    ApiClientError
  >(key, fetcher, SWR_CONFIG.LIST);

  return {
    players: data ?? [],
    hasLoaded: data !== undefined,
    error,
    isLoading,
    isValidating,
    mutate,
  };
};

const useTeamRequest = (
  teamId: string,
  onError?: SWRConfiguration<TeamView, ApiClientError>["onError"],
) => {
  const key = teamId ? `/api/teams/${teamId}` : null;
  const hasCache = useHasCache(key ?? "");
  return useSWR<TeamView, ApiClientError>(key, fetcher, {
    ...SWR_CONFIG.DEFAULT,
    revalidateOnMount: !hasCache,
    ...(onError && { onError }),
  });
};

const usePreferredTeam = (teamId: string | undefined) => {
  const swrConfig = useSWRConfig();
  const { data, error, mutate } = useTeamRequest(teamId ?? "", (err, key) => {
    if (!isRefused(err)) {
      swrConfig.onError(err, key, swrConfig);
    }
  });
  return { team: data, error, mutate };
};

const usePersistActiveTeam = (preferenceAction: PreferenceAction) => {
  const { save, discard } = localStorageActiveTeamPreference;
  const { type } = preferenceAction;
  const userId =
    type === "keep" ? undefined : preferenceAction.preference.userId;
  const teamId =
    type === "keep" ? undefined : preferenceAction.preference.teamId;

  useEffect(() => {
    if (userId === undefined || teamId === undefined) return;
    if (type === "discard") discard({ userId, teamId });
    if (type === "store") save({ userId, teamId });
  }, [type, userId, teamId, save, discard]);
};

const usePreloadTeamPlayers = (teamId: string | undefined) => {
  const { cache, mutate } = useSWRConfig();
  const key = teamId ? `/api/teams/${teamId}/players` : null;

  useEffect(() => {
    if (!key || cache.get(key) !== undefined) return;
    mutate(key, fetcher(key), { revalidate: false }).catch(() => {});
  }, [key, cache, mutate]);
};

export const useActiveTeamId = () => {
  const {
    user,
    isLoading: userLoading,
    error: userError,
    mutate: mutateUser,
  } = useUser();
  const {
    players,
    hasLoaded: hasLoadedMemberships,
    isLoading: playersLoading,
    error: playersError,
    mutate: mutatePlayers,
  } = useUserPlayers(user?.id);
  const userId = user?.id;
  useEffect(() => {
    if (userId) localStorageActiveTeamPreference.rememberAccount(userId);
  }, [userId]);

  const { preference: rememberedPreference } = useActiveTeamPreference(userId);
  const preference = userError && !user ? null : rememberedPreference;
  const {
    team: preferredTeam,
    error: preferredTeamError,
    mutate: mutatePreferredTeam,
  } = usePreferredTeam(preference?.teamId);

  const preferredTeamStatus = isRefused(preferredTeamError)
    ? "refused"
    : !preferredTeam && preferredTeamError
      ? "failed"
      : preferredTeam
        ? "confirmed"
        : "pending";
  const joinedTeamIds = players
    .filter((p) => p.status === PlayerStatus.JOINED && p.teamId)
    .map((p) => p.teamId!);
  const preferenceState: PreferenceState = {
    preference,
    userId: user?.id,
    preferredTeamStatus,
  };
  const { teamId, verification } = resolveActiveTeam({
    ...preferenceState,
    joinedTeamIds,
  });
  const { team, error: teamError } = useTeam(teamId ?? "");
  usePersistActiveTeam(
    decidePreferenceAction({
      ...preferenceState,
      teamId,
      loadedTeamId: team && !isRefused(teamError) ? teamId : undefined,
    }),
  );
  usePreloadTeamPlayers(preference?.teamId);

  const isLoading =
    verification === "pending" ||
    (verification === "unused" && (userLoading || playersLoading));

  const hasPreferredTeamFailure =
    preferredTeamStatus === "failed" &&
    !!user &&
    preference?.userId === user.id;

  return {
    teamId,
    isLoading,
    hasLoadedMemberships,
    preferredTeamFailure: hasPreferredTeamFailure
      ? { error: preferredTeamError, retry: mutatePreferredTeam }
      : undefined,
    error:
      userError ??
      playersError ??
      (hasPreferredTeamFailure ? preferredTeamError : undefined),
    mutate: mutateUser,
    retry: userError
      ? mutateUser
      : playersError
        ? mutatePlayers
        : mutatePreferredTeam,
  };
};

export const useTeam = (teamId: string) => {
  const { data, error, isLoading, isValidating, mutate } =
    useTeamRequest(teamId);

  return { team: data, error, isLoading, isValidating, mutate };
};

export const useTeamPlayers = (teamId: string) => {
  const key = teamId ? `/api/teams/${teamId}/players` : null;
  const hasCache = useHasCache(key ?? "");
  const { data, error, isLoading, isValidating, mutate } = useSWR<
    PlayerView[],
    ApiClientError
  >(key, fetcher, {
    ...SWR_CONFIG.LIST,
    revalidateOnMount: !hasCache,
  });

  return { players: data, error, isLoading, isValidating, mutate };
};

export const usePlayer = (playerId: string) => {
  const key = `/api/players/${playerId}`;
  const hasCache = useHasCache(key);
  const { data, error, isLoading, isValidating, mutate } = useSWR<
    PlayerView,
    ApiClientError
  >(playerId ? key : null, fetcher, {
    ...SWR_CONFIG.DEFAULT,
    revalidateOnMount: !hasCache,
  });

  return { player: data, error, isLoading, isValidating, mutate };
};

export const useGame = (gameId: string) => {
  const key = `/api/games/${gameId}`;
  const hasCache = useHasCache(key);
  const { data, error, isLoading, isValidating, mutate } = useSWR<
    GameView,
    ApiClientError
  >(gameId ? key : null, fetcher, {
    ...SWR_CONFIG.DEFAULT,
    revalidateOnMount: !hasCache,
  });

  const pending = useAppSelector((state) => state.pendingWrites.pending);
  const game = useMemo(
    () => mergePendingEntries(data, pending, gameId),
    [data, pending, gameId],
  );

  return { game, savedGame: data, error, isLoading, isValidating, mutate };
};

export const useGameSummaries = (teamId: string | undefined) => {
  const getKey = (
    pageIndex: number,
    previousPageData: { hasMore: boolean; lastId: string } | null,
  ) => {
    if (!teamId) return null;
    if (previousPageData && !previousPageData.hasMore) return null;
    if (pageIndex === 0) return `/api/games?ti=${teamId}`;
    return `/api/games?ti=${teamId}&li=${previousPageData!.lastId}`;
  };

  const { data, error, isLoading, isValidating, mutate, size, setSize } =
    useSWRInfinite<GameSummaryPage>(getKey, fetcher, SWR_CONFIG.INFINITE);

  const gameSummaries = data
    ? data.flatMap((page) => page.gameSummaries || [])
    : [];
  const isEmpty = data?.[0]?.gameSummaries?.length === 0;
  const isReachingEnd = isEmpty || (data && !data[data.length - 1]?.hasMore);
  const isLoadingMore =
    isLoading || (size > 0 && data && typeof data[size - 1] === "undefined");

  return {
    gameSummaries,
    error,
    isLoading,
    isValidating,
    mutate,
    size,
    setSize,
    isEmpty,
    isReachingEnd,
    isLoadingMore,
  };
};
