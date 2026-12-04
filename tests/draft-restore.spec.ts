import { expect, test } from "@playwright/test";

test("explicit draft reload restores RHF values, focus and history without autosaving edits", async ({
  page,
}) => {
  await page.goto("/tests/fixtures/draft-restore.html");
  const equipment = page.getByRole("textbox", { name: "Equipment" });
  await expect(equipment).toHaveValue("");
  await page.getByRole("button", { name: "Save synthetic fixture" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved fixture");
  await equipment.fill("unsaved edit");
  await page.reload();
  await expect(equipment).toHaveValue("");
  await page.getByRole("button", { name: "Restore saved answers" }).click();
  await expect(page.getByRole("heading", { name: "Review" })).toBeFocused();
  await expect(equipment).toHaveValue("drill");
  await expect(page).toHaveURL(/review$/);
  await equipment.fill("");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(
    page.getByRole("heading", { name: "equipment", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Restore saved answers" }).click();
  await expect(page.getByRole("heading", { name: "Review" })).toBeFocused();
  await expect(equipment).toHaveValue("drill");
});
