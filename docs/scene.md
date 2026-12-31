# Scene

A screen with one thing to do, set in a picture: write a post, sign in, join a room. `Scene` is an inset panel, shaped like an old monitor's screen, that holds the picture, and one `flow-glass` object in the middle holds the task.

It is the second layout of a Flow app, not the default. Everything people scan or read (lists, tables, settings, articles) stays on a plain page with the [floating chrome](product-headers.md).

```tsx
import { Scene, SceneBar, SceneContent, SceneTitle } from "@flow-industries/ui/components/scene";

<Scene
  image="/studio.webp"
  portraitImage="/studio-portrait.webp"
  position="35% 58%"
  portraitPosition="50% 85%"
>
  <SceneBar><HeaderBrand label="Post" /></SceneBar>
  <SceneContent>
    <SceneTitle>What’s on your mind?</SceneTitle>
    <form className="flow-glass rounded-3xl p-5">…</form>
  </SceneContent>
</Scene>
```

## The panel

| Property | Standard |
| --- | --- |
| Gap | 10px on every side from 768px (`--flow-scene-inset`); below that the picture runs edge to edge |
| Shape | A tube: radii of 50% with `superellipse(5)`, tight squircle corners that run into the sides without a visible start. Without `corner-shape`, round corners of about the same size. Square on a phone |
| Beside an open sidebar | Plain round corners, `--radius-3xl` |
| Opening and closing | The shape, the gap and the sidebar move together, 450ms (`--flow-scene-duration`, `--flow-scene-ease`) |
| Top row | Inset 20px and 28px, or 2% of a very large panel, inside the tube's corners |
| Height | The window's, less the gaps. Longer content scrolls inside, over a still picture |
| Scrim | 22% black between the picture and everything on it (`--flow-scene-scrim`) |
| Content | One column of at most 44rem, centred a little above the middle |
| On the picture | White, in both themes. Everything else goes on the glass |
| Before the picture loads | `--scene`, a dark grey, so white text is readable from the first frame |
| Forced colours and print | No picture |

The tube cuts the corners off whatever reaches them. Keep content in `SceneBar` and `SceneContent`, which stay clear, and nothing the picture needs in its corners.

`SceneContent` places the column: `className` styles the column, `containerClassName` the room around it.

## The picture

- **Draw it for the app,** and leave the middle calm: the title and the glass sit there.
- **Two versions.** Landscape, and a portrait redrawn for a phone rather than cropped. Set `position` and `portraitPosition` to the part that must stay in view.
- **Dark where the title and the bar sit.** Measure white on the lightest patch behind them, scrim included: 4.5:1 for text, 3:1 for the title.
- **Local WebP files,** each under about 400 KB.

## With a sidebar

`<Sidebar variant="plain">` lies on the page's own background, with no edge or fill, and the panel gives up its gap on that side. Use it when people have a growing list of their own things: drafts, notes, rooms. An app with a few fixed places uses the `Dock` instead, never both.

```tsx
<SidebarProvider>
  <Sidebar variant="plain">
    <SidebarHeader><HeaderBrand label="Post" /><SidebarTrigger /></SidebarHeader>
    <SidebarContent>
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton size="comfortable" isActive><SquarePen /><span>New post</span></SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarContent>
    <SidebarFooter>…the profile…</SidebarFooter>
  </Sidebar>
  <SidebarInset>
    <Scene image="…">
      <SceneBar><SidebarTrigger /><HeaderBrand label="Post" /></SceneBar>
      …
    </Scene>
  </SidebarInset>
</SidebarProvider>
```

- **The sidebar carries the chrome:** the brand and its toggle at the top, the profile at the bottom. No `FloatingHeader` and no `Dock` beside it.
- **`SceneBar` stands in for it** while it is closed, and on a phone, where the sidebar is a drawer. It hides itself while the sidebar is open.
- **The app's other pages are flat:** the same sidebar and the same `SceneBar`, on the page's background, without a frame.
- **⌘B or Ctrl+B toggles it.** An editor that uses the key for bold keeps it, as long as it calls `preventDefault`.
- **Rows are `size="comfortable"`:** 44px with an 18px grey symbol.
