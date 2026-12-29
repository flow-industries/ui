import { expect, type Page, test } from "@playwright/test";
import { openShowcase } from "./showcase";

/** Contrast of each text colour on the panel's fill, composited over `backdrop`. */
function contrasts(page: Page, backdrop: string) {
  return page.getByTestId(`glass-over-${backdrop}`).evaluate((panel, under) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("No 2d context");
    const luminance = (...layers: string[]) => {
      for (const layer of layers) {
        context.fillStyle = layer;
        context.fillRect(0, 0, 1, 1);
      }
      const [r = 0, g = 0, b = 0] = [
        ...context.getImageData(0, 0, 1, 1).data,
      ].map((value) => {
        const channel = value / 255;
        return channel <= 0.04045
          ? channel / 12.92
          : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const fill = luminance(under, getComputedStyle(panel).backgroundColor);
    return [...panel.children].map((text) => {
      const ink = luminance(getComputedStyle(text).color);
      return (Math.max(fill, ink) + 0.05) / (Math.min(fill, ink) + 0.05);
    });
  }, backdrop);
}

for (const theme of ["light", "dark"] as const) {
  test(`text on glass keeps 4.5:1 over black and white in ${theme}`, async ({
    page,
  }) => {
    await openShowcase(page, "components", theme);
    for (const backdrop of ["black", "white"]) {
      const measured = await contrasts(page, backdrop);
      expect(measured).toHaveLength(3);
      for (const contrast of measured) {
        expect(contrast).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
}

test("floating surfaces are glass", async ({ page }) => {
  await openShowcase(page, "components", "light");
  await expect(page.locator('nav[data-dock-layout="auto"]')).toHaveCSS(
    "backdrop-filter",
    /blur\(20px\)/,
  );
  await page.getByRole("button", { name: "Open Popover" }).click();
  await expect(page.locator('[data-slot="popover-content"]')).toHaveCSS(
    "backdrop-filter",
    /blur\(20px\)/,
  );
});

for (const feature of [
  { name: "prefers-reduced-transparency", value: "reduce" },
  { name: "prefers-contrast", value: "more" },
]) {
  test(`glass is solid under ${feature.name}: ${feature.value}`, async ({
    page,
  }) => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setEmulatedMedia", { features: [feature] });
    await openShowcase(page, "components", "light");
    const panel = page.getByTestId("glass-over-black");
    await expect(panel).toHaveCSS("backdrop-filter", "none");
    expect(
      await panel.evaluate(
        (element) =>
          getComputedStyle(element).backgroundColor ===
          getComputedStyle(document.body).backgroundColor,
      ),
    ).toBe(true);
  });
}
