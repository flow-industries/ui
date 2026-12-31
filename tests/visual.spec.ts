import { expect, test } from "@playwright/test";
import { hashes, openShowcase, themes } from "./showcase";

for (const hash of hashes) {
  for (const theme of themes) {
    test(`${hash} page in ${theme} theme`, async ({ page }) => {
      // The loaders animate from script, which `animations: "disabled"` cannot
      // stop; under reduced motion they hold their rest pose.
      if (hash === "components") {
        await page.emulateMedia({ reducedMotion: "reduce" });
      }
      await openShowcase(page, hash, theme);
      // Underlines are drawn once they come near the viewport.
      if (hash === "components") {
        const underlines = page.getByTestId("ink-underline-showcase");
        await underlines.scrollIntoViewIfNeeded();
        await expect(underlines.locator("[data-ink-underline]")).toHaveCount(5);
        await page.getByTestId("scene-canvas-demo").scrollIntoViewIfNeeded();
        await expect(
          page.locator('[data-slot="scene-canvas"] canvas'),
        ).toHaveAttribute("data-ready", "");
        await page.evaluate(() => window.scrollTo(0, 0));
      }
      await expect(page).toHaveScreenshot(`${hash}-${theme}.png`, {
        fullPage: true,
        animations: "disabled",
      });
    });
  }
}
