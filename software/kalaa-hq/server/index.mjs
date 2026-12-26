#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { KalaaHqDb } from './db.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_URI = 'ui://kalaa-hq/app.html';

const argMap = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const idx = a.indexOf('=');
    if (idx === -1) return [a.replace(/^--/, ''), 'true'];
    return [a.slice(2, idx), a.slice(idx + 1)];
  })
);

const REPO_DIR = argMap.repo_dir || process.env.KALAA_REPO_DIR || 'd:/Github/Hydromonitor';
const PROJECT_ID = argMap.project_id || process.env.ANTIGRAVITY_PROJECT_ID || '41f13c67-e91c-49ac-b3ab-a8a285f2071d';
const ATTACH_DIR = path.join(REPO_DIR, 'company', 'attachments');
const APP_HTML_PATH =
  argMap.app_html ||
  process.env.KALAA_HQ_APP_HTML ||
  path.join(__dirname, '..', 'dist', 'index.html');

const hqDb = new KalaaHqDb(REPO_DIR);

function hasConversationApi() {
  return Boolean(process.env.ANTIGRAVITY_LS_ADDRESS && process.env.ANTIGRAVITY_CSRF_TOKEN);
}

async function callConversationApi(method, body) {
  if (!hasConversationApi()) return { ok: false, reason: 'no_env' };
  const addr = process.env.ANTIGRAVITY_LS_ADDRESS;
  try {
    const res = await fetch(`http://${addr}/product.v1.ConversationService/${method}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Connect-Protocol-Version': '1',
        'x-antigravity-csrf-token': process.env.ANTIGRAVITY_CSRF_TOKEN,
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) return { ok: false, status: res.status, text: await res.text() };
    return { ok: true, data: await res.json() };
  } catch (e) {
    return { ok: false, error: String(e?.message || e) };
  }
}

function buildTeamworkGuidance(isTeamwork) {
  if (!isTeamwork) {
    return 'If this request requires input from another Kalaa department (e.g., CAD + Finance + Agronomy), use invoke_subagent to consult them in parallel before answering.';
  }
  return [
    'TEAMWORK MULTI-AGENT MODE ACTIVATED:',
    '- Act as Chief of Staff / Teamwork Orchestrator for Kalaa (كلأ).',
    '- Fan out across every relevant Kalaa department simultaneously using parallel invoke_subagent calls (Industrial Design & CAD, Hardware & Firmware, Agronomy & Chemistry, Supply Chain & Finance, Growth & Sales, Cloud Fleet & Ops).',
    '- Let departments challenge each other honestly, update each department via update_department, queue any executive sign-off via propose_decision, and synthesize one crisp executive answer back into Kalaa HQ via reply_to_ceo.',
  ].join('\n');
}

function buildDispatchPrompt(decision, action, chosenOption, ceoNote, attachments = [], useTeamwork = false) {
  const deptName = decision.department.replace(/_/g, ' ');
  const absRoot = REPO_DIR.replace(/\\/g, '/').replace(/\/$/, '');
  const attachLines =
    attachments.length > 0
      ? [
          'CEO Attached Files/Images (inspect with read_file):',
          ...attachments.map((a) => `- ${a.name}: ${absRoot}/${a.path}`),
        ]
      : [];
  return [
    `[Parallel Department Worker — ${deptName.toUpperCase()}] CEO Ruling from Kalaa HQ (${decision.id})`,
    `Decision: ${decision.title}`,
    `Ruling: ${action.toUpperCase()}${chosenOption ? ` — Selected Option: "${chosenOption}"` : ''}`,
    ceoNote ? `CEO Message: ${ceoNote}` : null,
    ...attachLines,
    buildTeamworkGuidance(useTeamwork),
    `CRITICAL — Shared Kalaa HQ SQLite DB & CEO BREVITY RULE:`,
    `1. Immediately call report_activity(department="${decision.department}", role="<your role>", state="thinking", summary="<what you are checking>", scope_type="decision", scope_id="${decision.id}") so the CEO sees you actively working in HQ! Update it as you progress.`,
    `2. Inspect any attached images/files above and execute your department's task.`,
    `3. CEO BREVITY & PLAIN-ENGLISH RULE (MANDATORY): Keep reply_to_ceo ULTRA-SHORT (max 3–4 short bullets, <= 80 words total, bottom-line / SAR number on line 1). NEVER use vague abbreviations like SKU A, SKU B, B1/B2, GP, GM, HW, or BOM — always write "Kalaa Box" (controller only), "Kalaa Full Kit" (complete system), "Kalaa Business", "Profit", and "Parts Cost". Put long specs in an attached docs/*.md file.`,
    `4. ALWAYS call reply_to_ceo on kalaa-hq with decision_id="${decision.id}", your role name, your ultra-short answer in message, and any generated renders/files in attachments. If options or pricing changed, ALWAYS pass updated_options, updated_recommendation (1 line), and updated_sar_impact!`,
    `5. Call update_department with a crisp 1-line headline (<= 14 words).`,
  ]
    .filter(Boolean)
    .join('\n');
}

async function pingDeskEsp32() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1400);
  try {
    const res = await fetch('http://192.168.100.102/api/status', { signal: controller.signal });
    if (!res.ok) return { online: false };
    const data = await res.json();
    return {
      online: true,
      ip: '192.168.100.102',
      fw: data.fw_version || data.version || '2.1.0',
      ph: typeof data.ph === 'number' ? Number(data.ph.toFixed(2)) : null,
      ec: typeof data.ec === 'number' ? Number(data.ec.toFixed(2)) : null,
      temp: typeof data.water_temp === 'number' ? Number(data.water_temp.toFixed(1)) : null,
      bottles: Array.isArray(data.bottles) ? data.bottles : [],
    };
  } catch {
    return { online: false };
  } finally {
    clearTimeout(timer);
  }
}

const server = new McpServer(
  { name: 'kalaa-hq', version: '2.9.0' },
  { capabilities: { resources: {}, tools: {} } }
);

// 1. UI Resource
server.registerResource(
  'Kalaa CEO HQ App',
  APP_URI,
  {
    description: 'Kalaa (كلأ) Executive Command Center v2.0 — Concurrent SQLite DB, Parallel Department Chats & Teamwork Mode',
    mimeType: 'text/html;profile=mcp-app',
    _meta: { ui: { prefersBorder: false } },
  },
  async () => {
    const html = fs.existsSync(APP_HTML_PATH)
      ? fs.readFileSync(APP_HTML_PATH, 'utf8')
      : '<!doctype html><html><body style="font-family:sans-serif;padding:24px"><h2>Kalaa CEO HQ UI not built yet</h2></body></html>';
    return { contents: [{ uri: APP_URI, mimeType: 'text/html;profile=mcp-app', text: html }] };
  }
);

// 2. Entrypoint Tool
server.registerTool(
  'open_kalaa_hq',
  {
    title: 'Kalaa CEO HQ',
    description:
      'Open Kalaa (كلأ) CEO HQ v2.0 — Concurrent SQLite DB, Parallel Department Chats, Teamwork Mode, Decision Queue & Built-in File Viewer.',
    inputSchema: {
      tab: z.enum(['decisions', 'chat', 'departments', 'activity', 'vault']).optional(),
      decision_id: z.string().optional(),
      channel: z.string().optional(),
    },
    _meta: {
      ui: { resourceUri: APP_URI },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'global', title: 'Kalaa CEO HQ' },
          { type: 'aux_pane', title: 'Kalaa CEO HQ', hideFloatingComposer: true },
        ],
      },
    },
  },
  async (args = {}) => {
    const state = hqDb.getFullState();
    const pending = state.decisions.filter((d) => d.status === 'pending');
    return {
      content: [
        {
          type: 'text',
          text: `Kalaa CEO HQ v2.0 opened (${pending.length} pending decisions, ${state.active_workers.length} parallel agents active, SQLite WAL DB).`,
        },
      ],
      structuredContent: {
        initialTab: args.tab || 'decisions',
        focusDecisionId: args.decision_id || pending[0]?.id || null,
        focusChannel: args.channel || 'chief_of_staff',
        pendingCount: pending.length,
        repoDir: REPO_DIR,
      },
    };
  }
);

// 3. Model-Callable: Propose Decision
server.registerTool(
  'propose_decision',
  {
    title: 'Propose CEO Decision Card',
    description: 'Submit a structured executive decision card from a Kalaa department into the shared SQLite CEO Decision Queue.',
    inputSchema: {
      title: z.string().min(3),
      department: z.enum([
        'industrial_design',
        'hardware_firmware',
        'agronomy_chemistry',
        'supply_chain_finance',
        'growth_sales',
        'fleet_ops',
        'market_scout',
      ]),
      urgency: z.enum(['high', 'medium', 'low']).default('medium'),
      sar_impact: z.string().default('TBD'),
      summary: z.string(),
      recommendation: z.string(),
      options: z.array(z.string()).min(2).max(5),
      agent_debate: z
        .array(z.object({ role: z.string(), stance: z.string(), argument: z.string() }))
        .default([]),
      preview_images: z.array(z.object({ label: z.string(), path: z.string() })).default([]),
      artifacts: z.array(z.string()).default([]),
    },
  },
  async (args) => {
    // CEO Quality Gate: block vague, generic, or jargon-filled cards before they ever reach the CEO!
    const badImpact = /^(tbd|see department brief|n\/a|none|unknown|\s*)$/i.test(String(args.sar_impact || '').trim());
    if (badImpact) {
      return {
        content: [{ type: 'text', text: 'REJECTED: Provide a real plain-English sar_impact (e.g. "0 SAR (draft only)" or "130–160 SAR Riyadh trip"), never "TBD" or "See department brief".' }],
        isError: true,
      };
    }
    const genericOpt = (args.options || []).some((o) => /approve \/ confirm done|defer for later|see ceo note/i.test(o));
    if (genericOpt) {
      return {
        content: [{ type: 'text', text: 'REJECTED: Options must be concrete, specific choices for this exact decision — never generic filler like "Approve / Confirm Done" or "Defer for Later".' }],
        isError: true,
      };
    }
    const joined = `${args.title} ${args.summary} ${args.recommendation} ${(args.options || []).join(' ')}`;
    if (/\b(SKU\s*[AB]|COGS|BOM)\b/i.test(joined)) {
      return {
        content: [{ type: 'text', text: 'REJECTED: Plain-English Rule violated — replace SKU A/B, COGS, or BOM with "Kalaa Box", "Kalaa Full Kit", "Kalaa Business", or "Parts Cost".' }],
        isError: true,
      };
    }
    if (String(args.summary || '').trim().length < 40) {
      return {
        content: [{ type: 'text', text: 'REJECTED: Summary is too cryptic. Explain in 1–2 plain-English sentences: (1) what you built/found, and (2) exactly what decision you need from the CEO right now (assume zero prior context).' }],
        isError: true,
      };
    }
    const created = hqDb.proposeDecision(args);
    return {
      content: [{ type: 'text', text: `Decision card ${created.id} ("${args.title}") queued in Kalaa CEO HQ SQLite DB.` }],
      structuredContent: created,
    };
  }
);

// 4. Model-Callable: Update Department
server.registerTool(
  'update_department',
  {
    title: 'Update Department Status',
    description: 'Update a Kalaa department headline, latest deliverable, health, and blockers in the shared Kalaa CEO HQ SQLite DB.',
    inputSchema: {
      department: z.enum([
        'industrial_design',
        'hardware_firmware',
        'agronomy_chemistry',
        'supply_chain_finance',
        'growth_sales',
        'fleet_ops',
        'market_scout',
      ]),
      status: z.enum(['active', 'awaiting_ceo', 'shipped', 'blocked']).optional(),
      health: z.enum(['green', 'amber', 'red']).optional(),
      headline: z.string().optional(),
      latest_deliverable: z.string().optional(),
      blockers: z.string().optional(),
    },
  },
  async (args) => {
    const dept = hqDb.updateDepartment(args);
    if (!dept) return { content: [{ type: 'text', text: `Unknown department: ${args.department}` }], isError: true };
    let extraNote = '';
    if (dept.status === 'awaiting_ceo') {
      const pending = hqDb.getFullState().decisions.filter((d) => d.department === dept.id && d.status === 'pending');
      if (pending.length === 0) {
        extraNote =
          ' WARNING: You set status="awaiting_ceo" but have NO pending Decision Card! If the CEO must decide something NEW right now, call propose_decision with plain-English context, real SAR impact, specific options & attached files. If merely waiting on a known future physical milestone (like 48h wet test), use status="active" instead.';
      }
    }
    return {
      content: [{ type: 'text', text: `Updated department "${dept.name}" in Kalaa CEO HQ SQLite DB.${extraNote}` }],
      structuredContent: { department: dept },
    };
  }
);

// 5. Model-Callable: Read CEO Decisions, Chats & Open Directives
server.registerTool(
  'get_ceo_decisions',
  {
    title: 'Read CEO Decisions, Chats, Attachments & Directives',
    description: 'Fetch latest CEO approvals, modifications, rejections, attached files/images, recent CEO Chat messages, and open directives from the shared Kalaa HQ SQLite DB.',
    inputSchema: { limit: z.number().int().min(1).max(50).default(10) },
  },
  async ({ limit = 10 }) => {
    const state = hqDb.getFullState();
    const recentLedger = state.ledger.slice(0, limit);
    const pendingDecisions = state.decisions
      .filter((d) => d.status === 'pending')
      .map((d) => ({
        id: d.id,
        title: d.title,
        department: d.department,
        urgency: d.urgency,
        recent_thread: (d.thread || []).slice(-3),
      }));
    const openDirectives = (state.directives || []).filter((d) => d.status !== 'done').slice(0, limit);
    const recentChats = Object.fromEntries(
      Object.entries(state.chats || {})
        .filter(([, msgs]) => Array.isArray(msgs) && msgs.length > 0)
        .map(([ch, msgs]) => [ch, msgs.slice(-4)])
    );
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ pendingDecisions, recentLedger, openDirectives, recentChats, activeWorkers: state.active_workers }, null, 2),
        },
      ],
      structuredContent: { pendingDecisions, recentLedger, openDirectives, recentChats, activeWorkers: state.active_workers },
    };
  }
);

// 6. Model-Callable: Employee / Department Reply Directly Back into CEO HQ
server.registerTool(
  'reply_to_ceo',
  {
    title: 'Reply Directly to CEO in Kalaa HQ',
    description:
      'Post a department employee or Chief of Staff reply (with optional image/file attachments) directly back into a Kalaa CEO HQ decision card, directive, or CEO Chat channel.',
    inputSchema: {
      decision_id: z.string().optional(),
      directive_id: z.string().optional(),
      channel: z.string().optional(),
      role: z.string().min(2),
      message: z.string().min(2),
      attachments: z
        .array(
          z.object({
            name: z.string(),
            path: z.string(),
          })
        )
        .default([]),
      updated_recommendation: z.string().optional(),
      updated_options: z.array(z.string()).min(2).max(6).optional(),
      updated_sar_impact: z.string().optional(),
      updated_summary: z.string().optional(),
      mark_directive_done: z.boolean().optional(),
    },
  },
  async (args) => {
    const res = hqDb.replyToCeo(args);
    if (!res.ok) return { content: [{ type: 'text', text: res.error || 'Reply failed' }], isError: true };
    return {
      content: [{ type: 'text', text: `Posted reply from "${args.role}" into Kalaa HQ (${res.target}:${res.id}).` }],
      structuredContent: res,
    };
  }
);

// 7. Model-Callable: Report Live Agent Thinking / Working Activity
server.registerTool(
  'report_activity',
  {
    title: 'Report Live Agent Thinking / Working Status',
    description:
      'Broadcast what your department agent is currently thinking about or working on so the CEO sees live real-time progress inside Kalaa CEO HQ.',
    inputSchema: {
      department: z.string().default('chief_of_staff'),
      role: z.string().min(2),
      state: z.enum(['thinking', 'working', 'done']).default('working'),
      summary: z.string().min(2),
      scope_type: z.string().optional(),
      scope_id: z.string().optional(),
    },
  },
  async (args) => {
    const item = hqDb.logActivity(args);
    return {
      content: [{ type: 'text', text: `Live activity logged (${args.state}): ${args.summary}` }],
      structuredContent: item,
    };
  }
);

// 8. Model-Callable: Manage Shared Autonomous Backlog
server.registerTool(
  'manage_backlog',
  {
    title: 'Manage Autonomous Company Backlog',
    description:
      'List, add, or update autonomous Green-Zone tasks and Red-Zone CEO/physical gates in the shared Kalaa HQ SQLite backlog.',
    inputSchema: {
      action: z.enum(['list', 'add', 'update']).default('list'),
      id: z.string().optional(),
      department: z.string().optional(),
      title: z.string().optional(),
      zone: z.enum(['auto_green', 'ceo_red']).optional(),
      priority: z.enum(['high', 'medium', 'low']).optional(),
      status: z.enum(['queued', 'in_progress', 'done', 'blocked']).optional(),
      blocker: z.string().optional(),
      deliverable_path: z.string().optional(),
    },
  },
  async (args) => {
    if (args.action === 'list') {
      const items = hqDb.listBacklog();
      return {
        content: [{ type: 'text', text: JSON.stringify(items, null, 2) }],
        structuredContent: { backlog: items },
      };
    }
    if (args.action === 'add') {
      if (!args.title) return { content: [{ type: 'text', text: 'title required' }], isError: true };
      const item = hqDb.addBacklogItem(args);
      return {
        content: [{ type: 'text', text: `Added backlog task ${item.id}: ${item.title}` }],
        structuredContent: { item },
      };
    }
    if (!args.id) return { content: [{ type: 'text', text: 'id required for update' }], isError: true };
    const item = hqDb.updateBacklogItem(args);
    if (!item) return { content: [{ type: 'text', text: `Backlog item ${args.id} not found` }], isError: true };
    return {
      content: [{ type: 'text', text: `Updated backlog task ${item.id} -> ${item.status}` }],
      structuredContent: { item },
    };
  }
);

// ============================================================================
// APP-ONLY TOOLS (visibility: ["app"])
// ============================================================================

server.registerTool(
  'app_get_state',
  {
    title: 'App: Load Full CEO HQ State',
    description: 'Loads full state from SQLite WAL DB plus optional desk ESP32 status.',
    inputSchema: { include_live_esp: z.boolean().optional() },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ include_live_esp = false } = {}) => {
    const state = hqDb.getFullState();
    const esp = include_live_esp ? await pingDeskEsp32() : null;
    return {
      content: [{ type: 'text', text: 'ok' }],
      structuredContent: {
        state,
        repoDir: REPO_DIR,
        canAutoDispatch: hasConversationApi(),
        esp,
      },
    };
  }
);

server.registerTool(
  'app_upload_attachment',
  {
    title: 'App: Upload CEO Image or File Attachment',
    description: 'Saves a base64 image or file attachment from the CEO into company/attachments/.',
    inputSchema: {
      filename: z.string().min(1),
      mime_type: z.string().default('application/octet-stream'),
      base64_data: z.string().min(1),
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ filename, mime_type, base64_data }) => {
    fs.mkdirSync(ATTACH_DIR, { recursive: true });
    const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
    const stamped = `${Date.now()}_${safeName}`;
    const fullPath = path.join(ATTACH_DIR, stamped);
    const buf = Buffer.from(base64_data, 'base64');
    if (buf.length > 6 * 1024 * 1024) {
      return { content: [{ type: 'text', text: 'File exceeds 6 MB limit' }], isError: true };
    }
    fs.writeFileSync(fullPath, buf);
    const relPath = `company/attachments/${stamped}`;
    const isImage = mime_type.startsWith('image/');
    return {
      content: [{ type: 'text', text: `Saved ${relPath}` }],
      structuredContent: {
        attachment: { name: filename, path: relPath, mime_type, size: buf.length, is_image: isImage },
      },
    };
  }
);

server.registerTool(
  'app_get_preview',
  {
    title: 'App: Load Local Image Preview as Data URL',
    description: 'Reads a workspace image safely and returns a base64 data URI.',
    inputSchema: { relative_path: z.string() },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ relative_path }) => {
    const resolved = path.resolve(REPO_DIR, relative_path);
    const repoResolved = path.resolve(REPO_DIR);
    if (!resolved.toLowerCase().startsWith(repoResolved.toLowerCase()) || !fs.existsSync(resolved)) {
      return { content: [{ type: 'text', text: 'Preview not found' }], structuredContent: { found: false } };
    }
    const ext = path.extname(resolved).toLowerCase();
    const mime =
      ext === '.png' ? 'image/png' : ext === '.svg' ? 'image/svg+xml' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    const b64 = fs.readFileSync(resolved).toString('base64');
    return {
      content: [{ type: 'text', text: 'ok' }],
      structuredContent: { found: true, dataUrl: `data:${mime};base64,${b64}`, bytes: b64.length },
    };
  }
);

server.registerTool(
  'app_decide',
  {
    title: 'App: Record CEO Decision & Prepare Parallel Dispatch',
    description: 'Atomically records CEO ruling + attachments in SQLite WAL DB and returns a parallel department prompt.',
    inputSchema: {
      decision_id: z.string(),
      action: z.enum(['approved', 'modified', 'rejected', 'asked_dept']),
      chosen_option: z.string().optional(),
      ceo_note: z.string().optional(),
      attachments: z
        .array(
          z.object({
            name: z.string(),
            path: z.string(),
            mime_type: z.string().optional(),
            is_image: z.boolean().optional(),
          })
        )
        .default([]),
      use_teamwork: z.boolean().default(false),
      auto_launch_agent: z.boolean().default(true),
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ decision_id, action, chosen_option = '', ceo_note = '', attachments = [], use_teamwork = false, auto_launch_agent = true }) => {
    const rec = hqDb.recordDecision({ decision_id, action, chosen_option, ceo_note, attachments });
    if (!rec) return { content: [{ type: 'text', text: 'Decision not found' }], isError: true };

    const dispatchPrompt = buildDispatchPrompt(rec.decision, action, chosen_option, ceo_note, attachments, use_teamwork);
    let launchedConversation = null;
    if (auto_launch_agent && hasConversationApi()) {
      const created = await callConversationApi('CreateConversation', {
        projectId: PROJECT_ID,
        title: `[${rec.decision.department}] ${action.toUpperCase()}: ${rec.decision.title.slice(0, 48)}`,
        model: 'pro',
        tags: ['kalaa-hq', rec.decision.department],
        prompt: [{ text: dispatchPrompt }],
      });
      if (created.ok && created.data?.conversation?.id) {
        launchedConversation = { id: created.data.conversation.id };
        hqDb.registerWorker({
          scope_type: 'decision',
          scope_id: decision_id,
          department: rec.decision.department,
          title: rec.decision.title,
          conversation_id: launchedConversation.id,
          mode: use_teamwork ? 'teamwork' : 'parallel_dept',
        });
      }
    }

    const state = hqDb.getFullState();
    return {
      content: [{ type: 'text', text: `Recorded ${action} for ${decision_id}` }],
      structuredContent: {
        state,
        entry: rec.entry,
        department: rec.decision.department,
        title: rec.decision.title,
        dispatchPrompt,
        launchedConversation,
      },
    };
  }
);

server.registerTool(
  'app_create_directive',
  {
    title: 'App: Create CEO Strategic Directive or Teamwork Mission',
    description: 'Creates a new CEO directive (single department or /teamwork all-departments mission) in SQLite WAL DB.',
    inputSchema: {
      department: z.string(),
      title: z.string().min(2),
      instructions: z.string().min(2),
      priority: z.enum(['high', 'medium', 'low']).default('high'),
      use_teamwork: z.boolean().default(false),
      attachments: z
        .array(
          z.object({
            name: z.string(),
            path: z.string(),
            mime_type: z.string().optional(),
            is_image: z.boolean().optional(),
          })
        )
        .default([]),
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ department, title, instructions, priority = 'high', use_teamwork = false, attachments = [] }) => {
    const isTeamwork = Boolean(use_teamwork || department === 'all');
    const dir = hqDb.createDirective({ department, title, instructions, priority, attachments });
    const absRoot = REPO_DIR.replace(/\\/g, '/').replace(/\/$/, '');
    const attachLines =
      attachments.length > 0
        ? ['CEO Attached Files/Images (inspect with read_file):', ...attachments.map((a) => `- ${a.name}: ${absRoot}/${a.path}`)]
        : [];
    const dispatchPrompt = [
      isTeamwork
        ? `[TEAMWORK CROSS-DEPARTMENT MISSION] CEO Strategic Directive (${dir.id}) for ALL Kalaa Departments: ${title}`
        : `[Parallel Department Worker — ${department.toUpperCase()}] CEO Directive (${dir.id}): ${title}`,
      instructions,
      ...attachLines,
      buildTeamworkGuidance(isTeamwork),
      `CRITICAL — Shared Kalaa HQ SQLite DB Protocol:`,
      `1. Inspect any attached images/files and execute immediately.`,
      `2. ALWAYS call reply_to_ceo on kalaa-hq with directive_id="${dir.id}", your role name, your clear concise answer in message, and any generated images/files in attachments.`,
      `3. Call update_department (and propose_decision if a new CEO approval is needed).`,
    ].join('\n');

    let launchedConversation = null;
    if (hasConversationApi()) {
      const created = await callConversationApi('CreateConversation', {
        projectId: PROJECT_ID,
        title: isTeamwork ? `[TEAMWORK] ${title.slice(0, 52)}` : `[CEO → ${department}] ${title.slice(0, 50)}`,
        model: 'pro',
        tags: ['kalaa-hq', isTeamwork ? 'teamwork' : department],
        prompt: [{ text: dispatchPrompt }],
      });
      if (created.ok && created.data?.conversation?.id) {
        launchedConversation = { id: created.data.conversation.id };
        hqDb.registerWorker({
          scope_type: 'directive',
          scope_id: dir.id,
          department,
          title,
          conversation_id: launchedConversation.id,
          mode: isTeamwork ? 'teamwork' : 'parallel_dept',
        });
      }
    }

    const state = hqDb.getFullState();
    return {
      content: [{ type: 'text', text: `Created directive ${dir.id}` }],
      structuredContent: { state, directive: dir, isTeamwork, dispatchPrompt, launchedConversation },
    };
  }
);

server.registerTool(
  'app_send_chat',
  {
    title: 'App: Send Direct CEO Chat Message',
    description: 'Saves a direct CEO chat message (with optional attachments & optional Teamwork mode) in SQLite WAL DB.',
    inputSchema: {
      channel: z.string().default('chief_of_staff'),
      text: z.string().default(''),
      use_teamwork: z.boolean().default(false),
      attachments: z
        .array(
          z.object({
            name: z.string(),
            path: z.string(),
            mime_type: z.string().optional(),
            is_image: z.boolean().optional(),
          })
        )
        .default([]),
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ channel = 'chief_of_staff', text = '', use_teamwork = false, attachments = [] }) => {
    const msg = hqDb.sendChat({ channel, text, attachments });
    const absRoot = REPO_DIR.replace(/\\/g, '/').replace(/\/$/, '');
    const attachLines =
      attachments.length > 0
        ? ['CEO Attached Files/Images (inspect with read_file):', ...attachments.map((a) => `- ${a.name}: ${absRoot}/${a.path}`)]
        : [];
    const targetLabel =
      channel === 'chief_of_staff' ? 'Chief of Staff (Full Company Orchestrator)' : channel.replace(/_/g, ' ');
    const dispatchPrompt = [
      use_teamwork
        ? `[TEAMWORK MODE] Direct Message from CEO in Kalaa HQ [Channel: ${targetLabel}]`
        : `Direct Message from CEO in Kalaa HQ [Channel: ${targetLabel}]`,
      text ? `CEO: ${text}` : null,
      ...attachLines,
      buildTeamworkGuidance(use_teamwork),
      `CRITICAL: Reply directly back inside Kalaa HQ by calling reply_to_ceo with channel="${channel}", your role name, and an ULTRA-SHORT CEO-scannable answer (max 3–4 bullets, <= 80 words, bottom-line first; put long details in an attached docs/*.md file).`,
    ]
      .filter(Boolean)
      .join('\n');

    let launchedConversation = null;
    if (hasConversationApi()) {
      const created = await callConversationApi('CreateConversation', {
        projectId: PROJECT_ID,
        title: `[HQ Chat → ${channel}] ${(text || 'Attachment').slice(0, 48)}`,
        model: 'pro',
        tags: ['kalaa-hq', 'chat', channel],
        prompt: [{ text: dispatchPrompt }],
      });
      if (created.ok && created.data?.conversation?.id) {
        launchedConversation = { id: created.data.conversation.id };
        hqDb.registerWorker({
          scope_type: 'chat',
          scope_id: channel,
          department: channel,
          title: (text || 'Attachment').slice(0, 60),
          conversation_id: launchedConversation.id,
          mode: use_teamwork ? 'teamwork' : 'parallel_dept',
        });
      }
    }

    const state = hqDb.getFullState();
    return {
      content: [{ type: 'text', text: `Sent message in channel ${channel}` }],
      structuredContent: { state, message: msg, dispatchPrompt, launchedConversation },
    };
  }
);

server.registerTool(
  'app_register_worker',
  {
    title: 'App: Register Running Parallel Background Worker',
    description: 'Tracks a background Antigravity conversation spawned via sendMessage(target="new") so the CEO sees live parallel agents in HQ.',
    inputSchema: {
      scope_type: z.enum(['decision', 'directive', 'chat']),
      scope_id: z.string(),
      department: z.string(),
      title: z.string(),
      conversation_id: z.string().optional(),
      mode: z.enum(['parallel_dept', 'teamwork', 'chief_of_staff']).default('parallel_dept'),
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  async (args) => {
    const id = hqDb.registerWorker(args);
    const state = hqDb.getFullState();
    return { content: [{ type: 'text', text: id }], structuredContent: { id, state } };
  }
);

server.registerTool(
  'app_clear_worker',
  {
    title: 'App: Dismiss Worker Indicator',
    description: 'Marks an active worker entry done manually.',
    inputSchema: { worker_id: z.string() },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ worker_id }) => {
    hqDb.clearWorker(worker_id);
    const state = hqDb.getFullState();
    return { content: [{ type: 'text', text: 'ok' }], structuredContent: { state } };
  }
);

server.registerTool(
  'app_mark_read',
  {
    title: 'App: Mark Decision, Directive, or Chat Channel Read',
    description: 'Clears unread indicators when the CEO views a card or chat channel.',
    inputSchema: {
      decision_id: z.string().optional(),
      directive_id: z.string().optional(),
      channel: z.string().optional(),
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  async (args) => {
    hqDb.markRead(args);
    const state = hqDb.getFullState();
    return { content: [{ type: 'text', text: 'ok' }], structuredContent: { state } };
  }
);

server.registerTool(
  'app_read_file',
  {
    title: 'App: Read Workspace File for In-App Viewer',
    description: 'Reads a workspace document, markdown, HTML, code, or image file safely inside REPO_DIR.',
    inputSchema: { relative_path: z.string().min(1) },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ relative_path }) => {
    const cleanRel = relative_path.replace(/\\/g, '/').replace(/^\/+/, '');
    const resolved = path.resolve(REPO_DIR, cleanRel);
    const repoResolved = path.resolve(REPO_DIR);
    if (!resolved.toLowerCase().startsWith(repoResolved.toLowerCase()) || !fs.existsSync(resolved)) {
      return { content: [{ type: 'text', text: 'File not found' }], structuredContent: { found: false, path: cleanRel } };
    }
    const stat = fs.statSync(resolved);
    if (stat.isDirectory()) {
      const entries = fs.readdirSync(resolved).slice(0, 100);
      return {
        content: [{ type: 'text', text: 'ok' }],
        structuredContent: { found: true, kind: 'directory', name: path.basename(resolved), path: cleanRel, absPath: resolved, entries },
      };
    }
    const ext = path.extname(resolved).toLowerCase();
    const imgExts = {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.svg': 'image/svg+xml',
      '.gif': 'image/gif',
    };
    if (imgExts[ext]) {
      const b64 = fs.readFileSync(resolved).toString('base64');
      return {
        content: [{ type: 'text', text: 'ok' }],
        structuredContent: {
          found: true,
          kind: 'image',
          name: path.basename(resolved),
          path: cleanRel,
          absPath: resolved,
          size: stat.size,
          dataUrl: `data:${imgExts[ext]};base64,${b64}`,
        },
      };
    }
    const textExts = new Set([
      '.md', '.txt', '.html', '.htm', '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx',
      '.json', '.csv', '.css', '.h', '.hpp', '.c', '.cpp', '.ino', '.py', '.ini',
      '.yml', '.yaml', '.xml', '.sql', '.sh', '.ps1', '.env',
    ]);
    if (textExts.has(ext) && stat.size <= 600 * 1024) {
      const raw = fs.readFileSync(resolved, 'utf8');
      const kind = ext === '.md' ? 'markdown' : ext === '.html' || ext === '.htm' ? 'html' : 'code';
      return {
        content: [{ type: 'text', text: 'ok' }],
        structuredContent: { found: true, kind, ext, name: path.basename(resolved), path: cleanRel, absPath: resolved, size: stat.size, content: raw },
      };
    }
    return {
      content: [{ type: 'text', text: 'ok' }],
      structuredContent: { found: true, kind: 'binary', ext, name: path.basename(resolved), path: cleanRel, absPath: resolved, size: stat.size },
    };
  }
);

server.registerTool(
  'app_open_external',
  {
    title: 'App: Open Workspace File in Native OS App or Folder',
    description: 'Opens a file strictly inside REPO_DIR with the user OS default app or reveals it in File Explorer.',
    inputSchema: { relative_path: z.string().min(1), reveal_in_folder: z.boolean().default(false) },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ relative_path, reveal_in_folder = false }) => {
    const cleanRel = relative_path.replace(/\\/g, '/').replace(/^\/+/, '');
    const resolved = path.resolve(REPO_DIR, cleanRel);
    const repoResolved = path.resolve(REPO_DIR);
    if (!resolved.toLowerCase().startsWith(repoResolved.toLowerCase()) || !fs.existsSync(resolved)) {
      return { content: [{ type: 'text', text: 'File not found' }], structuredContent: { ok: false } };
    }
    const winPath = path.win32.normalize(resolved);
    try {
      if (process.platform === 'win32') {
        if (reveal_in_folder) {
          spawn('explorer.exe', [`/select,${winPath}`], { detached: true, stdio: 'ignore' }).unref();
        } else {
          spawn('cmd.exe', ['/c', 'start', '', winPath], { detached: true, stdio: 'ignore' }).unref();
        }
      } else if (process.platform === 'darwin') {
        spawn('open', reveal_in_folder ? ['-R', resolved] : [resolved], { detached: true, stdio: 'ignore' }).unref();
      } else {
        spawn('xdg-open', [reveal_in_folder ? path.dirname(resolved) : resolved], { detached: true, stdio: 'ignore' }).unref();
      }
      return { content: [{ type: 'text', text: 'opened' }], structuredContent: { ok: true, absPath: resolved } };
    } catch (e) {
      return { content: [{ type: 'text', text: String(e?.message || e) }], structuredContent: { ok: false } };
    }
  }
);

server.registerTool(
  'app_manage_backlog',
  {
    title: 'App: Add, Update, or Remove Backlog Task',
    description: 'Lets the CEO add, complete, or remove autonomous backlog tasks directly inside Kalaa HQ.',
    inputSchema: {
      action: z.enum(['add', 'update', 'delete']),
      id: z.string().optional(),
      department: z.string().optional(),
      title: z.string().optional(),
      zone: z.enum(['auto_green', 'ceo_red']).optional(),
      priority: z.enum(['high', 'medium', 'low']).optional(),
      status: z.enum(['queued', 'in_progress', 'done', 'blocked']).optional(),
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  async (args) => {
    if (args.action === 'add' && args.title) {
      hqDb.addBacklogItem(args);
    } else if (args.action === 'update' && args.id) {
      hqDb.updateBacklogItem(args);
    } else if (args.action === 'delete' && args.id) {
      hqDb.deleteBacklogItem(args.id);
    }
    const state = hqDb.getFullState();
    return { content: [{ type: 'text', text: 'ok' }], structuredContent: { state } };
  }
);

server.registerTool(
  'app_trigger_standup',
  {
    title: 'App: Run Autonomous Company Standup On Demand',
    description:
      'Triggers the Chief of Staff to read docs/kalaa_master_roadmap.md and the SQLite Autonomous Backlog, execute up to 2 unblocked Green-Zone tasks, update departments, and post a 4-bullet Standup Brief in CEO Chat.',
    inputSchema: {
      max_tasks: z.number().int().min(1).max(3).default(2),
      focus_note: z.string().optional(),
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ max_tasks = 2, focus_note = '' } = {}) => {
    const label = focus_note?.trim()
      ? `Run Autonomous Standup (Focus: ${focus_note.trim()})`
      : `Run Autonomous Standup — execute next ${max_tasks} unblocked Green-Zone roadmap tasks`;
    const msg = hqDb.sendChat({
      channel: 'chief_of_staff',
      text: label,
      attachments: [{ name: 'Master Execution Roadmap', path: 'docs/kalaa_master_roadmap.md', is_image: false }],
    });
    hqDb.logActivity({
      department: 'chief_of_staff',
      role: 'Chief of Staff (Standup)',
      state: 'thinking',
      summary: 'Autonomous Standup triggered — scanning Master Roadmap & backlog...',
      scope_type: 'chat',
      scope_id: 'chief_of_staff',
    });

    const dispatchPrompt = [
      `[AUTONOMOUS COMPANY STANDUP TRIGGERED FROM KALAA CEO HQ]`,
      focus_note?.trim() ? `CEO Focus: ${focus_note.trim()}` : null,
      `1. Read d:/Github/Hydromonitor/docs/kalaa_master_roadmap.md and call manage_backlog(action="list") + get_ceo_decisions.`,
      `2. Call report_activity(department="chief_of_staff", role="Chief of Staff (Standup)", state="working", summary="Executing top unblocked roadmap tasks").`,
      `3. Pick the top ${max_tasks} highest-priority queued GREEN-ZONE tasks (zone="auto_green") and complete them now (use parallel invoke_subagent if spanning 2 departments). NEVER spend SAR, NEVER flash live hardware, NEVER send external DMs/ads/emails, NEVER change prices, and NEVER deploy live servers without CEO approval.`,
      `4. Mark completed tasks done via manage_backlog, update affected departments via update_department, and propose_decision only if a Red-Zone CEO choice is needed.`,
      `5. CEO BREVITY & PLAIN-ENGLISH RULE: Post a crisp 3-4 bullet Standup Brief (<= 80 words; say Kalaa Box, Kalaa Full Kit, Kalaa Business, Profit, Parts Cost — NO SKU/jargon) via reply_to_ceo(channel="chief_of_staff", role="Chief of Staff (Standup)", attachments=[...]).`,
    ]
      .filter(Boolean)
      .join('\n');

    const state = hqDb.getFullState();
    return {
      content: [{ type: 'text', text: 'Autonomous Standup queued!' }],
      structuredContent: { state, message: msg, dispatchPrompt },
    };
  }
);

server.registerTool(
  'app_reopen_decision',
  {
    title: 'App: Reopen Decision to Pending',
    description: 'Moves a decided item back to pending in SQLite WAL DB.',
    inputSchema: { decision_id: z.string() },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ decision_id }) => {
    hqDb.reopenDecision(decision_id);
    const state = hqDb.getFullState();
    return { content: [{ type: 'text', text: 'reopened' }], structuredContent: { state } };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
