"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";

type Status = "working" | "collaborating" | "waiting" | "blocked" | "done";
type Location = "desk" | "meeting-left" | "meeting-right" | "support-left" | "support-right";

type Agent = {
  id: number;
  name: string;
  role: string;
  icon: string;
  color: string;
  task: string;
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

const initialAgents: Agent[] = [
  {
    id: 1,
    name: "Nova",
    role: "产品经理",
    icon: "◆",
    color: "#ff8f5a",
    task: "拆解目标、确认范围并同步团队节奏",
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
    task: "搜索竞品资料并整理关键结论",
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
    task: "搭建功能原型与任务状态引擎",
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
    task: "设计办公室场景与交互反馈",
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
    task: "撰写产品介绍和交付说明",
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

const locationPositions: Record<Exclude<Location, "desk">, { x: number; y: number }> = {
  "meeting-left": { x: 43, y: 47 },
  "meeting-right": { x: 57, y: 47 },
  "support-left": { x: 48, y: 59 },
  "support-right": { x: 59, y: 59 },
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
  { text: "Nova 已接收目标，正在拆解范围和里程碑", tone: "blue" as const },
  { text: "Lin 带着竞品结论去找 Nova 对齐方向", tone: "purple" as const },
  { text: "任务已分派：Byte 负责原型，Momo 负责体验设计", tone: "green" as const },
  { text: "Byte 与 Momo 正在面对面确认交互细节", tone: "purple" as const },
  { text: "Lin 将研究摘要交给 Echo，开始组织对外文案", tone: "amber" as const },
  { text: "Byte 遇到状态同步问题，Nova 主动前往协助", tone: "red" as const },
  { text: "问题已解决，团队正在汇总最终交付物", tone: "green" as const },
  { text: "目标完成：方案、原型和文案已由团队共同交付", tone: "green" as const },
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
  const update = (id: number, status: Status, location: Location = "desk") => {
    const agent = next.find((item) => item.id === id);
    if (agent) {
      agent.status = status;
      agent.location = location;
    }
  };

  if (stage === 0) {
    update(1, "working");
    update(2, "working");
  } else if (stage === 1) {
    update(1, "collaborating", "meeting-left");
    update(2, "collaborating", "meeting-right");
  } else if (stage === 2) {
    update(1, "working");
    update(2, "working");
    update(3, "working");
    update(4, "working");
  } else if (stage === 3) {
    update(1, "working");
    update(3, "collaborating", "meeting-left");
    update(4, "collaborating", "meeting-right");
  } else if (stage === 4) {
    update(1, "working");
    update(3, "working");
    update(4, "working");
    update(2, "collaborating", "support-left");
    update(5, "collaborating", "support-right");
  } else if (stage === 5) {
    update(3, "blocked", "support-right");
    update(1, "collaborating", "support-left");
  } else if (stage === 6) {
    next.forEach((agent) => {
      agent.status = "working";
    });
  }
  return next;
}

export default function Home() {
  const [agents, setAgents] = useState(initialAgents);
  const [goal, setGoal] = useState(sampleGoal);
  const [activeGoal, setActiveGoal] = useState("");
  const [progress, setProgress] = useState(0);
  const [running, setRunning] = useState(false);
  const [stage, setStage] = useState(-1);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [focusedId, setFocusedId] = useState(1);
  const [activeTab, setActiveTab] = useState<"activity" | "team">("activity");
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [showAddAgent, setShowAddAgent] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [activities, setActivities] = useState<Activity[]>([
    {
      id: 1,
      time: "09:42:18",
      tone: "green",
      text: "AI 办公室已就绪，5 名员工正在等待目标",
    },
    {
      id: 2,
      time: "09:42:22",
      tone: "blue",
      text: "点击员工可查看任务，选择两人可发起即时协作",
    },
  ]);
  const activityId = useRef(10);
  const collaborationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const selectedAgents = useMemo(
    () => selectedIds.map((id) => agents.find((agent) => agent.id === id)).filter(Boolean) as Agent[],
    [agents, selectedIds],
  );
  const focusedAgent = agents.find((agent) => agent.id === focusedId) ?? agents[0];

  const addActivity = (text: string, tone: Activity["tone"]) => {
    activityId.current += 1;
    setActivities((current) => [
      { id: activityId.current, time: formatTime(), tone, text },
      ...current,
    ].slice(0, 12));
  };

  useEffect(() => {
    if (!running || stage < 0 || stage >= stageMessages.length - 1) return;
    const duration = speed === 2 ? 1900 : 3400;
    const timer = window.setTimeout(() => {
      const nextStage = stage + 1;
      setStage(nextStage);
      setProgress([8, 23, 39, 55, 69, 82, 94, 100][nextStage]);
      setAgents((current) => agentsForStage(current, nextStage));
      addActivity(stageMessages[nextStage].text, stageMessages[nextStage].tone);
      if (nextStage === stageMessages.length - 1) setRunning(false);
    }, duration);
    return () => window.clearTimeout(timer);
  }, [running, speed, stage]);

  useEffect(() => {
    return () => {
      if (collaborationTimer.current) clearTimeout(collaborationTimer.current);
    };
  }, []);

  const startGoal = (event?: FormEvent) => {
    event?.preventDefault();
    const nextGoal = goal.trim() || sampleGoal;
    setActiveGoal(nextGoal);
    setGoal(nextGoal);
    setRunning(true);
    setStage(0);
    setProgress(8);
    setSelectedIds([]);
    setAgents((current) => agentsForStage(current, 0));
    addActivity(`新目标：${nextGoal}`, "blue");
    window.setTimeout(() => addActivity(stageMessages[0].text, stageMessages[0].tone), 250);
  };

  const resetOffice = () => {
    setRunning(false);
    setStage(-1);
    setProgress(0);
    setActiveGoal("");
    setSelectedIds([]);
    setAgents((current) =>
      current.map((agent) => ({ ...agent, status: "waiting", location: "desk" })),
    );
    addActivity("演示已重置，团队回到各自工位", "amber");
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
          return { ...agent, status: "collaborating", location: "meeting-left" };
        }
        if (agent.id === second.id) {
          return { ...agent, status: "collaborating", location: "meeting-right" };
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
    }, speed === 2 ? 2800 : 5200);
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
      icon: role === "数据分析师" ? "▥" : role === "项目助理" ? "✓" : "◎",
      color: palettes[agents.length % palettes.length],
      task: String(data.get("task") || "等待分配具体任务").slice(0, 44),
      status: "waiting",
      location: "desk",
      home: { x: nextDesk.x, y: nextDesk.y },
    };
    setAgents((current) => [...current, newAgent]);
    setFocusedId(newAgent.id);
    setShowAddAgent(false);
    addActivity(`${newAgent.name} 已加入团队，工位 ${nextDesk.label} 分配成功`, "green");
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
          <div className="version-badge">BETA 0.3</div>
        </div>

        <div className="office-health" aria-label="办公室运行状态">
          <span className="online-pulse" />
          <span>办公室在线</span>
          <span className="health-divider" />
          <span className="muted">{agents.length} 名员工</span>
        </div>

        <nav className="top-actions" aria-label="办公室控制">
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
            <span>演示速度</span>
            <strong>{speed}×</strong>
          </button>
        </nav>
      </header>

      <section className="workspace">
        <div className="office-column">
          <div className="section-heading">
            <div>
              <p className="eyebrow">LIVE WORKSPACE</p>
              <h1>团队办公室</h1>
            </div>
            <div className="legend" aria-label="员工状态图例">
              <span><i className="dot working" />工作中</span>
              <span><i className="dot collaborating" />协作中</span>
              <span><i className="dot waiting" />等待中</span>
              <span><i className="dot blocked" />遇到问题</span>
            </div>
          </div>

          <div className="office-frame">
            <div className="office-toolbar">
              <div className="active-objective">
                <span className="objective-icon">◎</span>
                <div>
                  <small>{activeGoal ? "当前目标" : "等待新目标"}</small>
                  <strong>{activeGoal || "团队已就绪，随时可以开始工作"}</strong>
                </div>
              </div>
              <div className="progress-cluster">
                <span>{progress}%</span>
                <div className="progress-track" aria-label={`目标进度 ${progress}%`}>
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
                <span>THINK</span>
                <span>BUILD</span>
                <span>SHIP</span>
              </div>
              <div className="plant plant-left" aria-hidden="true"><i /><i /><i /><b /></div>
              <div className="plant plant-right" aria-hidden="true"><i /><i /><i /><b /></div>
              <div className="server-rack" aria-hidden="true">
                <span /><span /><span />
              </div>
              <div className="meeting-zone" aria-label="协作区">
                <span className="meeting-label">SYNC ZONE</span>
                <div className="meeting-table">
                  <i /><i /><i />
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
                      <small>{agent.role}</small>
                    </span>
                    <span className="pixel-person" aria-hidden="true">
                      <i className="pixel-hair" />
                      <i className="pixel-head" />
                      <i className="pixel-body">{agent.icon}</i>
                      <i className="pixel-leg left" />
                      <i className="pixel-leg right" />
                    </span>
                    <span className="agent-status">{statusMeta[agent.status].symbol}</span>
                  </button>
                );
              })}

              {agents.some((agent) => agent.status === "collaborating") && (
                <div className="collaboration-signal" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
              )}

              <div className="canvas-hint">
                <span className="mouse-icon" aria-hidden="true">↖</span>
                点击员工查看详情 · 非演示状态下可选两人协作
              </div>
            </div>

            <div className="agent-detail" aria-live="polite">
              <div
                className="mini-avatar"
                style={{ "--agent-color": focusedAgent?.color } as React.CSSProperties}
              >
                {focusedAgent?.icon}
              </div>
              <div className="agent-detail-copy">
                <div>
                  <strong>{focusedAgent?.name}</strong>
                  <span>{focusedAgent?.role}</span>
                </div>
                <p>{focusedAgent?.task}</p>
              </div>
              <div className={`detail-status status-text-${focusedAgent?.status}`}>
                <i />
                {focusedAgent ? statusMeta[focusedAgent.status].label : "等待中"}
              </div>
            </div>
          </div>

          <form className="goal-composer" onSubmit={startGoal}>
            <label htmlFor="office-goal">
              <span>✦</span>
              给团队下达一个目标
            </label>
            <div className="goal-input-row">
              <input
                id="office-goal"
                value={goal}
                onChange={(event) => setGoal(event.target.value)}
                placeholder="例如：研究一个新产品机会，并做出可演示原型"
                maxLength={90}
              />
              <button className="primary-button" type="submit">
                <span>{running ? "重新开始" : progress === 100 ? "再次运行" : "开始工作"}</span>
                <i aria-hidden="true">→</i>
              </button>
              {(running || progress > 0) && (
                <button className="reset-button" type="button" onClick={resetOffice}>
                  重置
                </button>
              )}
            </div>
            <div className="composer-footer">
              <span>团队会自动拆解任务、分工并互相协助</span>
              <span>{goal.length}/90</span>
            </div>
          </form>
        </div>

        <aside className="side-panel">
          <div className="panel-tabs" role="tablist" aria-label="办公室信息">
            <button
              role="tab"
              aria-selected={activeTab === "activity"}
              className={activeTab === "activity" ? "active" : ""}
              onClick={() => setActiveTab("activity")}
            >
              协作动态
              <span>{activities.length}</span>
            </button>
            <button
              role="tab"
              aria-selected={activeTab === "team"}
              className={activeTab === "team" ? "active" : ""}
              onClick={() => setActiveTab("team")}
            >
              团队
              <span>{agents.length}</span>
            </button>
          </div>

          {activeTab === "activity" ? (
            <div className="activity-panel" role="tabpanel">
              <div className="panel-summary">
                <div>
                  <span className="summary-label">当前阶段</span>
                  <strong>{stage < 0 ? "等待目标" : progress === 100 ? "任务完成" : `第 ${stage + 1} / 8 阶段`}</strong>
                </div>
                <div className={`run-indicator ${running ? "active" : ""}`}>
                  <i />
                  {running ? "自动运行中" : progress === 100 ? "交付已就绪" : "待命"}
                </div>
              </div>
              <ol className="activity-list" aria-live="polite">
                {activities.map((activity, index) => (
                  <li key={activity.id} className={index === 0 ? "latest" : ""}>
                    <span className={`activity-dot ${activity.tone}`} />
                    <div>
                      <time>{activity.time}</time>
                      <p>{activity.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          ) : (
            <div className="team-panel" role="tabpanel">
              <p className="team-instruction">
                {running ? "演示运行中，可查看每位员工的实时状态。" : "选择两名员工，让他们离开工位面对面交流。"}
              </p>
              <div className="team-list">
                {agents.map((agent) => (
                  <button
                    type="button"
                    key={agent.id}
                    className={`team-card ${selectedIds.includes(agent.id) ? "selected" : ""}`}
                    onClick={() => toggleAgent(agent.id)}
                    aria-pressed={selectedIds.includes(agent.id)}
                  >
                    <span
                      className="team-avatar"
                      style={{ "--agent-color": agent.color } as React.CSSProperties}
                    >
                      {agent.icon}
                    </span>
                    <span className="team-copy">
                      <strong>{agent.name}</strong>
                      <small>{agent.role}</small>
                    </span>
                    <span className={`team-status ${agent.status}`}>
                      <i />
                      {statusMeta[agent.status].label}
                    </span>
                  </button>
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

          <div className="panel-footer">
            <button
              type="button"
              className="add-agent-button"
              disabled={agents.length >= deskPositions.length}
              onClick={() => setShowAddAgent(true)}
            >
              <span>＋</span>
              {agents.length >= deskPositions.length ? "工位已满" : "添加 AI 员工"}
            </button>
            <div className="capacity-row">
              <span>工位容量</span>
              <span>{agents.length} / {deskPositions.length}</span>
            </div>
          </div>
        </aside>
      </section>

      {showAddAgent && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setShowAddAgent(false)}>
          <section
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-agent-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <button className="modal-close" onClick={() => setShowAddAgent(false)} aria-label="关闭">×</button>
            <p className="eyebrow">EXPAND THE TEAM</p>
            <h2 id="add-agent-title">安排一名新员工</h2>
            <p className="modal-intro">为剩余工位配置名字、职位和当前任务。</p>
            <form className="agent-form" onSubmit={addAgent}>
              <label>
                员工名字
                <input name="name" placeholder="例如 Kite" required maxLength={12} />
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
                工作任务
                <textarea name="task" placeholder="描述这名员工目前负责的任务" required maxLength={44} />
              </label>
              <button className="primary-button modal-submit" type="submit">
                确认加入团队 <i>→</i>
              </button>
            </form>
          </section>
        </div>
      )}

      {showHelp && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setShowHelp(false)}>
          <section
            className="modal-card help-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="help-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <button className="modal-close" onClick={() => setShowHelp(false)} aria-label="关闭">×</button>
            <p className="eyebrow">HOW IT WORKS</p>
            <h2 id="help-title">三步体验 AI 办公室</h2>
            <ol className="help-steps">
              <li><span>01</span><div><strong>下达目标</strong><p>在底部输入任务，团队会自动拆解并分工。</p></div></li>
              <li><span>02</span><div><strong>观察协作</strong><p>员工会离开工位交流，状态和动态实时更新。</p></div></li>
              <li><span>03</span><div><strong>自由调度</strong><p>演示停止后，可在团队面板中指定任意两人协作。</p></div></li>
            </ol>
            <button className="primary-button modal-submit" onClick={() => setShowHelp(false)}>
              开始体验 <i>→</i>
            </button>
          </section>
        </div>
      )}
    </main>
  );
}
