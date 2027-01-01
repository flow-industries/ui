import { House, Settings } from "lucide-react";
import { createRoot } from "react-dom/client";
import { Dock } from "../src/components/ui/dock";
import { ToastProvider, toast } from "../src/components/ui/toast";

const LONG =
  "That came too late or from another browser, so nothing changed. Start again here, or open did:plc:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa to see why.";

const hasDock = new URLSearchParams(location.search).has("dock");

const root = document.getElementById("root");
if (!root) throw new Error("No root");
createRoot(root).render(
  <ToastProvider>
    <main className="flex flex-wrap gap-2 p-4">
      <button type="button" onClick={() => toast.success("Saved")}>
        Short
      </button>
      <button type="button" onClick={() => toast.error(LONG)}>
        Long
      </button>
      <button
        type="button"
        onClick={() =>
          toast("Event created", { description: "Monday at 9:00" })
        }
      >
        Titled
      </button>
    </main>
    {hasDock && (
      <Dock
        items={[
          { label: "Home", icon: <House />, href: "#home", current: true },
          { label: "Settings", icon: <Settings />, href: "#settings" },
        ]}
      />
    )}
  </ToastProvider>,
);
