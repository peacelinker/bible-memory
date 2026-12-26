import { chromium } from "@playwright/test";
import { preview } from "vite";
import assert from "node:assert/strict";
const server = await preview({
  mode: "development",
  preview: { host: "127.0.0.1", port: 4199, strictPort: true },
});
const browser = await chromium.launch();
try {
  const p = await browser.newPage();
  const home = "http://127.0.0.1:4199" + (process.env.PAGES_BASE || "/");
  await p.goto(home);
  await p.evaluate(async () => {
    await navigator.serviceWorker.register("./sw.js");
    await navigator.serviceWorker.ready;
  });
  await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  await p.context().setOffline(true);
  await p.reload();
  await p.getByRole("button", { name: "성경", exact: true }).click();
  await p.getByRole("button", { name: "22장", exact: true }).click();
  if (process.env.APPROVED_SCRIPTURE_SHA256) {
    await p.locator("button.verse").first().waitFor();
    assert.equal(await p.locator("button.verse").count(), 21);
  } else await p.getByText("본문 검증 대기").waitFor();
  console.log("오프라인 캐시 및 본문 접근 정책 확인");
} finally {
  await browser.close();
  server.httpServer.close();
}
