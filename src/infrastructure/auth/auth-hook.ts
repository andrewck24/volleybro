import type { ILinkPendingInvitationsUseCase } from "@/applications/usecases/user/link-pending-invitations.usecase";
import { TransientError } from "@/entities/errors";
import { container } from "@/infrastructure/di/inversify.config";
import { connectToMongoDB } from "@/infrastructure/db/mongoose/connect-to-mongodb";
import { TYPES } from "@/infrastructure/di/types";

export async function handleUserCreated(user: {
  id: string;
  email: string;
}): Promise<void> {
  try {
    await connectToMongoDB();
  } catch (error) {
    console.error(
      `[Auth Hook] Failed to connect to MongoDB for user ${user.id}:`,
      error,
    );
  }

  const linkUseCase = container.get<ILinkPendingInvitationsUseCase>(
    TYPES.LinkPendingInvitationsUseCase,
  );

  try {
    const count = await linkUseCase.execute({
      email: user.email,
      userId: user.id,
    });
    if (count > 0) {
      console.log(
        `[Auth Hook] Linked ${count} pending invitation(s) for user ${user.id}`,
      );
    }
  } catch (firstError) {
    if (firstError instanceof TransientError) {
      console.warn(
        `[Auth Hook] Transient error linking invitations, retrying once...`,
      );
      try {
        const count = await linkUseCase.execute({
          email: user.email,
          userId: user.id,
        });
        if (count > 0) {
          console.log(
            `[Auth Hook] Linked ${count} pending invitation(s) for user ${user.id}`,
          );
        }
      } catch (retryError) {
        console.error(
          `[Auth Hook] Failed to link pending invitations for user ${user.id}:`,
          retryError,
        );
      }
    } else {
      console.error(
        `[Auth Hook] Failed to link pending invitations for user ${user.id}:`,
        firstError,
      );
    }
  }
}
