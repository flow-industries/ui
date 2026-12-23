import { useState } from "react";
import { hydrateRoot } from "react-dom/client";
import { Button } from "../src/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../src/components/ui/dropdown-menu";
import {
  Header,
  HeaderActions,
  HeaderBrand,
} from "../src/components/ui/header";
import { ProfilePill } from "../src/components/ui/profile-pill";

const accounts = [
  { username: "alice", image: "/avatar.svg" },
  { username: "long_account_name", image: "/failed-avatar.svg" },
];

interface AccountControlProps {
  username: string | null;
  onSwitch: (username: string) => void;
}

function AccountControl({ username, onSwitch }: AccountControlProps) {
  const account = accounts.find((entry) => entry.username === username);
  if (!account) return <Button variant="secondary">Sign in</Button>;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <ProfilePill
            aria-label={`Account menu for ${account.username}`}
            username={account.username}
            image={account.image}
          />
        }
      />
      <DropdownMenuContent>
        {accounts.map((entry) => (
          <DropdownMenuItem
            key={entry.username}
            onClick={() => onSwitch(entry.username)}
          >
            {entry.username}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function HeaderFixture() {
  const [username, setUsername] = useState<string | null>("alice");
  return (
    <>
      {(["Talk", "Time", "Status", "Industries", "Game", "UI"] as const).map(
        (label) => (
          <Header
            key={label}
            layout="product"
            aria-label={label}
            className={
              label === "Industries"
                ? "flex-wrap min-[360px]:flex-nowrap"
                : undefined
            }
          >
            <HeaderBrand
              label={label}
              render={
                label === "Talk" || label === "Industries" ? (
                  // biome-ignore lint/a11y/useAnchorContent: HeaderBrand injects the visible label through useRender
                  <a href="#account" aria-label={`${label} account`} />
                ) : undefined
              }
            />
            <HeaderActions
              className={
                label === "Industries"
                  ? "max-[359px]:w-full max-[359px]:justify-end"
                  : undefined
              }
            >
              <AccountControl username={username} onSwitch={setUsername} />
            </HeaderActions>
          </Header>
        ),
      )}
      <Button onClick={() => setUsername(null)}>Signed out</Button>
      <Button onClick={() => setUsername("alice")}>Restore</Button>
    </>
  );
}

if (globalThis.document) {
  const root = document.getElementById("root");
  if (root) hydrateRoot(root, <HeaderFixture />);
}
