import { readText } from '../utils/fs.js'

function getEnvValue(name) {
  if (!name) return undefined
  return process.env[name]
}

function stripCodeFence(text) {
  const trimmed = text.trim()
  const fencedMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i)
  if (fencedMatch) {
    return fencedMatch[1].trim()
  }
  return trimmed
}

function extractJson(text) {
  const cleaned = stripCodeFence(text)
  try {
    return JSON.parse(cleaned)
  } catch {
    const objectMatch = cleaned.match(/\{[\s\S]*\}$/)
    if (objectMatch) {
      return JSON.parse(objectMatch[0])
    }
    throw new Error('Model response is not valid JSON')
  }
}

function getStageConfig(config, stage) {
  const llm = config.llm ?? {}
  if (llm.routing?.[stage]) {
    return {
      ...llm,
      ...llm.routing[stage]
    }
  }
  return llm
}

function isLlmEnabled(config, stage) {
  const llmConfig = getStageConfig(config, stage)
  return Boolean(llmConfig?.enabled && llmConfig?.provider && llmConfig?.model)
}

async function callOpenAiCompatible(llmConfig, prompt) {
  const apiKey = llmConfig.apiKey ?? getEnvValue(llmConfig.apiKeyEnv)
  if (!apiKey) {
    throw new Error(
      `Missing API key for provider ${llmConfig.provider}. Expected env ${llmConfig.apiKeyEnv}.`
    )
  }

  const response = await fetch(
    `${llmConfig.baseUrl?.replace(/\/$/, '') ?? 'https://api.openai.com/v1'}/chat/completions`,
    {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        model: llmConfig.model,
        temperature: llmConfig.temperature ?? 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: prompt.system },
          { role: 'user', content: prompt.user }
        ]
      })
    }
  )

  if (!response.ok) {
    throw new Error(
      `OpenAI-compatible request failed: ${response.status} ${await response.text()}`
    )
  }

  const payload = await response.json()
  const content = payload?.choices?.[0]?.message?.content
  if (!content) {
    throw new Error('OpenAI-compatible response missing message content')
  }
  return extractJson(content)
}

async function callAnthropic(llmConfig, prompt) {
  const apiKey = llmConfig.apiKey ?? getEnvValue(llmConfig.apiKeyEnv)
  if (!apiKey) {
    throw new Error(
      `Missing API key for provider ${llmConfig.provider}. Expected env ${llmConfig.apiKeyEnv}.`
    )
  }

  const baseUrl = llmConfig.baseUrl?.replace(/\/$/, '') ?? 'https://api.anthropic.com/v1'
  const response = await fetch(`${baseUrl}/messages`, {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json'
    },
    body: JSON.stringify({
      model: llmConfig.model,
      max_tokens: llmConfig.maxTokens ?? 4000,
      temperature: llmConfig.temperature ?? 0.2,
      system: prompt.system,
      messages: [{ role: 'user', content: prompt.user }]
    })
  })

  if (!response.ok) {
    throw new Error(
      `Anthropic request failed: ${response.status} ${await response.text()}`
    )
  }

  const payload = await response.json()
  const content = payload?.content?.find(block => block.type === 'text')?.text
  if (!content) {
    throw new Error('Anthropic response missing text content')
  }
  return extractJson(content)
}

async function callModel(config, stage, prompt) {
  const llmConfig = getStageConfig(config, stage)
  const provider = llmConfig.provider

  if (
    provider === 'openai' ||
    provider === 'openai-compatible' ||
    provider === 'deepseek' ||
    provider === 'qwen' ||
    provider === 'dashscope'
  ) {
    return callOpenAiCompatible(llmConfig, prompt)
  }

  if (provider === 'anthropic') {
    return callAnthropic(llmConfig, prompt)
  }

  throw new Error(`Unsupported LLM provider: ${provider}`)
}

function buildAnalyzePrompt(context) {
  return {
    system: `You are a senior test architect. Return valid JSON only.
Goal: analyze product requirement, changed files and API surface, then refine test scope.
Output JSON shape:
{
  "modules": ["order"],
  "risk": "low|medium|high",
  "recommendedSuites": ["webSmoke"],
  "notableFlows": ["checkout payment flow"],
  "assumptions": ["..."]
}`,
    user: `Project: ${context.projectName}
Trigger: ${context.trigger}
Rule based baseline:
${JSON.stringify(context.baseline, null, 2)}

Changed files:
${context.changedFiles.join('\n') || '(none)'}

OpenAPI paths:
${context.openApiPaths.join('\n') || '(none)'}

PRD excerpt:
${context.prdText.slice(0, 5000)}

Return strict JSON only.`
  }
}

function buildPlanPrompt(context) {
  return {
    system: `You are a senior QA automation planner. Return valid JSON only.
Goal: extend or refine the generated test plan.
Output JSON shape:
{
  "extraSuites": [
    {
      "suiteId": "custom-suite",
      "type": "apiRegression|webSmoke|orderPaymentE2E|releaseValidation|dataConsistency|patrol",
      "priority": "high|medium|low",
      "cases": [
        {
          "id": "CASE-001",
          "name": "case name",
          "type": "api|web|db",
          "request": { "method": "GET", "url": "http://..." },
          "target": { "url": "http://..." },
          "command": "echo hello",
          "assertions": [{ "type": "status", "equals": 200 }]
        }
      ]
    }
  ],
  "extraCasesBySuiteId": {
    "api-regression": [
      {
        "id": "API-999",
        "name": "extra case",
        "type": "api",
        "request": { "method": "GET", "url": "http://..." },
        "assertions": [{ "type": "statusIn", "equals": [200, 404] }]
      }
    ]
  },
  "notes": ["..."]
}`,
    user: `Project: ${context.projectName}
Analysis:
${JSON.stringify(context.analysis, null, 2)}

Rule based plan:
${JSON.stringify(context.plan, null, 2)}

PRD excerpt:
${context.prdText.slice(0, 5000)}

Return strict JSON only. Add only actionable cases that can be executed deterministically.`
  }
}

function normalizeAnalyzeEnhancement(data) {
  return {
    modules: Array.isArray(data?.modules) ? data.modules.filter(Boolean) : [],
    risk:
      data?.risk === 'low' || data?.risk === 'medium' || data?.risk === 'high'
        ? data.risk
        : undefined,
    recommendedSuites: Array.isArray(data?.recommendedSuites)
      ? data.recommendedSuites.filter(Boolean)
      : [],
    notableFlows: Array.isArray(data?.notableFlows)
      ? data.notableFlows.filter(Boolean)
      : [],
    assumptions: Array.isArray(data?.assumptions)
      ? data.assumptions.filter(Boolean)
      : []
  }
}

function normalizePlanEnhancement(data) {
  return {
    extraSuites: Array.isArray(data?.extraSuites) ? data.extraSuites : [],
    extraCasesBySuiteId:
      data?.extraCasesBySuiteId && typeof data.extraCasesBySuiteId === 'object'
        ? data.extraCasesBySuiteId
        : {},
    notes: Array.isArray(data?.notes) ? data.notes.filter(Boolean) : []
  }
}

export async function maybeEnhanceAnalysis(config, context) {
  if (!isLlmEnabled(config, 'analyze')) {
    return null
  }
  const prompt = buildAnalyzePrompt(context)
  const data = await callModel(config, 'analyze', prompt)
  return normalizeAnalyzeEnhancement(data)
}

export async function maybeEnhancePlan(config, context) {
  if (!isLlmEnabled(config, 'plan')) {
    return null
  }
  const prompt = buildPlanPrompt(context)
  const data = await callModel(config, 'plan', prompt)
  return normalizePlanEnhancement(data)
}

export async function maybeLoadPromptContext(config) {
  const prdText = await readText(config.prdPath, '')
  return { prdText }
}
