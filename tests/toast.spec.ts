import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";

const script = execFileSync(
  "bun",
  ["build", "tests/toast.fixture.tsx", "--target", "browser"],
  { encoding: "utf8", maxBuffer: 5_000_000 },
);
const css = readFileSync("dist/index.html", "utf8").match(
  /href="([^"]+\.css)"/,
)?.[1];
const html = `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="${css}"><div id="root"></div><script type="module" src="/toast-fixture.js"></script>`;

async function open(page: Page, width: number, search = "") {
  await page.setViewportSize({ width, height: 700 });
  await page.route(
    (url) => url.pathname === "/toast-fixture",
    (route) => route.fulfill({ contentType: "text/html", body: html }),
  );
  await page.route("**/toast-fixture.js", (route) =>
    route.fulfill({ contentType: "text/javascript", body: script }),
  );
  await page.goto(`/toast-fixture${search}`);
  await page.evaluate(() => document.fonts.ready);
}

const toasts = (page: Page) =>
  page.getByRole("region", { name: "Notifications" }).getByRole("dialog");

/** Every toast's box once nothing moves any more, front first. */
async function settled(page: Page) {
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map(({ finished }) => finished)),
  );
  return toasts(page).evaluateAll((all) =>
    all.map((toast) => {
      const { left, right, top, bottom, width, height } =
        toast.getBoundingClientRect();
      const content = toast.firstElementChild;
      return {
        left,
        right,
        top,
        bottom,
        width,
        height,
        isCut:
          content !== null &&
          (content.scrollWidth > content.clientWidth ||
            content.clientHeight > toast.clientHeight + 1),
      };
    }),
  );
}

for (const width of [320, 360, 390, 1200])
  test(`toasts fit a screen of ${width}px, one or several`, async ({
    page,
  }) => {
    await open(page, width);
    await page.getByRole("button", { name: "Long" }).click();
    const [one] = await settled(page);
    if (!one) throw new Error("No toast");
    expect(one.width).toBe(Math.min(360, width - 32));
    expect(one.left).toBeGreaterThanOrEqual(16);
    expect(width - one.right).toBe(width < 640 ? 16 : 32);
    expect(700 - one.bottom).toBe(width < 640 ? 16 : 32);
    expect(one.isCut).toBe(false);

    for (const name of ["Short", "Titled"])
      await page.getByRole("button", { name }).click();
    await expect(toasts(page)).toHaveCount(3);
    const pile = await settled(page);
    await toasts(page).first().hover();
    await expect
      .poll(async () => (await settled(page)).some(({ isCut }) => isCut))
      .toBe(false);
    const open3 = await settled(page);
    for (const box of [...pile, ...open3]) {
      expect(box.left).toBeGreaterThanOrEqual(16);
      expect(box.right).toBeLessThanOrEqual(one.right);
      expect(box.top).toBeGreaterThanOrEqual(0);
    }
    for (const [front, behind] of [
      [open3[0], open3[1]],
      [open3[1], open3[2]],
    ])
      expect(behind?.bottom).toBeLessThan(front?.top ?? 0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  });

test("a toast leaves a phone's Dock in reach", async ({ page }) => {
  await open(page, 390, "?dock");
  await page.getByRole("button", { name: "Long" }).click();
  const [box] = await settled(page);
  const dock = await page.locator('[data-slot="dock"]').boundingBox();
  expect(box?.bottom).toBeLessThan(dock?.y ?? 0);
  await page.setViewportSize({ width: 1200, height: 700 });
  const [wide] = await settled(page);
  expect(700 - (wide?.bottom ?? 0)).toBe(32);
});

test("the keyboard finds the button that closes a toast, and sees it", async ({
  page,
}) => {
  await open(page, 1200);
  await page.getByRole("button", { name: "Short" }).click();
  const [before] = await settled(page);
  await page.keyboard.press("F6");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  const close = page.getByRole("button", { name: "Close" });
  await expect(close).toBeFocused();
  await expect(close).toHaveCSS("opacity", "1");
  expect(await settled(page)).toEqual([before]);
  await page.keyboard.press("Enter");
  await expect(toasts(page)).toHaveCount(0);
});

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true, isMobile: true });

  test("the button shows, is 44px and makes no toast taller", async ({
    page,
  }) => {
    await open(page, 360);
    await page.getByRole("button", { name: "Short" }).tap();
    const [toast] = await settled(page);
    expect(toast?.height).toBe(54);
    const close = toasts(page).locator("button");
    await expect(close).toHaveCSS("opacity", "1");
    const box = await close.boundingBox();
    expect([box?.width, box?.height]).toEqual([44, 44]);
    await page.touchscreen.tap((box?.x ?? 0) + 22, (box?.y ?? 0) + 2);
    await expect(toasts(page)).toHaveCount(0);
  });
});
