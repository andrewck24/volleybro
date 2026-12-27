import {
  makeAuthenticationService,
  makeAuthorizationService,
} from "@/infrastructure/auth/services";
import {
  GameRepositoryImpl,
  PlayerRepositoryImpl,
  TeamRepositoryImpl,
  UserRepositoryImpl,
} from "@/infrastructure/db/repositories";
import { MongooseTransactionRunner } from "@/infrastructure/db/transaction-runner.mongo";
import {
  ChangeMatchResultUseCase,
  type IChangeMatchResultUseCase,
} from "@/applications/usecases/game/change-match-result.usecase";
import {
  ChangeScoringUseCase,
  type IChangeScoringUseCase,
} from "@/applications/usecases/game/change-scoring.usecase";
import {
  ChangeSetResultUseCase,
  type IChangeSetResultUseCase,
} from "@/applications/usecases/game/change-set-result.usecase";
import {
  ChangeTargetScoreUseCase,
  type IChangeTargetScoreUseCase,
} from "@/applications/usecases/game/change-target-score.usecase";
import {
  CreateGameUseCase,
  type ICreateGameUseCase,
} from "@/applications/usecases/game/create-game.usecase";
import {
  CreateSetUseCase,
  type ICreateSetUseCase,
} from "@/applications/usecases/game/create-set.usecase";
import {
  FindGameSummariesUseCase,
  type IFindGameSummariesUseCase,
} from "@/applications/usecases/game/find-game-summaries.usecase";
import {
  FindGameUseCase,
  type IFindGameUseCase,
} from "@/applications/usecases/game/find-game.usecase";
import {
  RecordEntriesUseCase,
  type IRecordEntriesUseCase,
} from "@/applications/usecases/game/record-entries.usecase";
import {
  UpdateMatchInfoUseCase,
  type IUpdateMatchInfoUseCase,
} from "@/applications/usecases/game/update-match-info.usecase";
import {
  UpdateSetUseCase,
  type IUpdateSetUseCase,
} from "@/applications/usecases/game/update-set.usecase";
import {
  AcceptInvitationUseCase,
  type IAcceptInvitationUseCase,
} from "@/applications/usecases/player/accept-invitation.usecase";
import {
  CancelInvitationUseCase,
  type ICancelInvitationUseCase,
} from "@/applications/usecases/player/cancel-invitation.usecase";
import {
  CreateInvitationUseCase,
  type ICreateInvitationUseCase,
} from "@/applications/usecases/player/create-invitation.usecase";
import {
  CreatePlayerUseCase,
  type ICreatePlayerUseCase,
} from "@/applications/usecases/player/create-player.usecase";
import {
  GetPlayerUseCase,
  type IGetPlayerUseCase,
} from "@/applications/usecases/player/get-player.usecase";
import {
  GetTeamPlayersUseCase,
  type IGetTeamPlayersUseCase,
} from "@/applications/usecases/player/get-team-players.usecase";
import {
  GetUserPlayersUseCase,
  type IGetUserPlayersUseCase,
} from "@/applications/usecases/player/get-user-players.usecase";
import {
  LeaveTeamUseCase,
  type ILeaveTeamUseCase,
} from "@/applications/usecases/player/leave-team.usecase";
import {
  RejectInvitationUseCase,
  type IRejectInvitationUseCase,
} from "@/applications/usecases/player/reject-invitation.usecase";
import {
  RemovePlayerUseCase,
  type IRemovePlayerUseCase,
} from "@/applications/usecases/player/remove-player.usecase";
import {
  TransferOwnershipUseCase,
  type ITransferOwnershipUseCase,
} from "@/applications/usecases/player/transfer-ownership.usecase";
import {
  UpdatePlayerInfoUseCase,
  type IUpdatePlayerInfoUseCase,
} from "@/applications/usecases/player/update-player-info.usecase";
import {
  UpdateRoleUseCase,
  type IUpdateRoleUseCase,
} from "@/applications/usecases/player/update-role.usecase";
import {
  CreateTeamUseCase,
  type ICreateTeamUseCase,
} from "@/applications/usecases/team/create-team.usecase";
import {
  GetTeamUseCase,
  type IGetTeamUseCase,
} from "@/applications/usecases/team/get-team.usecase";
import {
  UpdateTeamLineupsUseCase,
  type IUpdateTeamLineupsUseCase,
} from "@/applications/usecases/team/update-team-lineups.usecase";
import {
  UpdateTeamUseCase,
  type IUpdateTeamUseCase,
} from "@/applications/usecases/team/update-team.usecase";
import {
  GetUserByIdUseCase,
  type IGetUserByIdUseCase,
} from "@/applications/usecases/user/get-user-by-id.usecase";
import {
  LinkPendingInvitationsUseCase,
  type ILinkPendingInvitationsUseCase,
} from "@/applications/usecases/user/link-pending-invitations.usecase";
import {
  SearchUserUseCase,
  type ISearchUserUseCase,
} from "@/applications/usecases/user/search-user.usecase";

export const makeChangeMatchResultUseCase = (): IChangeMatchResultUseCase =>
  new ChangeMatchResultUseCase(
    new GameRepositoryImpl(),
    makeAuthenticationService(),
    makeAuthorizationService(),
  );

export const makeChangeScoringUseCase = (): IChangeScoringUseCase =>
  new ChangeScoringUseCase(
    new GameRepositoryImpl(),
    makeAuthenticationService(),
    makeAuthorizationService(),
  );

export const makeChangeSetResultUseCase = (): IChangeSetResultUseCase =>
  new ChangeSetResultUseCase(
    new GameRepositoryImpl(),
    makeAuthenticationService(),
    makeAuthorizationService(),
  );

export const makeChangeTargetScoreUseCase = (): IChangeTargetScoreUseCase =>
  new ChangeTargetScoreUseCase(
    new GameRepositoryImpl(),
    makeAuthenticationService(),
    makeAuthorizationService(),
  );

export const makeCreateGameUseCase = (): ICreateGameUseCase =>
  new CreateGameUseCase(
    new GameRepositoryImpl(),
    makeAuthenticationService(),
    makeAuthorizationService(),
  );

export const makeCreateSetUseCase = (): ICreateSetUseCase =>
  new CreateSetUseCase(
    new GameRepositoryImpl(),
    makeAuthenticationService(),
    makeAuthorizationService(),
  );

export const makeFindGameSummariesUseCase = (): IFindGameSummariesUseCase =>
  new FindGameSummariesUseCase(
    new GameRepositoryImpl(),
    makeAuthenticationService(),
    makeAuthorizationService(),
  );

export const makeFindGameUseCase = (): IFindGameUseCase =>
  new FindGameUseCase(
    new GameRepositoryImpl(),
    makeAuthenticationService(),
    makeAuthorizationService(),
  );

export const makeRecordEntriesUseCase = (): IRecordEntriesUseCase =>
  new RecordEntriesUseCase(
    new GameRepositoryImpl(),
    makeAuthenticationService(),
    makeAuthorizationService(),
  );

export const makeUpdateMatchInfoUseCase = (): IUpdateMatchInfoUseCase =>
  new UpdateMatchInfoUseCase(
    new GameRepositoryImpl(),
    makeAuthenticationService(),
    makeAuthorizationService(),
  );

export const makeUpdateSetUseCase = (): IUpdateSetUseCase =>
  new UpdateSetUseCase(
    new GameRepositoryImpl(),
    makeAuthenticationService(),
    makeAuthorizationService(),
  );

export const makeAcceptInvitationUseCase = (): IAcceptInvitationUseCase =>
  new AcceptInvitationUseCase(new PlayerRepositoryImpl());

export const makeCancelInvitationUseCase = (): ICancelInvitationUseCase =>
  new CancelInvitationUseCase(
    new PlayerRepositoryImpl(),
    makeAuthorizationService(),
  );

export const makeCreateInvitationUseCase = (): ICreateInvitationUseCase =>
  new CreateInvitationUseCase(
    new PlayerRepositoryImpl(),
    new UserRepositoryImpl(),
    makeAuthorizationService(),
  );

export const makeCreatePlayerUseCase = (): ICreatePlayerUseCase =>
  new CreatePlayerUseCase(
    new PlayerRepositoryImpl(),
    new UserRepositoryImpl(),
    makeAuthorizationService(),
  );

export const makeGetPlayerUseCase = (): IGetPlayerUseCase =>
  new GetPlayerUseCase(new PlayerRepositoryImpl(), makeAuthorizationService());

export const makeGetTeamPlayersUseCase = (): IGetTeamPlayersUseCase =>
  new GetTeamPlayersUseCase(
    new PlayerRepositoryImpl(),
    makeAuthorizationService(),
  );

export const makeGetUserPlayersUseCase = (): IGetUserPlayersUseCase =>
  new GetUserPlayersUseCase(
    new PlayerRepositoryImpl(),
    new TeamRepositoryImpl(),
  );

export const makeLeaveTeamUseCase = (): ILeaveTeamUseCase =>
  new LeaveTeamUseCase(
    new PlayerRepositoryImpl(),
    new TeamRepositoryImpl(),
    new MongooseTransactionRunner(),
  );

export const makeRejectInvitationUseCase = (): IRejectInvitationUseCase =>
  new RejectInvitationUseCase(new PlayerRepositoryImpl());

export const makeRemovePlayerUseCase = (): IRemovePlayerUseCase =>
  new RemovePlayerUseCase(
    new PlayerRepositoryImpl(),
    new TeamRepositoryImpl(),
    new MongooseTransactionRunner(),
  );

export const makeTransferOwnershipUseCase = (): ITransferOwnershipUseCase =>
  new TransferOwnershipUseCase(
    new PlayerRepositoryImpl(),
    new TeamRepositoryImpl(),
    new MongooseTransactionRunner(),
  );

export const makeUpdatePlayerInfoUseCase = (): IUpdatePlayerInfoUseCase =>
  new UpdatePlayerInfoUseCase(
    new PlayerRepositoryImpl(),
    makeAuthorizationService(),
  );

export const makeUpdateRoleUseCase = (): IUpdateRoleUseCase =>
  new UpdateRoleUseCase(
    new PlayerRepositoryImpl(),
    new TeamRepositoryImpl(),
    new MongooseTransactionRunner(),
  );

export const makeCreateTeamUseCase = (): ICreateTeamUseCase =>
  new CreateTeamUseCase(
    new TeamRepositoryImpl(),
    new PlayerRepositoryImpl(),
    new MongooseTransactionRunner(),
  );

export const makeGetTeamUseCase = (): IGetTeamUseCase =>
  new GetTeamUseCase(new TeamRepositoryImpl(), makeAuthorizationService());

export const makeUpdateTeamLineupsUseCase = (): IUpdateTeamLineupsUseCase =>
  new UpdateTeamLineupsUseCase(
    new TeamRepositoryImpl(),
    new PlayerRepositoryImpl(),
  );

export const makeUpdateTeamUseCase = (): IUpdateTeamUseCase =>
  new UpdateTeamUseCase(new TeamRepositoryImpl());

export const makeGetUserByIdUseCase = (): IGetUserByIdUseCase =>
  new GetUserByIdUseCase(new UserRepositoryImpl());

export const makeLinkPendingInvitationsUseCase =
  (): ILinkPendingInvitationsUseCase =>
    new LinkPendingInvitationsUseCase(new PlayerRepositoryImpl());

export const makeSearchUserUseCase = (): ISearchUserUseCase =>
  new SearchUserUseCase(new UserRepositoryImpl(), makeAuthorizationService());
