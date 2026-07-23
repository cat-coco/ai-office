import {
  Agent,
  codeInterpreterTool,
  type ModelProvider,
  OpenAIProvider,
  Runner,
  webSearchTool,
} from "@openai/agents";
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
  type AgentRuntimeConfig,
  type DispatchEvent,
  type DispatchRequest,
  type ModelId,
  type ModelProviderId,
} from "../../lib/office-types";

export const runtime = "edge";

const modelIds = MODEL_OPTIONS.map((model) => model.id) as [
  ModelId,
  ...ModelId[],
];

const skillSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(40),
  description: z.string().min(1).max(600),
  kind: z.enum(["prompt", "web_search", "code_interpreter"]),
  enabled: z.boolean(),
  custom: z.boolean().optional(),
});

const agentSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(1).max(30),
  role: z.string().min(1).max(40),
  task: z.string().min(1).max(800),
  instructions: z.string().min(1).max(4000),
  model: z.union([z.enum(modelIds), z.literal("inherit")]),
  skills: z.array(skillSchema).max(16),
});

const requestSchema = z.object({
  goal: z.string().min(2).max(4000),
  assignedAgentId: z.number().int().positive().nullable(),
  agents: z.array(agentSchema).min(1).max(12),
  modelConfig: z.object({
    apiKey: z.string().trim().max(512).optional(),
    apiBaseUrl: z.string().trim().max(500).optional(),
    qwenApiKey: z.string().trim().max(512).optional(),
    qwenBaseUrl: z.string().trim().max(500).optional(),
    proxyUrl: z.string().trim().max(500).optional(),
    requestTimeoutSeconds: z
      .number()
      .int()
      .min(30)
      .max(600)
      .optional(),
    supervisorModel: z.enum(modelIds),
    defaultAgentModel: z.enum(modelIds),
    reasoningEffort: z.enum(["none", "low", "medium", "high"]),
  }),
});

function safeToolName(agent: AgentRuntimeConfig) {
  const roleFallback = `agent_${agent.id}`;
  const normalized = agent.name
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return `ask_${normalized || roleFallback}_${agent.id}`.slice(0, 64);
}

function toolsFor(agent: AgentRuntimeConfig) {
  const tools = [];
  const enabledKinds = new Set(
    agent.skills.filter((skill) => skill.enabled).map((skill) => skill.kind),
  );
  if (enabledKinds.has("web_search")) {
    tools.push(webSearchTool({ searchContextSize: "medium" }));
  }
  if (enabledKinds.has("code_interpreter")) {
    tools.push(codeInterpreterTool());
  }
  return tools;
}

function skillPrompt(agent: AgentRuntimeConfig) {
  const enabled = agent.skills.filter((skill) => skill.enabled);
  if (!enabled.length) return "你当前没有启用额外 Skill，只完成职责范围内的基础任务。";
  return enabled
    .map(
      (skill, index) =>
        `${index + 1}. ${skill.name}：${skill.description}${
          skill.kind === "web_search"
            ? "；需要最新事实时必须使用 Web Search 并标明来源"
            : skill.kind === "code_interpreter"
              ? "；需要计算、代码或数据验证时优先使用 Code Interpreter"
              : ""
        }`,
    )
    .join("\n");
}

function textEvent(event: DispatchEvent) {
  return `${JSON.stringify(event)}\n`;
}

export async function POST(request: Request) {
  let input: DispatchRequest;
  try {
    input = requestSchema.parse(await request.json()) as DispatchRequest;
  } catch (error) {
    return Response.json(
      {
        error: error instanceof Error ? error.message : "任务配置格式无效",
        code: "invalid_request",
      },
      { status: 400 },
    );
  }

  const callableAgents = input.assignedAgentId
    ? input.agents.filter((agent) => agent.id === input.assignedAgentId)
    : input.agents;
  if (!callableAgents.length) {
    return Response.json(
      {
        error: "指定的员工不存在或已被移除。",
        code: "assigned_agent_not_found",
      },
      { status: 400 },
    );
  }

  const requiredModels = [
    input.modelConfig.supervisorModel,
    ...callableAgents.map((agent) =>
      agent.model === "inherit"
        ? input.modelConfig.defaultAgentModel
        : agent.model,
    ),
  ];
  const requiredProviders = new Set<ModelProviderId>(
    requiredModels.map(modelProviderFor),
  );
  const providerConfigs: Record<
    ModelProviderId,
    { apiKey: string; baseURL: string }
  > = {
    openai: {
      apiKey:
        input.modelConfig.apiKey?.trim() ||
        process.env.OPENAI_API_KEY?.trim() ||
        "",
      baseURL: input.modelConfig.apiBaseUrl || DEFAULT_API_BASE_URL,
    },
    qwen: {
      apiKey:
        input.modelConfig.qwenApiKey?.trim() ||
        process.env.DASHSCOPE_API_KEY?.trim() ||
        "",
      baseURL: input.modelConfig.qwenBaseUrl || DEFAULT_QWEN_BASE_URL,
    },
  };

  for (const providerId of requiredProviders) {
    if (!providerConfigs[providerId].apiKey) {
      const isQwen = providerId === "qwen";
      return Response.json(
        {
          error: `当前任务使用了${
            isQwen ? "阿里千问" : "ChatGPT"
          }模型，请先在右上角模型中心填写${
            isQwen ? "千问 API Key" : "OpenAI API Key"
          }。`,
          code: isQwen
            ? "missing_qwen_api_key"
            : "missing_openai_api_key",
        },
        { status: 503 },
      );
    }
  }

  const providers = new Map<ModelProviderId, OpenAIProvider>();
  const closeClients: Array<() => Promise<void>> = [];
  let provider: ModelProvider;
  try {
    for (const providerId of requiredProviders) {
      const providerConfig = providerConfigs[providerId];
      const runtime = createOpenAIClient({
        apiKey: providerConfig.apiKey,
        baseURL: providerConfig.baseURL,
        proxyURL: input.modelConfig.proxyUrl,
        timeoutSeconds:
          input.modelConfig.requestTimeoutSeconds ??
          DEFAULT_REQUEST_TIMEOUT_SECONDS,
        maxRetries: 1,
      });
      closeClients.push(runtime.close);
      providers.set(
        providerId,
        new OpenAIProvider({
          openAIClient: runtime.client,
          useResponses: true,
        }),
      );
    }

    provider = {
      getModel(modelName) {
        const requestedModel =
          modelName ?? input.modelConfig.supervisorModel;
        const providerId = modelProviderFor(requestedModel);
        const selectedProvider = providers.get(providerId);
        if (!selectedProvider) {
          throw new Error(`模型 ${requestedModel} 的服务尚未初始化`);
        }
        return selectedProvider.getModel(requestedModel);
      },
    };
  } catch (error) {
    const errorProvider =
      requiredProviders.size === 1
        ? [...requiredProviders][0]
        : ("mixed" as const);
    const details = classifyOpenAIError(error, errorProvider);
    await Promise.allSettled(
      [...providers.values()].map((item) => item.close()),
    );
    await Promise.allSettled(closeClients.map((close) => close()));
    return Response.json(
      { error: details.message, code: details.code },
      { status: details.status },
    );
  }

  const encoder = new TextEncoder();
  const startedAgents = new Set<number>();

  const stream = new ReadableStream({
    async start(controller) {
      const emit = (event: DispatchEvent) => {
        controller.enqueue(encoder.encode(textEvent(event)));
      };
      const startedAt = Date.now();
      const heartbeat = setInterval(() => {
        const elapsedSeconds = Math.round((Date.now() - startedAt) / 1000);
        emit({
          type: "heartbeat",
          elapsedSeconds,
          message: `Agent 团队仍在执行，已运行 ${elapsedSeconds} 秒`,
        });
      }, 10_000);

      try {
        emit({
          type: "run_started",
          mode: "live",
          message: "HIVE Lead 已接收目标，正在选择合适的员工与 Skill",
        });

        const agentTools = callableAgents.map((agentConfig) => {
          const model =
            agentConfig.model === "inherit"
              ? input.modelConfig.defaultAgentModel
              : agentConfig.model;
          const specialist = new Agent({
            name: `${agentConfig.name} · ${agentConfig.role}`,
            model,
            modelSettings: {
              reasoning: { effort: input.modelConfig.reasoningEffort },
              text: { verbosity: "medium" },
              store: false,
            },
            instructions: [
              `你是 HIVE AI Office 的员工 ${agentConfig.name}，职位是${agentConfig.role}。`,
              agentConfig.instructions,
              `你的长期职责：${agentConfig.task}`,
              "你只能声称使用已经启用的 Skill。调用工具前先判断是否确有必要。",
              "完成任务时输出：执行摘要、关键过程、最终产物、风险或待确认事项。使用中文，直接给可交付内容。",
              "已启用的 Skill：",
              skillPrompt(agentConfig),
            ].join("\n\n"),
            tools: toolsFor(agentConfig),
          });

          return specialist.asTool({
            toolName: safeToolName(agentConfig),
            toolDescription: `让 ${agentConfig.name}（${agentConfig.role}）使用自己的 Skill 完成一个明确子任务。${agentConfig.task}`,
            onStream: (streamEvent) => {
              if (!startedAgents.has(agentConfig.id)) {
                startedAgents.add(agentConfig.id);
                emit({
                  type: "agent_started",
                  agentId: agentConfig.id,
                  agentName: agentConfig.name,
                  message: `${agentConfig.name} 已接收子任务，正在调用自己的 Skill`,
                });
              }
              const inner = streamEvent.event;
              if (
                inner.type === "run_item_stream_event" &&
                inner.name === "tool_called"
              ) {
                const enabledToolSkill = agentConfig.skills.find(
                  (skill) =>
                    skill.enabled &&
                    (skill.kind === "web_search" ||
                      skill.kind === "code_interpreter"),
                );
                if (enabledToolSkill) {
                  emit({
                    type: "skill_called",
                    agentId: agentConfig.id,
                    agentName: agentConfig.name,
                    skillName: enabledToolSkill.name,
                    message: `${agentConfig.name} 正在使用「${enabledToolSkill.name}」`,
                  });
                }
              }
            },
            customOutputExtractor(result) {
              const output = String(result.finalOutput ?? "员工未返回文本结果");
              emit({
                type: "agent_completed",
                agentId: agentConfig.id,
                agentName: agentConfig.name,
                output,
                message: `${agentConfig.name} 已完成分配的任务并提交结果`,
              });
              return output;
            },
          });
        });

        const assignmentInstruction = input.assignedAgentId
          ? `用户已经明确指定 ${
              callableAgents[0].name
            } 完成这个任务。必须调用 ${safeToolName(
              callableAgents[0],
            )}，不要改派给其他人。`
          : "先拆解目标，再选择最合适的员工工具。可以调用多个员工；彼此独立的子任务尽量并行。";

        const manager = new Agent({
          name: "HIVE Lead",
          model: input.modelConfig.supervisorModel,
          modelSettings: {
            reasoning: { effort: input.modelConfig.reasoningEffort },
            text: { verbosity: "medium" },
            parallelToolCalls: true,
            store: false,
          },
          instructions: [
            "你是 HIVE AI Office 的主管 Agent，负责理解用户目标、分配子任务、监督质量并合并员工产出。",
            assignmentInstruction,
            "每次调用员工时，给出独立、完整、可执行的子任务描述和交付标准。",
            "收到员工结果后进行质量检查；最终回答必须汇总真正的产出，而不是只描述分工过程。",
            "使用中文输出，结构包含：目标理解、团队分工、综合交付、后续建议。",
          ].join("\n\n"),
          tools: agentTools,
        });

        const runner = new Runner({
          modelProvider: provider,
          tracingDisabled: true,
        });
        const result = await runner.run(manager, input.goal, {
          stream: true,
          maxTurns: Math.max(8, callableAgents.length * 3),
        });

        for await (const event of result) {
          if (
            event.type === "run_item_stream_event" &&
            event.name === "tool_called"
          ) {
            // Nested agent events are emitted by each agent tool's onStream hook.
          }
        }
        await result.completed;

        const finalOutput = String(result.finalOutput ?? "主管 Agent 未返回结果");
        emit({
          type: "manager_completed",
          output: finalOutput,
          message: "HIVE Lead 已汇总员工产出，最终交付完成",
        });
      } catch (error) {
        const errorProvider =
          requiredProviders.size === 1
            ? [...requiredProviders][0]
            : ("mixed" as const);
        const details = classifyOpenAIError(error, errorProvider);
        emit({
          type: "error",
          code: details.code,
          message: details.message,
        });
      } finally {
        clearInterval(heartbeat);
        await Promise.allSettled(
          [...providers.values()].map((item) => item.close()),
        );
        await Promise.allSettled(closeClients.map((close) => close()));
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
