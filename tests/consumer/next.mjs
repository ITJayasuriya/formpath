import assert from "node:assert/strict";
import { verifyVolunteerHistory } from "./volunteer-history.mjs";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { chromium, firefox, webkit, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// Exercise the installed tarballs in a production Next server, not workspace aliases.
export async function verifyNext(directory, root) {
  const probe = createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  const server = spawn(
    join(directory, "node_modules/.bin/next"),
    ["start", "--hostname", "127.0.0.1", "--port", String(port)],
    {
      cwd: directory,
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let logs = "";
  server.stdout.on("data", (chunk) => {
    logs += chunk;
  });
  server.stderr.on("data", (chunk) => {
    logs += chunk;
  });
  const exited = once(server, "exit");
  const url = `http://127.0.0.1:${port}`;
  try {
    let response;
    for (let attempt = 0; attempt < 60; attempt++) {
      if (server.exitCode !== null) throw new Error(logs);
      try {
        response = await fetch(url, { signal: AbortSignal.timeout(5_000) });
        if (response.ok) break;
      } catch {
        /* wait for startup */
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    assert(response?.ok, logs);
    const html = await response.text();
    assert(html.includes('data-hydrated="false"'));
    assert(html.includes('name="role"'));
    assert(html.includes("Choose your role"));
    assert(html.includes("Enable same-device drafts"));
    assert(!html.includes("Save current answers"));
    assert(html.includes("Saved drafts require explicit restoration"));
    const engines = process.env.CI
      ? { chromium, firefox, webkit }
      : { chromium, webkit };
    for (const [name, engine] of Object.entries(engines)) {
      const browser = await engine.launch();
      try {
        const context = await browser.newContext({
          viewport: { width: 360, height: 800 },
        });
        const page = await context.newPage();
        const errors = [];
        page.on("pageerror", (e) => errors.push(e.message));
        page.on("console", (message) => {
          if (message.type() === "error") errors.push(message.text());
        });
        await verifyVolunteerHistory(page, url);
        await page.goto(url);
        await page.locator('[data-hydrated="true"]').waitFor();
        await page.getByRole("button", { name: "Continue" }).click();
        await expect(page.locator("#flow-errors")).toBeFocused();
        await page.getByRole("link", { name: "Choose or enter role." }).click();
        await expect(
          page.getByRole("radio", { name: "Repair items" }),
        ).toBeFocused();
        assert.deepEqual(
          (await new AxeBuilder({ page }).analyze()).violations,
          [],
        );
        mkdirSync(join(root, "test-results/volunteer"), { recursive: true });
        await page.screenshot({
          path: join(root, `test-results/volunteer/${name}-mobile-errors.png`),
          fullPage: true,
        });
        await page.getByRole("radio", { name: "Repair items" }).check();
        await page.getByRole("button", { name: "Continue" }).click();
        await expect(
          page.getByRole("heading", { name: "Your repair skills" }),
        ).toBeFocused();
        await page
          .getByLabel("Repair skills", { exact: true })
          .fill("Synthetic textile repairs");
        await page.getByRole("button", { name: "Continue" }).click();
        await page.getByRole("radio", { name: "Morning", exact: true }).check();
        await page.getByRole("button", { name: "Continue" }).click();
        await page
          .getByRole("button", { name: "Change role", exact: true })
          .click();
        await expect(
          page.getByRole("radio", { name: "Repair items" }),
        ).toBeFocused();
        await page.getByRole("radio", { name: "Welcome visitors" }).check();
        await page.getByRole("button", { name: "Confirm change" }).click();
        await expect(
          page.getByRole("heading", { name: "Review your volunteering" }),
        ).toBeFocused();
        await expect(page.locator("dl")).not.toContainText(
          "Synthetic textile repairs",
        );
        await expect(page.locator("dl")).toContainText("Morning");
        await page.setViewportSize({ width: 1365, height: 900 });
        await page.screenshot({
          path: join(root, `test-results/volunteer/${name}-desktop-review.png`),
          fullPage: true,
        });
        assert.deepEqual(
          (await new AxeBuilder({ page }).analyze()).violations,
          [],
        );
        await context.setOffline(true);
        await page
          .getByRole("button", { name: "Change session", exact: true })
          .click();
        await page
          .getByRole("radio", { name: "Afternoon", exact: true })
          .check();
        await page.getByRole("button", { name: "Confirm change" }).click();
        await expect(page.locator("dl")).toContainText("Afternoon");
        await page.setViewportSize({ width: 360, height: 800 });
        await page.evaluate(() => {
          document.documentElement.style.fontSize = "200%";
        });
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
          "200% mobile text must not overflow",
        );
        await context.setOffline(false);
        await page.reload();
        await expect(page).toHaveURL(
          `${url}/#/apply/repair-volunteer/step/role`,
        );
        await page.locator('[data-hydrated="true"]').waitFor();
        await expect(
          page.getByRole("radio", { name: "Welcome visitors" }),
        ).not.toBeChecked();
        // Consent and restore happen after hydration, never during SSR or reload.
        assert.equal(await page.evaluate(() => localStorage.length), 0);
        await page.getByRole("radio", { name: "Repair items" }).check();
        await page.getByRole("button", { name: "Continue" }).click();
        await page
          .getByLabel("Repair skills", { exact: true })
          .fill("Saved synthetic skills");
        const enable = page.getByRole("button", {
          name: "Enable same-device drafts",
        });
        await enable.focus();
        await page.keyboard.press("Enter");
        assert.equal(await page.evaluate(() => localStorage.length), 0);
        await page
          .getByRole("button", { name: "Save current answers" })
          .click();
        await expect(
          page.getByRole("status", { name: "Draft saving" }),
        ).toContainText("Snapshot saved");
        await page.reload();
        await expect(page).toHaveURL(
          `${url}/#/apply/repair-volunteer/step/role`,
        );
        await page.locator('[data-hydrated="true"]').waitFor();
        await expect(
          page.getByRole("radio", { name: "Repair items" }),
        ).not.toBeChecked();
        await expect(
          page.getByRole("button", { name: "Save current answers" }),
        ).toHaveCount(0);
        await enable.click();
        await page
          .getByRole("button", {
            name: "Replace current answers with saved draft",
          })
          .click();
        await expect(
          page.getByRole("heading", { name: "Your repair skills" }),
        ).toBeFocused();
        await expect(
          page.getByLabel("Repair skills", { exact: true }),
        ).toHaveValue("Saved synthetic skills");
        await expect(page).toHaveURL(
          `${url}/#/apply/repair-volunteer/step/skills`,
        );
        const other = await context.newPage();
        await other.goto(url);
        await other.locator('[data-hydrated="true"]').waitFor();
        await other
          .getByRole("button", { name: "Enable same-device drafts" })
          .click();
        await context.setOffline(true);
        await page.getByRole("button", { name: "Clear saved copy" }).click();
        await expect(
          page.getByRole("status", { name: "Draft saving" }),
        ).toContainText("Saved copy cleared");
        await expect(
          page.getByLabel("Repair skills", { exact: true }),
        ).toHaveValue("Saved synthetic skills");
        await other
          .getByRole("button", { name: "Save current answers" })
          .click();
        await expect(
          other.getByRole("status", { name: "Draft saving" }),
        ).toContainText("Another tab changed");
        await other.getByRole("button", { name: "Check saved copy" }).click();
        await expect(
          other.getByText("No saved draft.", { exact: true }),
        ).toBeVisible();
        await other.close();
        await context.setOffline(false);
        assert.deepEqual(
          (await new AxeBuilder({ page }).analyze()).violations,
          [],
        );
        for (const [label, width, fontSize] of [
          ["desktop", 1365, "100%"],
          ["mobile", 360, "100%"],
          ["mobile-large-text", 360, "200%"],
        ]) {
          await page.setViewportSize({ width, height: 900 });
          await page.evaluate((size) => {
            document.documentElement.style.fontSize = size;
          }, fontSize);
          assert(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
            `${label} drafts overflow`,
          );
          await page.screenshot({
            path: join(
              root,
              `test-results/volunteer/${name}-${label}-drafts.png`,
            ),
            fullPage: true,
          });
        }
        assert.deepEqual(errors, [], `${name}: hydration/browser errors`);
        console.log(
          `Packed Next ${name}: SSR, hydration, focus, branch review, consent, draft reload/restore, offline clear and stale-tab conflict passed`,
        );
      } finally {
        await browser.close();
      }
    }
  } finally {
    server.kill("SIGTERM");
    await exited;
  }
}
