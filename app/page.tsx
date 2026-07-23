"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  MODEL_OPTIONS,
  modelOptionFor,
  modelProviderFor,
  skillsForRole,
  type AgentRuntimeConfig,
  type AgentSkill,
  type DispatchEvent,
  type ModelId,
  type ModelProviderId,
  type OfficeModelConfig,
} from "./lib/office-types";

type Status = "working" | "collaborating" | "waiting" | "blocked" | "done";
type Location =
  | "desk"
  | "meeting-left"
  | "meeting-right"
  | "support-left"
  | "support-right";
type RunMode = "idle" | "live" | "demo";
type PanelTab = "activity" | "team" | "deliverables";

type Agent = AgentRuntimeConfig & {
  icon: string;
  color: string;
  status: Status;
  location: Location;
  home: { x: number; y: number };
};

type Activity = {
  id: number;
  time: string;
  tone: "green" | "blue" | "purple" | "amber" | "red";
  text: string;
};

const defaultModels: OfficeModelConfig = {
  apiKey: "",
  apiBaseUrl: "https://api.openai.com/v1",
  qwenApiKey: "",
  qwenBaseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
  proxyUrl: "",
  requestTimeoutSeconds: 180,
  supervisorModel: "gpt-5.6-sol",
  defaultAgentModel: "gpt-5.6-terra",
  reasoningEffort: "medium",
};

const initialAgents: Agent[] = [
  {
    id: 1,
    name: "Nova",
    role: "产品经理",
    icon: "◆",
    color: "#ff8f5a",
    task: "拆解目标、确认范围并同步团队节奏",
    instructions:
      "先明确目标、用户和验收标准，再拆解任务。优先识别依赖、风险和需要其他员工支持的部分。",
    model: "inherit",
    skills: skillsForRole("产品经理"),
    status: "waiting",
    location: "desk",
    home: { x: 14, y: 28 },
  },
  {
    id: 2,
    name: "Lin",
    role: "研究员",
    icon: "⌕",
    color: "#59c6d1",
    task: "搜索资料、核对事实并整理关键结论",
    instructions:
      "先形成研究问题，再寻找可信的一手资料。区分事实、推断和建议，给出来源与信息时效。",
    model: "inherit",
    skills: skillsForRole("研究员"),
    status: "waiting",
    location: "desk",
    home: { x: 43, y: 19 },
  },
  {
    id: 3,
    name: "Byte",
    role: "程序员",
    icon: "</>",
    color: "#708cff",
    task: "实现功能、验证技术方案并处理工程问题",
    instructions:
      "优先给出可运行、可验证的实现。说明关键技术选择、边界条件、测试方法和仍存在的风险。",
    model: "inherit",
    skills: skillsForRole("程序员"),
    status: "waiting",
    location: "desk",
    home: { x: 76, y: 27 },
  },
  {
    id: 4,
    name: "Momo",
    role: "设计师",
    icon: "✦",
    color: "#b978f7",
    task: "设计用户流程、界面结构和交互反馈",
    instructions:
      "从用户目标和使用场景出发，输出清晰的信息层级、流程、组件行为和可访问性建议。",
    model: "inherit",
    skills: skillsForRole("设计师"),
    status: "waiting",
    location: "desk",
    home: { x: 22, y: 72 },
  },
  {
    id: 5,
    name: "Echo",
    role: "文案",
    icon: "Aa",
    color: "#f2b650",
    task: "撰写产品内容、对外表达和交付说明",
    instructions:
      "根据受众和传播场景组织内容。避免空话，优先交付可直接使用的标题、正文和行动指引。",
    model: "inherit",
    skills: skillsForRole("文案"),
    status: "waiting",
    location: "desk",
    home: { x: 72, y: 73 },
  },
];

const deskPositions = [
  { x: 14, y: 28, label: "PM-01" },
  { x: 43, y: 19, label: "RE-02" },
  { x: 76, y: 27, label: "DEV-03" },
  { x: 22, y: 72, label: "DES-04" },
  { x: 72, y: 73, label: "COPY-05" },
  { x: 44, y: 81, label: "OPEN-06" },
];

const locationPositions: Record<
  Exclude<Location, "desk">,
  { x: number; y: number }
> = {
  "meeting-left": { x: 39, y: 48 },
  "meeting-right": { x: 61, y: 48 },
  "support-left": { x: 44, y: 61 },
  "support-right": { x: 58, y: 61 },
};

const statusMeta: Record<Status, { label: string; symbol: string }> = {
  working: { label: "工作中", symbol: "●" },
  collaborating: { label: "协作中", symbol: "↗" },
  waiting: { label: "等待中", symbol: "○" },
  blocked: { label: "遇到问题", symbol: "!" },
  done: { label: "已完成", symbol: "✓" },
};

const sampleGoal = "为一款 AI 会议助手制定发布方案，并完成产品介绍页";

const stageMessages = [
  { text: "HIVE Lead 正在理解目标并规划任务", tone: "blue" as const },
  { text: "Lin 使用「联网研究」收集市场与竞品信息", tone: "purple" as const },
  { text: "Nova 已接收研究结果，开始拆解产品范围", tone: "green" as const },
  { text: "Byte 与 Momo 正在确认原型和交互细节", tone: "purple" as const },
  { text: "Echo 使用「内容写作」准备对外发布文案", tone: "amber" as const },
  { text: "Nova 发现交付口径不一致，正在组织快速同步", tone: "red" as const },
  { text: "问题已解决，主管正在检查全部员工产出", tone: "green" as const },
  { text: "HIVE Lead 已汇总结果，最终交付完成", tone: "green" as const },
];

function formatTime() {
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date());
}

function agentsForStage(source: Agent[], stage: number): Agent[] {
  const next = source.map((agent) => ({
    ...agent,
    location: "desk" as Location,
    status: stage >= 7 ? ("done" as Status) : ("waiting" as Status),
  }));
  const update = (
    id: number,
    status: Status,
    location: Location = "desk",
  ) => {
    const agent = next.find((item) => item.id === id);
    if (agent) {
      agent.status = status;
      agent.location = location;
    }
  };

  if (stage === 0) {
    update(1, "working");
  } else if (stage === 1) {
    update(2, "working", "meeting-right");
  } else if (stage === 2) {
    update(1, "collaborating", "meeting-left");
    update(2, "collaborating", "meeting-right");
  } else if (stage === 3) {
    update(3, "collaborating", "meeting-left");
    update(4, "collaborating", "meeting-right");
  } else if (stage === 4) {
    update(3, "working");
    update(4, "working");
    update(5, "working", "meeting-right");
  } else if (stage === 5) {
    update(1, "collaborating", "support-left");
    update(5, "collaborating", "support-right");
  } else if (stage === 6) {
    next.forEach((agent) => {
      agent.status = "working";
    });
  }
  return next;
}

function modelShortName(model: ModelId) {
  const option = modelOptionFor(model);
  if (option?.provider === "qwen") {
    return option.label.replace("Qwen", "Q");
  }
  return model
    .replace("gpt-", "")
    .replace("5.6-", "")
    .replace("5.4-", "");
}

function truncateOutput(value: string, length = 88) {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > length ? `${clean.slice(0, length)}…` : clean;
}

export default function Home() {
  const [agents, setAgents] = useState<Agent[]>(initialAgents);
  const [goal, setGoal] = useState(sampleGoal);
  const [activeGoal, setActiveGoal] = useState("");
  const [progress, setProgress] = useState(0);
  const [running, setRunning] = useState(false);
  const [runMode, setRunMode] = useState<RunMode>("idle");
  const [stage, setStage] = useState(-1);
  const [leadStatus, setLeadStatus] = useState<Status>("waiting");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [focusedId, setFocusedId] = useState(1);
  const [activeTab, setActiveTab] = useState<PanelTab>("activity");
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [assignmentTarget, setAssignmentTarget] = useState("auto");
  const [modelConfig, setModelConfig] =
    useState<OfficeModelConfig>(defaultModels);
  const [serverConnections, setServerConnections] = useState<Record<
    ModelProviderId,
    boolean
  > | null>(null);
  const [showAddAgent, setShowAddAgent] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showModelConfig, setShowModelConfig] = useState(false);
  const [showOpenAIKey, setShowOpenAIKey] = useState(false);
  const [showQwenKey, setShowQwenKey] = useState(false);
  const [connectionTest, setConnectionTest] = useState<{
    state: "idle" | "testing" | "success" | "error";
    message: string;
    latencyMs?: number;
  }>({ state: "idle", message: "" });
  const [editingAgentId, setEditingAgentId] = useState<number | null>(null);
  const [agentDraft, setAgentDraft] = useState<Agent | null>(null);
  const [customSkillName, setCustomSkillName] = useState("");
  const [customSkillDescription, setCustomSkillDescription] = useState("");
  const [deliverables, setDeliverables] = useState<Record<number, string>>({});
  const [finalOutput, setFinalOutput] = useState("");
  const [activities, setActivities] = useState<Activity[]>([
    {
      id: 1,
      time: "09:42:18",
      tone: "green",
      text: "HIVE Lead 已就绪，5 名员工正在等待目标",
    },
    {
      id: 2,
      time: "09:42:22",
      tone: "blue",
      text: "每名员工都可以配置专属模型、指令与 Skill",
    },
  ]);
  const activityId = useRef(10);
  const collaborationTimer = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const hydrated = useRef(false);

  const selectedAgents = useMemo(
    () =>
      selectedIds
        .map((id) => agents.find((agent) => agent.id === id))
        .filter(Boolean) as Agent[],
    [agents, selectedIds],
  );
  const focusedAgent =
    agents.find((agent) => agent.id === focusedId) ?? agents[0];
  const completedCount = Object.keys(deliverables).length;
  const activeSkillCount = agents.reduce(
    (total, agent) =>
      total + agent.skills.filter((skill) => skill.enabled).length,
    0,
  );
  const supervisorOption = modelOptionFor(modelConfig.supervisorModel);
  const supervisorLabel =
    supervisorOption?.label ?? modelConfig.supervisorModel;
  const supervisorProvider = modelProviderFor(modelConfig.supervisorModel);
  const hasBrowserOpenAIKey = Boolean(modelConfig.apiKey?.trim());
  const hasBrowserQwenKey = Boolean(modelConfig.qwenApiKey?.trim());
  const hasProviderConnection = (provider: ModelProviderId) =>
    (provider === "qwen" ? hasBrowserQwenKey : hasBrowserOpenAIKey) ||
    serverConnections?.[provider] === true;
  const assignmentAgents =
    assignmentTarget === "auto"
      ? agents
      : agents.filter((agent) => String(agent.id) === assignmentTarget);
  const requiredProviders = new Set<ModelProviderId>([
    supervisorProvider,
    ...assignmentAgents.map((agent) =>
      modelProviderFor(
        agent.model === "inherit"
          ? modelConfig.defaultAgentModel
          : agent.model,
      ),
    ),
  ]);
  const hasModelConnection = [...requiredProviders].every(
    hasProviderConnection,
  );
  const hasSupervisorBrowserKey =
    supervisorProvider === "qwen"
      ? hasBrowserQwenKey
      : hasBrowserOpenAIKey;
  const supervisorServerConnected =
    serverConnections?.[supervisorProvider] === true;

  const addActivity = (text: string, tone: Activity["tone"]) => {
    activityId.current += 1;
    setActivities((current) =>
      [
        { id: activityId.current, time: formatTime(), tone, text },
        ...current,
      ].slice(0, 18),
    );
  };

  const checkConnection = async () => {
    try {
      const response = await fetch("/api/health", { cache: "no-store" });
      const result = (await response.json()) as {
        providers?: Partial<Record<ModelProviderId, boolean>>;
      };
      setServerConnections({
        openai: Boolean(result.providers?.openai),
        qwen: Boolean(result.providers?.qwen),
      });
    } catch {
      setServerConnections({ openai: false, qwen: false });
    }
  };

  const testModelConnection = async () => {
    const isQwen = supervisorProvider === "qwen";
    const apiKey = isQwen
      ? modelConfig.qwenApiKey
      : modelConfig.apiKey;
    const apiBaseUrl = isQwen
      ? modelConfig.qwenBaseUrl
      : modelConfig.apiBaseUrl;
    if (!apiKey.trim() && !supervisorServerConnected) {
      setConnectionTest({
        state: "error",
        message: `请先填写${isQwen ? "千问 API Key" : "OpenAI API Key"}。`,
      });
      return;
    }
    setConnectionTest({
      state: "testing",
      message: "正在验证 API 地址、密钥和主管模型…",
    });
    try {
      const response = await fetch("/api/connection-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey,
          apiBaseUrl,
          proxyUrl: modelConfig.proxyUrl,
          model: modelConfig.supervisorModel,
          requestTimeoutSeconds: modelConfig.requestTimeoutSeconds,
        }),
      });
      const result = (await response.json()) as {
        ok?: boolean;
        message?: string;
        latencyMs?: number;
      };
      setConnectionTest({
        state: result.ok ? "success" : "error",
        message: result.message || "连接测试没有返回有效结果。",
        latencyMs: result.latencyMs,
      });
    } catch {
      setConnectionTest({
        state: "error",
        message: "无法访问本地连接测试接口，请确认开发服务仍在运行。",
      });
    }
  };

  useEffect(() => {
    const restoreFrame = window.requestAnimationFrame(() => {
      try {
        const storedAgents = window.localStorage.getItem(
          "hive-agent-config-v2",
        );
        const storedModels = window.localStorage.getItem(
          "hive-model-config-v2",
        );
        if (storedAgents) {
          const configs = JSON.parse(storedAgents) as AgentRuntimeConfig[];
          setAgents((current) =>
            current.map((agent) => {
              const config = configs.find((item) => item.id === agent.id);
              return config ? { ...agent, ...config } : agent;
            }),
          );
        }
        if (storedModels) {
          setModelConfig({
            ...defaultModels,
            ...(JSON.parse(storedModels) as Partial<OfficeModelConfig>),
          });
        }
      } catch {
        window.localStorage.removeItem("hive-agent-config-v2");
        window.localStorage.removeItem("hive-model-config-v2");
      }
      hydrated.current = true;
      void checkConnection();
    });
    return () => window.cancelAnimationFrame(restoreFrame);
  }, []);

  useEffect(() => {
    if (!hydrated.current) return;
    const configs: AgentRuntimeConfig[] = agents.map(
      ({ id, name, role, task, instructions, model, skills }) => ({
        id,
        name,
        role,
        task,
        instructions,
        model,
        skills,
      }),
    );
    window.localStorage.setItem(
      "hive-agent-config-v2",
      JSON.stringify(configs),
    );
  }, [agents]);

  useEffect(() => {
    if (!hydrated.current) return;
    window.localStorage.setItem(
      "hive-model-config-v2",
      JSON.stringify(modelConfig),
    );
  }, [modelConfig]);

  useEffect(() => {
    if (
      runMode !== "demo" ||
      !running ||
      stage < 0 ||
      stage >= stageMessages.length - 1
    ) {
      return;
    }
    const duration = speed === 2 ? 1700 : 3000;
    const timer = window.setTimeout(() => {
      const nextStage = stage + 1;
      setStage(nextStage);
      setProgress([8, 22, 37, 53, 68, 82, 94, 100][nextStage]);
      setAgents((current) => agentsForStage(current, nextStage));
      setLeadStatus(nextStage === 7 ? "done" : "working");
      addActivity(stageMessages[nextStage].text, stageMessages[nextStage].tone);
      if (nextStage === stageMessages.length - 1) {
        setRunning(false);
        setFinalOutput(
          "演示模式交付：已完成目标拆解、资料研究、原型方案与发布文案。在右上角模型中心填写 API Key 后，同一流程会由真实主管 Agent 和员工 Agent 执行并返回完整内容。",
        );
        setActiveTab("deliverables");
      }
    }, duration);
    return () => window.clearTimeout(timer);
  }, [runMode, running, speed, stage]);

  useEffect(() => {
    return () => {
      if (collaborationTimer.current) clearTimeout(collaborationTimer.current);
    };
  }, []);

  const resetOffice = () => {
    setRunning(false);
    setRunMode("idle");
    setStage(-1);
    setProgress(0);
    setLeadStatus("waiting");
    setActiveGoal("");
    setSelectedIds([]);
    setDeliverables({});
    setFinalOutput("");
    setAgents((current) =>
      current.map((agent) => ({
        ...agent,
        status: "waiting",
        location: "desk",
      })),
    );
    addActivity("任务已重置，主管和员工回到待命状态", "amber");
  };

  const startDemo = (nextGoal: string) => {
    setRunMode("demo");
    setRunning(true);
    setStage(0);
    setProgress(8);
    setLeadStatus("working");
    setAgents((current) => agentsForStage(current, 0));
    setActiveTab("activity");
    addActivity("模型中心尚未配置密钥，已自动切换为前端演示模式", "amber");
    addActivity(`演示目标：${nextGoal}`, "blue");
  };

  const handleDispatchEvent = (event: DispatchEvent) => {
    if (event.type === "run_started") {
      setLeadStatus("working");
      setProgress(10);
      addActivity(event.message, "blue");
      return;
    }
    if (event.type === "agent_started") {
      setAgents((current) =>
        current.map((agent) =>
          agent.id === event.agentId
            ? {
                ...agent,
                status: "collaborating",
                location:
                  agent.id % 2 === 0 ? "meeting-right" : "meeting-left",
              }
            : agent,
        ),
      );
      addActivity(event.message, "purple");
      return;
    }
    if (event.type === "skill_called") {
      setAgents((current) =>
        current.map((agent) =>
          agent.id === event.agentId
            ? { ...agent, status: "working", location: "desk" }
            : agent,
        ),
      );
      addActivity(event.message, "amber");
      return;
    }
    if (event.type === "agent_completed") {
      setDeliverables((current) => {
        const next = { ...current, [event.agentId]: event.output };
        const targetCount =
          assignmentTarget === "auto" ? agents.length : 1;
        setProgress(
          Math.min(88, 18 + Math.round((Object.keys(next).length / targetCount) * 64)),
        );
        return next;
      });
      setAgents((current) =>
        current.map((agent) =>
          agent.id === event.agentId
            ? { ...agent, status: "done", location: "desk" }
            : agent,
        ),
      );
      addActivity(event.message, "green");
      return;
    }
    if (event.type === "manager_completed") {
      setFinalOutput(event.output);
      setLeadStatus("done");
      setProgress(100);
      setRunning(false);
      setRunMode("idle");
      setAgents((current) =>
        current.map((agent) =>
          agent.status === "done"
            ? agent
            : { ...agent, status: "waiting", location: "desk" },
        ),
      );
      setActiveTab("deliverables");
      addActivity(event.message, "green");
      return;
    }
    if (event.type === "heartbeat") {
      setProgress((current) => Math.min(86, current + 1));
      return;
    }
    if (event.type === "error") {
      setRunning(false);
      setRunMode("idle");
      setLeadStatus("blocked");
      setAgents((current) =>
        current.map((agent) => ({
          ...agent,
          status: agent.status === "working" ? "blocked" : agent.status,
          location: "desk",
        })),
      );
      addActivity(`执行失败：${event.message}`, "red");
    }
  };

  const startGoal = async (event?: FormEvent) => {
    event?.preventDefault();
    if (running) return;

    const nextGoal = goal.trim() || sampleGoal;
    setActiveGoal(nextGoal);
    setGoal(nextGoal);
    setSelectedIds([]);
    setDeliverables({});
    setFinalOutput("");
    setStage(-1);
    setAgents((current) =>
      current.map((agent) => ({
        ...agent,
        status: "waiting",
        location: "desk",
      })),
    );

    if (!hasModelConnection) {
      startDemo(nextGoal);
      return;
    }

    setRunning(true);
    setRunMode("live");
    setProgress(4);
    setLeadStatus("working");
    setActiveTab("activity");
    addActivity(`新目标：${nextGoal}`, "blue");

    try {
      const response = await fetch("/api/dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          goal: nextGoal,
          assignedAgentId:
            assignmentTarget === "auto" ? null : Number(assignmentTarget),
          agents: agents.map(
            ({ id, name, role, task, instructions, model, skills }) => ({
              id,
              name,
              role,
              task,
              instructions,
              model,
              skills,
            }),
          ),
          modelConfig,
        }),
      });

      if (!response.ok) {
        const error = (await response.json()) as {
          error?: string;
          code?: string;
        };
        if (
          response.status === 503 &&
          (error.code === "missing_openai_api_key" ||
            error.code === "missing_qwen_api_key")
        ) {
          setServerConnections((current) => ({
            openai:
              error.code === "missing_openai_api_key"
                ? false
                : Boolean(current?.openai),
            qwen:
              error.code === "missing_qwen_api_key"
                ? false
                : Boolean(current?.qwen),
          }));
          startDemo(nextGoal);
          return;
        }
        throw new Error(error.error || "任务服务返回异常");
      }

      if (!response.body) throw new Error("任务服务没有返回事件流");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          handleDispatchEvent(JSON.parse(line) as DispatchEvent);
        }
      }
      if (buffer.trim()) {
        handleDispatchEvent(JSON.parse(buffer) as DispatchEvent);
      }
    } catch (error) {
      handleDispatchEvent({
        type: "error",
        code: "client_dispatch_failed",
        message: error instanceof Error ? error.message : "任务下发失败",
      });
    }
  };

  const toggleAgent = (id: number) => {
    setFocusedId(id);
    if (running) return;
    setSelectedIds((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      return current.length === 2 ? [current[1], id] : [...current, id];
    });
  };

  const startCollaboration = () => {
    if (selectedAgents.length !== 2 || running) return;
    const [first, second] = selectedAgents;
    setAgents((current) =>
      current.map((agent) => {
        if (agent.id === first.id) {
          return {
            ...agent,
            status: "collaborating",
            location: "meeting-left",
          };
        }
        if (agent.id === second.id) {
          return {
            ...agent,
            status: "collaborating",
            location: "meeting-right",
          };
        }
        return agent;
      }),
    );
    addActivity(`${first.name} 主动前往 ${second.name} 身边讨论任务`, "purple");
    setSelectedIds([]);
    if (collaborationTimer.current) clearTimeout(collaborationTimer.current);
    collaborationTimer.current = setTimeout(() => {
      setAgents((current) =>
        current.map((agent) =>
          agent.id === first.id || agent.id === second.id
            ? { ...agent, status: "working", location: "desk" }
            : agent,
        ),
      );
      addActivity(`${first.name} 与 ${second.name} 沟通结束，已返回工位`, "green");
    }, speed === 2 ? 2600 : 4800);
  };

  const openAgentConfig = (id: number) => {
    const agent = agents.find((item) => item.id === id);
    if (!agent) return;
    setEditingAgentId(id);
    setAgentDraft({
      ...agent,
      skills: agent.skills.map((skill) => ({ ...skill })),
    });
    setCustomSkillName("");
    setCustomSkillDescription("");
  };

  const saveAgentConfig = (event: FormEvent) => {
    event.preventDefault();
    if (!agentDraft || editingAgentId === null) return;
    setAgents((current) =>
      current.map((agent) =>
        agent.id === editingAgentId ? agentDraft : agent,
      ),
    );
    setFocusedId(editingAgentId);
    setEditingAgentId(null);
    setAgentDraft(null);
    addActivity(
      `${agentDraft.name} 的模型、指令和 Skill 配置已更新`,
      "green",
    );
  };

  const toggleDraftSkill = (skillId: string) => {
    setAgentDraft((current) =>
      current
        ? {
            ...current,
            skills: current.skills.map((skill) =>
              skill.id === skillId
                ? { ...skill, enabled: !skill.enabled }
                : skill,
            ),
          }
        : current,
    );
  };

  const addCustomSkill = () => {
    if (!agentDraft || !customSkillName.trim() || !customSkillDescription.trim()) {
      return;
    }
    const customSkill: AgentSkill = {
      id: `custom-${Date.now()}`,
      name: customSkillName.trim().slice(0, 40),
      description: customSkillDescription.trim().slice(0, 600),
      kind: "prompt",
      enabled: true,
      custom: true,
    };
    setAgentDraft({
      ...agentDraft,
      skills: [...agentDraft.skills, customSkill],
    });
    setCustomSkillName("");
    setCustomSkillDescription("");
  };

  const removeCustomSkill = (skillId: string) => {
    setAgentDraft((current) =>
      current
        ? {
            ...current,
            skills: current.skills.filter((skill) => skill.id !== skillId),
          }
        : current,
    );
  };

  const addAgent = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (agents.length >= deskPositions.length) return;
    const data = new FormData(event.currentTarget);
    const role = String(data.get("role") || "项目助理");
    const nextDesk = deskPositions[agents.length];
    const palettes = ["#54c38e", "#ee739b", "#52a6e8"];
    const newAgent: Agent = {
      id: Math.max(...agents.map((agent) => agent.id)) + 1,
      name: String(data.get("name") || "Kite").slice(0, 12),
      role,
      icon:
        role === "数据分析师" ? "▥" : role === "项目助理" ? "✓" : "◎",
      color: palettes[agents.length % palettes.length],
      task: String(data.get("task") || "等待分配具体任务").slice(0, 120),
      instructions: `你是一名${role}。围绕交付目标主动完成分配的工作，说明结果、依据和风险。`,
      model: "inherit",
      skills: skillsForRole(role),
      status: "waiting",
      location: "desk",
      home: { x: nextDesk.x, y: nextDesk.y },
    };
    setAgents((current) => [...current, newAgent]);
    setFocusedId(newAgent.id);
    setShowAddAgent(false);
    addActivity(
      `${newAgent.name} 已加入团队，并获得默认 Skill 配置`,
      "green",
    );
    event.currentTarget.reset();
  };

  const agentPosition = (agent: Agent) =>
    agent.location === "desk" ? agent.home : locationPositions[agent.location];

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-group">
          <div className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <div>
            <div className="brand-name">HIVE</div>
            <div className="brand-subtitle">AI OFFICE</div>
          </div>
          <div className="version-badge">AGENTS 0.5</div>
        </div>

        <div className="office-health" aria-label="办公室运行状态">
          <span className="online-pulse" />
          <span>主管 Agent 在线</span>
          <span className="health-divider" />
          <span className="muted">
            {agents.length} 名员工 · {activeSkillCount} 个 Skill
          </span>
        </div>

        <nav className="top-actions" aria-label="办公室控制">
          <button
            className="model-center-button"
            type="button"
            onClick={() => setShowModelConfig(true)}
            data-testid="model-center-button"
          >
            <span className="model-glyph" aria-hidden="true">◈</span>
            <span className="model-button-copy">
              <small>模型中心</small>
              <strong>{supervisorLabel}</strong>
            </span>
            <i className={`provider-dot ${hasModelConnection ? "connected" : ""}`} />
          </button>
          <button
            className="icon-button"
            type="button"
            aria-label="查看使用说明"
            onClick={() => setShowHelp(true)}
          >
            ?
          </button>
          <button
            className="speed-button"
            type="button"
            aria-label="切换演示速度"
            onClick={() => setSpeed((current) => (current === 1 ? 2 : 1))}
          >
            <span>演示</span>
            <strong>{speed}×</strong>
          </button>
        </nav>
      </header>

      <section className="workspace">
        <div className="office-column">
          <div className="section-heading">
            <div>
              <p className="eyebrow">MANAGER + SPECIALIST AGENTS</p>
              <h1>多智能体办公室</h1>
            </div>
            <div className="legend" aria-label="员工状态图例">
              <span><i className="dot working" />工作中</span>
              <span><i className="dot collaborating" />调用中</span>
              <span><i className="dot waiting" />等待中</span>
              <span><i className="dot blocked" />遇到问题</span>
            </div>
          </div>

          <div className="architecture-strip" aria-label="Agent 架构">
            <span className="architecture-node lead">HIVE Lead · 主管</span>
            <i>调用员工工具</i>
            <span className="architecture-node workers">
              {agents.length} 个 SubAgent
            </span>
            <i>调用专属能力</i>
            <span className="architecture-node skills">
              {activeSkillCount} 个 Skills
            </span>
          </div>

          <div className="office-frame">
            <div className="office-toolbar">
              <div className="active-objective">
                <span className="objective-icon">◎</span>
                <div>
                  <small>{activeGoal ? "当前目标" : "等待新目标"}</small>
                  <strong>
                    {activeGoal || "主管 Agent 已就绪，随时可以调度团队"}
                  </strong>
                </div>
              </div>
              <div className="progress-cluster">
                <span>{progress}%</span>
                <div
                  className="progress-track"
                  aria-label={`目标进度 ${progress}%`}
                >
                  <div style={{ width: `${progress}%` }} />
                </div>
              </div>
            </div>

            <div className="office-canvas" data-testid="office-canvas">
              <div className="window-row" aria-hidden="true">
                <div className="office-window"><span /><span /><span /></div>
                <div className="office-window"><span /><span /><span /></div>
                <div className="office-window"><span /><span /><span /></div>
              </div>
              <div className="wall-sign" aria-hidden="true">
                <span>PLAN</span>
                <span>DELEGATE</span>
                <span>SHIP</span>
              </div>
              <div className="plant plant-left" aria-hidden="true"><i /><i /><i /><b /></div>
              <div className="plant plant-right" aria-hidden="true"><i /><i /><i /><b /></div>
              <div className="server-rack" aria-hidden="true">
                <span /><span /><span />
              </div>
              <div className="meeting-zone" aria-label="主管 Agent 协作区">
                <span className="meeting-label">AGENT ROUTER</span>
                <div className="meeting-table">
                  <i /><i /><i />
                </div>
                <div className={`lead-core status-${leadStatus}`}>
                  <span aria-hidden="true">H</span>
                  <strong>HIVE LEAD</strong>
                  <small>{modelShortName(modelConfig.supervisorModel)}</small>
                </div>
              </div>

              {deskPositions.map((desk, index) => (
                <div
                  className={`desk-unit ${index === 5 && agents.length < 6 ? "empty" : ""}`}
                  key={desk.label}
                  style={{ left: `${desk.x}%`, top: `${desk.y}%` }}
                  aria-hidden="true"
                >
                  <div className="desk-monitor">
                    <span />
                    <i />
                  </div>
                  <div className="desk-top">
                    <span className="desk-mug" />
                    <span className="desk-pad" />
                  </div>
                  <small>{desk.label}</small>
                </div>
              ))}

              {agents.map((agent) => {
                const position = agentPosition(agent);
                const isSelected = selectedIds.includes(agent.id);
                const isFocused = focusedId === agent.id;
                return (
                  <button
                    type="button"
                    className={`office-agent status-${agent.status} ${isSelected ? "selected" : ""} ${isFocused ? "focused" : ""}`}
                    style={{
                      left: `${position.x}%`,
                      top: `${position.y}%`,
                      "--agent-color": agent.color,
                    } as React.CSSProperties}
                    key={agent.id}
                    aria-label={`${agent.name}，${agent.role}，${statusMeta[agent.status].label}`}
                    aria-pressed={isSelected}
                    onClick={() => toggleAgent(agent.id)}
                  >
                    {agent.status === "collaborating" && (
                      <span className="speech-bubble" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                      </span>
                    )}
                    {agent.status === "blocked" && (
                      <span className="problem-bubble" aria-hidden="true">!</span>
                    )}
                    <span className="agent-label">
                      <strong>{agent.name}</strong>
                      <small>
                        {agent.skills.filter((skill) => skill.enabled).length} Skills
                      </small>
                    </span>
                    <span className="pixel-person" aria-hidden="true">
                      <i className="pixel-hair" />
                      <i className="pixel-head" />
                      <i className="pixel-body">{agent.icon}</i>
                      <i className="pixel-leg left" />
                      <i className="pixel-leg right" />
                    </span>
                    <span className="agent-status">
                      {statusMeta[agent.status].symbol}
                    </span>
                  </button>
                );
              })}

              {agents.some(
                (agent) => agent.status === "collaborating",
              ) && (
                <div className="collaboration-signal" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
              )}

              <div className="canvas-hint">
                <span className="mouse-icon" aria-hidden="true">↖</span>
                点击员工查看配置 · 主管调用时员工会前往中央路由区
              </div>
            </div>

            <div className="agent-detail" aria-live="polite">
              <div
                className="mini-avatar"
                style={{
                  "--agent-color": focusedAgent?.color,
                } as React.CSSProperties}
              >
                {focusedAgent?.icon}
              </div>
              <div className="agent-detail-copy">
                <div>
                  <strong>{focusedAgent?.name}</strong>
                  <span>{focusedAgent?.role}</span>
                  <span className="agent-model-tag">
                    {focusedAgent?.model === "inherit"
                      ? `继承 ${modelShortName(modelConfig.defaultAgentModel)}`
                      : modelShortName(focusedAgent.model)}
                  </span>
                </div>
                <p>{focusedAgent?.task}</p>
                <div className="skill-chip-row">
                  {focusedAgent?.skills
                    .filter((skill) => skill.enabled)
                    .slice(0, 4)
                    .map((skill) => (
                      <span key={skill.id}>{skill.name}</span>
                    ))}
                </div>
              </div>
              <button
                type="button"
                className="configure-agent-button"
                onClick={() => focusedAgent && openAgentConfig(focusedAgent.id)}
                disabled={running}
              >
                ⚙ 配置员工
              </button>
            </div>
          </div>

          <form className="goal-composer" onSubmit={startGoal}>
            <div className="composer-heading-row">
              <label htmlFor="office-goal">
                <span>✦</span>
                给 Agent 团队下达目标
              </label>
              <div className="runtime-mode">
                <i className={hasModelConnection ? "live" : "demo"} />
                {hasModelConnection
                  ? "真实 Agent 模式"
                  : "未连接 · 将使用演示模式"}
              </div>
            </div>
            <div className="dispatch-controls">
              <label htmlFor="assignment-target">任务负责人</label>
              <select
                id="assignment-target"
                value={assignmentTarget}
                onChange={(event) => setAssignmentTarget(event.target.value)}
                disabled={running}
              >
                <option value="auto">HIVE Lead 自动分工</option>
                {agents.map((agent) => (
                  <option value={agent.id} key={agent.id}>
                    指定 {agent.name} · {agent.role}
                  </option>
                ))}
              </select>
              <span className="dispatch-route">
                {assignmentTarget === "auto"
                  ? "主管可调用多个员工并汇总"
                  : `任务只交给 ${
                      agents.find(
                        (agent) => String(agent.id) === assignmentTarget,
                      )?.name
                    }`}
              </span>
            </div>
            <div className="goal-input-row">
              <input
                id="office-goal"
                value={goal}
                onChange={(event) => setGoal(event.target.value)}
                placeholder="例如：研究一个新产品机会，并做出可演示原型"
                maxLength={4000}
                disabled={running}
              />
              <button
                className="primary-button"
                type="submit"
                disabled={running}
              >
                <span>
                  {running
                    ? "Agent 执行中"
                    : hasModelConnection
                      ? "运行 Agent 团队"
                      : "运行演示"}
                </span>
                <i aria-hidden="true">→</i>
              </button>
              {(running || progress > 0) && (
                <button
                  className="reset-button"
                  type="button"
                  onClick={resetOffice}
                >
                  重置
                </button>
              )}
            </div>
            <div className="composer-footer">
              <span>
                主管模型 {supervisorLabel} · 员工默认模型{" "}
                {MODEL_OPTIONS.find(
                  (model) => model.id === modelConfig.defaultAgentModel,
                )?.label}
              </span>
              <span>{goal.length}/4000</span>
            </div>
          </form>
        </div>

        <aside className="side-panel">
          <div className="panel-tabs three-tabs" role="tablist" aria-label="办公室信息">
            <button
              role="tab"
              aria-selected={activeTab === "activity"}
              className={activeTab === "activity" ? "active" : ""}
              onClick={() => setActiveTab("activity")}
            >
              动态<span>{activities.length}</span>
            </button>
            <button
              role="tab"
              aria-selected={activeTab === "team"}
              className={activeTab === "team" ? "active" : ""}
              onClick={() => setActiveTab("team")}
            >
              团队<span>{agents.length}</span>
            </button>
            <button
              role="tab"
              aria-selected={activeTab === "deliverables"}
              className={activeTab === "deliverables" ? "active" : ""}
              onClick={() => setActiveTab("deliverables")}
            >
              交付<span>{completedCount + (finalOutput ? 1 : 0)}</span>
            </button>
          </div>

          {activeTab === "activity" && (
            <div className="activity-panel" role="tabpanel">
              <div className="panel-summary">
                <div>
                  <span className="summary-label">运行架构</span>
                  <strong>
                    {runMode === "live"
                      ? "真实多 Agent"
                      : runMode === "demo"
                        ? "前端演示"
                        : "Manager 模式"}
                  </strong>
                </div>
                <div className={`run-indicator ${running ? "active" : ""}`}>
                  <i />
                  {running
                    ? "执行中"
                    : progress === 100
                      ? "交付已就绪"
                      : "待命"}
                </div>
              </div>
              <ol className="activity-list" aria-live="polite">
                {activities.map((activity, index) => (
                  <li
                    key={activity.id}
                    className={index === 0 ? "latest" : ""}
                  >
                    <span className={`activity-dot ${activity.tone}`} />
                    <div>
                      <time>{activity.time}</time>
                      <p>{activity.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {activeTab === "team" && (
            <div className="team-panel" role="tabpanel">
              <p className="team-instruction">
                点击齿轮配置员工模型、系统指令和 Skill。非运行状态下可选择两人手动协作。
              </p>
              <div className="team-list">
                {agents.map((agent) => (
                  <div
                    className={`team-card ${
                      selectedIds.includes(agent.id) ? "selected" : ""
                    }`}
                    key={agent.id}
                  >
                    <button
                      type="button"
                      className="team-card-main"
                      onClick={() => toggleAgent(agent.id)}
                      aria-pressed={selectedIds.includes(agent.id)}
                    >
                      <span
                        className="team-avatar"
                        style={{
                          "--agent-color": agent.color,
                        } as React.CSSProperties}
                      >
                        {agent.icon}
                      </span>
                      <span className="team-copy">
                        <strong>{agent.name}</strong>
                        <small>
                          {agent.role} ·{" "}
                          {
                            agent.skills.filter((skill) => skill.enabled)
                              .length
                          }{" "}
                          Skills
                        </small>
                      </span>
                      <span className={`team-status ${agent.status}`}>
                        <i />
                        {statusMeta[agent.status].label}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="team-config"
                      aria-label={`配置 ${agent.name}`}
                      onClick={() => openAgentConfig(agent.id)}
                      disabled={running}
                    >
                      ⚙
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="collaboration-button"
                onClick={startCollaboration}
                disabled={selectedIds.length !== 2 || running}
              >
                {selectedIds.length === 2
                  ? `让 ${selectedAgents[0]?.name} 与 ${selectedAgents[1]?.name} 协作`
                  : "请选择两名员工"}
              </button>
            </div>
          )}

          {activeTab === "deliverables" && (
            <div className="deliverables-panel" role="tabpanel">
              {!finalOutput && completedCount === 0 ? (
                <div className="empty-deliverable">
                  <span>▤</span>
                  <strong>还没有交付物</strong>
                  <p>运行 Agent 团队后，每名员工的结果和主管总结会出现在这里。</p>
                </div>
              ) : (
                <>
                  {finalOutput && (
                    <article className="manager-output">
                      <header>
                        <span className="output-avatar lead">H</span>
                        <div>
                          <strong>HIVE Lead 最终交付</strong>
                          <small>{supervisorLabel}</small>
                        </div>
                      </header>
                      <div className="output-text">{finalOutput}</div>
                    </article>
                  )}
                  {Object.entries(deliverables).map(([id, output]) => {
                    const agent = agents.find(
                      (item) => item.id === Number(id),
                    );
                    if (!agent) return null;
                    return (
                      <details className="agent-output" key={id}>
                        <summary>
                          <span
                            className="output-avatar"
                            style={{
                              "--agent-color": agent.color,
                            } as React.CSSProperties}
                          >
                            {agent.icon}
                          </span>
                          <span>
                            <strong>{agent.name} 的工作结果</strong>
                            <small>{truncateOutput(output)}</small>
                          </span>
                          <i>⌄</i>
                        </summary>
                        <div className="output-text">{output}</div>
                      </details>
                    );
                  })}
                </>
              )}
            </div>
          )}

          <div className="panel-footer">
            <button
              type="button"
              className="add-agent-button"
              disabled={agents.length >= deskPositions.length || running}
              onClick={() => setShowAddAgent(true)}
            >
              <span>＋</span>
              {agents.length >= deskPositions.length
                ? "工位已满"
                : "添加 SubAgent"}
            </button>
            <div className="capacity-row">
              <span>Agent / Skill</span>
              <span>{agents.length} / {activeSkillCount}</span>
            </div>
          </div>
        </aside>
      </section>

      {editingAgentId !== null && agentDraft && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={() => setEditingAgentId(null)}
        >
          <section
            className="modal-card agent-config-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="agent-config-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => setEditingAgentId(null)}
              aria-label="关闭"
            >
              ×
            </button>
            <div className="config-modal-heading">
              <span
                className="config-avatar"
                style={{
                  "--agent-color": agentDraft.color,
                } as React.CSSProperties}
              >
                {agentDraft.icon}
              </span>
              <div>
                <p className="eyebrow">SUBAGENT CONFIG</p>
                <h2 id="agent-config-title">配置 {agentDraft.name}</h2>
                <p>模型、工作指令和 Skill 只属于这名员工。</p>
              </div>
            </div>

            <form className="agent-config-form" onSubmit={saveAgentConfig}>
              <div className="form-grid two">
                <label>
                  员工名字
                  <input
                    value={agentDraft.name}
                    maxLength={30}
                    onChange={(event) =>
                      setAgentDraft({
                        ...agentDraft,
                        name: event.target.value,
                      })
                    }
                    required
                  />
                </label>
                <label>
                  职位
                  <input
                    value={agentDraft.role}
                    maxLength={40}
                    onChange={(event) =>
                      setAgentDraft({
                        ...agentDraft,
                        role: event.target.value,
                      })
                    }
                    required
                  />
                </label>
              </div>
              <label>
                员工模型
                <select
                  value={agentDraft.model}
                  onChange={(event) =>
                    setAgentDraft({
                      ...agentDraft,
                      model: event.target.value as ModelId | "inherit",
                    })
                  }
                >
                  <option value="inherit">
                    继承团队默认 ·{" "}
                    {
                      MODEL_OPTIONS.find(
                        (model) =>
                          model.id === modelConfig.defaultAgentModel,
                      )?.label
                    }
                  </option>
                  {MODEL_OPTIONS.map((model) => (
                    <option value={model.id} key={model.id}>
                      {model.providerLabel} · {model.label} · {model.note}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                长期职责
                <input
                  value={agentDraft.task}
                  maxLength={800}
                  onChange={(event) =>
                    setAgentDraft({
                      ...agentDraft,
                      task: event.target.value,
                    })
                  }
                  required
                />
              </label>
              <label>
                系统指令
                <textarea
                  value={agentDraft.instructions}
                  maxLength={4000}
                  onChange={(event) =>
                    setAgentDraft({
                      ...agentDraft,
                      instructions: event.target.value,
                    })
                  }
                  required
                />
              </label>

              <fieldset className="skill-fieldset">
                <legend>
                  专属 Skills
                  <span>
                    {
                      agentDraft.skills.filter((skill) => skill.enabled)
                        .length
                    }{" "}
                    已启用
                  </span>
                </legend>
                <div className="skill-config-grid">
                  {agentDraft.skills.map((skill) => (
                    <div
                      className={`skill-config-card ${
                        skill.enabled ? "enabled" : ""
                      }`}
                      key={skill.id}
                    >
                      <button
                        type="button"
                        onClick={() => toggleDraftSkill(skill.id)}
                        aria-pressed={skill.enabled}
                      >
                        <span className={`skill-kind ${skill.kind}`}>
                          {skill.kind === "web_search"
                            ? "⌕"
                            : skill.kind === "code_interpreter"
                              ? "</>"
                              : "✦"}
                        </span>
                        <span>
                          <strong>{skill.name}</strong>
                          <small>{skill.description}</small>
                        </span>
                        <i>{skill.enabled ? "ON" : "OFF"}</i>
                      </button>
                      {skill.custom && (
                        <button
                          type="button"
                          className="remove-skill"
                          onClick={() => removeCustomSkill(skill.id)}
                          aria-label={`移除 ${skill.name}`}
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </fieldset>

              <div className="custom-skill-builder">
                <div>
                  <strong>＋ 添加自定义 Skill</strong>
                  <small>自定义 Skill 会作为该员工的专属执行指令。</small>
                </div>
                <div className="custom-skill-fields">
                  <input
                    value={customSkillName}
                    onChange={(event) =>
                      setCustomSkillName(event.target.value)
                    }
                    placeholder="Skill 名称"
                    maxLength={40}
                  />
                  <input
                    value={customSkillDescription}
                    onChange={(event) =>
                      setCustomSkillDescription(event.target.value)
                    }
                    placeholder="什么时候使用，以及需要怎样完成"
                    maxLength={600}
                  />
                  <button
                    type="button"
                    onClick={addCustomSkill}
                    disabled={
                      !customSkillName.trim() ||
                      !customSkillDescription.trim()
                    }
                  >
                    添加
                  </button>
                </div>
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setEditingAgentId(null)}
                >
                  取消
                </button>
                <button className="primary-button" type="submit">
                  保存员工配置 <i>→</i>
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {showModelConfig && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={() => setShowModelConfig(false)}
        >
          <section
            className="modal-card model-config-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="model-config-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => setShowModelConfig(false)}
              aria-label="关闭"
            >
              ×
            </button>
            <p className="eyebrow">MODEL CONTROL CENTER</p>
            <h2 id="model-config-title">模型中心</h2>
            <p className="modal-intro">
              支持 ChatGPT 与阿里千问。主管和每名员工可独立选模型，也可组成混合模型团队。
            </p>

            <div
              className={`connection-card ${
                connectionTest.state === "success"
                  ? "connected"
                  : connectionTest.state === "error"
                    ? "failed"
                    : hasModelConnection
                      ? "configured"
                      : ""
              }`}
            >
              <span className="connection-icon">◈</span>
              <div>
                <strong>
                  {supervisorProvider === "qwen"
                    ? "阿里云百炼 · 通义千问"
                    : "OpenAI Responses API"}
                </strong>
                <small>
                  {connectionTest.state !== "idle"
                    ? connectionTest.message
                    : hasSupervisorBrowserKey
                      ? "密钥已填写，建议先测试连接"
                      : supervisorServerConnected
                        ? "服务端密钥已配置，建议先测试连接"
                        : `请在下方填写${
                            supervisorProvider === "qwen"
                              ? "千问 API Key"
                              : "OpenAI API Key"
                          }；缺少任务所需密钥时使用前端演示`}
                  {connectionTest.latencyMs
                    ? ` · ${connectionTest.latencyMs}ms`
                    : ""}
                </small>
              </div>
              <button
                type="button"
                onClick={() => void testModelConnection()}
                disabled={connectionTest.state === "testing"}
              >
                {connectionTest.state === "testing" ? "测试中…" : "测试连接"}
              </button>
            </div>

            <div className="model-settings-grid">
              <label className="api-key-field">
                OpenAI API Key
                <div className="api-key-input-row">
                  <input
                    type={showOpenAIKey ? "text" : "password"}
                    value={modelConfig.apiKey}
                    onChange={(event) =>
                      {
                        setModelConfig({
                          ...modelConfig,
                          apiKey: event.target.value,
                        });
                        setConnectionTest({ state: "idle", message: "" });
                      }
                    }
                    placeholder="sk-..."
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <div className="api-key-actions">
                    <button
                      type="button"
                      onClick={() =>
                        setShowOpenAIKey((current) => !current)
                      }
                      aria-label={
                        showOpenAIKey ? "隐藏 OpenAI API Key" : "显示 OpenAI API Key"
                      }
                    >
                      {showOpenAIKey ? "隐藏" : "显示"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setModelConfig({ ...modelConfig, apiKey: "" });
                        setConnectionTest({ state: "idle", message: "" });
                      }}
                      disabled={!hasBrowserOpenAIKey}
                    >
                      清除
                    </button>
                  </div>
                </div>
                <small>填写后自动保存在当前浏览器，并用于后续 Agent 任务。</small>
              </label>
              <label>
                OpenAI API Base URL
                <input
                  type="url"
                  value={modelConfig.apiBaseUrl}
                  onChange={(event) => {
                    setModelConfig({
                      ...modelConfig,
                      apiBaseUrl: event.target.value,
                    });
                    setConnectionTest({ state: "idle", message: "" });
                  }}
                  placeholder="https://api.openai.com/v1"
                  spellCheck={false}
                />
                <small>
                  默认使用 OpenAI 官方地址；网络无法直连时可填写可访问的兼容接口。
                </small>
              </label>
              <label className="api-key-field">
                千问 API Key（阿里云百炼）
                <div className="api-key-input-row">
                  <input
                    type={showQwenKey ? "text" : "password"}
                    value={modelConfig.qwenApiKey}
                    onChange={(event) => {
                      setModelConfig({
                        ...modelConfig,
                        qwenApiKey: event.target.value,
                      });
                      setConnectionTest({ state: "idle", message: "" });
                    }}
                    placeholder="sk-..."
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <div className="api-key-actions">
                    <button
                      type="button"
                      onClick={() => setShowQwenKey((current) => !current)}
                      aria-label={
                        showQwenKey ? "隐藏千问 API Key" : "显示千问 API Key"
                      }
                    >
                      {showQwenKey ? "隐藏" : "显示"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setModelConfig({ ...modelConfig, qwenApiKey: "" });
                        setConnectionTest({ state: "idle", message: "" });
                      }}
                      disabled={!hasBrowserQwenKey}
                    >
                      清除
                    </button>
                  </div>
                </div>
                <small>使用与下方接口地域一致的阿里云百炼 API Key。</small>
              </label>
              <label>
                千问 API Base URL
                <input
                  type="url"
                  value={modelConfig.qwenBaseUrl}
                  onChange={(event) => {
                    setModelConfig({
                      ...modelConfig,
                      qwenBaseUrl: event.target.value,
                    });
                    setConnectionTest({ state: "idle", message: "" });
                  }}
                  placeholder="https://dashscope.aliyuncs.com/compatible-mode/v1"
                  spellCheck={false}
                />
                <small>
                  默认使用中国内地北京地域兼容接口；其他地域请填写对应地址。
                </small>
              </label>
              <label>
                HTTP / HTTPS 代理（可选）
                <input
                  type="url"
                  value={modelConfig.proxyUrl}
                  onChange={(event) => {
                    setModelConfig({
                      ...modelConfig,
                      proxyUrl: event.target.value,
                    });
                    setConnectionTest({ state: "idle", message: "" });
                  }}
                  placeholder="http://127.0.0.1:7890"
                  spellCheck={false}
                />
                <small>
                  Node 服务不会自动继承系统代理；无法直连时填写本机代理地址。
                </small>
              </label>
              <label>
                主管 Agent 模型
                <select
                  value={modelConfig.supervisorModel}
                  onChange={(event) =>
                    {
                      setModelConfig({
                        ...modelConfig,
                        supervisorModel: event.target.value as ModelId,
                      });
                      setConnectionTest({ state: "idle", message: "" });
                    }
                  }
                >
                  {MODEL_OPTIONS.map((model) => (
                    <option value={model.id} key={model.id}>
                      {model.providerLabel} · {model.label} · {model.note}
                    </option>
                  ))}
                </select>
                <small>负责规划、调度、质量检查与最终汇总。</small>
              </label>
              <label>
                员工默认模型
                <select
                  value={modelConfig.defaultAgentModel}
                  onChange={(event) =>
                    setModelConfig({
                      ...modelConfig,
                      defaultAgentModel: event.target.value as ModelId,
                    })
                  }
                >
                  {MODEL_OPTIONS.map((model) => (
                    <option value={model.id} key={model.id}>
                      {model.providerLabel} · {model.label} · {model.note}
                    </option>
                  ))}
                </select>
                <small>员工可在各自配置中覆盖这个默认值。</small>
              </label>
              <label>
                推理强度
                <select
                  value={modelConfig.reasoningEffort}
                  onChange={(event) =>
                    setModelConfig({
                      ...modelConfig,
                      reasoningEffort: event.target
                        .value as OfficeModelConfig["reasoningEffort"],
                    })
                  }
                >
                  <option value="none">None · 最低延迟</option>
                  <option value="low">Low · 快速任务</option>
                  <option value="medium">Medium · 推荐默认</option>
                  <option value="high">High · 复杂任务</option>
                </select>
                <small>同一次运行会应用到主管和所有员工。</small>
              </label>
              <label>
                单次模型请求时限
                <select
                  value={modelConfig.requestTimeoutSeconds}
                  onChange={(event) =>
                    setModelConfig({
                      ...modelConfig,
                      requestTimeoutSeconds: Number(event.target.value),
                    })
                  }
                >
                  <option value={60}>60 秒 · 快速失败</option>
                  <option value={120}>120 秒 · 普通任务</option>
                  <option value={180}>180 秒 · 推荐默认</option>
                  <option value={300}>300 秒 · 复杂任务</option>
                </select>
                <small>多智能体任务包含多次模型请求，每次分别应用此时限。</small>
              </label>
            </div>

            <div className="security-note">
              <span>ℹ</span>
              <p>
                当前配置会把密钥保存在浏览器 <code>localStorage</code>{" "}
                中，并随任务发送给项目后端。请勿在公共设备或公开共享环境中使用。
              </p>
            </div>

            <button
              className="primary-button modal-submit"
              onClick={() => setShowModelConfig(false)}
            >
              保存模型配置 <i>→</i>
            </button>
          </section>
        </div>
      )}

      {showAddAgent && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={() => setShowAddAgent(false)}
        >
          <section
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-agent-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => setShowAddAgent(false)}
              aria-label="关闭"
            >
              ×
            </button>
            <p className="eyebrow">EXPAND THE AGENT TEAM</p>
            <h2 id="add-agent-title">添加一名 SubAgent</h2>
            <p className="modal-intro">
              新员工会获得职位默认 Skill，加入后还可以继续单独配置。
            </p>
            <form className="agent-form" onSubmit={addAgent}>
              <label>
                员工名字
                <input
                  name="name"
                  placeholder="例如 Kite"
                  required
                  maxLength={12}
                />
              </label>
              <label>
                职位
                <select name="role" defaultValue="数据分析师">
                  <option>数据分析师</option>
                  <option>项目助理</option>
                  <option>测试工程师</option>
                </select>
              </label>
              <label>
                长期职责
                <textarea
                  name="task"
                  placeholder="描述这名员工长期负责的任务"
                  required
                  maxLength={120}
                />
              </label>
              <button className="primary-button modal-submit" type="submit">
                创建 SubAgent <i>→</i>
              </button>
            </form>
          </section>
        </div>
      )}

      {showHelp && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={() => setShowHelp(false)}
        >
          <section
            className="modal-card help-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="help-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => setShowHelp(false)}
              aria-label="关闭"
            >
              ×
            </button>
            <p className="eyebrow">HOW IT WORKS</p>
            <h2 id="help-title">配置并运行你的 Agent 团队</h2>
            <ol className="help-steps">
              <li>
                <span>01</span>
                <div>
                  <strong>配置模型</strong>
                  <p>在右上角为主管和员工选择不同模型与推理强度。</p>
                </div>
              </li>
              <li>
                <span>02</span>
                <div>
                  <strong>配置员工 Skill</strong>
                  <p>点击员工齿轮，设置模型、指令、工具和自定义能力。</p>
                </div>
              </li>
              <li>
                <span>03</span>
                <div>
                  <strong>自动或指定下发</strong>
                  <p>让主管自动分工，或明确指定某名员工独立完成。</p>
                </div>
              </li>
              <li>
                <span>04</span>
                <div>
                  <strong>查看真实交付</strong>
                  <p>实时观察员工调用 Skill，并在交付面板查看完整结果。</p>
                </div>
              </li>
            </ol>
            <button
              className="primary-button modal-submit"
              onClick={() => setShowHelp(false)}
            >
              开始配置 <i>→</i>
            </button>
          </section>
        </div>
      )}
    </main>
  );
}
