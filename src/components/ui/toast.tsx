"use client";

import { Toast } from "@base-ui/react/toast";
import {
  CircleCheckIcon,
  InfoIcon,
  OctagonXIcon,
  TriangleAlertIcon,
  XIcon,
} from "lucide-react";
import type * as React from "react";

const toastManager = Toast.createToastManager();

type ToastData = {
  title?: string;
  description?: string;
  variant?: "default" | "success" | "error" | "warning" | "info";
};

function ToastProvider({ children }: { children: React.ReactNode }) {
  return (
    <Toast.Provider toastManager={toastManager} timeout={5000} limit={5}>
      {children}
      <Toast.Portal>
        <Toast.Viewport className="fixed right-4 bottom-(--flow-toast-bottom,2rem) z-[100] w-[min(360px,calc(100%-2rem))] sm:right-8">
          <ToastList />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}

function ToastList() {
  const { toasts } = Toast.useToastManager<ToastData>();

  return toasts.map((t) => {
    const variant = t.data?.variant ?? "default";
    const icon = {
      success: <CircleCheckIcon className="size-4 text-success" />,
      error: <OctagonXIcon className="size-4 text-destructive" />,
      warning: <TriangleAlertIcon className="size-4 text-orange" />,
      info: <InfoIcon className="size-4 text-blue" />,
      default: null,
    }[variant];

    const accent = {
      success: "var(--success)",
      error: "var(--destructive)",
      warning: "var(--color-orange)",
      info: "var(--color-blue)",
      default: null,
    }[variant];

    return (
      <Toast.Root
        key={t.id}
        toast={t}
        className="group pointer-events-auto absolute bottom-0 right-0 w-full select-none rounded-lg bg-background shadow-lg ring-[length:var(--border-width)] ring-primary/10 [--gap:0.75rem] [--height:var(--toast-frontmost-height,var(--toast-height))] [--offset-y:calc(var(--toast-offset-y)*-1+(var(--toast-index)*var(--gap)*-1)+var(--toast-swipe-movement-y,0px))] [--peek:0.75rem] [--scale:calc(max(0,1-(var(--toast-index)*0.1)))] [--shrink:calc(1-var(--scale))] z-[calc(1000-var(--toast-index))] h-[var(--height)] origin-bottom transition-[transform,scale,translate,opacity,height] duration-500 ease-(--ease-out-expo) [transform:translateX(var(--toast-swipe-movement-x,0px))_translateY(calc(var(--toast-swipe-movement-y,0px)-(var(--toast-index)*var(--peek))-(var(--shrink)*var(--height))))_scale(var(--scale))] data-expanded:h-[var(--toast-height)] data-expanded:[transform:translateX(var(--toast-swipe-movement-x,0px))_translateY(var(--offset-y))] data-starting-style:[transform:translateY(150%)] data-ending-style:opacity-0 data-ending-style:scale-95 data-ending-style:translate-y-4 before:pointer-events-none data-expanded:before:pointer-events-auto before:absolute before:inset-x-0 before:-top-[var(--gap)] before:h-[var(--gap)] before:content-['']"
        style={
          accent
            ? {
                backgroundColor:
                  variant === "success"
                    ? "var(--success-background)"
                    : undefined,
                backgroundImage:
                  variant === "success"
                    ? undefined
                    : `radial-gradient(circle at top left, color-mix(in oklch, ${accent} 10%, transparent) 0%, transparent 50%)`,
                boxShadow: `0 0 0 var(--border-width) color-mix(in oklch, ${accent} 25%, transparent), 0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)`,
              }
            : undefined
        }
      >
        <Toast.Content className="relative flex items-center gap-3 overflow-hidden p-4 transition-opacity duration-200 ease-(--ease-out) data-behind:pointer-events-none data-behind:opacity-0 data-expanded:pointer-events-auto data-expanded:opacity-100">
          {icon && <div className="shrink-0">{icon}</div>}
          <div className="min-w-0 flex-1 space-y-1 wrap-anywhere">
            {t.data?.title && (
              <Toast.Title className="text-sm font-medium tracking-tighter text-muted-foreground">
                {t.data.title}
              </Toast.Title>
            )}
            {t.data?.description && (
              <Toast.Description className="text-sm text-muted-foreground">
                {t.data.description}
              </Toast.Description>
            )}
          </div>
          <Toast.Close className="-my-1 flex size-6 shrink-0 items-center justify-center rounded-md border-[length:var(--border-width)] border-transparent text-muted-foreground opacity-0 outline-none transition-[opacity,scale,color,border-color] duration-150 ease-(--ease-out) hover:text-foreground focus-visible:border-focus focus-visible:opacity-100 group-hover:opacity-100 active:scale-95 pointer-coarse:-m-3.5 pointer-coarse:size-11 pointer-coarse:opacity-100">
            <XIcon className="size-3.5" />
            <span className="sr-only">Close</span>
          </Toast.Close>
        </Toast.Content>
      </Toast.Root>
    );
  });
}

function toast(titleOrDescription: string, opts?: { description?: string }) {
  if (opts?.description) {
    toastManager.add({
      data: {
        title: titleOrDescription,
        description: opts.description,
        variant: "default",
      },
    });
  } else {
    toastManager.add({
      data: { description: titleOrDescription, variant: "default" },
    });
  }
}

toast.success = (description: string) => {
  toastManager.add({ data: { description, variant: "success" } });
};

toast.error = (description: string) => {
  toastManager.add({ data: { description, variant: "error" } });
};

toast.warning = (description: string) => {
  toastManager.add({ data: { description, variant: "warning" } });
};

toast.info = (description: string) => {
  toastManager.add({ data: { description, variant: "info" } });
};

export { ToastProvider, toast };
