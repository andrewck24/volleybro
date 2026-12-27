import { TransientError } from "@/entities/errors";
import { connectToMongoDB } from "@/infrastructure/db/mongoose/connect-to-mongodb";
import { makeLinkPendingInvitationsUseCase } from "@/infrastructure/di/usecases";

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

  const linkUseCase = makeLinkPendingInvitationsUseCase();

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
