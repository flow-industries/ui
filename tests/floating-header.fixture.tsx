import { createRoot } from "react-dom/client";
import { Button } from "../src/components/ui/button";
import { FlowFooter } from "../src/components/ui/flow-footer";
import { FloatingHeader, HeaderBrand } from "../src/components/ui/header";
import {
  PageToolbar,
  PageToolbarButton,
  PageToolbarSearch,
} from "../src/components/ui/page-toolbar";
import { ProfilePill } from "../src/components/ui/profile-pill";

const params = new URLSearchParams(window.location.search);
const label = params.get("brand") ?? "Industries";
const username = params.get("user");
const button = params.get("button") ?? "Join";
const footer = params.get("footer");
const toolbar = params.get("toolbar");

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    footer ? (
      <FlowFooter status={footer !== "no-status"} statusApiUrl="" />
    ) : (
      <>
        <FloatingHeader
          brand={<HeaderBrand label={label} render={<a href="#home" />} />}
          end={
            username ? (
              <ProfilePill username={username} status="online" self />
            ) : (
              <Button variant="secondary">{button}</Button>
            )
          }
        />
        {toolbar && (
          <main className="px-4">
            <PageToolbar label="Find requests">
              <PageToolbarSearch
                aria-label="Search requests"
                placeholder="Search"
              />
              {toolbar.split(",").map((control) => (
                <PageToolbarButton key={control}>{control}</PageToolbarButton>
              ))}
            </PageToolbar>
            <p id="content">Requests</p>
          </main>
        )}
      </>
    ),
  );
}
