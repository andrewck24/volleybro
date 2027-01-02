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
import {
  useActiveTeamAccountHint,
  useActiveTeamPreference,
  useActiveTeamSignInMarker,
} from "@/hooks/use-active-team-preference";
import {
  decidePreferenceAction,
  resolveActiveTeam,
  type PreferenceAction,
  type PreferenceState,
} from "@/lib/features/team/active-team-preference";
import { localStorageActiveTeamPreference } from "@/lib/features/team/active-team-preference-storage";
import { useEffect, useMemo } from "react";
import useSWR, {
  useSWRConfig,
  unstable_serialize,
  type SWRConfiguration,
} from "swr";
import useSWRInfinite, {
  unstable_serialize as serializeInfinite,
} from "swr/infinite";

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

const CURRENT_USER_KEY = "/api/users";

type CurrentUserRead = {
  user: User;
  signInMarker: string | null | undefined;
};

const fetchCurrentUser = async (url: string): Promise<CurrentUserRead> => {
  const storage = localStorageActiveTeamPreference;
  const signInMarker = await storage.startAccountLookup();
  const user = await fetcher<User>(url);
  if (user.id) await storage.setAccountHint(user.id, signInMarker);
  return { user, signInMarker };
};

const useCurrentUserRead = () =>
  useSWR<CurrentUserRead, ApiClientError>(
    CURRENT_USER_KEY,
    fetchCurrentUser,
    SWR_CONFIG.DEFAULT,
  );

export const useUser = () => {
  const { data, error, isLoading, isValidating, mutate } = useCurrentUserRead();
  return {
    user: data?.user,
    signInMarker: data?.signInMarker,
    error,
    isLoading,
    isValidating,
    mutate,
  };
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

export const teamReadKey = (teamId: string, userId?: string) => {
  const url = `/api/teams/${teamId}`;
  return userId ? ([url, userId] as const) : url;
};

const useTeamRequest = (
  teamId: string,
  userId: string | undefined,
  onError?: SWRConfiguration<TeamView, ApiClientError>["onError"],
) => {
  const key = teamId ? teamReadKey(teamId, userId) : null;
  const hasCache = useHasCache(unstable_serialize(key));
  return useSWR<TeamView, ApiClientError>(
    key,
    (requestKey: ReturnType<typeof teamReadKey>) =>
      fetcher(typeof requestKey === "string" ? requestKey : requestKey[0]),
    {
      ...SWR_CONFIG.DEFAULT,
      revalidateOnMount: !hasCache,
      ...(onError && { onError }),
    },
  );
};

const usePreferredTeam = (
  preference: PreferenceState["preference"],
  isAccountConfirmed: boolean,
) => {
  const swrConfig = useSWRConfig();
  const { data, error, mutate } = useTeamRequest(
    preference?.teamId ?? "",
    preference?.userId,
    (err, key) => {
      if (isAccountConfirmed && !isRefused(err))
        swrConfig.onError(err, key, swrConfig);
    },
  );
  return { team: data, error, mutate };
};

const usePersistActiveTeam = (preferenceAction: PreferenceAction) => {
  const { saveDefault, discard } = localStorageActiveTeamPreference;
  const { type } = preferenceAction;
  const userId =
    type === "keep" ? undefined : preferenceAction.preference.userId;
  const teamId =
    type === "keep" ? undefined : preferenceAction.preference.teamId;

  useEffect(() => {
    if (userId === undefined || teamId === undefined) return;
    if (type === "discard") void discard({ userId, teamId });
    if (type === "store") void saveDefault({ userId, teamId });
  }, [type, userId, teamId, saveDefault, discard]);
};

const usePreloadTeamPlayers = (teamId: string | undefined) => {
  const { cache, mutate } = useSWRConfig();
  const key = teamId ? `/api/teams/${teamId}/players` : null;

  useEffect(() => {
    if (!key || cache.get(key) !== undefined) return;
    mutate(key, fetcher(key), { revalidate: false }).catch(() => {});
  }, [key, cache, mutate]);
};

const useCurrentActiveTeamUser = (result: CurrentUserRead | undefined) =>
  result?.signInMarker === useActiveTeamSignInMarker()
    ? result?.user
    : undefined;

export const useAccountId = () => {
  const { data } = useCurrentUserRead();
  const user = useCurrentActiveTeamUser(data);
  const accountHint = useActiveTeamAccountHint();
  return user?.id ?? accountHint;
};

export const useActiveTeamId = () => {
  const {
    data,
    isLoading: userLoading,
    error: userError,
    mutate: mutateUser,
  } = useCurrentUserRead();
  const user = useCurrentActiveTeamUser(data);
  const {
    players,
    hasLoaded: hasLoadedMemberships,
    isLoading: playersLoading,
    error: playersError,
    mutate: mutatePlayers,
  } = useUserPlayers(user?.id);
  const userId = user?.id;

  const { preference: rememberedPreference } = useActiveTeamPreference(userId);
  const preference = userError && !user ? null : rememberedPreference;
  const {
    team: preferredTeam,
    error: preferredTeamError,
    mutate: mutatePreferredTeam,
  } = usePreferredTeam(preference, userId !== undefined);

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
  const { team, error: teamError } = useTeam(teamId ?? "", userId);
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

export const useTeamReadKey = (teamId: string) =>
  teamReadKey(teamId, useActiveTeamAccountHint());

export const useTeam = (teamId: string, userId?: string) => {
  const hint = useActiveTeamAccountHint();
  const owner = userId ?? hint;
  const { data, error, isLoading, isValidating, mutate } = useTeamRequest(
    teamId,
    owner,
  );
  const readErrorKey = unstable_serialize(teamReadKey(teamId, owner));

  return { team: data, error, isLoading, isValidating, mutate, readErrorKey };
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

const gameSummariesKey =
  (teamId: string | undefined) =>
  (
    pageIndex: number,
    previousPageData: { hasMore: boolean; lastId: string } | null,
  ) => {
    if (!teamId) return null;
    if (previousPageData && !previousPageData.hasMore) return null;
    const url = `/api/games?ti=${teamId}`;
    return pageIndex === 0 ? url : `${url}&li=${previousPageData!.lastId}`;
  };

export const applySavedMatchInfo = <
  T extends Pick<GameView, "info"> & {
    teams: {
      home: Pick<GameView["teams"]["home"], "name" | "nickname">;
      away: Pick<GameView["teams"]["away"], "name" | "nickname">;
    };
  },
>(
  known: T,
  saved: GameView,
): T => ({
  ...known,
  info: { ...saved.info, format: known.info.format },
  teams: {
    home: {
      ...known.teams.home,
      name: saved.teams.home.name,
      nickname: saved.teams.home.nickname,
    },
    away: {
      ...known.teams.away,
      name: saved.teams.away.name,
      nickname: saved.teams.away.nickname,
    },
  },
});

export const useUpdateGameSummaryInfo = () => {
  const { mutate } = useSWRConfig();
  return async (saved: GameView) => {
    const getKey = gameSummariesKey(saved.teamId);
    const pages = await mutate<GameSummaryPage[]>(
      serializeInfinite(getKey),
      (current) =>
        current?.map((page) => ({
          ...page,
          gameSummaries: page.gameSummaries.map((summary) =>
            summary.id === saved.id
              ? applySavedMatchInfo(summary, saved)
              : summary,
          ),
        })),
      { revalidate: false },
    );
    await Promise.all(
      pages?.map((page, index) =>
        mutate(getKey(index, pages[index - 1] ?? null), page, {
          revalidate: false,
        }),
      ) ?? [],
    );
  };
};

export const useRefreshGameSummaries = () => {
  const { mutate } = useSWRConfig();
  return (teamId: string) =>
    mutate(serializeInfinite(gameSummariesKey(teamId)));
};

export const useGameSummaries = (teamId: string | undefined) => {
  const { data, error, isLoading, isValidating, mutate, size, setSize } =
    useSWRInfinite<GameSummaryPage>(
      gameSummariesKey(teamId),
      fetcher,
      SWR_CONFIG.INFINITE,
    );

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
