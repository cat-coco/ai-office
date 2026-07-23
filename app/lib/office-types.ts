export const MODEL_OPTIONS = [
  {
    id: "gpt-5.6-sol",
    label: "GPT-5.6 Sol",
    note: "旗舰能力 · 复杂任务",
    provider: "openai",
    providerLabel: "ChatGPT",
  },
  {
    id: "gpt-5.6-terra",
    label: "GPT-5.6 Terra",
    note: "均衡智能与成本",
    provider: "openai",
    providerLabel: "ChatGPT",
  },
  {
    id: "gpt-5.6-luna",
    label: "GPT-5.6 Luna",
    note: "快速 · 高频任务",
    provider: "openai",
    providerLabel: "ChatGPT",
  },
  {
    id: "gpt-5.4-mini",
    label: "GPT-5.4 mini",
    note: "轻量子任务",
    provider: "openai",
    providerLabel: "ChatGPT",
  },
  {
    id: "qwen3.7-max",
    label: "Qwen3.7-Max",
    note: "旗舰能力 · 复杂任务",
    provider: "qwen",
    providerLabel: "阿里千问",
  },
  {
    id: "qwen3.7-plus",
    label: "Qwen3.7-Plus",
    note: "均衡能力与成本",
    provider: "qwen",
    providerLabel: "阿里千问",
  },
  {
    id: "qwen3.6-flash",
    label: "Qwen3.6-Flash",
    note: "低延迟 · 高频任务",
    provider: "qwen",
    providerLabel: "阿里千问",
  },
] as const;

export type ModelId = (typeof MODEL_OPTIONS)[number]["id"];
export type ModelProviderId = (typeof MODEL_OPTIONS)[number]["provider"];
export type ReasoningEffort = "none" | "low" | "medium" | "high";
export type SkillKind =
  | "prompt"
  | "web_search"
  | "code_interpreter";

export type AgentSkill = {
  id: string;
  name: string;
  description: string;
  kind: SkillKind;
  enabled: boolean;
  custom?: boolean;
};

export type AgentRuntimeConfig = {
  id: number;
  name: string;
  role: string;
  task: string;
  instructions: string;
  model: ModelId | "inherit";
  skills: AgentSkill[];
};

export type OfficeModelConfig = {
  apiKey: string;
  apiBaseUrl: string;
  qwenApiKey: string;
  qwenBaseUrl: string;
  proxyUrl: string;
  requestTimeoutSeconds: number;
  supervisorModel: ModelId;
  defaultAgentModel: ModelId;
  reasoningEffort: ReasoningEffort;
};

export type DispatchRequest = {
  goal: string;
  assignedAgentId: number | null;
  agents: AgentRuntimeConfig[];
  modelConfig: OfficeModelConfig;
};

export type DispatchEvent =
  | {
      type: "run_started";
      message: string;
      mode: "live";
    }
  | {
      type: "agent_started";
      agentId: number;
      agentName: string;
      message: string;
    }
  | {
      type: "skill_called";
      agentId: number;
      agentName: string;
      skillName: string;
      message: string;
    }
  | {
      type: "agent_completed";
      agentId: number;
      agentName: string;
      output: string;
      message: string;
    }
  | {
      type: "manager_completed";
      output: string;
      message: string;
    }
  | {
      type: "heartbeat";
      elapsedSeconds: number;
      message: string;
    }
  | {
      type: "error";
      message: string;
      code?: string;
    };

export const SKILL_LIBRARY: AgentSkill[] = [
  {
    id: "planning",
    name: "任务规划",
    description: "拆解目标、排列优先级并给出执行计划",
    kind: "prompt",
    enabled: false,
  },
  {
    id: "web-research",
    name: "联网研究",
    description: "调用 Web Search 搜索和核对最新资料",
    kind: "web_search",
    enabled: false,
  },
  {
    id: "code-analysis",
    name: "代码与数据",
    description: "调用 Code Interpreter 编写代码和分析数据",
    kind: "code_interpreter",
    enabled: false,
  },
  {
    id: "product-design",
    name: "产品设计",
    description: "输出用户流程、界面结构和体验建议",
    kind: "prompt",
    enabled: false,
  },
  {
    id: "content-writing",
    name: "内容写作",
    description: "撰写结构清晰、符合目标语气的内容",
    kind: "prompt",
    enabled: false,
  },
  {
    id: "quality-review",
    name: "质量审校",
    description: "检查事实、逻辑、遗漏和交付质量",
    kind: "prompt",
    enabled: false,
  },
];

const roleSkillMap: Record<string, string[]> = {
  产品经理: ["planning", "quality-review"],
  研究员: ["web-research", "quality-review"],
  程序员: ["code-analysis", "quality-review"],
  设计师: ["product-design", "quality-review"],
  文案: ["content-writing", "quality-review"],
  数据分析师: ["code-analysis", "quality-review"],
  项目助理: ["planning", "content-writing"],
  测试工程师: ["code-analysis", "quality-review"],
};

export function skillsForRole(role: string): AgentSkill[] {
  const enabledIds = roleSkillMap[role] ?? ["quality-review"];
  return SKILL_LIBRARY.map((skill) => ({
    ...skill,
    enabled: enabledIds.includes(skill.id),
  }));
}

export function isModelId(value: string): value is ModelId {
  return MODEL_OPTIONS.some((model) => model.id === value);
}

export function modelOptionFor(value: string) {
  return MODEL_OPTIONS.find((model) => model.id === value);
}

export function modelProviderFor(value: string): ModelProviderId {
  return modelOptionFor(value)?.provider ?? "openai";
}
