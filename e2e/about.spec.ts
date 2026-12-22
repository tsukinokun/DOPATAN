import { expect, test } from "@playwright/test";
import { openHome } from "./helpers";

test("the about page is readable without the app data and leads to the game", async ({ page }) => {
  await page.goto("/about");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("TOEIC英単語");
  await expect(page.getByText("よくある質問")).toBeVisible();
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(1);
  await page.getByTestId("about-play").click();
  await expect(page).toHaveURL(/\/$/);
});

test("the home page links to the about page", async ({ page }) => {
  await openHome(page);
  const link = page.getByTestId("open-about");
  await link.scrollIntoViewIfNeeded();
  await link.click();
  await expect(page.getByTestId("about")).toBeVisible();
});

test("personal pages are kept out of search results", async ({ request }) => {
  const play = await (await request.get("/play")).text();
  expect(play).toContain('name="robots" content="noindex"');
  const about = await (await request.get("/about")).text();
  expect(about).not.toContain("noindex");
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("sitemap.xml");
});
