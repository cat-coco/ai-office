import { z } from "zod";
import {
  classifyOpenAIError,
  createOpenAIClient,
  DEFAULT_API_BASE_URL,
  DEFAULT_QWEN_BASE_URL,
  DEFAULT_REQUEST_TIMEOUT_SECONDS,
} from "../../lib/openai-runtime";
import {
  MODEL_OPTIONS,
  modelProviderFor,
  type ModelId,
} from "../../lib/office-types";

export const runtime = "edge";

const modelIds = MODEL_OPTIONS.map((model) => model.id) as [
  ModelId,
  ...ModelId[],
];

const requestSchema = z.object({
  apiKey: z.string().trim().max(512).optional(),
  apiBaseUrl: z.string().trim().max(500).optional(),
  proxyUrl: z.string().trim().max(500).optional(),
  model: z.enum(modelIds),
  requestTimeoutSeconds: z
    .number()
    .int()
    .min(30)
    .max(600)
    .optional(),
});

export async function POST(request: Request) {
  let input: z.infer<typeof requestSchema>;
  try {
    input = requestSchema.parse(await request.json());
  } catch (error) {
    return Response.json(
      {
        ok: false,
        code: "invalid_connection_config",
        message: error instanceof Error ? error.message : "连接配置无效",
      },
      { status: 400 },
    );
  }

  const provider = modelProviderFor(input.model);
  const apiKey =
    input.apiKey ||
    (provider === "qwen"
      ? process.env.DASHSCOPE_API_KEY?.trim()
      : process.env.OPENAI_API_KEY?.trim());
  if (!apiKey) {
    return Response.json(
      {
        ok: false,
        code:
          provider === "qwen"
            ? "missing_qwen_api_key"
            : "missing_openai_api_key",
        message: `请先填写${
          provider === "qwen" ? "千问 API Key" : "OpenAI API Key"
        }。`,
      },
      { status: 400 },
    );
  }

  const startedAt = Date.now();
  let closeClient = async () => {};
  try {
    const runtime = createOpenAIClient({
      apiKey,
      baseURL:
        input.apiBaseUrl ||
        (provider === "qwen"
          ? DEFAULT_QWEN_BASE_URL
          : DEFAULT_API_BASE_URL),
      proxyURL: input.proxyUrl,
      timeoutSeconds: Math.min(
        45,
        input.requestTimeoutSeconds ?? DEFAULT_REQUEST_TIMEOUT_SECONDS,
      ),
      maxRetries: 0,
    });
    const { client } = runtime;
    closeClient = runtime.close;
    await client.responses.create({
      model: input.model,
      input: "只回复 OK",
      max_output_tokens: 32,
      store: false,
    });
    return Response.json({
      ok: true,
      code: "connection_ok",
      message: `连接成功，${
        provider === "qwen" ? "阿里千问" : "ChatGPT"
      }模型 ${input.model} 可以正常响应。`,
      latencyMs: Date.now() - startedAt,
    });
  } catch (error) {
    const details = classifyOpenAIError(error, provider);
    return Response.json(
      {
        ok: false,
        ...details,
        latencyMs: Date.now() - startedAt,
      },
      { status: details.status },
    );
  } finally {
    await closeClient().catch(() => undefined);
  }
}
