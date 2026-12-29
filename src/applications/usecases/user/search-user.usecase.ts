import type { IUserRepository } from "@/applications/repositories/user.repository.interface";
import type { IAuthorizationService } from "@/applications/services/auth/authorization.service.interface";
import type { Result } from "@/applications/types/result";
import {
  NotFoundError,
  ValidationError,
  CommonReason,
  PlayerReason,
} from "@/entities/errors";
import { normalizeEmail } from "@/entities/user";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ISearchUserInput {
  email: string;
  teamId: string;
  userId: string;
}

export type ISearchUserOutput = {
  id: string;
  name: string;
  image?: string;
};

export interface ISearchUserUseCase {
  execute(input: ISearchUserInput): Promise<Result<ISearchUserOutput>>;
}

export class SearchUserUseCase implements ISearchUserUseCase {
  constructor(
    private userRepository: IUserRepository,
    private authService: IAuthorizationService,
  ) {}

  async execute({
    email: rawEmail,
    teamId,
    userId,
  }: ISearchUserInput): Promise<Result<ISearchUserOutput>> {
    await this.authService.verifyIsTeamAdmin(teamId, userId);

    const email = normalizeEmail(rawEmail ?? "");
    if (!email || !EMAIL_REGEX.test(email)) {
      return {
        ok: false,
        error: new ValidationError(
          PlayerReason.INVALID_EMAIL,
          "Invalid email format",
        ),
      };
    }

    const user = await this.userRepository.findByEmail(email);

    if (!user) {
      return {
        ok: false,
        error: new NotFoundError(
          CommonReason.RESOURCE_NOT_FOUND,
          "User not found",
          "No user with the searched email",
        ),
      };
    }

    return {
      ok: true,
      value: {
        id: user.id,
        name: user.name,
        image: user.image,
      },
    };
  }
}
