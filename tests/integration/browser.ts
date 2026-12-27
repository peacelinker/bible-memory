import { chromium, expect, type Page } from "@playwright/test";
import { createServer } from "vite";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";

export async function checkBrowsers(
  url: URL,
  key: string,
  admin: string,
  adminPassword: string,
) {
  assert.equal(url.hostname, "127.0.0.1");
  process.env.VITE_SUPABASE_URL = url.origin;
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = key;
  const server = await createServer({
    server: { host: "127.0.0.1", port: 5175, strictPort: true },
  });
  await server.listen();
  const browser = await chromium.launch();
  const root = "http://127.0.0.1:5175/";
  const name = "web_" + randomUUID().slice(0, 8),
    pw = randomUUID();
  async function login(p: Page, id: string, pass: string, signup = false) {
    await p.goto(root + "admin");
    if (signup) await p.getByText("새 계정 만들기").click();
    await p.locator("input[name=username]").fill(id);
    await p.locator("input[name=password]").fill(pass);
    if (signup) await p.locator("input[name=confirm]").fill(pass);
    await p.locator("form button.primary").click();
  }
  try {
    const first = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    const second = await browser.newPage();
    await login(first, name, pw, true);
    await expect(first.getByText("관리자 권한이 필요합니다.")).toBeVisible();
    await first.getByRole("button", { name: "설정", exact: true }).click();
    await first.context().setOffline(true);
    await first.getByText("다크 모드").click();
    await expect(first.getByRole("status")).toContainText("오프라인");
    await first.context().setOffline(false);
    await expect(first.getByRole("status")).toHaveText("동기화 완료");
    if (process.env.APPROVED_SCRIPTURE_SHA256) {
      const click = (name: string) =>
        first.getByRole("button", { name, exact: true }).click();
      await click("암송");
      await first.getByLabel("훈련 방식").selectOption("1");
      await click("청킹 도우미");
      await first.getByLabel("청킹 난이도").selectOption("fine");
      await click("부분 빈칸");
      await first.getByLabel("빈칸 1", { exact: true }).fill("X");
      const saved = first.waitForResponse(
        (response) =>
          response.url().endsWith("/functions/v1/gateway") &&
          response.request().method() === "POST" &&
          response.request().postDataJSON().state?.settings?.coach &&
          Object.values(
            response.request().postDataJSON().state.settings.coach,
          ).some((lesson) => !!(lesson as { drills?: unknown }).drills),
      );
      await click("빈칸 채점");
      assert.equal((await saved).status(), 200);
      await expect(
        first.getByText("동기화 완료", { exact: true }),
      ).toBeVisible();
    }
    await login(second, name.toUpperCase(), pw);
    await expect(second.locator("html")).toHaveClass(/dark/);
    await expect(second.getByText("관리자 권한이 필요합니다.")).toBeVisible();
    if (process.env.APPROVED_SCRIPTURE_SHA256) {
      await second.getByRole("button", { name: "암송", exact: true }).click();
      await expect(second.getByLabel("청킹 난이도")).toHaveValue("fine");
      await second
        .getByRole("button", { name: "부분 빈칸", exact: true })
        .click();
      await expect(second.getByLabel("빈칸 유형")).toHaveValue("나의 오답");
      console.log("Two-browser cloze progress restored.");
    }
    await second.getByRole("button", { name: "계정", exact: true }).click();
    await second.getByText("로그아웃").click();
    await expect(second.getByRole("heading", { name: "로그인" })).toBeVisible();
    await expect(second.locator("html")).not.toHaveClass(/dark/);
    await login(second, admin, adminPassword);
    await expect(second.getByText("천국고시 관리자")).toBeVisible();
    await expect(second.getByText("회원 현황", { exact: true })).toBeVisible();
    await second
      .getByRole("button", { name: "회원 관리", exact: true })
      .click();
    await expect(
      second.getByText(name, { exact: false }).first(),
    ).toBeVisible();
    console.log(
      "Two browsers, offline retry, admin page and logout checks passed",
    );
  } finally {
    await browser.close();
    await server.close();
  }
}
