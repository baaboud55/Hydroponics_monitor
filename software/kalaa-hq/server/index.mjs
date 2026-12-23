#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_URI = 'ui://kalaa-hq/app.html';

// Parse CLI args (--repo_dir=... --data_dir=... --app_html=...)
const argMap = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const idx = a.indexOf('=');
    if (idx === -1) return [a.replace(/^--/, ''), 'true'];
    return [a.slice(2, idx), a.slice(idx + 1)];
  })
);

const REPO_DIR = argMap.repo_dir || process.env.KALAA_REPO_DIR || 'd:/Github/Hydromonitor';
const STATE_PATH = path.join(REPO_DIR, 'company', 'hq_state.json');
const APP_HTML_PATH =
  argMap.app_html ||
  process.env.KALAA_HQ_APP_HTML ||
  path.join(__dirname, '..', 'dist', 'index.html');

function ensureState() {
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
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
  return JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
}

function saveState(state) {
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2), 'utf8');
}

function buildDispatchPrompt(decision, action, chosenOption, ceoNote) {
  const deptName = decision.department.replace(/_/g, ' ');
  return [
    `/teamwork CEO Decision Recorded in Kalaa HQ (${decision.id})`,
    `Decision: ${decision.title}`,
    `Department: ${deptName}`,
    `CEO Ruling: ${action.toUpperCase()}${chosenOption ? ` — Selected Option: "${chosenOption}"` : ''}`,
    ceoNote ? `CEO Note: ${ceoNote}` : null,
    `Next Step: Execute this ruling immediately, update Kalaa HQ department status via update_department, and post any follow-up approvals via propose_decision.`,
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
  { name: 'kalaa-hq', version: '1.0.0' },
  { capabilities: { resources: {}, tools: {} } }
);

// 1. Register Single-File MCP App UI Resource
server.registerResource(
  'Kalaa CEO HQ App',
  APP_URI,
  {
    description: 'Kalaa (كلأ) Executive Command Center — Full-page CEO Decision Queue, Departments & Approved Assets',
    mimeType: 'text/html;profile=mcp-app',
    _meta: {
      ui: { prefersBorder: false },
    },
  },
  async () => {
    const html = fs.existsSync(APP_HTML_PATH)
      ? fs.readFileSync(APP_HTML_PATH, 'utf8')
      : '<!doctype html><html><body style="font-family:sans-serif;padding:24px"><h2>Kalaa CEO HQ UI not built yet</h2><p>Run npm run build:ui in software/kalaa-hq</p></body></html>';
    return {
      contents: [
        {
          uri: APP_URI,
          mimeType: 'text/html;profile=mcp-app',
          text: html,
        },
      ],
    };
  }
);

// 2. Entrypoint Tool: Open Kalaa CEO HQ (Full-Page Sidebar + Side Pane "+" Menu!)
server.registerTool(
  'open_kalaa_hq',
  {
    title: 'Kalaa CEO HQ',
    description:
      'Open the Kalaa (كلأ) CEO Command Center — Executive Decision Queue (Approve / Modify / Reject with agent debate & visual previews), 6 Departments overview, and Approved Assets vault.',
    inputSchema: {
      tab: z.enum(['decisions', 'departments', 'vault']).optional().describe('Initial view tab'),
      decision_id: z.string().optional().describe('Optional decision ID to focus immediately'),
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
    const summaryText = `Kalaa CEO HQ opened (${pending.length} pending executive decisions across ${state.departments.length} departments).`;
    return {
      content: [{ type: 'text', text: summaryText }],
      structuredContent: {
        initialTab: args.tab || 'decisions',
        focusDecisionId: args.decision_id || pending[0]?.id || null,
        pendingCount: pending.length,
        repoDir: REPO_DIR,
      },
    };
  }
);

// 3. Model-Callable Tool: Departments submit Decision Cards to the CEO Queue!
server.registerTool(
  'propose_decision',
  {
    title: 'Propose CEO Decision Card',
    description:
      'Submit a structured executive decision card from a Kalaa department into the CEO Decision Queue (with SAR impact, multi-agent debate, options, and optional visual preview paths).',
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
        .array(
          z.object({
            role: z.string(),
            stance: z.string(),
            argument: z.string(),
          })
        )
        .default([]),
      preview_images: z
        .array(z.object({ label: z.string(), path: z.string() }))
        .default([]),
      artifacts: z.array(z.string()).default([]),
    },
  },
  async (args) => {
    const state = ensureState();
    const id = `dec-${String(state.decisions.length + 1).padStart(3, '0')}`;
    const card = {
      id,
      ...args,
      status: 'pending',
      created_at: new Date().toISOString(),
    };
    state.decisions.unshift(card);
    const dept = state.departments.find((d) => d.id === args.department);
    if (dept) {
      dept.status = 'awaiting_ceo';
      dept.updated_at = card.created_at;
    }
    saveState(state);
    return {
      content: [
        {
          type: 'text',
          text: `Decision card ${id} ("${args.title}") queued for CEO review in Kalaa CEO HQ.`,
        },
      ],
      structuredContent: { id, status: 'pending' },
    };
  }
);

// 4. Model-Callable Tool: Departments update their live status card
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
    if (!dept) {
      return { content: [{ type: 'text', text: `Unknown department: ${args.department}` }], isError: true };
    }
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

// 5. Model-Callable Tool: Agents read recent CEO rulings & directives!
server.registerTool(
  'get_ceo_decisions',
  {
    title: 'Read CEO Decisions & Directives',
    description: 'Fetch the latest CEO approvals, modifications, rejections, and open CEO directives from Kalaa HQ.',
    inputSchema: {
      limit: z.number().int().min(1).max(50).default(10),
    },
  },
  async ({ limit = 10 }) => {
    const state = ensureState();
    const recentLedger = state.ledger.slice(0, limit);
    const pendingDecisions = state.decisions.filter((d) => d.status === 'pending').map((d) => ({
      id: d.id,
      title: d.title,
      department: d.department,
      urgency: d.urgency,
    }));
    const openDirectives = (state.directives || []).filter((d) => d.status !== 'done').slice(0, limit);
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ pendingDecisions, recentLedger, openDirectives }, null, 2),
        },
      ],
      structuredContent: { pendingDecisions, recentLedger, openDirectives },
    };
  }
);

// ============================================================================
// APP-ONLY TOOLS (visibility: ["app"]) — Called directly by the Full-Page GUI!
// ============================================================================

server.registerTool(
  'app_get_state',
  {
    title: 'App: Load Full CEO HQ State',
    description: 'Loads full company state, decisions, departments, ledger, directives, and optional live ESP32 desk status.',
    inputSchema: {
      include_live_esp: z.boolean().optional(),
    },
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
        esp,
      },
    };
  }
);

server.registerTool(
  'app_get_preview',
  {
    title: 'App: Load Local Visual Preview as Data URL',
    description: 'Reads a workspace image safely and returns a base64 data URI for inline CSP-safe preview inside the MCP App.',
    inputSchema: {
      relative_path: z.string(),
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ relative_path }) => {
    const resolved = path.resolve(REPO_DIR, relative_path);
    const repoResolved = path.resolve(REPO_DIR);
    if (!resolved.startsWith(repoResolved) || !fs.existsSync(resolved)) {
      return { content: [{ type: 'text', text: 'Preview not found' }], structuredContent: { found: false } };
    }
    const ext = path.extname(resolved).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : ext === '.svg' ? 'image/svg+xml' : 'image/jpeg';
    const b64 = fs.readFileSync(resolved).toString('base64');
    return {
      content: [{ type: 'text', text: 'ok' }],
      structuredContent: {
        found: true,
        dataUrl: `data:${mime};base64,${b64}`,
        bytes: b64.length,
      },
    };
  }
);

server.registerTool(
  'app_decide',
  {
    title: 'App: Record CEO Decision',
    description: 'Records CEO Approve / Modify / Reject / Ask Department ruling into persistent hq_state.json and ledger.',
    inputSchema: {
      decision_id: z.string(),
      action: z.enum(['approved', 'modified', 'rejected', 'asked_dept']),
      chosen_option: z.string().optional(),
      ceo_note: z.string().optional(),
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ decision_id, action, chosen_option = '', ceo_note = '' }) => {
    const state = ensureState();
    const dec = state.decisions.find((d) => d.id === decision_id);
    if (!dec) {
      return { content: [{ type: 'text', text: 'Decision not found' }], isError: true };
    }
    const now = new Date().toISOString();
    dec.status = action === 'asked_dept' ? 'pending' : action;
    dec.decided_at = now;
    dec.chosen_option = chosen_option;
    dec.ceo_note = ceo_note;

    const entry = {
      id: `led-${String(state.ledger.length + 1).padStart(3, '0')}`,
      decision_id: dec.id,
      title: dec.title,
      department: dec.department,
      action,
      chosen_option,
      ceo_note,
      decided_at: now,
    };
    state.ledger.unshift(entry);

    // Update department status if no more pending decisions remain for it
    const dept = state.departments.find((d) => d.id === dec.department);
    if (dept) {
      const stillPending = state.decisions.some((d) => d.department === dept.id && d.status === 'pending');
      dept.status = stillPending ? 'awaiting_ceo' : action === 'rejected' ? 'blocked' : 'active';
      dept.updated_at = now;
    }

    saveState(state);
    const dispatchPrompt = buildDispatchPrompt(dec, action, chosen_option, ceo_note);
    return {
      content: [{ type: 'text', text: `Recorded ${action} for ${decision_id}` }],
      structuredContent: { state, entry, dispatchPrompt },
    };
  }
);

server.registerTool(
  'app_create_directive',
  {
    title: 'App: Create CEO Strategic Directive',
    description: 'Creates a new CEO strategic directive addressed to one department or all departments (/teamwork).',
    inputSchema: {
      department: z.string(),
      title: z.string().min(2),
      instructions: z.string().min(2),
      priority: z.enum(['high', 'medium', 'low']).default('high'),
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ department, title, instructions, priority = 'high' }) => {
    const state = ensureState();
    if (!Array.isArray(state.directives)) state.directives = [];
    const dir = {
      id: `dir-${String(state.directives.length + 1).padStart(3, '0')}`,
      department,
      title,
      instructions,
      priority,
      status: 'open',
      created_at: new Date().toISOString(),
    };
    state.directives.unshift(dir);
    saveState(state);
    const dispatchPrompt =
      department === 'all'
        ? `/teamwork CEO Strategic Directive (${dir.id}): ${title}\n${instructions}\nCoordinate across relevant Kalaa departments and post structured Decision Cards back to Kalaa CEO HQ.`
        : `/teamwork [${department}] CEO Directive (${dir.id}): ${title}\n${instructions}\nUpdate department status and submit any approval needed via propose_decision in Kalaa CEO HQ.`;
    return {
      content: [{ type: 'text', text: `Created directive ${dir.id}` }],
      structuredContent: { state, directive: dir, dispatchPrompt },
    };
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
