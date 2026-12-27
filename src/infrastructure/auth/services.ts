import type { IAuthenticationService } from "@/applications/services/auth/authentication.service.interface";
import type { IAuthorizationService } from "@/applications/services/auth/authorization.service.interface";
import {
  PlayerRepositoryImpl,
  UserRepositoryImpl,
} from "@/infrastructure/db/repositories";
import { AuthenticationService } from "@/infrastructure/services/auth/authentication.service";
import { AuthorizationService } from "@/infrastructure/services/auth/authorization.service";

export const makeAuthenticationService = (): IAuthenticationService =>
  new AuthenticationService(new UserRepositoryImpl());

export const makeAuthorizationService = (): IAuthorizationService =>
  new AuthorizationService(new PlayerRepositoryImpl());
