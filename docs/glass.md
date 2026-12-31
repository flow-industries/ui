# Glass

Interfaces have two layers. **Content** is flat and opaque and runs edge to edge. **Floating controls** sit above it on glass, so the content stays visible around and beneath them. `flow-glass` is that material, and it ships in `styles/base.css`.

`Dock`, `Popover`, `HoverCard`, `DropdownMenu`, `ContextMenu`, `Menubar`, `NavigationMenu`, `Select`, `Combobox`, `Sheet` and `Drawer` already use it. Reach for the class only when a floating control has no component, or for the one object on a [`Scene`](scene.md):

```tsx
<div className="flow-glass rounded-xl p-1">…</div>
```

## Rules

- **Controls only.** The one exception is the object a [`Scene`](scene.md) is about, such as a composer or a sign-in form over its picture. Cards, tables, page sections and backgrounds stay opaque. Dialogs, alert dialogs and toasts do too: they carry a decision or a message that must be read first.
- **Never glass inside glass.** A nested blur can't see past its parent. The Dock's rail labels are solid for this reason.
- **Add nothing to it.** The material brings its own edge, highlight and shadow: no border, `ring-*`, `shadow-*` or tint on top.
- **Concentric corners.** The glass's radius is its content's radius plus the padding between them.
- **Refraction is out.** `backdrop-filter: url()` only works in Chromium.

## The material

| Part | Token | Value |
| --- | --- | --- |
| Fill | `--glass` | The page background at 80% |
| Blur | | 20px, with saturation at 180% |
| Highlight | `--glass-highlight` | A 1px light line along the top |
| Edge | `--glass-edge` | A 1px hairline |
| Shadow | `--glass-shadow` | One soft shadow |

Inside glass, `--muted-foreground` and `--destructive` take stronger values (`--glass-muted-foreground`, `--glass-destructive`). At 80% every one of these text colours keeps 4.5:1 with solid black or solid white underneath; the page's own muted grey would fall to about 3.4:1. Keep that true when changing a token: `tests/glass.spec.ts` measures it.

The fill turns solid under `prefers-reduced-transparency`, under `prefers-contrast: more`, and where `backdrop-filter` isn't supported.

A consumer's own `bg-*`, `shadow-*` or `ring-*` class still wins, because `flow-glass` sits in the components layer.
