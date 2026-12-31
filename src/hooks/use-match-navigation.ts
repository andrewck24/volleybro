import { overviewAddress, recordingAddress } from "@/lib/match-address";
import { useRouter } from "next/navigation";

export const useMatchNavigation = () => {
  const router = useRouter();

  return {
    openOverview: (gameId: string) => router.push(overviewAddress(gameId)),
    openRecording: (gameId: string, setIndex: number) =>
      router.push(recordingAddress(gameId, setIndex)),
  };
};
