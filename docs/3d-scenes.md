# 3D scenes

A place drawn in code: mountains, clouds, water, a night sky. `@flow-industries/ui/webgl` runs it, finishes it, and has the pieces to build it from. The home page of [flow.industries](https://flow.industries) is the reference: snow ranges above a sea of clouds, in about 10 KB, with no 3D library, model or image files.

Use one where a page has a single thing to do or show and room to spare: a start screen, a landing page, a room. Everything people scan or read stays on a plain page. For a drawn picture instead of a moving place, use [`Scene`](scene.md).

## Start

Copy [`app/ridges-scene.ts`](../app/ridges-scene.ts), the smallest useful scene, and change its shader. It is live at [ui.flow.industries](https://ui.flow.industries/#components) under "3D scene".

```tsx
import { SceneCanvas, VhsFilter, vhsFilter } from "@flow-industries/ui/webgl";
import { createRidges } from "./ridges-scene";

<div className="relative h-svh overflow-hidden rounded-3xl bg-linear-to-b from-(--sky-top) to-(--sky-low)">
  <SceneCanvas scene={createRidges} look="vhs" className="absolute inset-0" />
  <VhsFilter />
  <div className="relative" style={{ filter: vhsFilter }}>…text and controls…</div>
</div>
```

A scene is a function that takes a canvas and the first look, and returns `isReady`, `resize` and `draw`, or `null` where the graphics card can't. `draw` gets a `SceneMoment`: where the camera looks, the time, how far into night it is, how far the camera still has to come.

`SceneCanvas` does the rest, so don't write it again:

- waits for the shaders to compile in the background, then fades in over the CSS sky
- follows the mouse, eased, and the page's `.dark` class, fading between day and night
- pauses out of view, and draws fewer pixels on a device that can't keep up
- holds a single frame under reduced motion (`isStill`: refine that frame, as no other follows)
- never restarts when the page renders again
- moves the camera to another `place`, eased

## Looks

A look is one more shader over the finished picture. It hides the clean edges that give 3D away, and it is cheap: most of them need fewer pixels than the clean picture.

| Look | What it does | Good for | Watch out |
| --- | --- | --- | --- |
| `vhs` | Color bleeds sideways, lines slip, grain, a soft ripple drifts through | The default. Keeps the most of the landscape and the calmest ground for text | Keep the ripple a ripple. A band of white static pulls the eye on every pass |
| `tv` | Scanlines, color stripes, a slight bulge, darker corners | Bold, retro screens with little text | Its stripes need two pixels per CSS pixel; small text on it is hard to read |
| `pixel` | Pixels of 4 CSS px, few brightness steps, dithered | Games and playful screens. By far the cheapest | Step the brightness only. Stepping the colors as well turns skies into blotches |
| `clean` | Nothing | Judging the scene itself | If it looks fake here, fix the scene, not the look |

Pick one per page. To compare them, switch `look` on a branch and delete the switch before merging.

**Treat what sits above the same way.** Sharp text and icons over a worn picture look pasted on. `VhsFilter` gives them the same bleed, slip and grain. Put `vhsFilter` on each group (logo, title, controls), as tight around it as possible: its cost is its area. An element with a filter flattens its own 3D transforms, so set it on the element with `perspective`, not on the one with `preserve-3d`. There is no filter for `tv` and `pixel` yet.

To add a look, write a fragment shader against `picture`, `seconds`, `night` and `dots` in `src/webgl/looks.ts`, and measure in CSS pixels (`size = textureSize / dots`) so it looks the same on every screen.

## Moving the camera

A page can have more than one view of the same place, instead of a scroll. Give `SceneCanvas` a `place`, such as 0 for the first view and 1 for the second. The camera eases there in about two seconds, can turn around halfway, and jumps under reduced motion. The scene reads `moment.place` and decides what it means:

```ts
const eye = [x * 0.4 + place * 4, y * 0.2 + place * 6, place * -30];
const level = -0.17 * (1 - place) + 0.5 * place; // where the horizon stands, from -1 to 1
```

- **Go somewhere.** Travel forward, rise and tip down together: near clouds slide past and the summit grows. A pan alone looks like a picture being dragged.
- **Keep the horizon in both views,** or the second one loses the place.
- **Calm ground for each view:** the sky or the clouds behind the text, the subject to one side.
- **Move the page's content with it,** by CSS, in 1.5s with `cubic-bezier(0.3, 0, 0.1, 1)`. What leaves passes over the camera and grows; what arrives comes from the horizon's side and is smaller. Hide the view that is away with `visibility`, so nobody tabs into it.
- **The wheel, a swipe and the scroll keys** choose a view rather than drag the camera. Add a button that does the same, and with `@media (scripting: none)` stack the views on a page that scrolls.

## Pieces

| Export | Use |
| --- | --- |
| `NOISE`, `CREST` | Value noise, and ridges for mountain ranges |
| `GULLIES` | Erosion: stripes that run down the slope they are given |
| `createGrain` | One 512 px tile of rough stone, drawn by the graphics card. Height, cracks and slope |
| `createCloudNoise` | A 64³ block of cloud to march through |
| `TONE` | Linear light to screen color |
| `createFinish` | The look pass for your own renderer |
| `createProgram`, `areCompiled`, `createTexture`, `createTarget`, `drawScreen` | The WebGL plumbing |
| `runScene` | What `SceneCanvas` uses, for a page without React |

## What makes it look real

- **Distance does more than detail.** A few mountains close by look like models on a table. Push everything four times further away, let ranges overlap to the horizon, and the same noise reads as kilometres.
- **Never place shapes.** Cones and hand-placed peaks show at once. Grow the land from noise everywhere, cut a winding valley through it for the content, then raise one summit.
- **One light, from the side.** A low, warm sun against cool, lavender shadows shows every slope. Light from behind the camera flattens everything. Warm and cool should differ in color more than in brightness.
- **Air in two steps.** Haze goes to the sky's middle color first and to the horizon's color last. Each range then sits a step paler than the one in front.
- **Hide where things end.** The line where a model meets the ground gives it away. Put mist at the feet of far land, and let clouds fade where they touch it.
- **One texture, three sizes.** Repeat a single rough tile at large, middle and small scale, in color and in the slope that light sees. Subtract its own blur so it doesn't tint. Bare surfaces look like plastic however good the light is.
- **Slope decides the material:** snow lies where it is flat, rock shows where it is steep.
- **Erosion:** add about 8 octaves of `GULLIES`, each half as strong and twice as fine, and follow the slope so far. Rounded ridges (`CREST`) keep the gullies from tearing.

## Keep it minimal

- One subject, one light, one kind of weather. The first mountain version had a meadow, flowers, fireflies and high clouds, and lost them all.
- The middle is calm, because the content sits there. The subject stands to one side.
- Detail comes from light and texture, not from more objects.
- A tall window gets its own composition: a lower horizon and smaller mountains, not a crop.
- Day and night are the same place. Only the light, the sky and the stars change.

## Fast

- **Budget:** 12 KB gzipped for the scene, ready within half a second, 60 frames a second at two pixels per CSS pixel, no layout shift.
- **Bake once, draw little.** Terrain, its shadows and its textures are drawn into textures on the first frame. Each frame only draws land, sky and clouds.
- **Store land as the camera sees it:** rows by the logarithm of distance, so far land gets as many texels per pixel as near land.
- **Clouds** take about 44 steps a ray at half size. Shift the steps each frame and average with the frames before; move the old frame with the camera or it smears.
- **Past the last step, paint.** Far clouds are flat to the eye, so a textured plane will do.
- **CSS paints the sky first,** in the scene's own colors for both themes. It is also what remains without WebGL.

## Traps

- **Reading depth back:** the depth texture is 0 to 1, clip space is -1 to 1. Getting this wrong draws clouds in front of the land they are behind.
- **A texture can't be read and written at once.** Unbind it before drawing into it.
- **`EXT_color_buffer_float`** is needed for float textures you draw into. Return `null` without it.
- **Macro parameters named `x`, `y` or `r`** replace `.x`, `.y` and `.r` inside the macro.
- **A scene has a front.** Check what the camera can see from every place: land may end behind the first one, and clouds nearer than their first step are cut off, so rise before looking down.
- **`gl.useProgram`** fails the React hooks lint. Use `program.activate()`.
- **A new scene function on every render** starts the scene again. Define it outside the component.
- **State that changes on hover** must not reach the scene. Move things with the scene in `onDraw`, through CSS variables and from `gaze`: `x` and `y` drift on their own, and controls must rest when the mouse does.

## Before it ships

- Look at it in `clean` first, small, in both themes, at 1440×900, 390×844 and 320×568.
- Contrast of every label against the lightest patch behind it, with the look on: 4.5:1 for text, 3:1 for large text.
- Sweep the mouse over every control: nothing restarts.
- Reduced motion, no WebGL, no JavaScript, and the theme changing while it is open.
- Frame times at two pixels per CSS pixel, Safari, and a real phone.
