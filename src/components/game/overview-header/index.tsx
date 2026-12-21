"use client";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { RiArrowLeftSLine } from "react-icons/ri";

export const Header = ({ title, url }: { title: string; url: string }) => {
  const router = useRouter();

  return (
    <header className="fixed top-0 left-0 z-10 flex h-[calc(env(safe-area-inset-top)+var(--header-height))] w-full flex-row items-center justify-center gap-4 overscroll-none bg-background px-[5%] pt-[env(safe-area-inset-top)]">
      <Button onClick={() => router.push(url)} variant="glass" size="icon">
        <RiArrowLeftSLine />
      </Button>
      <h1 className="flex-1 text-[1.25rem]">{title}</h1>
    </header>
  );
};
