import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import {
  readFileSync,
  writeFileSync,
  copyFileSync,
  readdirSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
export default defineConfig(({ mode, command }) => {
  const sha = process.env.APPROVED_SCRIPTURE_SHA256 || "";
  if (sha || mode === "production")
    execFileSync(process.execPath, ["scripts/verify-scripture.ts"], {
      stdio: "inherit",
    });
  if (mode === "production" || sha)
    execFileSync(
      process.execPath,
      [
        "scripts/verify-learning.ts",
        ...(mode === "production" ? ["--release"] : []),
      ],
      { stdio: "inherit" },
    );
  if (
    mode === "production" &&
    (!process.env.VITE_SUPABASE_URL?.startsWith("https://") ||
      !process.env.VITE_SUPABASE_PUBLISHABLE_KEY)
  )
    throw Error("Supabase 운영 공개 설정 누락");
  return {
    base: process.env.PAGES_BASE || "/",
    define: { __APPROVED__: JSON.stringify(sha) },
    plugins: [
      react(),
      tailwind(),
      {
        name: "offline-shell",
        closeBundle() {
          if (command !== "build") return;
          const assets = readdirSync("dist/assets").map((x) => "assets/" + x);
          const list = [
            "./",
            "index.html",
            "manifest.webmanifest",
            "icons/book.svg",
            "icons/192.png",
            "icons/512.png",
            ...assets,
          ];
          const sw = readFileSync("scripts/sw.js", "utf8");
          const version = createHash("sha256")
            .update(sw + list.join() + readFileSync("dist/index.html"))
            .digest("hex")
            .slice(0, 14);
          writeFileSync(
            "dist/sw.js",
            "const files=" +
              JSON.stringify(list) +
              ', version="' +
              version +
              '";\n' +
              sw,
          );
          copyFileSync("dist/index.html", "dist/404.html");
        },
      },
    ],
  };
});
