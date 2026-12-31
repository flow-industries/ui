# AGENTS.md

Shared UI components and design system for Flow applications. Published as `@flow-industries/ui` on npm.

## Architecture

Ships raw TypeScript/TSX source — no build step. Consumers compile via their own Vite + Tailwind pipelines.

```
src/
  index.ts              <- cn utility, useIsMobile hook
  styles/
    tokens.css          <- Design tokens (@theme, :root, .dark)
    base.css            <- Tailwind imports + base layer + font import
    glass.css           <- flow-glass, the material of floating controls
    scene.css           <- Scene, the inset picture panel and its geometry
    fonts.css           <- @font-face declarations (Geist Sans, Mono)
  utils/cn.ts           <- clsx + tailwind-merge
  hooks/use-mobile.ts   <- Mobile detection hook
  loaders/              <- Loader + one Hairline figure per product (kernel vendored, MIT)
  focus/                <- Practice timer: session reducer, subject search, same-origin client, provider, panel. core.ts is the React-free entry
  webgl/                <- 3D scenes drawn in code: SceneCanvas, the TV, Pixel and VHS looks, GLSL pieces, VhsFilter for what sits above
  ink-underline/        <- Underlines that keep clear of descenders: canvas ink measurement, pen geometry, DOM controller
  components/
    logo.tsx            <- Flow logo + LogoSpinner
    icons.tsx           <- Social icons (X, Discord, GitHub, Bluesky)
    ui/                 <- 50+ components (including typography)
```

## Commands

```bash
bun run typecheck           # tsc --noEmit
bun run lint                # biome check
bun run check               # biome check --write (auto-fix lint + formatting)
```

### Before pushing: CI must pass

CI runs the shared quality gate (`flow-industries/lint` ts-check workflow): `bun run lint` and `bun run typecheck`. Both must be clean before every push — run them locally and fix everything they surface (`bun run check` auto-fixes most lint/format issues). Never push with a failing gate.

## Publishing

`@flow-industries/ui` publishes to npm **automatically on a version bump**. Change `version` in
`package.json`, open a PR, merge it — the push to `main` runs `.github/workflows/publish.yml`,
which publishes that exact version through npm trusted publishing (GitHub OIDC; there is no npm
token stored anywhere).

- **Never run `npm publish` by hand.** The workflow is the only publisher. A manual publish from a
  stale checkout is how you get `You cannot publish over the previously published versions`.
- **The version is the trigger, not the file.** Merging any other `package.json` change is a no-op:
  the workflow checks the registry first and skips a version that already exists.
- **Do not rename `publish.yml`.** npm authenticates the run against that exact filename, so it can
  only change if the trusted publisher on npmjs.com changes with it.
- **Automatic publishing does not remove the coordination.** Consumers pin a caret range, so a
  breaking change still needs every consumer bumped in the same pass — for example, moving
  `className` from the wrapper to the control required renaming three call sites in `talk` and
  `game` to `containerClassName`.

## Conventions

- No `@/` path aliases. All imports are relative within the package.
- Components use Base UI (`@base-ui/react`) primitives — not Radix UI.
- Use `render` prop (not `asChild`) for element composition.
- Borders use `--border-width` / `--border-width-focus` tokens.
- Square media (avatars, thumbnails) use `rounded-squircle`, never `rounded-full`: it is 50% where `corner-shape` is supported (the superellipse makes that a squircle) and 35% where it isn't, so the fallback is a rounded square instead of a circle. `rounded-full` stays for things that are genuinely round or pill-shaped (dots, switches, progress tracks).
- Inputs use `border-transparent bg-input` default, `focus-visible:border-focus` on focus.
- Size variants emit plain utility classes (via `cva`), never `data-[size=...]:h-*`. An attribute-scoped rule outranks a consumer's bare `className`, so their override lands in the stylesheet and silently loses the cascade.
- `className` styles the control a consumer can see — the `<input>`, `<select>`, or trigger — never a layout wrapper around it. A wrapper that exists to anchor an overlay (`native-select`'s chevron, `input-otp`'s slots) is reachable through a second prop (`containerClassName`), which is also where width, margin, and flex/grid placement belong.
- Interactive controls guarantee a 44px touch target with `pointer-coarse:min-h-11`. It is a floor on coarse pointers only — fine-pointer density is unchanged, and a consumer opting out needs the same variant (`pointer-coarse:min-h-0`).
- Floating controls sit on `flow-glass` (`src/styles/glass.css`, rules in `docs/glass.md`); content, dialogs and toasts stay opaque. Never add a border, ring or shadow to it, and never nest it.
- A screen set in a picture uses `Scene`, with `<Sidebar variant="plain">` where people have a list of their own things (`docs/scene.md`).
- A 3D scene is drawn in code with `src/webgl` (`docs/3d-scenes.md`): no 3D library, model or image files. `app/ridges-scene.ts` is the scene to start from. Each piece there exists because a shipped scene needed it; add the next one the same way, with what it taught in the guide.
- Call `program.activate()`, never `gl.useProgram`: the hooks lint rule takes it for a React hook.
- Label and field pairs follow `docs/fields.md`: `Field` with `FieldLabel`, medium label over regular text, and no size, weight or color classes on either.
- No focus rings — only border color changes for focus indication. Use `--focus` token (pink).
- Never use `transition-all` — specify exact properties (e.g. `transition-[color,background-color,border-color]`).
- Use animation tokens: `ease-(--ease-out)`, `ease-(--ease-out-expo)`, `ease-(--ease-spring)`.
- Accordion uses motion for animations, not CSS keyframes.
- Toast uses Base UI native Toast, not sonner.
- Drawer uses Base UI native Drawer, not vaul.
- Motion-based components (accordion, tabs, word-flash) respect `useReducedMotion()`.
- Page-level loading states use `Loader` from `@flow-industries/ui/loaders` with the product's figure, not full-page `Skeleton` layouts. Figures in `src/loaders/figures/` are written with the `hairline-create` skill (from `@lucasmarkes/hairline`) and kept in its format so they can be iterated there; `kernel.ts` is the package's kernel, unchanged. Biome skips both. Each figure's default export ends in `satisfies LoaderFigure`, so its literal infers the tuple types consumers need; `tsconfig.consumer.json` typechecks the loaders, `src/focus`, `src/webgl` and `src/ink-underline` under consumer-strict flags (`noUncheckedIndexedAccess` and friends), because ui ships source and consumers compile it with their own settings. A figure must loop on its own from the first frame and hold a composed rest pose under reduced motion.
- No sidebar-specific color tokens — sidebar uses `secondary`, `tertiary`, `foreground` directly.
