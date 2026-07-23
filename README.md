# HIVE AI Office

一个可观察、可操作、可配置的多智能体虚拟办公室。

HIVE Lead 作为主管 Agent 理解目标并调度专业员工 Agent。你既可以让主管自动分工，也可以明确指定某位员工执行；员工会调用自己启用的 Skill 完成任务，主管最后汇总交付。

## 当前功能

- 像素风虚拟办公室和 6 个可分配工位
- 5 名预设 AI 员工及可新增的自定义 SubAgent
- 每位员工独立配置姓名、职位、长期任务、系统指令、模型和 Skill
- 内置任务规划、联网研究、代码与数据、产品设计、内容写作、质量审校 Skill
- HIVE Lead 自动分工，或把任务直接指定给某位员工
- 基于 OpenAI Agents SDK 的主管 Agent + 员工 Agent 真实执行链路
- 同时支持 ChatGPT 与阿里千问，主管和员工可按角色混合选用不同提供商
- Web Search 与 Code Interpreter 托管工具按员工权限启用
- 右上角模型中心，可分别配置 OpenAI/千问 API Key、接口地址、HTTP 代理、请求时限和不同模型
- 一键连接测试，可区分网络超时、密钥无效、权限、额度和模型不支持
- 流式任务动态、员工交付物和主管最终汇总
- 员工在工位、协作区之间的走动动画
- 工作中、协作中、等待中、遇到问题、已完成五种状态
- 手动选择任意两名员工发起协作
- API Key 可保存在浏览器本地；未配置时自动使用演示流程
- 员工与模型配置保存在浏览器本地
- 响应式布局、键盘操作和减少动画偏好支持

## 本地运行

需要 Node.js `>=22.13.0`。macOS、Linux 和 Windows 均使用相同的 npm 命令。

```bash
npm install
npm run dev
```

打开终端显示的本地地址后，在右上角“模型中心”填写 OpenAI API Key 或阿里云百炼千问 API Key，即可运行对应模型的真实 Agent；密钥会保存在当前浏览器的 `localStorage`。不填写也可以体验完整前端演示。

### Windows 本地运行

推荐使用 64 位 Windows 11、Node.js 22 LTS 和项目自带的 npm。可以在 PowerShell、Windows Terminal 或 CMD 中运行：

```powershell
npm install
npm run dev
```

默认的 `npm run dev` 使用兼容预览模式，不依赖本机 Cloudflare Workers 运行时，页面和本项目的三个 API 接口都可工作。然后访问 `http://127.0.0.1:3000/`。

如果需要用与 Cloudflare 生产环境一致的本地 Workers 运行时，可在 Windows 11 x64 上运行：

```powershell
npm run dev:worker
```

Windows 创建本地环境变量文件可使用：

```powershell
Copy-Item .env.example .env.local
```

项目脚本已使用跨平台环境变量工具，不依赖 macOS/Linux 的 `VAR=value command` 语法。

建议填写后先把主管模型切换到要验证的模型，再点击“测试连接”。千问通过阿里云百炼的 OpenAI 兼容 Responses API 接入；中国内地默认地址是 `https://dashscope.aliyuncs.com/compatible-mode/v1`。不同地域的 API Key 与接口地址需要保持一致，可直接在模型中心修改千问 Base URL。

如果 OpenAI 官方地址在当前网络不可达，可以在模型中心把 OpenAI API Base URL 改为你可访问、且兼容 OpenAI Responses API 的服务地址。

如果浏览器或系统已配置代理，但 Node 服务仍然超时，请把代理地址填写到“HTTP / HTTPS 代理”，例如 `http://127.0.0.1:7890`。Node 服务不会自动继承 macOS 的系统代理设置。

也可以继续使用服务端环境变量作为备用方式：

```bash
cp .env.example .env.local
# 按需填写 OPENAI_API_KEY 和 DASHSCOPE_API_KEY
```

Windows 请使用上文的 `Copy-Item` 命令。

## 运行架构

```text
用户目标
  └─ HIVE Lead（主管 Agent）
       ├─ 自动选择员工，或遵循指定员工
       ├─ 员工 Agent A ── ChatGPT / 千问 + 自己的 Skills
       ├─ 员工 Agent B ── ChatGPT / 千问 + 自己的 Skills
       └─ 汇总、质检并输出最终交付
```

主管使用“Agents as tools”模式保留任务编排与最终答案的控制权。员工只有在自己的配置中启用了相应 Skill，才会获得对应工具。

## 构建与测试

```bash
npm run build
npx tsc --noEmit
npm test
```

## 项目结构

```text
app/
  page.tsx                 # 办公室场景、员工配置、任务与交付交互
  globals.css              # 像素办公室、配置界面、响应式样式与动画
  layout.tsx               # 页面信息与社交分享元数据
  api/
    health/route.ts        # 服务端模型连接状态
    connection-test/route.ts # 密钥、网络、模型连接测试
    dispatch/route.ts      # 主管与员工 Agent 编排、流式事件
  lib/
    office-types.ts        # 模型、员工、Skill 与任务协议
    openai-runtime.ts      # 独立客户端、代理、时限设置和错误分类
tests/
  rendered-html.test.mjs
```

## 配置说明

- 模型中心位于页面右上角。
- OpenAI 与千问 API Key 默认分别保存在当前浏览器，并随任务请求发送到项目后端。
- 主管模型、团队默认模型和每名员工模型均可跨提供商选择；运行时只初始化本次任务实际使用的模型服务。
- 千问默认使用阿里云百炼中国内地（北京）OpenAI 兼容地址，其他地域请同步更换 Base URL 和对应地域的 Key。
- 员工卡片和员工详情都可以打开配置界面。
- 自定义 Skill 当前作为该员工的附加系统指令；联网研究和代码执行使用托管工具。
- 公共部署或多人环境仍建议改用服务端环境变量。

## 下一步

- 持久化团队配置、任务历史和员工长期记忆
- 增加审批、暂停、重试与人工接管
- 支持更多自定义函数工具、MCP 服务和企业知识库
- 增加成本、延迟、Token 与模型效果对比面板

## 技术栈

React 19、TypeScript、OpenAI Agents SDK、vinext、Vite 和 Cloudflare Workers。

## License

可按你的开源计划补充许可证文件。
