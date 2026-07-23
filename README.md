# HIVE AI Office

一个可观察、可操作、可配置的多智能体虚拟办公室。

HIVE Lead 作为主管 Agent 理解目标、拆解任务并调度专业员工 Agent。你可以让主管自动分工，也可以把任务明确指定给某位员工；员工会调用自己启用的 Skill 完成工作，主管最终负责汇总和交付。

## 主要功能

- 像素风虚拟办公室和 6 个可分配工位
- 5 名预设 AI 员工，并支持添加自定义 SubAgent
- 每位员工独立配置姓名、职位、长期职责、系统指令、模型和 Skill
- 内置任务规划、联网研究、代码与数据、产品设计、内容写作、质量审校 Skill
- HIVE Lead 自动分工，或把任务直接指定给某位员工
- 基于 OpenAI Agents SDK 的主管 Agent + 员工 Agent 执行链路
- 同时支持 ChatGPT 与阿里千问，主管和员工可以混合使用不同模型
- Web Search 与 Code Interpreter 工具按员工权限启用
- 右上角模型中心分别配置 OpenAI/千问 API Key、Base URL、代理和请求时限
- 模型连接测试可区分网络超时、无效密钥、权限、额度和模型不支持
- 流式展示任务动态、员工交付物和主管最终汇总
- 员工在工位和协作区之间移动，展示工作、协作、等待、阻塞和完成状态
- API Key、员工配置和模型配置可保存在当前浏览器
- 未配置模型密钥时自动使用前端演示流程
- 响应式布局、键盘操作和减少动画偏好支持

## 运行架构

```text
用户目标
  └─ HIVE Lead（主管 Agent）
       ├─ 自动选择员工，或遵循用户指定员工
       ├─ 员工 Agent A ── ChatGPT / 千问 + 自己的 Skills
       ├─ 员工 Agent B ── ChatGPT / 千问 + 自己的 Skills
       └─ 汇总、质检并输出最终交付
```

主管采用 “Agents as tools” 模式，负责整体编排和最终答案。员工只有在自己的配置中启用了相应 Skill，才会获得对应工具。

## 环境要求

| 项目 | 要求 |
| --- | --- |
| Node.js | `>=22.13.0`，推荐 Node.js 22 LTS |
| npm | 使用 Node.js 自带版本即可 |
| 浏览器 | 最新版 Chrome、Edge、Firefox 或 Safari |
| Windows | 默认兼容模式支持常规本地开发；完整 Workers 模式推荐 Windows 11 x64 |
| macOS | 默认兼容模式可用于旧版 macOS；完整 Workers 模式需要 macOS 13.5+ |
| Linux | 默认兼容模式可用于常规发行版；完整 Workers 模式需要 glibc 2.35+ |

Node.js 可以从 [Node.js 官网](https://nodejs.org/) 下载。

## 快速开始

进入项目目录后执行：

```bash
npm install
npm run dev
```

开发服务启动后访问：

```text
http://127.0.0.1:3000/
```

`npm run dev` 是默认推荐方式。它使用兼容预览模式，不依赖本机 Cloudflare Workers 运行时，但页面和以下 API 接口仍可正常工作：

- `/api/health`
- `/api/connection-test`
- `/api/dispatch`

## Windows 运行

### PowerShell 或 Windows Terminal

```powershell
cd "你的项目目录\ai-office"
npm install
npm run dev
```

打开：

```text
http://127.0.0.1:3000/
```

如果需要创建服务端环境变量文件：

```powershell
Copy-Item .env.example .env.local
notepad .env.local
```

如果 PowerShell 提示 `npm.ps1 cannot be loaded`，可以直接使用 npm 的 CMD 入口，无需修改系统执行策略：

```powershell
npm.cmd install
npm.cmd run dev
```

### Windows CMD

```bat
cd /d "你的项目目录\ai-office"
npm install
npm run dev
```

创建环境变量文件：

```bat
copy .env.example .env.local
notepad .env.local
```

### Windows 完整 Workers 模式

Cloudflare Wrangler 官方本地运行时推荐 Windows 11 x64。如果需要验证与 Cloudflare 生产环境更接近的运行方式：

```powershell
npm run dev:worker
```

普通开发、员工配置和模型任务调试使用 `npm run dev` 即可。

## macOS 运行

```bash
cd "/你的项目目录/ai-office"
npm install
npm run dev
```

创建服务端环境变量文件：

```bash
cp .env.example .env.local
```

macOS 12 等旧系统请使用默认的 `npm run dev`。完整 Workers 模式要求 macOS 13.5 或更高版本：

```bash
npm run dev:worker
```

## Linux 运行

```bash
cd "/你的项目目录/ai-office"
npm install
npm run dev
```

创建服务端环境变量文件：

```bash
cp .env.example .env.local
```

如果 Linux 服务器没有图形界面，可以让开发服务监听局域网地址：

```bash
npm run dev -- --hostname 0.0.0.0
```

然后通过服务器 IP 访问：

```text
http://服务器IP:3000/
```

请只在可信网络中开放开发服务，并通过防火墙限制访问范围。

完整 Workers 模式：

```bash
npm run dev:worker
```

Cloudflare 本地运行时要求 Linux 发行版支持 glibc 2.35 或更高版本。

## WSL2 运行

项目也可以在 Windows 的 WSL2 中运行：

```bash
cd "/mnt/c/你的项目目录/ai-office"
npm install
npm run dev
```

通常可以直接在 Windows 浏览器访问：

```text
http://127.0.0.1:3000/
```

如果项目位于 Linux 文件系统中，文件监听和依赖安装速度通常会比 `/mnt/c` 目录更快。

## 模型配置

### 方式一：在页面中配置

1. 打开页面右上角的“模型中心”。
2. 填写 OpenAI API Key 或阿里云百炼千问 API Key。
3. 选择主管 Agent 模型和员工默认模型。
4. 点击“测试连接”。
5. 给团队下达目标，或者指定某位员工执行。

密钥会保存在当前浏览器的 `localStorage`，并在执行任务时发送给本项目后端。不要在公共电脑或公开共享环境中保存个人密钥。

### 方式二：使用服务端环境变量

复制环境变量模板：

macOS / Linux：

```bash
cp .env.example .env.local
```

Windows PowerShell：

```powershell
Copy-Item .env.example .env.local
```

编辑 `.env.local`：

```dotenv
OPENAI_API_KEY=你的_OpenAI_API_Key
DASHSCOPE_API_KEY=你的_阿里云百炼_API_Key
```

重启开发服务后生效。

### 千问 Base URL

中国内地默认地址：

```text
https://dashscope.aliyuncs.com/compatible-mode/v1
```

不同地域的 API Key 和 Base URL 必须匹配。其他地域或业务空间专属地址可以直接在模型中心修改。

## 网络与代理

如果连接模型时出现 `Request timed out`、`Connect timeout` 或连接失败：

1. 在模型中心检查 API Base URL。
2. 确认 API Key 对应正确的模型服务和地域。
3. 在“HTTP / HTTPS 代理”中填写 Node.js 可访问的代理地址。

常见本机代理示例：

```text
http://127.0.0.1:7890
```

Node.js 服务不一定会自动继承 Windows、macOS 或浏览器的系统代理，因此需要在模型中心单独填写。

## 开发、构建与生产运行

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | 推荐的跨平台开发模式 |
| `npm run dev:worker` | 使用完整 Cloudflare Workers 本地运行时 |
| `npm run build` | 创建生产构建 |
| `npm start` | 启动已经构建的生产服务 |
| `npm run lint` | 检查代码规范 |
| `npx tsc --noEmit` | 检查 TypeScript 类型 |
| `npm test` | 重新构建并运行自动化测试 |

生产模式运行：

```bash
npm run build
npm start
```

默认监听：

```text
http://127.0.0.1:3000/
```

指定其他端口：

```bash
npm run dev -- --port 3001
```

生产服务指定端口：

```bash
npm start -- --port 3001
```

## 更新依赖

首次安装或正常开发：

```bash
npm install
```

从 Git 获取代码后，想严格按照 `package-lock.json` 安装：

```bash
npm ci
```

不要把其他操作系统生成的 `node_modules` 目录复制到当前电脑。切换系统后应删除 `node_modules` 并重新安装。

Windows PowerShell：

```powershell
Remove-Item -Recurse -Force node_modules
npm ci
```

macOS / Linux：

```bash
rm -rf node_modules
npm ci
```

## 常见问题

### 1. 浏览器提示无法访问或 `ERR_CONNECTION_REFUSED`

说明本地服务没有运行或已经退出。回到项目目录执行：

```bash
npm run dev
```

看到 `Local: http://localhost:3000/` 后再刷新浏览器。

### 2. 端口 3000 已被占用

直接更换端口：

```bash
npm run dev -- --port 3001
```

Windows 查看占用端口的进程：

```bat
netstat -ano | findstr :3000
```

macOS / Linux：

```bash
lsof -nP -iTCP:3000 -sTCP:LISTEN
```

### 3. Windows 安装后出现原生模块错误

不要复制 macOS 或 Linux 的 `node_modules`。在 Windows 项目目录重新执行：

```powershell
Remove-Item -Recurse -Force node_modules
npm ci
```

项目锁文件已经包含 Windows x64 所需的 SWC、esbuild、Sharp、Rolldown 和 workerd 平台依赖。

### 4. macOS 提示 Cloudflare Workers 不支持当前系统版本

使用：

```bash
npm run dev
```

不要在 macOS 13.5 以下使用 `npm run dev:worker`。

### 5. 页面显示“运行演示”

这表示当前任务需要的模型服务尚未配置。打开模型中心，填写相应 API Key，并确保主管和员工使用到的每个模型提供商都有可用密钥。

### 6. API Key 正确但提示额度不足

API Key 认证成功不代表账户一定有可用额度。请前往对应模型平台检查余额、项目预算、模型权限和地域。

### 7. 更换模型后任务仍失败

先在模型中心选择该模型作为主管模型并点击“测试连接”。测试成功后，再检查员工模型是否使用了另一个尚未配置密钥的提供商。

## 项目结构

```text
app/
  page.tsx                    # 办公室场景、员工配置、任务与交付交互
  globals.css                 # 像素办公室、响应式样式与动画
  layout.tsx                  # 页面信息与社交分享元数据
  api/
    health/route.ts           # 服务端模型连接状态
    connection-test/route.ts  # 密钥、网络与模型连接测试
    dispatch/route.ts         # 主管与员工 Agent 编排、流式事件
  lib/
    office-types.ts           # 模型、员工、Skill 与任务协议
    openai-runtime.ts         # 模型客户端、代理、时限和错误分类
tests/
  rendered-html.test.mjs      # 服务端渲染与接口回归测试
```

## 数据与安全说明

- 页面配置默认保存在当前浏览器，不会自动同步到其他电脑。
- 浏览器中保存的 API Key 会随任务请求发送到本项目后端。
- `.env.local` 已被 Git 忽略，不要把真实密钥提交到代码仓库。
- 公共部署或多人环境建议使用服务端环境变量和独立的密钥管理方案。
- 如果密钥曾出现在聊天、日志或公开仓库中，请立即在对应平台撤销并重新生成。

## 技术栈

React 19、TypeScript、OpenAI Agents SDK、OpenAI SDK、vinext、Vite、Cloudflare Workers、Zod 和 undici。

## 后续计划

- 持久化团队配置、任务历史和员工长期记忆
- 增加审批、暂停、重试与人工接管
- 支持更多自定义函数工具、MCP 服务和企业知识库
- 增加成本、延迟、Token 与模型效果对比面板

## License

可按开源计划补充许可证文件。
