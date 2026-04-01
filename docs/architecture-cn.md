# 自动化测试 Agent 平台架构设计书

## 1. 目标

构建一套面向自动化测试项目的 Agent 平台，使系统能够基于：

- 产品需求文档
- 源码仓库
- OpenAPI/接口定义
- 变更文件 / Git Diff
- 发布事件 / PR 事件 / 定时任务

自动完成以下动作：

1. 分析影响面
2. 生成测试用例与测试计划
3. 自动执行一整套测试
4. 产出证据、报告与门禁结论

## 2. 为什么参考 claude-code

参考的不是它的“coding 工具面”，而是它的运行时思想：

- 主循环驱动
- 多 agent 协作
- 队列化异步事件回流
- 工具能力面清晰
- 长链路任务可编排

## 3. 总体架构

```mermaid
flowchart TD
    IN[PRD / 源码 / OpenAPI / Diff / 发布事件]
    ORCH[Orchestrator Loop]
    IMPACT[Impact Analyzer]
    CASE[Case Planner]
    GEN[Artifact Generator]
    EXEC[Execution Engine]
    API[API Executor]
    WEB[Web Executor]
    DB[DB Executor]
    LOG[Log/Notify Executor]
    REP[Report Writer]
    GATE[CI Gate]
    KB[Rules / History / Templates]

    IN --> ORCH
    ORCH --> IMPACT
    IMPACT --> CASE
    CASE --> GEN
    GEN --> EXEC
    EXEC --> API
    EXEC --> WEB
    EXEC --> DB
    EXEC --> LOG
    API --> REP
    WEB --> REP
    DB --> REP
    LOG --> REP
    REP --> GATE
    KB --> IMPACT
    KB --> CASE
```

## 4. 核心模块

### 4.1 Orchestrator

作用类似 `claude-code` 的 `query.ts`，但聚焦测试任务：

- 驱动分析
- 驱动计划生成
- 驱动工件生成
- 驱动执行
- 汇总门禁结论

### 4.2 Impact Analyzer

输入：

- PRD
- repo 文件结构
- diff / changed files
- OpenAPI

输出：

- 风险等级
- 受影响模块
- 推荐测试套件

### 4.3 Case Planner

产出统一 DSL：

- suite 列表
- case 列表
- 断言策略
- 执行优先级

### 4.4 Artifact Generator

生成：

- API 测试 JSON
- Web smoke 脚本
- DB 校验定义
- 巡检定义

### 4.4.1 LLM Provider Layer

为了支持不同模型，这个项目增加了一层独立模型适配层，而不是把模型调用写死在分析器或规划器中。

模型层有两个目标：

- 支持多模型、多供应商切换
- 模型不可用时自动回退到规则引擎

当前增强点：

- `Impact Analyzer`：增强风险判断、模块识别、推荐套件
- `Case Planner`：补充额外用例和测试说明

### 4.5 Execution Engine

统一调度各执行器：

- API executor
- Web executor
- DB executor
- Notify/log executor

### 4.6 Report Writer

输出：

- `report.json`
- `report.md`
- 门禁结果

## 5. 测试类型覆盖

平台支持以下 6 类项目：

1. Web 冒烟测试机器人
2. API 自动回归平台
3. 订单/支付端到端测试机器人
4. 发布后自动验收机器人
5. 数据一致性校验机器人
6. 失败自动截图抓日志并通知的巡检机器人

## 6. 统一 DSL 设计

```json
{
  "suiteId": "api-regression-user",
  "type": "api-regression",
  "priority": "high",
  "cases": [
    {
      "id": "API-001",
      "name": "GET /health 返回 200",
      "request": {
        "method": "GET",
        "url": "https://example.com/health"
      },
      "assertions": [
        { "type": "status", "equals": 200 }
      ]
    }
  ]
}
```

这样做的好处：

- 模型生成和执行器解耦
- 不同测试类型共享统一生命周期
- 可以稳定做门禁与报告

## 7. 门禁设计

### 7.1 L0 Fast Gate

- 关键 API
- 关键 Web smoke
- 3 到 8 分钟

### 7.2 L1 Standard Gate

- 变更影响相关 API/Web/DB 回归
- 10 到 25 分钟

### 7.3 L2 Extended Validation

- 发布后验收
- 订单/支付端到端
- 巡检、数据一致性

## 8. 与 claude-code 的映射

| claude-code | 本项目 |
|---|---|
| `main.tsx` | CLI / CI 入口 |
| `query.ts` | `orchestrator.js` |
| `AgentTool` | 分析/用例/执行代理 |
| `tools/*` | API/Web/DB/Log 工具 |
| `bridge/*` | GitHub/CI 门禁桥 |
| `messageQueue` | 测试任务与结果总线 |
| `memory` | 测试规则与历史失败库 |

## 8.1 模型配置设计

基础配置：

```json
{
  "llm": {
    "enabled": true,
    "provider": "openai-compatible",
    "model": "gpt-4.1",
    "baseUrl": "https://api.openai.com/v1",
    "apiKeyEnv": "OPENAI_API_KEY"
  }
}
```

按阶段路由：

```json
{
  "llm": {
    "enabled": true,
    "routing": {
      "analyze": {
        "enabled": true,
        "provider": "deepseek",
        "model": "deepseek-chat",
        "baseUrl": "https://api.deepseek.com/v1",
        "apiKeyEnv": "DEEPSEEK_API_KEY"
      },
      "plan": {
        "enabled": true,
        "provider": "anthropic",
        "model": "claude-sonnet-4-5",
        "baseUrl": "https://api.anthropic.com/v1",
        "apiKeyEnv": "ANTHROPIC_API_KEY"
      }
    }
  }
}
```

兼容范围：

- OpenAI
- Anthropic
- DeepSeek
- Qwen / DashScope
- 任何 OpenAI 协议兼容网关

## 9. MVP 边界

本版本的边界是：

- 零外部依赖优先
- Web 执行器按“有 Playwright 即执行”模式设计
- DB 校验先使用 shell/sql 命令适配，不内置数据库驱动
- GitHub 上传与真正 Check Run 回写不在当前默认离线 MVP 内

## 10. 后续扩展

- 集成 Playwright 正式依赖
- 增加 GitHub Check Run API
- 增加企业微信/钉钉通知适配器
- 增加历史失败归因与 flaky 管理
- 增加 LSP/AST 级变更影响分析
