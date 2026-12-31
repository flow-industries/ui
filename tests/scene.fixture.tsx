import { PenLine } from "lucide-react";
import { createRoot } from "react-dom/client";
import { HeaderBrand } from "../src/components/ui/header";
import {
  Scene,
  SceneBar,
  SceneContent,
  SceneTitle,
} from "../src/components/ui/scene";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "../src/components/ui/sidebar";

const alone = new URLSearchParams(window.location.search).has("alone");

const scene = (
  <Scene image="/scene.webp" portraitImage="/scene-portrait.webp">
    <SceneBar>
      {!alone && <SidebarTrigger />}
      <HeaderBrand label="Post" />
    </SceneBar>
    <SceneContent>
      <SceneTitle>What’s on your mind?</SceneTitle>
      <div className="flow-glass h-40 rounded-3xl" data-testid="object" />
    </SceneContent>
  </Scene>
);

function Fixture() {
  if (alone) return scene;
  return (
    <SidebarProvider>
      <Sidebar variant="plain">
        <SidebarHeader>
          <HeaderBrand label="Post" />
          <SidebarTrigger />
        </SidebarHeader>
        <SidebarContent>
          <SidebarMenu>
            {["New post", "History"].map((name) => (
              <SidebarMenuItem key={name}>
                <SidebarMenuButton
                  size="comfortable"
                  isActive={name === "New post"}
                >
                  <PenLine />
                  <span>{name}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarContent>
        <SidebarFooter>Signed out</SidebarFooter>
      </Sidebar>
      <SidebarInset className="min-w-0">
        {scene}
        <textarea aria-label="Editor" className="absolute bottom-0 left-1/2" />
      </SidebarInset>
    </SidebarProvider>
  );
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<Fixture />);
