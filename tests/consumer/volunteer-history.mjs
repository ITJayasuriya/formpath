import assert from "node:assert/strict";
import { expect } from "@playwright/test";

// Runs against the same packed production Next server in each supported engine.
export async function verifyVolunteerHistory(page, url) {
  const base = `${url}/#/apply/repair-volunteer`;
  const heading = page.locator("#flow-heading");
  const navigation = page.getByRole("status", { name: "Volunteer navigation" });
  for (const target of [
    "review",
    "receipt",
    "step/availability",
    "step/skills",
    "step/missing",
    "step/%E0%A4%A",
  ]) {
    await page.goto(`${base}/${target}`);
    await expect(page).toHaveURL(`${base}/step/role`);
    await expect(heading).toBeFocused();
    await expect(navigation).toContainText("That page is unavailable");
    await expect(
      page.getByRole("button", { name: "Confirm change" }),
    ).toHaveCount(0);
  }
  await page.getByRole("radio", { name: "Repair items" }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(`${base}/step/skills`);
  const skills = page.getByLabel("Repair skills", { exact: true });
  await skills.fill("Synthetic history repairs");
  await page.goBack();
  await expect(page.getByRole("radio", { name: "Repair items" })).toBeChecked();
  await expect(heading).toBeFocused();
  await page.goForward();
  await expect(skills).toHaveValue("Synthetic history repairs");
  await page.goBack();
  await page.getByRole("radio", { name: "Welcome visitors" }).check();
  await page.goForward();
  await expect(page).toHaveURL(`${base}/step/availability`);
  await expect(navigation).toContainText("That page is unavailable");
  await expect(heading).toBeFocused();
  await page.getByRole("radio", { name: "Morning", exact: true }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page).toHaveURL(`${base}/review`);
  await expect(page.locator("dl")).not.toContainText(
    "Synthetic history repairs",
  );
  await page
    .getByRole("button", { name: "Change session", exact: true })
    .click();
  await expect(
    page.getByRole("radio", { name: "Morning", exact: true }),
  ).toBeFocused();
  await page.goBack();
  await expect(page).toHaveURL(`${base}/review`);
  await page.goForward();
  await expect(page).toHaveURL(`${base}/step/availability`);
  // History has a location, not the transient intent to return from review.
  await expect(page.getByRole("button", { name: "Continue" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Confirm change" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("radio", { name: "Repair items" }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(skills).toHaveValue("Synthetic history repairs");
  assert(!page.url().includes("Synthetic"));
  assert(
    !JSON.stringify(await page.evaluate(() => history.state)).includes(
      "Synthetic",
    ),
  );
  await page.reload();
  await expect(page).toHaveURL(`${base}/step/role`);
  await expect(
    page.getByRole("radio", { name: "Repair items" }),
  ).not.toBeChecked();
}
