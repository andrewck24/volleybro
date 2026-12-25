"use client";
import { Button, Link, type ButtonProps } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogBody,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useHydrated } from "@/hooks/use-hydrated";
import { isStandalone } from "@/lib/pwa";
import { cn } from "@/lib/utils";
import { useEffect, useState } from "react";
import {
  RiAddBoxLine,
  RiArrowRightLine,
  RiCheckLine,
  RiShare2Line,
} from "react-icons/ri";

type Platform = "iOS" | "desktop" | "mobile";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type CTAButtonProps = Pick<ButtonProps, "size" | "className" | "children"> & {
  "data-testid"?: string;
};

export const CTAButton = ({
  className,
  children,
  ...props
}: CTAButtonProps) => {
  const label = children ?? "開始使用";
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstallable, setIsInstallable] = useState(false);
  const [platform] = useState<Platform>(() =>
    typeof window !== "undefined" ? checkPlatform() : "mobile",
  );
  const [isPwa] = useState<boolean>(() => isStandalone());
  const mounted = useHydrated();

  useEffect(() => {
    if (platform === "mobile") {
      const handleBeforeInstallPrompt = (e: Event) => {
        e.preventDefault();
        setDeferredPrompt(e as BeforeInstallPromptEvent);
        setIsInstallable(true);
      };

      window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);

      return () => {
        window.removeEventListener(
          "beforeinstallprompt",
          handleBeforeInstallPrompt,
        );
      };
    }
  }, [platform]);

  const handleInstallClick = async () => {
    if (platform === "mobile" && deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        await deferredPrompt.userChoice;

        setDeferredPrompt(null);
        setIsInstallable(false);
      } catch (error) {
        console.error("PWA installation failed:", error);
        setDeferredPrompt(null);
        setIsInstallable(false);
      }
    }
  };

  if (!mounted) {
    return (
      <Button
        {...props}
        variant="outline"
        className={cn(
          "border-0 bg-primary-foreground text-primary inset-ring-0",
          className,
        )}
        disabled
      >
        {label}
        <RiArrowRightLine />
      </Button>
    );
  }

  if (
    isPwa ||
    platform === "desktop" ||
    (platform === "mobile" && !isInstallable)
  ) {
    return (
      <Link
        {...props}
        href="/home"
        variant="outline"
        className={cn(
          "border-0 bg-primary-foreground text-primary inset-ring-0",
          className,
        )}
      >
        {label}
        <RiArrowRightLine />
      </Link>
    );
  }

  if (platform === "iOS") {
    return (
      <AlertDialog>
        <AlertDialogTrigger
          render={
            <Button
              {...props}
              variant="outline"
              className={cn(
                "border-0 bg-primary-foreground text-primary inset-ring-0",
                className,
              )}
            />
          }
        >
          {label}
          <RiArrowRightLine />
        </AlertDialogTrigger>
        <IOSInstallInstruction />
      </AlertDialog>
    );
  }

  return (
    <Button
      {...props}
      variant="outline"
      onClick={handleInstallClick}
      className={cn(
        "border-0 bg-primary-foreground text-primary inset-ring-0",
        className,
      )}
    >
      加入主畫面
    </Button>
  );
};

const IOSInstallInstruction = () => {
  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>將 VolleyBro 加入主畫面</AlertDialogTitle>
      </AlertDialogHeader>
      <AlertDialogBody>
        <AlertDialogDescription>
          只要幾個步驟，就能從主畫面直接開啟 VolleyBro。
        </AlertDialogDescription>
        <ul className="space-y-2 text-sm">
          <li className="flex items-center">
            <span className="w-4">1.</span>
            點選瀏覽器的分享
            <RiShare2Line className="inline-block size-5" />
            按鈕。
          </li>
          <li className="flex items-start">
            <span className="w-4">2.</span>
            選擇「加入主畫面
            <RiAddBoxLine className="inline-block size-5" />
            」。
          </li>
        </ul>
      </AlertDialogBody>
      <AlertDialogFooter>
        <AlertDialogAction>
          <RiCheckLine />
          完成
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
};

const checkPlatform = (): Platform => {
  const userAgent = navigator.userAgent.toLowerCase();

  if (/iphone|ipad|ipod/.test(userAgent)) {
    const match = userAgent.match(/version\/(\d+)/);
    if (match && parseInt(match[1] ?? "", 10) >= 15) {
      return "iOS";
    }
    return "desktop";
  }

  if (
    /windows nt/.test(userAgent) ||
    (/macintosh/.test(userAgent) && !/mobile/.test(userAgent)) ||
    (/linux/.test(userAgent) && !/android/.test(userAgent))
  ) {
    return "desktop";
  }

  return "mobile";
};
