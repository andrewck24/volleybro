import { TYPES } from "@/infrastructure/di/types";
import { Container } from "inversify";
import "reflect-metadata";

import { IGameRepository } from "@/applications/repositories/game.repository.interface";
import { IPlayerRepository } from "@/applications/repositories/player.repository.interface";
import { ITeamRepository } from "@/applications/repositories/team.repository.interface";
import { IUserRepository } from "@/applications/repositories/user.repository.interface";
import { IAuthenticationService } from "@/applications/services/auth/authentication.service.interface";
import { IAuthorizationService } from "@/applications/services/auth/authorization.service.interface";

import {
  GameRepositoryImpl,
  PlayerRepositoryImpl,
  TeamRepositoryImpl,
  UserRepositoryImpl,
} from "@/infrastructure/db/repositories";
import { AuthenticationService } from "@/infrastructure/services/auth/authentication.service";
import { AuthorizationService } from "@/infrastructure/services/auth/authorization.service";
import { MongooseTransactionRunner } from "@/infrastructure/db/transaction-runner.mongo";
import { ITransactionRunner } from "@/applications/services/transaction/transaction-runner.interface";

import { ChangeMatchResultUseCase } from "@/applications/usecases/game/change-match-result.usecase";
import { UpdateMatchInfoUseCase } from "@/applications/usecases/game/update-match-info.usecase";
import { ChangeScoringUseCase } from "@/applications/usecases/game/change-scoring.usecase";
import { ChangeSetResultUseCase } from "@/applications/usecases/game/change-set-result.usecase";
import { ChangeTargetScoreUseCase } from "@/applications/usecases/game/change-target-score.usecase";
import { CreateGameUseCase } from "@/applications/usecases/game/create-game.usecase";
import { CreateSetUseCase } from "@/applications/usecases/game/create-set.usecase";
import { FindGameSummariesUseCase } from "@/applications/usecases/game/find-game-summaries.usecase";
import { FindGameUseCase } from "@/applications/usecases/game/find-game.usecase";
import { RecordEntriesUseCase } from "@/applications/usecases/game/record-entries.usecase";
import { UpdateSetUseCase } from "@/applications/usecases/game/update-set.usecase";
import { AcceptInvitationUseCase } from "@/applications/usecases/player/accept-invitation.usecase";
import { CancelInvitationUseCase } from "@/applications/usecases/player/cancel-invitation.usecase";
import { CreateInvitationUseCase } from "@/applications/usecases/player/create-invitation.usecase";
import { CreatePlayerUseCase } from "@/applications/usecases/player/create-player.usecase";
import { GetPlayerUseCase } from "@/applications/usecases/player/get-player.usecase";
import { GetTeamPlayersUseCase } from "@/applications/usecases/player/get-team-players.usecase";
import { GetUserPlayersUseCase } from "@/applications/usecases/player/get-user-players.usecase";
import { LeaveTeamUseCase } from "@/applications/usecases/player/leave-team.usecase";
import { RejectInvitationUseCase } from "@/applications/usecases/player/reject-invitation.usecase";
import { RemovePlayerUseCase } from "@/applications/usecases/player/remove-player.usecase";
import { TransferOwnershipUseCase } from "@/applications/usecases/player/transfer-ownership.usecase";
import { UpdatePlayerInfoUseCase } from "@/applications/usecases/player/update-player-info.usecase";
import { UpdateRoleUseCase } from "@/applications/usecases/player/update-role.usecase";
import { CreateTeamUseCase } from "@/applications/usecases/team/create-team.usecase";
import { GetTeamUseCase } from "@/applications/usecases/team/get-team.usecase";
import { UpdateTeamUseCase } from "@/applications/usecases/team/update-team.usecase";
import { UpdateTeamLineupsUseCase } from "@/applications/usecases/team/update-team-lineups.usecase";
import { GetUserByIdUseCase } from "@/applications/usecases/user/get-user-by-id.usecase";
import { LinkPendingInvitationsUseCase } from "@/applications/usecases/user/link-pending-invitations.usecase";
import { SearchUserUseCase } from "@/applications/usecases/user/search-user.usecase";

const container = new Container();

container.bind<IUserRepository>(TYPES.UserRepository).to(UserRepositoryImpl);
container.bind<ITeamRepository>(TYPES.TeamRepository).to(TeamRepositoryImpl);
container.bind<IGameRepository>(TYPES.GameRepository).to(GameRepositoryImpl);
container
  .bind<IPlayerRepository>(TYPES.PlayerRepository)
  .to(PlayerRepositoryImpl);

container
  .bind<IAuthenticationService>(TYPES.AuthenticationService)
  .to(AuthenticationService);
container
  .bind<IAuthorizationService>(TYPES.AuthorizationService)
  .to(AuthorizationService);
container
  .bind<ITransactionRunner>(TYPES.TransactionRunner)
  .to(MongooseTransactionRunner);

container
  .bind<CreateTeamUseCase>(TYPES.CreateTeamUseCase)
  .to(CreateTeamUseCase);
container.bind<GetTeamUseCase>(TYPES.GetTeamUseCase).to(GetTeamUseCase);
container
  .bind<UpdateTeamUseCase>(TYPES.UpdateTeamUseCase)
  .to(UpdateTeamUseCase);
container
  .bind<UpdateTeamLineupsUseCase>(TYPES.UpdateTeamLineupsUseCase)
  .to(UpdateTeamLineupsUseCase);

container
  .bind<LinkPendingInvitationsUseCase>(TYPES.LinkPendingInvitationsUseCase)
  .to(LinkPendingInvitationsUseCase);
container
  .bind<SearchUserUseCase>(TYPES.SearchUserUseCase)
  .to(SearchUserUseCase);
container
  .bind<GetUserByIdUseCase>(TYPES.GetUserByIdUseCase)
  .to(GetUserByIdUseCase);

container.bind<FindGameUseCase>(TYPES.FindGameUseCase).to(FindGameUseCase);
container
  .bind<CreateGameUseCase>(TYPES.CreateGameUseCase)
  .to(CreateGameUseCase);
container
  .bind<FindGameSummariesUseCase>(TYPES.FindGameSummariesUseCase)
  .to(FindGameSummariesUseCase);
container.bind<CreateSetUseCase>(TYPES.CreateSetUseCase).to(CreateSetUseCase);
container.bind<UpdateSetUseCase>(TYPES.UpdateSetUseCase).to(UpdateSetUseCase);
container
  .bind<ChangeMatchResultUseCase>(TYPES.ChangeMatchResultUseCase)
  .to(ChangeMatchResultUseCase);
container
  .bind<ChangeSetResultUseCase>(TYPES.ChangeSetResultUseCase)
  .to(ChangeSetResultUseCase);
container
  .bind<UpdateMatchInfoUseCase>(TYPES.UpdateMatchInfoUseCase)
  .to(UpdateMatchInfoUseCase);
container
  .bind<ChangeScoringUseCase>(TYPES.ChangeScoringUseCase)
  .to(ChangeScoringUseCase);
container
  .bind<ChangeTargetScoreUseCase>(TYPES.ChangeTargetScoreUseCase)
  .to(ChangeTargetScoreUseCase);
container
  .bind<RecordEntriesUseCase>(TYPES.RecordEntriesUseCase)
  .to(RecordEntriesUseCase);

container
  .bind<CreateInvitationUseCase>(TYPES.CreateInvitationUseCase)
  .to(CreateInvitationUseCase);
container
  .bind<GetUserPlayersUseCase>(TYPES.GetUserPlayersUseCase)
  .to(GetUserPlayersUseCase);
container
  .bind<AcceptInvitationUseCase>(TYPES.AcceptInvitationUseCase)
  .to(AcceptInvitationUseCase);
container
  .bind<RejectInvitationUseCase>(TYPES.RejectInvitationUseCase)
  .to(RejectInvitationUseCase);
container
  .bind<GetTeamPlayersUseCase>(TYPES.GetTeamPlayersUseCase)
  .to(GetTeamPlayersUseCase);
container.bind<GetPlayerUseCase>(TYPES.GetPlayerUseCase).to(GetPlayerUseCase);
container
  .bind<CreatePlayerUseCase>(TYPES.CreatePlayerUseCase)
  .to(CreatePlayerUseCase);
container
  .bind<UpdateRoleUseCase>(TYPES.UpdateRoleUseCase)
  .to(UpdateRoleUseCase);
container
  .bind<UpdatePlayerInfoUseCase>(TYPES.UpdatePlayerInfoUseCase)
  .to(UpdatePlayerInfoUseCase);
container.bind<LeaveTeamUseCase>(TYPES.LeaveTeamUseCase).to(LeaveTeamUseCase);
container
  .bind<TransferOwnershipUseCase>(TYPES.TransferOwnershipUseCase)
  .to(TransferOwnershipUseCase);
container
  .bind<RemovePlayerUseCase>(TYPES.RemovePlayerUseCase)
  .to(RemovePlayerUseCase);
container
  .bind<CancelInvitationUseCase>(TYPES.CancelInvitationUseCase)
  .to(CancelInvitationUseCase);

export { container };
