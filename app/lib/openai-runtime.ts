import OpenAI from "openai";
import {
  fetch as undiciFetch,
  ProxyAgent,
  type Dispatcher,
} from "undici";
import type { ModelProviderId } from "./office-types";

export const DEFAULT_API_BASE_URL = "https://api.openai.com/v1";
export const DEFAULT_QWEN_BASE_URL =
  "https://dashscope.aliyuncs.com/compatible-mode/v1";
export const DEFAULT_REQUEST_TIMEOUT_SECONDS = 180;

export type OpenAIErrorDetails = {
  code: string;
  message: string;
  status: number;
  retryable: boolean;
  requestId?: string;
};

function redactSecrets(value: string) {
  return value
    .replace(/sk-[A-Za-z0-9_-]{12,}/g, "[已隐藏的 API Key]")
    .slice(0, 500);
}

export function normalizeBaseURL(value?: string) {
  const raw = value?.trim() || DEFAULT_API_BASE_URL;
  const parsed = new URL(raw);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("API Base URL 必须使用 http:// 或 https://");
  }
  return raw.replace(/\/+$/, "");
}

export function normalizeProxyURL(value?: string) {
  if (!value?.trim()) return "";
  const parsed = new URL(value.trim());
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("代理地址必须使用 http:// 或 https://");
  }
  return value.trim().replace(/\/+$/, "");
}

export function createOpenAIClient({
  apiKey,
  baseURL,
  proxyURL,
  timeoutSeconds,
  maxRetries = 1,
}: {
  apiKey: string;
  baseURL?: string;
  proxyURL?: string;
  timeoutSeconds?: number;
  maxRetries?: number;
}) {
  const seconds = Math.min(
    600,
    Math.max(30, timeoutSeconds ?? DEFAULT_REQUEST_TIMEOUT_SECONDS),
  );
  const normalizedProxyURL = normalizeProxyURL(proxyURL);
  let dispatcher: Dispatcher | undefined;
  if (normalizedProxyURL) {
    dispatcher = new ProxyAgent(normalizedProxyURL);
  }

  const proxyFetch: typeof fetch | undefined = dispatcher
    ? async (input, init) => {
        const proxyOptions = {
          ...(init ?? {}),
          dispatcher,
        } as Parameters<typeof undiciFetch>[1];
        return (await undiciFetch(
          input as Parameters<typeof undiciFetch>[0],
          proxyOptions,
        )) as unknown as Response;
      }
    : undefined;

  const client = new OpenAI({
    apiKey,
    baseURL: normalizeBaseURL(baseURL),
    timeout: seconds * 1000,
    maxRetries,
    fetch: proxyFetch,
  });
  return {
    client,
    close: async () => {
      await dispatcher?.close();
    },
  };
}

export function classifyModelError(
  error: unknown,
  provider: ModelProviderId | "mixed" = "openai",
): OpenAIErrorDetails {
  const fallbackMessage =
    error instanceof Error ? redactSecrets(error.message) : "未知模型服务错误";
  const providerName =
    provider === "qwen"
      ? "阿里云百炼"
      : provider === "openai"
        ? "OpenAI"
        : "所选模型服务";
  const billingName =
    provider === "qwen"
      ? "阿里云百炼控制台"
      : provider === "openai"
        ? "OpenAI Platform"
        : "对应模型服务控制台";
  const requestId =
    error instanceof OpenAI.APIError && error.requestID
      ? error.requestID
      : undefined;

  if (error instanceof OpenAI.AuthenticationError) {
    return {
      code: "invalid_api_key",
      message: `${providerName} API Key 无效、已失效，或不属于当前地域的 API 服务。`,
      status: 401,
      retryable: false,
      requestId,
    };
  }
  if (error instanceof OpenAI.PermissionDeniedError) {
    return {
      code: "permission_denied",
      message: "API Key 没有所选模型或工具的访问权限。",
      status: 403,
      retryable: false,
      requestId,
    };
  }
  if (error instanceof OpenAI.NotFoundError) {
    return {
      code: "model_or_endpoint_not_found",
      message:
        `${providerName} API 地址不支持当前 Responses API，或所选模型不存在。请检查 Base URL、地域和模型。`,
      status: 404,
      retryable: false,
      requestId,
    };
  }
  if (error instanceof OpenAI.RateLimitError) {
    if (error.code === "insufficient_quota") {
      return {
        code: "insufficient_quota",
        message:
          `API 已连接且密钥被识别，但当前项目没有可用额度。请在${billingName}检查余额、额度和项目预算。`,
        status: 429,
        retryable: false,
        requestId,
      };
    }
    return {
      code: "rate_limit",
      message: "请求受到速率限制，请稍后重试或降低并发。",
      status: 429,
      retryable: true,
      requestId,
    };
  }
  if (
    error instanceof OpenAI.APIConnectionTimeoutError ||
    /request timed out|connect timeout|timed out|etimedout/i.test(
      fallbackMessage,
    )
  ) {
    return {
      code: "network_timeout",
      message:
        "无法连接模型服务：网络请求超时。请检查网络、代理或模型中心的 API Base URL；API Key 本身尚未得到验证。",
      status: 504,
      retryable: true,
      requestId,
    };
  }
  if (error instanceof OpenAI.APIConnectionError) {
    return {
      code: "network_connection_error",
      message:
        "无法连接模型服务。请检查当前网络能否访问 API Base URL，或填写可访问的兼容接口地址。",
      status: 502,
      retryable: true,
      requestId,
    };
  }
  if (error instanceof OpenAI.BadRequestError) {
    return {
      code: "invalid_model_request",
      message: `模型拒绝了请求：${fallbackMessage}`,
      status: 400,
      retryable: false,
      requestId,
    };
  }
  if (error instanceof OpenAI.APIError) {
    return {
      code: "openai_api_error",
      message: `${providerName}返回错误：${fallbackMessage}`,
      status: error.status ?? 502,
      retryable: Boolean(error.status && error.status >= 500),
      requestId,
    };
  }
  return {
    code: "agent_run_failed",
    message: fallbackMessage,
    status: 500,
    retryable: false,
  };
}

export const classifyOpenAIError = classifyModelError;
