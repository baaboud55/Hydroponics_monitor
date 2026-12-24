#!/usr/bin/env node
/**
 * Deterministic zero-token pre-gate watcher for Kalaa CEO HQ SQLite DB.
 * Runs on schedule (e.g. every 1 min). Uses 0 LLM tokens when no new CEO
 * message is waiting. Only spawns `agentapi new-conversation` when an
 * unanswered CEO message exists in CEO Chat, Decision Queue, or Directives.
 */
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';

const DB_PATH = 'd:/Github/Hydromonitor/company/kalaa_hq.db';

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

  // Find latest unanswered CEO message in messages table (within last 6 hours)
  const sixHoursAgo = new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString();
  const pending = db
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
       LIMIT 3`
    )
    .all(sixHoursAgo);

  if (pending.length === 0) {
    process.exit(0);
  }

  const now = new Date().toISOString();
  const mark = db.prepare('INSERT OR REPLACE INTO watcher_dispatched (msg_id, dispatched_at) VALUES (?, ?)');

  for (const item of pending) {
    mark.run(item.id, now);
    const attachments = JSON.parse(item.attachments_json || '[]');
    const attachLines =
      attachments.length > 0
        ? ['CEO Attached Files/Images (inspect with read_file):', ...attachments.map((a) => `- ${a.name}: d:/Github/Hydromonitor/${a.path}`)]
        : [];

    let targetInstruction = '';
    if (item.scope_type === 'chat') {
      targetInstruction = `Call reply_to_ceo on kalaa-hq with channel="${item.scope_id}", your role name, your clear concise answer, and any files/images in attachments.`;
    } else if (item.scope_type === 'decision') {
      targetInstruction = `Call reply_to_ceo on kalaa-hq with decision_id="${item.scope_id}", your role name, your clear concise answer, and updated_options/updated_recommendation if options changed. Also call update_department.`;
    } else {
      targetInstruction = `Call reply_to_ceo on kalaa-hq with directive_id="${item.scope_id}", your role name, your clear concise answer, and any attachments.`;
    }

    const prompt = [
      `[Kalaa HQ Inbox Watcher — Auto-Dispatch]`,
      `Scope: ${item.scope_type} (${item.scope_id}) | Action: ${item.action}`,
      item.chosen_option ? `Selected Option: ${item.chosen_option}` : null,
      `CEO Message: ${item.text}`,
      ...attachLines,
      `Instructions:`,
      `1. Read latest Kalaa HQ context via get_ceo_decisions if needed and complete the CEO's request (use invoke_subagent in parallel if cross-department teamwork is needed).`,
      `2. ${targetInstruction}`,
    ]
      .filter(Boolean)
      .join('\n');

    const lsExe = 'C:/Users/baabo/AppData/Local/Programs/antigravity/resources/bin/language_server.exe';
    const res = spawnSync(lsExe, ['agentapi', 'new-conversation', '--model=pro', '--', prompt], {
      stdio: 'inherit',
      shell: false,
      windowsHide: true,
    });
    if (res.error) {
      console.error('agentapi spawn error:', res.error.message);
    }
  }
}

main();
