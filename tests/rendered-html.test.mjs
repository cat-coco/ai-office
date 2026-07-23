import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

const templateRoot = new URL("../", import.meta.url);

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost/", {
      headers: { accept: "text/html", host: "localhost" },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

test("server-renders the HIVE AI Office product", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>HIVE AI Office/);
  assert.match(html, /多智能体办公室/);
  assert.match(html, /给 Agent 团队下达目标/);
  assert.match(html, /模型中心/);
  assert.match(html, /HIVE Lead/);
  assert.match(html, /Nova/);
  assert.match(html, /Byte/);
  assert.match(html, /运行架构/);
  assert.doesNotMatch(html, /codex-preview|Your site is taking shape/);
});

test("includes employee configuration and direct task assignment", async () => {
  const [page, layout, css, packageJson, dispatchRoute, connectionRoute, officeTypes, openaiRuntime] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
    readFile(new URL("../app/api/dispatch/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/connection-test/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/lib/office-types.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/lib/openai-runtime.ts", import.meta.url), "utf8"),
  ]);

  assert.match(page, /^"use client";/);
  assert.match(page, /startCollaboration/);
  assert.match(page, /agentsForStage/);
  assert.match(page, /startGoal/);
  assert.match(page, /openAgentConfig/);
  assert.match(page, /assignmentTarget/);
  assert.match(page, /OpenAI API Key/);
  assert.match(page, /千问 API Key/);
  assert.match(page, /阿里云百炼/);
  assert.match(page, /hasBrowserOpenAIKey/);
  assert.match(page, /hasBrowserQwenKey/);
  assert.match(page, /testModelConnection/);
  assert.match(page, /千问 API Base URL/);
  assert.match(page, /HTTP \/ HTTPS 代理/);
  assert.match(layout, /HIVE AI Office/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /\.office-agent/);
  assert.match(dispatchRoute, /\.asTool\(/);
  assert.match(dispatchRoute, /webSearchTool/);
  assert.match(dispatchRoute, /codeInterpreterTool/);
  assert.match(dispatchRoute, /input\.modelConfig\.apiKey/);
  assert.match(dispatchRoute, /input\.modelConfig\.qwenApiKey/);
  assert.match(dispatchRoute, /DASHSCOPE_API_KEY/);
  assert.match(dispatchRoute, /modelProviderFor/);
  assert.match(dispatchRoute, /requiredProviders/);
  assert.match(dispatchRoute, /modelProvider: provider/);
  assert.match(connectionRoute, /client\.responses\.create/);
  assert.match(connectionRoute, /modelProviderFor/);
  assert.match(openaiRuntime, /DEFAULT_QWEN_BASE_URL/);
  assert.match(openaiRuntime, /network_timeout/);
  assert.match(openaiRuntime, /insufficient_quota/);
  assert.match(openaiRuntime, /ProxyAgent/);
  assert.match(officeTypes, /SKILL_LIBRARY/);
  assert.match(officeTypes, /qwen3\.7-plus/);
  assert.match(officeTypes, /providerLabel/);
  assert.match(packageJson, /@openai\/agents/);
  assert.match(packageJson, /cross-env/);
  assert.match(
    packageJson,
    /cross-env SITES_PREVIEW_NO_WORKER=1 WRANGLER_LOG_PATH=/,
  );
  assert.doesNotMatch(packageJson, /react-loading-skeleton/);
  await assert.rejects(access(new URL("../app/_sites-preview", import.meta.url)));
  await access(new URL(".openai/hosting.json", templateRoot));
  await access(new URL(".env.example", templateRoot));
});

test("routes Qwen connection checks to the Alibaba credential", async () => {
  const previousKey = process.env.DASHSCOPE_API_KEY;
  delete process.env.DASHSCOPE_API_KEY;
  try {
    const workerUrl = new URL("../dist/server/index.js", import.meta.url);
    workerUrl.searchParams.set("qwen-test", `${process.pid}-${Date.now()}`);
    const { default: worker } = await import(workerUrl.href);
    const response = await worker.fetch(
      new Request("http://localhost/api/connection-test", {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          host: "localhost",
        },
        body: JSON.stringify({
          apiKey: "",
          apiBaseUrl:
            "https://dashscope.aliyuncs.com/compatible-mode/v1",
          model: "qwen3.7-plus",
          requestTimeoutSeconds: 60,
        }),
      }),
      {
        ASSETS: {
          fetch: async () => new Response("Not found", { status: 404 }),
        },
      },
      {
        waitUntil() {},
        passThroughOnException() {},
      },
    );
    const result = await response.json();
    assert.equal(response.status, 400);
    assert.equal(result.code, "missing_qwen_api_key");
    assert.match(result.message, /千问 API Key/);
  } finally {
    if (previousKey) {
      process.env.DASHSCOPE_API_KEY = previousKey;
    } else {
      delete process.env.DASHSCOPE_API_KEY;
    }
  }
});

test("documents cross-platform local setup and runtime modes", async () => {
  const readme = await readFile(new URL("../README.md", import.meta.url), "utf8");

  assert.match(readme, /## Windows 运行/);
  assert.match(readme, /PowerShell 或 Windows Terminal/);
  assert.match(readme, /npm\.cmd run dev/);
  assert.match(readme, /## macOS 运行/);
  assert.match(readme, /## Linux 运行/);
  assert.match(readme, /## WSL2 运行/);
  assert.match(readme, /npm run dev:worker/);
  assert.match(readme, /npm run build/);
  assert.match(readme, /npm start/);
  assert.match(readme, /Copy-Item \.env\.example \.env\.local/);
  assert.match(readme, /OPENAI_API_KEY/);
  assert.match(readme, /DASHSCOPE_API_KEY/);
});
