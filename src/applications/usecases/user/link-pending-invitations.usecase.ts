import type { IPlayerRepository } from "@/applications/repositories/player.repository.interface";
import { normalizeEmail } from "@/entities/user";

export interface ILinkPendingInvitationsInput {
  email: string;
  userId: string;
}

export interface ILinkPendingInvitationsUseCase {
  execute(input: ILinkPendingInvitationsInput): Promise<number>;
}

export class LinkPendingInvitationsUseCase implements ILinkPendingInvitationsUseCase {
  constructor(private playerRepository: IPlayerRepository) {}

  async execute({
    email,
    userId,
  }: ILinkPendingInvitationsInput): Promise<number> {
    const count = await this.playerRepository.linkUserToInvitations(
      normalizeEmail(email),
      userId,
    );
    return count;
  }
}
