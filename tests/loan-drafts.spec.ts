import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("loan drafts require consent, restore after reload and preserve stale-tab edits", async ({
  page,
  context,
}) => {
  await page.goto("/");
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
  await page.getByLabel("Drill", { exact: true }).check();
  await page.getByRole("button", { name: "Enable same-device drafts" }).click();
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
  await page.getByRole("button", { name: "Save current answers" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Snapshot saved" }),
  ).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Drill", { exact: true })).not.toBeChecked();
  await expect(
    page.getByRole("button", { name: "Save current answers" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Enable same-device drafts" }).click();
  await page
    .getByRole("button", { name: "Replace current answers with saved draft" })
    .click();
  await expect(page.getByLabel("Drill", { exact: true })).toBeChecked();
  await expect(
    page.getByRole("heading", { name: "Choose equipment" }),
  ).toBeFocused();

  const other = await context.newPage();
  await other.goto("/");
  await other
    .getByRole("button", { name: "Enable same-device drafts" })
    .click();
  await page.getByRole("button", { name: "Clear saved copy" }).click();
  await expect(
    page.getByText("No saved draft.", { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Drill", { exact: true })).toBeChecked();
  await other.getByRole("button", { name: "Save current answers" }).click();
  await expect(
    other.getByRole("status").filter({ hasText: "Another tab changed" }),
  ).toBeVisible();
  await other.getByRole("button", { name: "Check saved copy" }).click();
  await expect(
    other.getByText("No saved draft.", { exact: true }),
  ).toBeVisible();
  expect((await new AxeBuilder({ page: other }).analyze()).violations).toEqual(
    [],
  );
});

test("denied draft storage leaves loan navigation usable", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Blocked", "SecurityError");
      },
    });
  });
  await page.getByRole("button", { name: "Enable same-device drafts" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Storage is unavailable" }),
  ).toBeVisible();
  await page.getByLabel("Drill", { exact: true }).check();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Who is borrowing?" }),
  ).toBeFocused();
});

test("unreadable saved draft cannot be overwritten by the loan controls", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() =>
    localStorage.setItem(
      "formpath:equipment-loan:equipment-loan",
      "broken saved copy",
    ),
  );
  await page.getByRole("button", { name: "Enable same-device drafts" }).click();
  await expect(
    page.getByText("Saved storage cannot be read. It has been kept untouched."),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Save current answers" }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Clear saved copy" }),
  ).toBeDisabled();
  expect(
    await page.evaluate(() =>
      localStorage.getItem("formpath:equipment-loan:equipment-loan"),
    ),
  ).toBe("broken saved copy");
});
