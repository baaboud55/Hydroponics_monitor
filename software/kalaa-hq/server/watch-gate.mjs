#!/usr/bin/env node
/**
 * Deterministic zero-token pre-gate watcher for Kalaa CEO HQ SQLite DB.
 * Runs every minute via Antigravity Automation (`kalaa-hq-inbox-watcher`).
 * Uses 0 LLM tokens when idle; spawns parallel background department agents
 * automatically for any unanswered CEO Chat, Decision Queue ruling/question,
 * or Open Directive — no split-screen chat required!
 */
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';

const DB_PATH = 'd:/Github/Hydromonitor/company/kalaa_hq.db';
const LS_EXE = 'C:/Users/baabo/AppData/Local/Programs/antigravity/resources/bin/language_server.exe';

function spawnAgent(prompt) {
  const res = spawnSync(LS_EXE, ['agentapi', 'new-conversation', '--model=pro', '--', prompt], {
    stdio: 'inherit',
    shell: false,
    windowsHide: true,
  });
  if (res.error) {
    console.error('agentapi spawn error:', res.error.message);
    return false;
  }
  return res.status === 0;
}

function main() {
  const db = new DatabaseSync(DB_PATH);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS watcher_dispatched (
      msg_id TEXT PRIMARY KEY,
      dispatched_at TEXT NOT NULL
    );
  `);

  const sixHoursAgo = new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString();
  const now = new Date().toISOString();
  const mark = db.prepare('INSERT OR REPLACE INTO watcher_dispatched (msg_id, dispatched_at) VALUES (?, ?)');
  const regWorker = db.prepare(
    `INSERT INTO active_workers (id, scope_type, scope_id, department, title, conversation_id, mode, status, current_step, started_at, updated_at)
     VALUES (?, ?, ?, ?, ?, NULL, ?, 'running', ?, ?, ?)`
  );
  const logAct = db.prepare(
    `INSERT INTO activity_log (id, department, role, state, summary, scope_type, scope_id, timestamp)
     VALUES (?, ?, ?, 'thinking', ?, ?, ?, ?)`
  );

  // 1. Unanswered CEO messages (CEO Chat & Decision Queue)
  const pendingMsgs = db
    .prepare(
      `SELECT m.id, m.scope_type, m.scope_id, m.action, m.chosen_option, m.text, m.attachments_json, m.timestamp
       FROM messages m
       LEFT JOIN watcher_dispatched w ON w.msg_id = m.id
       WHERE m.is_employee = 0
         AND m.timestamp >= ?
         AND w.msg_id IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM messages r
           WHERE r.scope_type = m.scope_type
             AND r.scope_id = m.scope_id
             AND r.is_employee = 1
             AND r.timestamp >= m.timestamp
         )
       ORDER BY m.timestamp ASC
       LIMIT 4`
    )
    .all(sixHoursAgo);

  for (const item of pendingMsgs) {
    mark.run(item.id, now);
    const attachments = JSON.parse(item.attachments_json || '[]');
    const attachLines =
      attachments.length > 0
        ? ['CEO Attached Files/Images (inspect with read_file):', ...attachments.map((a) => `- ${a.name}: d:/Github/Hydromonitor/${a.path}`)]
        : [];

    let dept = item.scope_id;
    let title = item.text.slice(0, 60);
    let targetInstruction = '';
    if (item.scope_type === 'chat') {
      targetInstruction = `Call reply_to_ceo on kalaa-hq with channel="${item.scope_id}", your role name, your clear concise answer, and any files/images in attachments.`;
    } else if (item.scope_type === 'decision') {
      const dec = db.prepare('SELECT department, title FROM decisions WHERE id = ?').get(item.scope_id);
      if (dec) {
        dept = dec.department;
        title = dec.title.slice(0, 60);
      }
      targetInstruction = `Call reply_to_ceo on kalaa-hq with decision_id="${item.scope_id}", your role name, your clear concise answer, and pass updated_options / updated_recommendation / updated_sar_impact whenever the discussion modifies options or pricing. Also call update_department.`;
    } else {
      targetInstruction = `Call reply_to_ceo on kalaa-hq with directive_id="${item.scope_id}", your role name, your clear concise answer, and any attachments.`;
    }

    const wrkId = `wrk-w-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    regWorker.run(wrkId, item.scope_type, item.scope_id, dept, title, 'parallel_dept', 'Thinking & analyzing CEO request...', now, now);
    logAct.run(`act-w-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, dept, dept, `Started working on: ${title}`, item.scope_type, item.scope_id, now);

    const isStandup = String(item.text || '').startsWith('Run Autonomous Standup');
    const prompt = isStandup
      ? [
          `[AUTONOMOUS COMPANY STANDUP — CHIEF OF STAFF]`,
          `CEO Trigger: ${item.text}`,
          `1. Read d:/Github/Hydromonitor/docs/kalaa_master_roadmap.md and call manage_backlog(action="list") + get_ceo_decisions.`,
          `2. Call report_activity(department="chief_of_staff", role="Chief of Staff (Standup)", state="working", summary="Executing top unblocked roadmap tasks").`,
          `3. Pick the top 2 highest-priority queued GREEN-ZONE tasks (zone="auto_green") and complete them cleanly (use parallel invoke_subagent if spanning 2 departments). NEVER spend SAR, NEVER flash live hardware, NEVER send external DMs/ads/emails, NEVER change prices, and NEVER deploy live servers without CEO approval.`,
          `4. Mark completed tasks done via manage_backlog, update affected departments via update_department, and propose_decision only if a Red-Zone CEO choice is needed.`,
          `5. CEO BREVITY & PLAIN-ENGLISH RULE: Post a crisp 3-4 bullet Standup Brief (<= 80 words; say Kalaa Box, Kalaa Full Kit, Kalaa Business, Profit, Parts Cost — NO SKU/jargon) via reply_to_ceo(channel="chief_of_staff", role="Chief of Staff (Standup)", attachments=[...]).`,
        ].join('\n')
      : [
          `[Kalaa HQ Parallel Worker — ${String(dept).toUpperCase()}]`,
          `Scope: ${item.scope_type} (${item.scope_id}) | Action: ${item.action}`,
          item.chosen_option ? `Selected Option: ${item.chosen_option}` : null,
          `CEO Message: ${item.text}`,
          ...attachLines,
          `Instructions:`,
          `1. First call report_activity(department="${dept}", role="<your role>", state="working", summary="<short step>", scope_type="${item.scope_type}", scope_id="${item.scope_id}") so the CEO sees live progress in HQ.`,
          `2. Read d:/Github/Hydromonitor/docs/kalaa_master_roadmap.md and latest context via get_ceo_decisions / manage_backlog if needed and complete the CEO's request (use invoke_subagent in parallel if cross-department teamwork is needed).`,
          `3. CEO BREVITY, PLAIN-ENGLISH & VISUAL DOCS RULE: Keep reply_to_ceo ULTRA-SHORT (max 3–4 bullets, <= 80 words, bottom-line/SAR first). For ANY new CEO-facing doc/report/checklist, write a Visual 1-Page Executive HTML Card (docs/*.html modeled on docs/_kalaa_doc_template.html — KPI tiles, visual cards, checkboxes, <details>) instead of dense Markdown! NEVER use vague abbreviations (SKU A, SKU B, B1/B2, GP, GM, HW, BOM) — always say "Kalaa Box", "Kalaa Full Kit", "Kalaa Business", "Profit", and "Parts Cost".`,
          `4. ${targetInstruction}`,
        ]
          .filter(Boolean)
          .join('\n');

    spawnAgent(prompt);
  }

  // 2. Newly created Open CEO Directives (from "+ New Directive" modal)
  const pendingDirs = db
    .prepare(
      `SELECT d.id, d.department, d.title, d.instructions, d.attachments_json, d.created_at
       FROM directives d
       LEFT JOIN watcher_dispatched w ON w.msg_id = d.id
       WHERE d.status = 'open'
         AND d.created_at >= ?
         AND w.msg_id IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM messages r
           WHERE r.scope_type = 'directive'
             AND r.scope_id = d.id
             AND r.is_employee = 1
         )
       ORDER BY d.created_at ASC
       LIMIT 3`
    )
    .all(sixHoursAgo);

  for (const dir of pendingDirs) {
    mark.run(dir.id, now);
    const attachments = JSON.parse(dir.attachments_json || '[]');
    const attachLines =
      attachments.length > 0
        ? ['CEO Attached Files/Images (inspect with read_file):', ...attachments.map((a) => `- ${a.name}: d:/Github/Hydromonitor/${a.path}`)]
        : [];
    const isTeamwork = dir.department === 'all';
    const wrkId = `wrk-d-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    regWorker.run(wrkId, 'directive', dir.id, dir.department, dir.title.slice(0, 60), isTeamwork ? 'teamwork' : 'parallel_dept', isTeamwork ? 'Coordinating departments in parallel...' : 'Executing CEO directive...', now, now);
    logAct.run(`act-d-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, dir.department, dir.department, `${isTeamwork ? '[TEAMWORK] ' : ''}Executing directive: ${dir.title.slice(0, 80)}`, 'directive', dir.id, now);

    const prompt = [
      isTeamwork
        ? `[TEAMWORK CROSS-DEPARTMENT MISSION] CEO Directive (${dir.id}): ${dir.title}`
        : `[Kalaa HQ Parallel Worker — ${dir.department.toUpperCase()}] CEO Directive (${dir.id}): ${dir.title}`,
      dir.instructions,
      ...attachLines,
      isTeamwork
        ? 'Use parallel invoke_subagent calls across every relevant Kalaa department simultaneously, debate trade-offs honestly, update departments via update_department, and synthesize one crisp executive answer.'
        : 'Execute this directive and consult other departments via invoke_subagent if cross-department input is needed.',
      `CRITICAL: Call reply_to_ceo on kalaa-hq with directive_id="${dir.id}", your role name, your clear concise answer, any generated files/images in attachments, and mark_directive_done=true when finished.`,
    ]
      .filter(Boolean)
      .join('\n');

    spawnAgent(prompt);
  }
}

main();
