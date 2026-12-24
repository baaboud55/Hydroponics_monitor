#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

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
const STATE_PATH = path.join(REPO_DIR, 'company', 'hq_state.json');
const ATTACH_DIR = path.join(REPO_DIR, 'company', 'attachments');
const APP_HTML_PATH =
  argMap.app_html ||
  process.env.KALAA_HQ_APP_HTML ||
  path.join(__dirname, '..', 'dist', 'index.html');

function ensureState() {
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
  fs.mkdirSync(ATTACH_DIR, { recursive: true });
  if (!fs.existsSync(STATE_PATH)) {
    const fallback = {
      company: { name: 'Kalaa | كلأ', domain: 'kalaa.sa', phase: 'Batch 1', whatsapp: '+966 50 778 9789', kpis: {} },
      departments: [],
      decisions: [],
      ledger: [],
      directives: [],
    };
    fs.writeFileSync(STATE_PATH, JSON.stringify(fallback, null, 2), 'utf8');
  }
  const st = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
  if (!Array.isArray(st.directives)) st.directives = [];
  if (!Array.isArray(st.ledger)) st.ledger = [];
  if (!st.chats || typeof st.chats !== 'object') st.chats = {};
  if (!st.unread_chats || typeof st.unread_chats !== 'object') st.unread_chats = {};
  for (const ch of [
    'chief_of_staff',
    'industrial_design',
    'hardware_firmware',
    'agronomy_chemistry',
    'supply_chain_finance',
    'growth_sales',
    'fleet_ops',
  ]) {
    if (!Array.isArray(st.chats[ch])) st.chats[ch] = [];
  }
  for (const d of st.decisions || []) {
    if (!Array.isArray(d.thread)) d.thread = [];
  }
  for (const dir of st.directives || []) {
    if (!Array.isArray(dir.thread)) dir.thread = [];
  }
  return st;
}

function saveState(state) {
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2), 'utf8');
}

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

function buildDispatchPrompt(decision, action, chosenOption, ceoNote, attachments = []) {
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
    `CEO Ruling from Kalaa HQ (${decision.id})`,
    `Decision: ${decision.title}`,
    `Department: ${deptName}`,
    `Ruling: ${action.toUpperCase()}${chosenOption ? ` — Selected Option: "${chosenOption}"` : ''}`,
    ceoNote ? `CEO Message: ${ceoNote}` : null,
    ...attachLines,
    `CRITICAL — How to reply to the CEO:`,
    `1. Inspect any attached images/files above and do the requested work.`,
    `2. ALWAYS call reply_to_ceo on the kalaa-hq MCP server with decision_id="${decision.id}", your role name, a clear concise answer in message, and any images/files you generated in attachments so your reply appears directly inside the CEO's Kalaa HQ card.`,
    `3. Also call update_department to keep department status current (and propose_decision if a new CEO approval is required).`,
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
  { name: 'kalaa-hq', version: '1.5.0' },
  { capabilities: { resources: {}, tools: {} } }
);

// 1. UI Resource
server.registerResource(
  'Kalaa CEO HQ App',
  APP_URI,
  {
    description: 'Kalaa (كلأ) Executive Command Center — CEO Decision Queue, File/Image Attachments & 6 Department Rooms',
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

// 2. Entrypoint Tool (Full-page Sidebar + Side Pane "+")
server.registerTool(
  'open_kalaa_hq',
  {
    title: 'Kalaa CEO HQ',
    description:
      'Open Kalaa (كلأ) CEO HQ — Executive Decision Queue (Approve / Modify / Reject with image/file attachments & department debate), 6 Departments, and Decision Ledger.',
    inputSchema: {
      tab: z.enum(['decisions', 'chat', 'departments', 'vault']).optional(),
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
    const state = ensureState();
    const pending = state.decisions.filter((d) => d.status === 'pending');
    return {
      content: [
        {
          type: 'text',
          text: `Kalaa CEO HQ opened (${pending.length} pending decisions across ${state.departments.length} departments).`,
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
    description: 'Submit a structured executive decision card from a Kalaa department into the CEO Decision Queue.',
    inputSchema: {
      title: z.string().min(3),
      department: z.enum([
        'industrial_design',
        'hardware_firmware',
        'agronomy_chemistry',
        'supply_chain_finance',
        'growth_sales',
        'fleet_ops',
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
    const state = ensureState();
    const id = `dec-${String(state.decisions.length + 1).padStart(3, '0')}`;
    const card = { id, ...args, status: 'pending', thread: [], created_at: new Date().toISOString() };
    state.decisions.unshift(card);
    const dept = state.departments.find((d) => d.id === args.department);
    if (dept) {
      dept.status = 'awaiting_ceo';
      dept.updated_at = card.created_at;
    }
    saveState(state);
    return {
      content: [{ type: 'text', text: `Decision card ${id} ("${args.title}") queued for CEO review in Kalaa CEO HQ.` }],
      structuredContent: { id, status: 'pending' },
    };
  }
);

// 4. Model-Callable: Update Department
server.registerTool(
  'update_department',
  {
    title: 'Update Department Status',
    description: 'Update a Kalaa department headline, latest deliverable, health, and blockers in Kalaa CEO HQ.',
    inputSchema: {
      department: z.enum([
        'industrial_design',
        'hardware_firmware',
        'agronomy_chemistry',
        'supply_chain_finance',
        'growth_sales',
        'fleet_ops',
      ]),
      status: z.enum(['active', 'awaiting_ceo', 'shipped', 'blocked']).optional(),
      health: z.enum(['green', 'amber', 'red']).optional(),
      headline: z.string().optional(),
      latest_deliverable: z.string().optional(),
      blockers: z.string().optional(),
    },
  },
  async (args) => {
    const state = ensureState();
    const dept = state.departments.find((d) => d.id === args.department);
    if (!dept) return { content: [{ type: 'text', text: `Unknown department: ${args.department}` }], isError: true };
    if (args.status) dept.status = args.status;
    if (args.health) dept.health = args.health;
    if (args.headline) dept.headline = args.headline;
    if (args.latest_deliverable) dept.latest_deliverable = args.latest_deliverable;
    if (args.blockers !== undefined) dept.blockers = args.blockers;
    dept.updated_at = new Date().toISOString();
    saveState(state);
    return {
      content: [{ type: 'text', text: `Updated department "${dept.name}" in Kalaa CEO HQ.` }],
      structuredContent: { department: dept },
    };
  }
);

// 5. Model-Callable: Read CEO Decisions, Attachments & Open Directives
server.registerTool(
  'get_ceo_decisions',
  {
    title: 'Read CEO Decisions, Attachments & Directives',
    description: 'Fetch latest CEO approvals, modifications, rejections, attached files/images, and open directives from Kalaa HQ.',
    inputSchema: { limit: z.number().int().min(1).max(50).default(10) },
  },
  async ({ limit = 10 }) => {
    const state = ensureState();
    const recentLedger = state.ledger.slice(0, limit);
    const pendingDecisions = state.decisions.filter((d) => d.status === 'pending').map((d) => ({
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
      content: [{ type: 'text', text: JSON.stringify({ pendingDecisions, recentLedger, openDirectives, recentChats }, null, 2) }],
      structuredContent: { pendingDecisions, recentLedger, openDirectives, recentChats },
    };
  }
);

// 6. Model-Callable: Employee / Department Reply Directly Back into CEO HQ
server.registerTool(
  'reply_to_ceo',
  {
    title: 'Reply Directly to CEO in Kalaa HQ',
    description:
      'Post a department employee reply, answer, or deliverable (with optional image/file attachments) directly back into a Kalaa CEO HQ decision card or directive thread so the CEO sees it immediately without hunting through chats.',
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
      mark_directive_done: z.boolean().optional(),
    },
  },
  async ({
    decision_id,
    directive_id,
    channel,
    role,
    message,
    attachments = [],
    updated_recommendation,
    mark_directive_done = false,
  }) => {
    const state = ensureState();
    const now = new Date().toISOString();
    const normalizedAttachments = attachments.map((a) => {
      const cleanPath = a.path.replace(/\\/g, '/').replace(/^d:\/Github\/Hydromonitor\//i, '');
      const ext = path.extname(cleanPath).toLowerCase();
      return {
        name: a.name,
        path: cleanPath,
        is_image: ['.png', '.jpg', '.jpeg', '.webp', '.svg'].includes(ext),
      };
    });

    const msgObj = {
      id: `emp-${Date.now()}`,
      sender: role,
      is_employee: true,
      action: 'employee_reply',
      text: message,
      attachments: normalizedAttachments,
      timestamp: now,
    };

    if (channel) {
      if (!Array.isArray(state.chats[channel])) state.chats[channel] = [];
      state.chats[channel].push(msgObj);
      state.unread_chats[channel] = (state.unread_chats[channel] || 0) + 1;
      saveState(state);
      return {
        content: [{ type: 'text', text: `Posted reply from "${role}" into CEO HQ chat channel "${channel}".` }],
        structuredContent: { ok: true, channel, message: msgObj },
      };
    }

    if (directive_id) {
      const dir = (state.directives || []).find((d) => d.id === directive_id);
      if (!dir) return { content: [{ type: 'text', text: `Directive ${directive_id} not found` }], isError: true };
      if (!Array.isArray(dir.thread)) dir.thread = [];
      dir.thread.push(msgObj);
      dir.unread_reply = true;
      if (mark_directive_done) dir.status = 'done';
      saveState(state);
      return {
        content: [{ type: 'text', text: `Posted reply from "${role}" into CEO HQ directive ${directive_id}.` }],
        structuredContent: { ok: true, directive_id, message: msgObj },
      };
    }

    const dec = decision_id
      ? state.decisions.find((d) => d.id === decision_id)
      : state.decisions.find((d) => d.status === 'pending') || state.decisions[0];
    if (!dec) return { content: [{ type: 'text', text: `Decision ${decision_id || '(latest)'} not found` }], isError: true };

    if (!Array.isArray(dec.thread)) dec.thread = [];
    dec.thread.push(msgObj);
    dec.unread_reply = true;
    if (updated_recommendation) dec.recommendation = updated_recommendation;
    saveState(state);

    return {
      content: [{ type: 'text', text: `Posted reply from "${role}" into CEO HQ card ${dec.id} ("${dec.title}").` }],
      structuredContent: { ok: true, decision_id: dec.id, message: msgObj },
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
    description: 'Loads full state, whether direct ConversationService auto-dispatch is available, and optional desk ESP32 status.',
    inputSchema: { include_live_esp: z.boolean().optional() },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ include_live_esp = false } = {}) => {
    const state = ensureState();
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
    description: 'Saves a base64 image or file attachment from the CEO into company/attachments/ so department agents can inspect it.',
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
        attachment: {
          name: filename,
          path: relPath,
          mime_type,
          size: buf.length,
          is_image: isImage,
        },
      },
    };
  }
);

server.registerTool(
  'app_get_preview',
  {
    title: 'App: Load Local Image Preview as Data URL',
    description: 'Reads a workspace image safely and returns a base64 data URI for inline CSP-safe preview.',
    inputSchema: { relative_path: z.string() },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ relative_path }) => {
    const resolved = path.resolve(REPO_DIR, relative_path);
    const repoResolved = path.resolve(REPO_DIR);
    if (!resolved.startsWith(repoResolved) || !fs.existsSync(resolved)) {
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
    title: 'App: Record CEO Decision & Auto-Dispatch Agent',
    description: 'Saves CEO ruling + any attached images/files to hq_state.json, appends to decision thread & ledger, and auto-launches an Antigravity department conversation if supported.',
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
      auto_launch_agent: z.boolean().default(true),
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ decision_id, action, chosen_option = '', ceo_note = '', attachments = [], auto_launch_agent = true }) => {
    const state = ensureState();
    const dec = state.decisions.find((d) => d.id === decision_id);
    if (!dec) return { content: [{ type: 'text', text: 'Decision not found' }], isError: true };

    const now = new Date().toISOString();
    dec.status = action === 'asked_dept' ? 'pending' : action;
    dec.decided_at = now;
    dec.chosen_option = chosen_option;
    dec.ceo_note = ceo_note;
    if (!Array.isArray(dec.thread)) dec.thread = [];
    dec.thread.push({
      id: `msg-${Date.now()}`,
      sender: 'CEO',
      action,
      chosen_option,
      text: ceo_note || `${action.toUpperCase()}${chosen_option ? `: ${chosen_option}` : ''}`,
      attachments,
      timestamp: now,
    });

    const entry = {
      id: `led-${String(state.ledger.length + 1).padStart(3, '0')}`,
      decision_id: dec.id,
      title: dec.title,
      department: dec.department,
      action,
      chosen_option,
      ceo_note,
      attachments,
      decided_at: now,
    };
    state.ledger.unshift(entry);

    const dept = state.departments.find((d) => d.id === dec.department);
    if (dept) {
      const stillPending = state.decisions.some((d) => d.department === dept.id && d.status === 'pending');
      dept.status = stillPending ? 'awaiting_ceo' : action === 'rejected' ? 'blocked' : 'active';
      dept.updated_at = now;
    }

    const dispatchPrompt = buildDispatchPrompt(dec, action, chosen_option, ceo_note, attachments);
    let launchedConversation = null;
    if (auto_launch_agent && hasConversationApi()) {
      const created = await callConversationApi('CreateConversation', {
        projectId: PROJECT_ID,
        title: `[${dec.department}] ${action.toUpperCase()}: ${dec.title.slice(0, 48)}`,
        model: 'pro',
        tags: ['kalaa-hq', dec.department],
        prompt: [{ text: dispatchPrompt }],
      });
      if (created.ok && created.data?.conversation?.id) {
        launchedConversation = {
          id: created.data.conversation.id,
          title: created.data.conversation.annotations?.title || dec.title,
        };
        entry.conversation_id = launchedConversation.id;
      }
    }

    saveState(state);
    return {
      content: [{ type: 'text', text: `Recorded ${action} for ${decision_id}` }],
      structuredContent: { state, entry, dispatchPrompt, launchedConversation },
    };
  }
);

server.registerTool(
  'app_create_directive',
  {
    title: 'App: Create CEO Strategic Directive (with Attachments)',
    description: 'Creates a new CEO strategic directive with optional attached images/files and auto-launches a department conversation if supported.',
    inputSchema: {
      department: z.string(),
      title: z.string().min(2),
      instructions: z.string().min(2),
      priority: z.enum(['high', 'medium', 'low']).default('high'),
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
  async ({ department, title, instructions, priority = 'high', attachments = [] }) => {
    const state = ensureState();
    const absRoot = REPO_DIR.replace(/\\/g, '/').replace(/\/$/, '');
    const dir = {
      id: `dir-${String(state.directives.length + 1).padStart(3, '0')}`,
      department,
      title,
      instructions,
      priority,
      attachments,
      thread: [],
      status: 'open',
      created_at: new Date().toISOString(),
    };
    state.directives.unshift(dir);

    const attachLines =
      attachments.length > 0
        ? ['CEO Attached Files/Images (inspect with read_file):', ...attachments.map((a) => `- ${a.name}: ${absRoot}/${a.path}`)]
        : [];
    const dispatchPrompt = [
      department === 'all'
        ? `CEO Strategic Directive (${dir.id}) for ALL Kalaa Departments: ${title}`
        : `CEO Directive (${dir.id}) for [${department}]: ${title}`,
      instructions,
      ...attachLines,
      `CRITICAL — How to reply to the CEO:`,
      `1. Execute this directive and inspect any attached images/files.`,
      `2. ALWAYS call reply_to_ceo on the kalaa-hq MCP server with directive_id="${dir.id}", your role name, a clear concise answer in message, and any generated images/files in attachments so your reply appears directly inside Kalaa CEO HQ.`,
      `3. Call update_department (and propose_decision if a new CEO approval is needed).`,
    ].join('\n');

    let launchedConversation = null;
    if (hasConversationApi()) {
      const created = await callConversationApi('CreateConversation', {
        projectId: PROJECT_ID,
        title: `[CEO → ${department}] ${title.slice(0, 50)}`,
        model: 'pro',
        tags: ['kalaa-hq', department],
        prompt: [{ text: dispatchPrompt }],
      });
      if (created.ok && created.data?.conversation?.id) {
        launchedConversation = { id: created.data.conversation.id };
        dir.conversation_id = launchedConversation.id;
      }
    }

    saveState(state);
    return {
      content: [{ type: 'text', text: `Created directive ${dir.id}` }],
      structuredContent: { state, directive: dir, dispatchPrompt, launchedConversation },
    };
  }
);

server.registerTool(
  'app_send_chat',
  {
    title: 'App: Send Direct CEO Chat Message',
    description: 'Saves a direct CEO chat message (with optional attached images/files) into the chosen Kalaa HQ channel and dispatches it to the agent.',
    inputSchema: {
      channel: z.string().default('chief_of_staff'),
      text: z.string().default(''),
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
  async ({ channel = 'chief_of_staff', text = '', attachments = [] }) => {
    const state = ensureState();
    const now = new Date().toISOString();
    if (!Array.isArray(state.chats[channel])) state.chats[channel] = [];
    const msg = {
      id: `ceo-${Date.now()}`,
      sender: 'CEO',
      is_employee: false,
      action: 'ceo_chat',
      text: text || (attachments.length > 0 ? `Attached ${attachments.length} file(s)` : ''),
      attachments,
      timestamp: now,
    };
    state.chats[channel].push(msg);

    const absRoot = REPO_DIR.replace(/\\/g, '/').replace(/\/$/, '');
    const attachLines =
      attachments.length > 0
        ? ['CEO Attached Files/Images (inspect with read_file):', ...attachments.map((a) => `- ${a.name}: ${absRoot}/${a.path}`)]
        : [];
    const targetLabel = channel === 'chief_of_staff' ? 'Chief of Staff (Full Company Orchestrator)' : channel.replace(/_/g, ' ');
    const dispatchPrompt = [
      `Direct Message from CEO in Kalaa HQ [Channel: ${targetLabel}]`,
      text ? `CEO: ${text}` : null,
      ...attachLines,
      `CRITICAL: Reply directly back inside Kalaa HQ by calling reply_to_ceo with channel="${channel}", your role name, your clear concise answer, and any files/images in attachments.`,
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
      }
    }

    saveState(state);
    return {
      content: [{ type: 'text', text: `Sent message in channel ${channel}` }],
      structuredContent: { state, message: msg, dispatchPrompt, launchedConversation },
    };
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
  async ({ decision_id, directive_id, channel }) => {
    const state = ensureState();
    let changed = false;
    if (decision_id) {
      const dec = state.decisions.find((d) => d.id === decision_id);
      if (dec && dec.unread_reply) {
        dec.unread_reply = false;
        changed = true;
      }
    }
    if (directive_id) {
      const dir = (state.directives || []).find((d) => d.id === directive_id);
      if (dir && dir.unread_reply) {
        dir.unread_reply = false;
        changed = true;
      }
    }
    if (channel && state.unread_chats?.[channel]) {
      state.unread_chats[channel] = 0;
      changed = true;
    }
    if (changed) saveState(state);
    return { content: [{ type: 'text', text: 'ok' }], structuredContent: { state } };
  }
);

server.registerTool(
  'app_read_file',
  {
    title: 'App: Read Workspace File for In-App Viewer',
    description: 'Reads a workspace document, markdown, HTML, code, or image file safely inside REPO_DIR so the CEO can view it right inside Kalaa HQ.',
    inputSchema: { relative_path: z.string().min(1) },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ relative_path }) => {
    const cleanRel = relative_path.replace(/\\/g, '/').replace(/^\/+/, '');
    const resolved = path.resolve(REPO_DIR, cleanRel);
    const repoResolved = path.resolve(REPO_DIR);
    if (!resolved.toLowerCase().startsWith(repoResolved.toLowerCase()) || !fs.existsSync(resolved)) {
      return {
        content: [{ type: 'text', text: 'File not found' }],
        structuredContent: { found: false, path: cleanRel },
      };
    }
    const stat = fs.statSync(resolved);
    if (stat.isDirectory()) {
      const entries = fs.readdirSync(resolved).slice(0, 100);
      return {
        content: [{ type: 'text', text: 'ok' }],
        structuredContent: {
          found: true,
          kind: 'directory',
          name: path.basename(resolved),
          path: cleanRel,
          absPath: resolved,
          entries,
        },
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
        structuredContent: {
          found: true,
          kind,
          ext,
          name: path.basename(resolved),
          path: cleanRel,
          absPath: resolved,
          size: stat.size,
          content: raw,
        },
      };
    }
    return {
      content: [{ type: 'text', text: 'ok' }],
      structuredContent: {
        found: true,
        kind: 'binary',
        ext,
        name: path.basename(resolved),
        path: cleanRel,
        absPath: resolved,
        size: stat.size,
      },
    };
  }
);

server.registerTool(
  'app_open_external',
  {
    title: 'App: Open Workspace File in Native OS App or Folder',
    description: 'Opens a file strictly inside REPO_DIR with the user OS default app (browser, 3D viewer, PDF reader) or reveals it in File Explorer.',
    inputSchema: {
      relative_path: z.string().min(1),
      reveal_in_folder: z.boolean().default(false),
    },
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
  'app_reopen_decision',
  {
    title: 'App: Reopen Decision to Pending',
    description: 'Moves a decided item back to pending for re-evaluation.',
    inputSchema: { decision_id: z.string() },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ decision_id }) => {
    const state = ensureState();
    const dec = state.decisions.find((d) => d.id === decision_id);
    if (dec) {
      dec.status = 'pending';
      saveState(state);
    }
    return { content: [{ type: 'text', text: 'reopened' }], structuredContent: { state } };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
