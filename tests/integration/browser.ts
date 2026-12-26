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
    await login(second, name.toUpperCase(), pw);
    await expect(second.locator("html")).toHaveClass(/dark/);
    await expect(second.getByText("관리자 권한이 필요합니다.")).toBeVisible();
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
