import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
test.skip(
  !process.env.APPROVED_SCRIPTURE_SHA256 ||
    process.env.VITE_SUPABASE_URL !== "http://127.0.0.1:5173",
  "모의 Gateway 전용",
);
test("모의 저장소 · 빈칸 기록과 읽기 진도를 새로고침 및 두 번째 브라우저에서 복원", async ({
  browser,
}) => {
  const id = randomUUID();
  let state: unknown = null,
    version = 0;
  async function device() {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    await page.addInitScript(() =>
      sessionStorage.setItem("heaven.session.http://127.0.0.1:5173", "test"),
    );
    await page.route(
      "http://127.0.0.1:5173/functions/v1/gateway",
      async (route) => {
        const req = route.request().postDataJSON();
        let json: unknown = [];
        if (req.action === "me")
          json = { id, username: "student", role: "member" };
        if (req.action === "load") json = { state, version };
        if (req.action === "save") {
          expect(req.version).toBe(version);
          state = req.state;
          json = { version: ++version };
        }
        await route.fulfill({ json });
      },
    );
    await page.goto("/");
    await expect(page.getByText("동기화 완료")).toBeVisible();
    await page.getByRole("button", { name: "암송", exact: true }).click();
    return page;
  }
  const first = await device();
  await first.getByLabel("훈련 방식").selectOption("1");
  const click = (name: string) =>
    first.getByRole("button", { name, exact: true }).click();
  await click("청킹 도우미");
  await click("단계별 청킹 학습 시작");
  await click("읽기 완료");
  await click("소리 내어 읽기");
  await click("부분 빈칸");
  await first.getByLabel("빈칸 1", { exact: true }).fill("X");
  await click("빈칸 채점");
  await expect(first.getByText("동기화 완료")).toBeVisible();
  await first.reload();
  await expect(first.getByText("동기화 완료")).toBeVisible();
  const second = await device();
  for (const page of [first, second]) {
    await expect(page.locator(".coach")).toContainText("소리 내어 읽기 1/3회");
    await page.getByRole("button", { name: "부분 빈칸", exact: true }).click();
    await expect(page.getByLabel("빈칸 유형")).toHaveValue("나의 오답");
    await page.close();
  }
});
