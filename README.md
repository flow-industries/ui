# Flow UI

Shared design system and component library for [Flow](https://flow.industries) applications.

Ships raw TypeScript source — no build step. Your Vite + Tailwind pipeline compiles it.

## Installation

```bash
bun add @flow-industries/ui
```

## Documentation

Full documentation at **[docs.flow.industries/en/ui](https://docs.flow.industries/en/ui)**.

- [Installation & setup](https://docs.flow.industries/en/ui/installation) — CSS imports, Tailwind config, source directive
- [Tokens](https://docs.flow.industries/en/ui/tokens) — every CSS custom property
- [Theming](https://docs.flow.industries/en/ui/theming) — light, dark, custom palettes
- [Typography](https://docs.flow.industries/en/ui/typography) — Geist families and scales
- [Branding](https://docs.flow.industries/en/ui/branding) — logo, logomark, social icons
- [Utilities](https://docs.flow.industries/en/ui/utilities) — `cn()`, `useIsMobile()`, shared patterns
- Components: [Buttons](https://docs.flow.industries/en/ui/components/buttons), [Forms](https://docs.flow.industries/en/ui/components/forms), [Layout](https://docs.flow.industries/en/ui/components/layout), [Navigation](https://docs.flow.industries/en/ui/components/navigation), [Overlays](https://docs.flow.industries/en/ui/components/overlays), [Feedback](https://docs.flow.industries/en/ui/components/feedback), [Data](https://docs.flow.industries/en/ui/components/data), [Effects](https://docs.flow.industries/en/ui/components/effects)

## Development

```bash
bun run dev   # landing page at localhost:5173
```

## Visual regression

CI screenshots the showcase (`#design`, `#showcases`, `#components` in light and dark) against
baselines committed under `tests/visual.spec.ts-snapshots/` and fails on any diff.

```bash
bun run build && bun run test   # compare against baselines (Linux only)
./scripts/update-snapshots.sh   # re-render baselines after an intended visual change (Docker)
```

Baselines are rendered on Linux inside the pinned Playwright image — a bare macOS run
diffs against them spuriously, so always update through the script (or grab the
`visual-diffs` artifact from a failed CI run to inspect changes).

## Accessibility

CI also runs axe (`tests/a11y.spec.ts`) over the same pages and themes, plus each
overlay in its open state, failing on serious/critical violations. Genuine findings get
fixed or filed against the UI-3 audit — see `knownViolations` in the spec for the
tracked exceptions; `allowlistedRules` is reserved for documented false positives.

```bash
bun run build && bunx playwright test tests/a11y.spec.ts
```

## License

MIT

## 3D scenes

`@flow-industries/ui/webgl` draws 3D scenes from code alone, with no 3D library
and no image or model files. `SceneCanvas` runs a scene, `SCENE_LOOKS` finishes
it as TV, Pixel or VHS, and the GLSL pieces build terrain and clouds. Start with
[docs/3d-scenes.md](docs/3d-scenes.md).

## Practice sessions

`@flow-industries/ui/focus` is an opt-in entry point for `FocusProvider`,
`FocusPanel`, `StudySubjectPicker`, and the hooks, types and client they use.
`@flow-industries/ui/focus/core` is the same without React components: the
types, `createPracticeClient`, the session reducer, subject search and the XP
estimate, for servers and tests.

The provider takes its data client as the `api` prop. `createPracticeClient`
calls `/api/practice/*` on the page's own origin, so the session cookie
identifies the person and the browser holds no token.

```tsx
import {
  createPracticeClient,
  FocusPanel,
  FocusProvider,
  useFocus,
} from "@flow-industries/ui/focus";

const api = createPracticeClient({ surface: "web" });

function Practice() {
  const focus = useFocus();
  return <FocusPanel focus={focus} surface="web" />;
}

<FocusProvider api={api} viewerId={accountId}>
  <Practice />
</FocusProvider>;
```

`baseUrl` replaces `/api/practice`, and `fetch` replaces the global one. Any
object implementing `FocusApi` works in place of the client.

| Method | Request |
| --- | --- |
| `catalog()` | `GET /actions` |
| `active()` | `GET /active`, `null` when idle |
| `start(request)` | `POST /start`; `409 {error: "active_session", active}` resolves as a value |
| `event(request)` | `POST /event` |
| `finish(request)` | `POST /finish` |
| `studyCatalog()` | `GET /catalog` |
| `subjects(options)` | `GET /subjects`, `?archived=1` to include archived ones |
| `createSubject(input)` | `POST /subjects` |
| `updateSubject(id, patch)` | `PATCH /subjects/:id` |
| `deleteSubject(id)` | `DELETE /subjects/:id` |
| `summary(range)` | `GET /summary?range=` |
| `sessions(options)` | `GET /sessions?subject=&before=&limit=` |
| `checkIns(options)` | `GET /check-ins?subject=&from=&to=` |
| `setCheckIn(id, date, input)` | `PUT /subjects/:id/check-ins/:date` |

Every other non-2xx answer throws `FocusRequestError` with `status` and
`reason`, the `error` code of the response body. `flowScore` and `xpGranted` may
be `null` when the server does not know them; the panel then shows time only.

Pass a stable account ID as `viewerId`, or `null` for an inert provider, which is
also right for guests. Account
changes clear session and subject state and discard old asynchronous responses.
The provider restores active sessions on mount and refreshes when the document
becomes visible. Outside a provider, hooks return an inert value.

`FocusPanel` accepts an explicit `focus` value, an optional `managementLink`, and
`text` as an injected `FocusText` translator. Use
`text={createFocusText(locale, messages)}` for locale and message overrides. The controlled `StudySubjectPicker`
accepts catalog/subjects, busy/error state, and pick/create callbacks; the host
owns requests when using it alone. Arrow keys navigate, Enter selects, and
Escape clears search or returns from a category. Private subject labels are
marked `data-user-content` and isolated for bidirectional text.

The showcase at `/#focus` provides account, delay, error, reload, and theme
controls with local fixture data. Run `bun run build` then
`bunx playwright test tests/focus.spec.ts` for recovery, privacy, keyboard and
failure checks.

## Underlines

`InkUnderline` draws the underlines of the links inside it with a round pen that
keeps the same distance from the letters on every side, and leaves out the
crumbs a browser keeps between two descenders.

```tsx
import { InkUnderline } from "@flow-industries/ui/components/ink-underline";

<InkUnderline render={<article />}>
  <p>Read the <a href="/guide" className="underline">typography guide</a>.</p>
</InkUnderline>;
```

`useInkUnderline(ref)` does the same for an element you already have. Both take:

| Option | Default | What it is |
| --- | --- | --- |
| `of` | `a[href]` | Which elements get the line, where CSS underlines them |
| `room` | `1.1` | Distance between the line and the ink, in times its thickness |
| `rewrite` | `true` | Write the line again on hover and keyboard focus |

Colour, style (`solid`, `dotted`, `wavy`), thickness and offset stay ordinary
`text-decoration` CSS. Without a thickness the line is as thick as the font's own
dash, and without an offset it sits by the font's descenders, so leave
`underline-offset-*` off unless you need it.

The words are set a second time on a hidden canvas, and the pixels below the
baseline say where the pen can't go. The line is the link's `::before`, cut to
shape with `clip-path`, so the text stays selectable and nothing moves. It needs
`base.css`, and follows changes to the text, column, font, zoom and theme by
itself. Reduced motion turns the rewriting off.

The browser's underline stays in print, in forced colours, before the script has
run, and for lines the pen can't draw: `double` and `dashed`, right-to-left or
vertical text, and links that already use `::before` or stretch over a card.

The approach is from Ryan's
[Underline](https://www.wheresryan.sh/defaults/underline); the code is our own.

## Packed package compatibility

`bun run test:package` packs the same `src` allowlist installed from npm and
installs it into disposable React 19.0.0 and 19.2.3 consumers with React Router
7.8.2, Vite 7.2.7 and Tailwind 4.1.18. Each consumer renders on the server,
builds browser assets, then hydrates in Chromium and exercises keyboard focus,
select/input rendering, button interaction and emitted CSS tokens. Install the
browser first with `bunx playwright install chromium`.

The check removes the component export and token stylesheet in the installed
copy and requires each broken build to fail, then restores the files and repeats
the successful browser check. PR CI and the publishing workflow both require
this gate. A new supported consumer configuration belongs in this matrix before
a release depends on it; incompatible changes require a coordinated package
version and consumer update. These checks use package imports, never source aliases.
