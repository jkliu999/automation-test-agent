# Automation Test Agent

面向自动化测试项目的 Agent 平台 MVP，参考 `claude-code` 的运行时设计思想构建，但能力面聚焦在测试：

- 需求/源码/变更影响分析
- 自动生成测试计划 DSL
- 自动生成 Web/API/DB/巡检类用例工件
- 自动执行 API 测试
- 自动尝试执行 Web 冒烟测试
- 生成报告与门禁结果
- 支持 GitHub Actions 接入

## 设计目标

这个项目不是“纯生成测试脚本”，而是一个测试编排运行时：

1. 分析需求与源码变更
2. 选择需要执行的测试类型
3. 生成测试计划和测试工件
4. 执行确定性测试
5. 收集证据与生成报告
6. 作为 PR/发布门禁输出结果

## 当前 MVP 能力

- 自动分析 PRD 文本、源码目录、变更文件、OpenAPI
- 生成 `artifacts/test-plan.json`
- 生成 `artifacts/generated-tests/*.json|*.js`
- 执行 API 测试套件
- 在检测到本地 `playwright` 可用时执行 Web 冒烟测试
- 生成 `artifacts/report.json` 与 `artifacts/report.md`
- `gate` 命令可作为 CI 门禁，失败时返回非 0 退出码

## 项目结构

```text
automation-test-agent/
  docs/
  examples/
  src/
    agents/
    cli/
    core/
    executors/
    reporting/
    utils/
  .github/workflows/
  artifacts/
```

## 快速开始

1. 修改示例配置 [sample-config.json](/Users/alex/projects/automation-test-agent/examples/sample-config.json)
2. 准备输入：
   - `prdPath`
   - `repoPath`
   - `openApiPath`
   - `diffPath` 或 `changedFiles`
3. 运行：

```bash
node ./src/cli/index.js analyze --config ./examples/sample-config.json
node ./src/cli/index.js plan --config ./examples/sample-config.json
node ./src/cli/index.js generate --config ./examples/sample-config.json
node ./src/cli/index.js run --config ./examples/sample-config.json
```

或者直接执行：

```bash
node ./src/cli/index.js gate --config ./examples/sample-config.json
```

## 关键命令

- `analyze`: 只做影响面与风险分析
- `plan`: 生成测试计划 DSL
- `generate`: 生成测试工件
- `run`: 生成并执行
- `gate`: 生成、执行并输出门禁结果

## 多模型配置

系统默认不依赖模型，直接走规则引擎。

如果要启用智能增强，可以在配置中加入：

```json
{
  "llm": {
    "enabled": true,
    "provider": "openai-compatible",
    "model": "gpt-4.1",
    "baseUrl": "https://api.openai.com/v1",
    "apiKeyEnv": "OPENAI_API_KEY",
    "temperature": 0.2
  }
}
```

当前支持的 provider：

- `openai`
- `openai-compatible`
- `deepseek`
- `qwen`
- `dashscope`
- `anthropic`

也支持按阶段路由模型：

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

模型增强当前用于：

- 影响面分析增强
- 测试计划与额外用例补充

如果模型调用失败，系统会自动回退到规则引擎，不阻塞门禁。

## 关于 Web 执行器

MVP 不内置 Playwright 依赖。执行逻辑为：

- 若本地已安装 `playwright`，自动执行生成的脚本
- 若未安装，仍会生成脚本并把该测试标记为 `skipped`

这样系统可以在零依赖环境先跑通。

## 关于 GitHub 门禁

仓库中已提供 GitHub Actions 示例：

- [gate.yml](/Users/alex/projects/automation-test-agent/.github/workflows/gate.yml)

后续可扩展：

- GitHub Check Run
- PR 评论回写
- 发布后自动验收
- 企业微信/钉钉通知

## 文档

- [中文架构设计书](/Users/alex/projects/automation-test-agent/docs/architecture-cn.md)
