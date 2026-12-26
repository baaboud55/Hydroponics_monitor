import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DEFAULT_CHANNELS = [
  'chief_of_staff',
  'industrial_design',
  'hardware_firmware',
  'agronomy_chemistry',
  'supply_chain_finance',
  'growth_sales',
  'fleet_ops',
  'market_scout',
];

function safeJsonParse(str, fallback) {
  try {
    return str ? JSON.parse(str) : fallback;
  } catch {
    return fallback;
  }
}

export class KalaaHqDb {
  constructor(repoDir) {
    this.repoDir = repoDir;
    this.companyDir = path.join(repoDir, 'company');
    this.dbPath = path.join(this.companyDir, 'kalaa_hq.db');
    this.legacyJsonPath = path.join(this.companyDir, 'hq_state.json');
    this.attachDir = path.join(this.companyDir, 'attachments');

    fs.mkdirSync(this.companyDir, { recursive: true });
    fs.mkdirSync(this.attachDir, { recursive: true });

    this.db = new DatabaseSync(this.dbPath);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 8000;
      PRAGMA synchronous = NORMAL;
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS departments (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        lead TEXT NOT NULL,
        status TEXT NOT NULL,
        health TEXT NOT NULL,
        headline TEXT NOT NULL,
        latest_deliverable TEXT NOT NULL,
        blockers TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS decisions (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        department TEXT NOT NULL,
        urgency TEXT NOT NULL,
        status TEXT NOT NULL,
        sar_impact TEXT NOT NULL,
        created_at TEXT NOT NULL,
        decided_at TEXT,
        summary TEXT NOT NULL,
        recommendation TEXT NOT NULL,
        chosen_option TEXT DEFAULT '',
        ceo_note TEXT DEFAULT '',
        unread_reply INTEGER NOT NULL DEFAULT 0,
        agent_debate_json TEXT NOT NULL DEFAULT '[]',
        options_json TEXT NOT NULL DEFAULT '[]',
        preview_images_json TEXT NOT NULL DEFAULT '[]',
        artifacts_json TEXT NOT NULL DEFAULT '[]'
      );

      CREATE TABLE IF NOT EXISTS directives (
        id TEXT PRIMARY KEY,
        department TEXT NOT NULL,
        title TEXT NOT NULL,
        instructions TEXT NOT NULL,
        priority TEXT NOT NULL DEFAULT 'high',
        status TEXT NOT NULL DEFAULT 'open',
        unread_reply INTEGER NOT NULL DEFAULT 0,
        attachments_json TEXT NOT NULL DEFAULT '[]',
        conversation_id TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        scope_type TEXT NOT NULL,
        scope_id TEXT NOT NULL,
        sender TEXT NOT NULL,
        is_employee INTEGER NOT NULL DEFAULT 0,
        action TEXT NOT NULL,
        chosen_option TEXT DEFAULT '',
        text TEXT NOT NULL,
        attachments_json TEXT NOT NULL DEFAULT '[]',
        conversation_id TEXT,
        timestamp TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_messages_scope ON messages (scope_type, scope_id, timestamp);

      CREATE TABLE IF NOT EXISTS ledger (
        id TEXT PRIMARY KEY,
        decision_id TEXT NOT NULL,
        title TEXT NOT NULL,
        department TEXT NOT NULL,
        action TEXT NOT NULL,
        chosen_option TEXT DEFAULT '',
        ceo_note TEXT DEFAULT '',
        attachments_json TEXT NOT NULL DEFAULT '[]',
        conversation_id TEXT,
        decided_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS unread_chats (
        channel TEXT PRIMARY KEY,
        count INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS active_workers (
        id TEXT PRIMARY KEY,
        scope_type TEXT NOT NULL,
        scope_id TEXT NOT NULL,
        department TEXT NOT NULL,
        title TEXT NOT NULL,
        conversation_id TEXT,
        mode TEXT NOT NULL DEFAULT 'parallel_dept',
        status TEXT NOT NULL DEFAULT 'running',
        current_step TEXT NOT NULL DEFAULT 'Analyzing request...',
        started_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS activity_log (
        id TEXT PRIMARY KEY,
        department TEXT NOT NULL,
        role TEXT NOT NULL,
        state TEXT NOT NULL DEFAULT 'working',
        summary TEXT NOT NULL,
        scope_type TEXT DEFAULT '',
        scope_id TEXT DEFAULT '',
        timestamp TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_activity_ts ON activity_log (timestamp DESC);

      CREATE TABLE IF NOT EXISTS backlog (
        id TEXT PRIMARY KEY,
        department TEXT NOT NULL,
        title TEXT NOT NULL,
        zone TEXT NOT NULL DEFAULT 'auto_green',
        priority TEXT NOT NULL DEFAULT 'medium',
        status TEXT NOT NULL DEFAULT 'queued',
        blocker TEXT NOT NULL DEFAULT '',
        deliverable_path TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);

    // Safe schema migration if active_workers existed before current_step column
    try {
      this.db.exec("ALTER TABLE active_workers ADD COLUMN current_step TEXT NOT NULL DEFAULT 'Analyzing request...'");
    } catch {
      // column already exists
    }

    this.migrateLegacyJsonIfNeeded();
    this.ensureDefaultDepartments();
    this.seedInitialActivityIfEmpty();
    this.seedInitialBacklogIfEmpty();
  }

  seedInitialBacklogIfEmpty() {
    const cnt = this.db.prepare('SELECT COUNT(*) AS c FROM backlog').get().c;
    if (cnt > 0) return;
    const now = new Date().toISOString();
    const ins = this.db.prepare(
      `INSERT INTO backlog (id, department, title, zone, priority, status, blocker, deliverable_path, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const items = [
      ['bkl-001', 'industrial_design', 'Export TST Metals sheet-metal DXF & propose Rack vs. Tower shape decision', 'auto_green', 'high', 'in_progress', '', 'hardware/enclosure/tst_metals/README.md', now, now],
      ['bkl-002', 'supply_chain_finance', 'Create 1-page Riyadh Shopping & Physical Bench Gate Checklist', 'auto_green', 'high', 'in_progress', '', 'docs/kalaa_ceo_physical_checklist.md', now, now],
      ['bkl-003', 'growth_sales', 'Draft ready-to-post Kalaa Box (1,500 SAR) Haraj, X & WhatsApp launch copy', 'auto_green', 'high', 'in_progress', '', 'docs/kalaa_box_launch_copy.md', now, now],
      ['bkl-004', 'fleet_ops', 'Sync public landing page docs/index.html to locked prices (1,500 / 2,490 / 3,900 SAR)', 'auto_green', 'medium', 'queued', '', 'docs/index.html', now, now],
      ['bkl-005', 'market_scout', 'Twice-weekly sweep for fresh Saudi/GCC growers & automation requests', 'auto_green', 'medium', 'queued', '', 'docs/kalaa_ksa_social_leads.md', now, now],
      ['bkl-006', 'hardware_firmware', 'PHYSICAL GATE: Wire NC float switch on DCR1, check Pump #3 tube & 32 SAR SASO mark', 'ceo_red', 'high', 'blocked', 'Requires CEO physical bench check before flashing FW 2.1.2', 'docs/kalaa_ceo_physical_checklist.md', now, now],
      ['bkl-007', 'industrial_design', 'PHYSICAL GATE: Print Monolith v6.1 on Bambu Lab A1 & run 48-hour wet test', 'ceo_red', 'high', 'blocked', 'Requires physical print + 48h wet QA soak', 'docs/kalaa_qa_protocol.md', now, now],
      ['bkl-008', 'fleet_ops', 'CEO GATE: Confirm kalaa.sa host type (Linux VPS vs shared hosting) to launch api.kalaa.sa', 'ceo_red', 'high', 'blocked', 'Awaiting CEO server detail on dec-003', 'docs/kalaa_sa_server_setup.md', now, now],
    ];
    for (const r of items) ins.run(...r);
  }

  listBacklog() {
    return this.db
      .prepare(
        `SELECT * FROM backlog
         ORDER BY CASE status WHEN 'in_progress' THEN 1 WHEN 'queued' THEN 2 WHEN 'blocked' THEN 3 ELSE 4 END,
                  CASE priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
                  created_at DESC`
      )
      .all();
  }

  addBacklogItem({ department = 'chief_of_staff', title, zone = 'auto_green', priority = 'medium', status = 'queued', blocker = '', deliverable_path = '' }) {
    const now = new Date().toISOString();
    const id = `bkl-${Date.now().toString(36).slice(-5)}-${Math.random().toString(36).slice(2, 4)}`;
    return this.runTx(() => {
      this.db
        .prepare(
          `INSERT INTO backlog (id, department, title, zone, priority, status, blocker, deliverable_path, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(id, department, title, zone, priority, status, blocker, deliverable_path, now, now);
      return this.db.prepare('SELECT * FROM backlog WHERE id = ?').get(id);
    });
  }

  updateBacklogItem({ id, status, blocker, deliverable_path, zone, priority, title }) {
    const now = new Date().toISOString();
    return this.runTx(() => {
      const cur = this.db.prepare('SELECT * FROM backlog WHERE id = ?').get(id);
      if (!cur) return null;
      this.db
        .prepare(
          `UPDATE backlog SET title=?, zone=?, priority=?, status=?, blocker=?, deliverable_path=?, updated_at=? WHERE id=?`
        )
        .run(
          title ?? cur.title,
          zone ?? cur.zone,
          priority ?? cur.priority,
          status ?? cur.status,
          blocker !== undefined ? blocker : cur.blocker,
          deliverable_path !== undefined ? deliverable_path : cur.deliverable_path,
          now,
          id
        );
      return this.db.prepare('SELECT * FROM backlog WHERE id = ?').get(id);
    });
  }

  deleteBacklogItem(id) {
    this.runTx(() => {
      this.db.prepare('DELETE FROM backlog WHERE id = ?').run(id);
    });
  }

  seedInitialActivityIfEmpty() {
    const cnt = this.db.prepare('SELECT COUNT(*) AS c FROM activity_log').get().c;
    if (cnt > 0) return;
    const now = new Date().toISOString();
    const ins = this.db.prepare(
      'INSERT INTO activity_log (id, department, role, state, summary, scope_type, scope_id, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    const seed = [
      ['act-seed-1', 'industrial_design', 'CAD & Bambu Studio Engineer', 'done', 'Audited Bambu Lab A1 Generic ABS & installed 2 Anti-Warp presets', 'decision', 'dec-001', now],
      ['act-seed-2', 'market_scout', 'Market & Lead Scout (KSA)', 'done', 'Completed Sweep #1 + Pricing Council audit (dec-005-mcr)', 'decision', 'dec-005-mcr', now],
      ['act-seed-3', 'hardware_firmware', 'Embedded Firmware Lead', 'done', 'Fixed 4 P0 firmware bugs (Wi-Fi hang, float polarity, pump lockouts)', 'chat', 'chief_of_staff', now],
      ['act-seed-4', 'fleet_ops', 'Cloud Fleet & Ops', 'done', 'Audited offline ESP32 autonomy & synced 983 KB OTA pipeline', 'decision', 'dec-003', now],
      ['act-seed-5', 'agronomy_chemistry', 'Chief Hydroponic Agronomist', 'done', 'Added ~140 SAR lean 1 kg Riyadh nutrient starter option', 'decision', 'dec-002', now],
    ];
    for (const r of seed) ins.run(...r);
  }

  logActivity({ department = 'chief_of_staff', role = 'Kalaa Agent', state = 'working', summary = '', scope_type = '', scope_id = '' }) {
    const now = new Date().toISOString();
    const id = `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    this.runTx(() => {
      this.db
        .prepare(
          `INSERT INTO activity_log (id, department, role, state, summary, scope_type, scope_id, timestamp)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(id, department, role, state, summary.slice(0, 180), scope_type, scope_id, now);

      if (state === 'thinking' || state === 'working') {
        const existing = this.db
          .prepare("SELECT id FROM active_workers WHERE department = ? AND status = 'running' ORDER BY started_at DESC LIMIT 1")
          .get(department);
        if (existing) {
          this.db
            .prepare('UPDATE active_workers SET current_step = ?, updated_at = ? WHERE id = ?')
            .run(summary.slice(0, 120), now, existing.id);
        } else {
          const wrkId = `wrk-a-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
          this.db
            .prepare(
              `INSERT INTO active_workers (id, scope_type, scope_id, department, title, conversation_id, mode, status, current_step, started_at, updated_at)
               VALUES (?, ?, ?, ?, ?, NULL, 'parallel_dept', 'running', ?, ?, ?)`
            )
            .run(wrkId, scope_type || 'chat', scope_id || department, department, role, summary.slice(0, 120), now, now);
        }
      } else if (state === 'done') {
        this.db
          .prepare("UPDATE active_workers SET status = 'done', current_step = ?, updated_at = ? WHERE department = ? AND status = 'running'")
          .run(summary.slice(0, 120), now, department);
      }
    });
    return { id, department, role, state, summary, timestamp: now };
  }

  ensureDefaultDepartments() {
    const now = new Date().toISOString();
    const exists = this.db.prepare('SELECT id FROM departments WHERE id = ?').get('market_scout');
    if (!exists) {
      this.db
        .prepare(
          `INSERT INTO departments (id, name, lead, status, health, headline, latest_deliverable, blockers, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          'market_scout',
          'Market & Lead Scout (KSA)',
          'KSA Social Intelligence Scout',
          'active',
          'green',
          'Report #1 live: mapped Saudi YouTube creators (فهد الزايد، نباتي), Haraj NFT buyers & top 4 pH/EC travel automation pain points',
          'docs/kalaa_ksa_social_leads.md (KSA creators, Haraj leads, automation pain points & Arabic outreach)',
          '',
          now
        );
    }
    this.db.prepare('INSERT OR IGNORE INTO unread_chats (channel, count) VALUES (?, 0)').run('market_scout');
  }

  runTx(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const res = fn();
      this.db.exec('COMMIT');
      return res;
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      throw err;
    }
  }

  migrateLegacyJsonIfNeeded() {
    const deptCount = this.db.prepare('SELECT COUNT(*) AS c FROM departments').get().c;
    if (deptCount > 0) return;

    const now = new Date().toISOString();
    let legacy = null;
    if (fs.existsSync(this.legacyJsonPath)) {
      legacy = safeJsonParse(fs.readFileSync(this.legacyJsonPath, 'utf8'), null);
    }

    const company = legacy?.company || {
      name: 'Kalaa | كلأ',
      domain: 'kalaa.sa',
      phase: 'Batch 1 — Customer #1 Delivery Sprint',
      whatsapp: '+966 50 778 9789',
      kpis: {
        batch1_units_total: 5,
        batch1_units_printed: 0,
        batch1_units_sold: 1,
        target_unit_price_sar: 1499,
        batch1_cogs_sar: 944,
        batch2_target_cogs_sar: 498,
        monthly_sub_sar: 169,
        refill_margin_pct: 85,
      },
    };

    this.runTx(() => {
      this.db
        .prepare('INSERT OR REPLACE INTO meta (key, value_json, updated_at) VALUES (?, ?, ?)')
        .run('company', JSON.stringify(company), now);

      const insDept = this.db.prepare(
        `INSERT OR REPLACE INTO departments
         (id, name, lead, status, health, headline, latest_deliverable, blockers, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const d of legacy?.departments || []) {
        insDept.run(
          d.id,
          d.name || d.id,
          d.lead || '',
          d.status || 'active',
          d.health || 'green',
          d.headline || '',
          d.latest_deliverable || '',
          d.blockers || '',
          d.updated_at || now
        );
      }

      const insDec = this.db.prepare(
        `INSERT OR REPLACE INTO decisions
         (id, title, department, urgency, status, sar_impact, created_at, decided_at, summary, recommendation,
          chosen_option, ceo_note, unread_reply, agent_debate_json, options_json, preview_images_json, artifacts_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const insMsg = this.db.prepare(
        `INSERT OR REPLACE INTO messages
         (id, scope_type, scope_id, sender, is_employee, action, chosen_option, text, attachments_json, conversation_id, timestamp)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );

      for (const dec of legacy?.decisions || []) {
        insDec.run(
          dec.id,
          dec.title,
          dec.department,
          dec.urgency || 'medium',
          dec.status || 'pending',
          dec.sar_impact || 'TBD',
          dec.created_at || now,
          dec.decided_at || null,
          dec.summary || '',
          dec.recommendation || '',
          dec.chosen_option || '',
          dec.ceo_note || '',
          dec.unread_reply ? 1 : 0,
          JSON.stringify(dec.agent_debate || []),
          JSON.stringify(dec.options || []),
          JSON.stringify(dec.preview_images || []),
          JSON.stringify(dec.artifacts || [])
        );
        for (const m of dec.thread || []) {
          insMsg.run(
            m.id || `msg-${dec.id}-${Math.random().toString(36).slice(2, 8)}`,
            'decision',
            dec.id,
            m.sender || 'CEO',
            m.is_employee || m.action === 'employee_reply' ? 1 : 0,
            m.action || 'ceo_note',
            m.chosen_option || '',
            m.text || '',
            JSON.stringify(m.attachments || []),
            m.conversation_id || null,
            m.timestamp || now
          );
        }
      }

      const insDir = this.db.prepare(
        `INSERT OR REPLACE INTO directives
         (id, department, title, instructions, priority, status, unread_reply, attachments_json, conversation_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const dir of legacy?.directives || []) {
        insDir.run(
          dir.id,
          dir.department || 'all',
          dir.title || '',
          dir.instructions || '',
          dir.priority || 'high',
          dir.status || 'open',
          dir.unread_reply ? 1 : 0,
          JSON.stringify(dir.attachments || []),
          dir.conversation_id || null,
          dir.created_at || now
        );
        for (const m of dir.thread || []) {
          insMsg.run(
            m.id || `msg-${dir.id}-${Math.random().toString(36).slice(2, 8)}`,
            'directive',
            dir.id,
            m.sender || 'CEO',
            m.is_employee || m.action === 'employee_reply' ? 1 : 0,
            m.action || 'employee_reply',
            '',
            m.text || '',
            JSON.stringify(m.attachments || []),
            m.conversation_id || null,
            m.timestamp || now
          );
        }
      }

      const insLed = this.db.prepare(
        `INSERT OR REPLACE INTO ledger
         (id, decision_id, title, department, action, chosen_option, ceo_note, attachments_json, conversation_id, decided_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const l of legacy?.ledger || []) {
        insLed.run(
          l.id,
          l.decision_id || '',
          l.title || '',
          l.department || '',
          l.action || '',
          l.chosen_option || '',
          l.ceo_note || '',
          JSON.stringify(l.attachments || []),
          l.conversation_id || null,
          l.decided_at || now
        );
      }

      for (const [ch, msgs] of Object.entries(legacy?.chats || {})) {
        for (const m of msgs || []) {
          insMsg.run(
            m.id || `chat-${ch}-${Math.random().toString(36).slice(2, 8)}`,
            'chat',
            ch,
            m.sender || 'CEO',
            m.is_employee || m.sender !== 'CEO' ? 1 : 0,
            m.action || 'ceo_chat',
            '',
            m.text || '',
            JSON.stringify(m.attachments || []),
            m.conversation_id || null,
            m.timestamp || now
          );
        }
      }

      const insUnread = this.db.prepare('INSERT OR REPLACE INTO unread_chats (channel, count) VALUES (?, ?)');
      for (const ch of DEFAULT_CHANNELS) {
        insUnread.run(ch, Number(legacy?.unread_chats?.[ch] || 0));
      }
    });
  }

  getFullState() {
    const companyRow = this.db.prepare('SELECT value_json FROM meta WHERE key = ?').get('company');
    const company = safeJsonParse(companyRow?.value_json, {
      name: 'Kalaa | كلأ',
      domain: 'kalaa.sa',
      phase: 'Batch 1',
      whatsapp: '+966 50 778 9789',
      kpis: {},
    });

    const departments = this.db.prepare('SELECT * FROM departments ORDER BY rowid ASC').all();
    const allMsgs = this.db.prepare('SELECT * FROM messages ORDER BY timestamp ASC, rowid ASC').all();

    const msgByScope = new Map();
    for (const r of allMsgs) {
      const k = `${r.scope_type}:${r.scope_id}`;
      if (!msgByScope.has(k)) msgByScope.set(k, []);
      msgByScope.get(k).push({
        id: r.id,
        sender: r.sender,
        is_employee: Boolean(r.is_employee),
        action: r.action,
        chosen_option: r.chosen_option || '',
        text: r.text,
        attachments: safeJsonParse(r.attachments_json, []),
        conversation_id: r.conversation_id || undefined,
        timestamp: r.timestamp,
      });
    }

    const decisions = this.db
      .prepare('SELECT * FROM decisions ORDER BY created_at DESC, rowid DESC')
      .all()
      .map((r) => ({
        id: r.id,
        title: r.title,
        department: r.department,
        urgency: r.urgency,
        status: r.status,
        sar_impact: r.sar_impact,
        created_at: r.created_at,
        decided_at: r.decided_at || undefined,
        summary: r.summary,
        recommendation: r.recommendation,
        chosen_option: r.chosen_option || '',
        ceo_note: r.ceo_note || '',
        unread_reply: Boolean(r.unread_reply),
        agent_debate: safeJsonParse(r.agent_debate_json, []),
        options: safeJsonParse(r.options_json, []),
        preview_images: safeJsonParse(r.preview_images_json, []),
        artifacts: safeJsonParse(r.artifacts_json, []),
        thread: msgByScope.get(`decision:${r.id}`) || [],
      }));

    const directives = this.db
      .prepare('SELECT * FROM directives ORDER BY created_at DESC, rowid DESC')
      .all()
      .map((r) => ({
        id: r.id,
        department: r.department,
        title: r.title,
        instructions: r.instructions,
        priority: r.priority,
        status: r.status,
        unread_reply: Boolean(r.unread_reply),
        attachments: safeJsonParse(r.attachments_json, []),
        conversation_id: r.conversation_id || undefined,
        created_at: r.created_at,
        thread: msgByScope.get(`directive:${r.id}`) || [],
      }));

    const ledger = this.db
      .prepare('SELECT * FROM ledger ORDER BY decided_at DESC, rowid DESC')
      .all()
      .map((r) => ({
        id: r.id,
        decision_id: r.decision_id,
        title: r.title,
        department: r.department,
        action: r.action,
        chosen_option: r.chosen_option || '',
        ceo_note: r.ceo_note || '',
        attachments: safeJsonParse(r.attachments_json, []),
        conversation_id: r.conversation_id || undefined,
        decided_at: r.decided_at,
      }));

    const chats = {};
    for (const ch of DEFAULT_CHANNELS) {
      chats[ch] = msgByScope.get(`chat:${ch}`) || [];
    }
    for (const r of allMsgs) {
      if (r.scope_type === 'chat' && !chats[r.scope_id]) {
        chats[r.scope_id] = msgByScope.get(`chat:${r.scope_id}`) || [];
      }
    }

    const unread_chats = {};
    for (const r of this.db.prepare('SELECT channel, count FROM unread_chats').all()) {
      unread_chats[r.channel] = r.count;
    }

    // Expire stale running workers older than 20 min automatically
    const cutoff = new Date(Date.now() - 20 * 60 * 1000).toISOString();
    const active_workers = this.db
      .prepare('SELECT * FROM active_workers WHERE status = ? AND updated_at >= ? ORDER BY updated_at DESC LIMIT 12')
      .all('running', cutoff);

    const activity_log = this.db
      .prepare('SELECT * FROM activity_log ORDER BY timestamp DESC, rowid DESC LIMIT 40')
      .all();

    const backlog = this.listBacklog();

    return {
      company,
      departments,
      decisions,
      ledger,
      directives,
      chats,
      unread_chats,
      active_workers,
      activity_log,
      backlog,
      db_engine: 'SQLite WAL (Multi-Chat Concurrent)',
    };
  }

  proposeDecision(args) {
    const now = new Date().toISOString();
    return this.runTx(() => {
      const count = this.db.prepare('SELECT COUNT(*) AS c FROM decisions').get().c;
      const id = `dec-${String(count + 1).padStart(3, '0')}-${Date.now().toString(36).slice(-3)}`;
      this.db
        .prepare(
          `INSERT INTO decisions
           (id, title, department, urgency, status, sar_impact, created_at, summary, recommendation,
            unread_reply, agent_debate_json, options_json, preview_images_json, artifacts_json)
           VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?, 0, ?, ?, ?, ?)`
        )
        .run(
          id,
          args.title,
          args.department,
          args.urgency || 'medium',
          args.sar_impact || 'TBD',
          now,
          args.summary,
          args.recommendation,
          JSON.stringify(args.agent_debate || []),
          JSON.stringify(args.options || []),
          JSON.stringify(args.preview_images || []),
          JSON.stringify(args.artifacts || [])
        );
      this.db
        .prepare('UPDATE departments SET status = ?, updated_at = ? WHERE id = ?')
        .run('awaiting_ceo', now, args.department);
      this.db
        .prepare('INSERT INTO activity_log (id, department, role, state, summary, scope_type, scope_id, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .run(`act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, args.department, args.department, 'done', `Proposed decision: ${args.title.slice(0, 90)}`, 'decision', id, now);
      return { id, status: 'pending' };
    });
  }

  updateDepartment(args) {
    const now = new Date().toISOString();
    return this.runTx(() => {
      const existing = this.db.prepare('SELECT * FROM departments WHERE id = ?').get(args.department);
      if (!existing) return null;
      const updated = {
        ...existing,
        status: args.status ?? existing.status,
        health: args.health ?? existing.health,
        headline: args.headline ?? existing.headline,
        latest_deliverable: args.latest_deliverable ?? existing.latest_deliverable,
        blockers: args.blockers !== undefined ? args.blockers : existing.blockers,
        updated_at: now,
      };
      this.db
        .prepare(
          `UPDATE departments
           SET status = ?, health = ?, headline = ?, latest_deliverable = ?, blockers = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(
          updated.status,
          updated.health,
          updated.headline,
          updated.latest_deliverable,
          updated.blockers,
          updated.updated_at,
          updated.id
        );

      // Auto-escalate: if a department marks itself awaiting_ceo with a blocker and has NO pending decision card,
      // automatically create one so the CEO never misses an action item in Decision Queue!
      if (updated.status === 'awaiting_ceo' && updated.blockers && updated.blockers.trim().length > 3) {
        const hasPending = this.db
          .prepare("SELECT COUNT(*) AS c FROM decisions WHERE department = ? AND status = 'pending'")
          .get(updated.id).c;
        if (hasPending === 0) {
          const decCount = this.db.prepare('SELECT COUNT(*) AS c FROM decisions').get().c;
          const autoId = `dec-${String(decCount + 1).padStart(3, '0')}-${Date.now().toString(36).slice(-3)}`;
          const shortTitle = `${updated.name}: ${updated.blockers.slice(0, 72)}${updated.blockers.length > 72 ? '…' : ''}`;
          this.db
            .prepare(
              `INSERT INTO decisions
               (id, title, department, urgency, status, sar_impact, created_at, summary, recommendation,
                unread_reply, agent_debate_json, options_json, preview_images_json, artifacts_json)
               VALUES (?, ?, ?, 'high', 'pending', 'See department brief', ?, ?, ?, 0, '[]', ?, '[]', '[]')`
            )
            .run(
              autoId,
              shortTitle,
              updated.id,
              now,
              updated.blockers,
              `Review ${updated.name}'s request above and pick an option to unblock them immediately.`,
              JSON.stringify([
                'Approve / Confirm Done — Unblock Department Now',
                'Reply with Changes or Info (See CEO Note)',
                'Defer for Later — Keep Working on Other Tasks',
              ])
            );
        }
      }
      return updated;
    });
  }

  replyToCeo({
    decision_id,
    directive_id,
    channel,
    role,
    message,
    attachments = [],
    updated_recommendation,
    updated_options,
    updated_sar_impact,
    updated_summary,
    mark_directive_done = false,
  }) {
    const now = new Date().toISOString();
    const msgId = `emp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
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
      id: msgId,
      sender: role,
      is_employee: true,
      action: 'employee_reply',
      text: message,
      attachments: normalizedAttachments,
      timestamp: now,
    };

    return this.runTx(() => {
      if (channel) {
        this.db
          .prepare(
            `INSERT INTO messages (id, scope_type, scope_id, sender, is_employee, action, text, attachments_json, timestamp)
             VALUES (?, 'chat', ?, ?, 1, 'employee_reply', ?, ?, ?)`
          )
          .run(msgId, channel, role, message, JSON.stringify(normalizedAttachments), now);
        this.db
          .prepare(
            `INSERT INTO unread_chats (channel, count) VALUES (?, 1)
             ON CONFLICT(channel) DO UPDATE SET count = count + 1`
          )
          .run(channel);
        this.db
          .prepare(`UPDATE active_workers SET status = 'done', current_step = ?, updated_at = ? WHERE scope_type = 'chat' AND scope_id = ? AND status = 'running'`)
          .run(`Replied in ${channel}`, now, channel);
        this.db
          .prepare('INSERT INTO activity_log (id, department, role, state, summary, scope_type, scope_id, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
          .run(`act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, channel, role, 'done', `Replied in chat: ${message.split('\n')[0].slice(0, 100)}`, 'chat', channel, now);
        return { ok: true, target: 'channel', id: channel, message: msgObj };
      }

      if (directive_id) {
        const dir = this.db.prepare('SELECT id FROM directives WHERE id = ?').get(directive_id);
        if (!dir) return { ok: false, error: `Directive ${directive_id} not found` };
        this.db
          .prepare(
            `INSERT INTO messages (id, scope_type, scope_id, sender, is_employee, action, text, attachments_json, timestamp)
             VALUES (?, 'directive', ?, ?, 1, 'employee_reply', ?, ?, ?)`
          )
          .run(msgId, directive_id, role, message, JSON.stringify(normalizedAttachments), now);
        this.db
          .prepare('UPDATE directives SET unread_reply = 1, status = CASE WHEN ? = 1 THEN \'done\' ELSE status END WHERE id = ?')
          .run(mark_directive_done ? 1 : 0, directive_id);
        this.db
          .prepare(`UPDATE active_workers SET status = 'done', updated_at = ? WHERE scope_type = 'directive' AND scope_id = ? AND status = 'running'`)
          .run(now, directive_id);
        return { ok: true, target: 'directive', id: directive_id, message: msgObj };
      }

      const dec = decision_id
        ? this.db.prepare('SELECT id, title FROM decisions WHERE id = ?').get(decision_id)
        : this.db.prepare("SELECT id, title FROM decisions WHERE status = 'pending' ORDER BY created_at DESC LIMIT 1").get() ||
          this.db.prepare('SELECT id, title FROM decisions ORDER BY created_at DESC LIMIT 1').get();
      if (!dec) return { ok: false, error: `Decision ${decision_id || '(latest)'} not found` };

      this.db
        .prepare(
          `INSERT INTO messages (id, scope_type, scope_id, sender, is_employee, action, text, attachments_json, timestamp)
           VALUES (?, 'decision', ?, ?, 1, 'employee_reply', ?, ?, ?)`
        )
        .run(msgId, dec.id, role, message, JSON.stringify(normalizedAttachments), now);

      const updates = ['unread_reply = 1'];
      const vals = [];
      if (updated_recommendation) {
        updates.push('recommendation = ?');
        vals.push(updated_recommendation);
      }
      if (Array.isArray(updated_options) && updated_options.length >= 2) {
        updates.push('options_json = ?');
        vals.push(JSON.stringify(updated_options));
      }
      if (updated_sar_impact) {
        updates.push('sar_impact = ?');
        vals.push(updated_sar_impact);
      }
      if (updated_summary) {
        updates.push('summary = ?');
        vals.push(updated_summary);
      }
      vals.push(dec.id);
      this.db.prepare(`UPDATE decisions SET ${updates.join(', ')} WHERE id = ?`).run(...vals);

      this.db
        .prepare(`UPDATE active_workers SET status = 'done', current_step = ?, updated_at = ? WHERE scope_type = 'decision' AND scope_id = ? AND status = 'running'`)
        .run(`Replied on ${dec.id}`, now, dec.id);
      this.db
        .prepare('INSERT INTO activity_log (id, department, role, state, summary, scope_type, scope_id, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .run(`act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, dec.id, role, 'done', `Answered ${dec.id}: ${message.split('\n')[0].slice(0, 95)}`, 'decision', dec.id, now);

      return { ok: true, target: 'decision', id: dec.id, title: dec.title, message: msgObj };
    });
  }

  recordDecision({ decision_id, action, chosen_option = '', ceo_note = '', attachments = [] }) {
    const now = new Date().toISOString();
    return this.runTx(() => {
      const dec = this.db.prepare('SELECT * FROM decisions WHERE id = ?').get(decision_id);
      if (!dec) return null;

      const nextStatus = action === 'asked_dept' ? 'pending' : action;
      this.db
        .prepare('UPDATE decisions SET status = ?, decided_at = ?, chosen_option = ?, ceo_note = ?, unread_reply = 0 WHERE id = ?')
        .run(nextStatus, now, chosen_option, ceo_note, decision_id);

      const msgId = `ceo-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const msgText = ceo_note || `${action.toUpperCase()}${chosen_option ? `: ${chosen_option}` : ''}`;
      this.db
        .prepare(
          `INSERT INTO messages (id, scope_type, scope_id, sender, is_employee, action, chosen_option, text, attachments_json, timestamp)
           VALUES (?, 'decision', ?, 'CEO', 0, ?, ?, ?, ?, ?)`
        )
        .run(msgId, decision_id, action, chosen_option, msgText, JSON.stringify(attachments), now);

      const ledCount = this.db.prepare('SELECT COUNT(*) AS c FROM ledger').get().c;
      const ledId = `led-${String(ledCount + 1).padStart(3, '0')}-${Date.now().toString(36).slice(-3)}`;
      this.db
        .prepare(
          `INSERT INTO ledger (id, decision_id, title, department, action, chosen_option, ceo_note, attachments_json, decided_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(ledId, dec.id, dec.title, dec.department, action, chosen_option, ceo_note, JSON.stringify(attachments), now);

      const stillPending = this.db
        .prepare("SELECT COUNT(*) AS c FROM decisions WHERE department = ? AND status = 'pending'")
        .get(dec.department).c;
      const deptStatus = stillPending > 0 ? 'awaiting_ceo' : action === 'rejected' ? 'blocked' : 'active';
      this.db.prepare('UPDATE departments SET status = ?, updated_at = ? WHERE id = ?').run(deptStatus, now, dec.department);

      return {
        decision: { ...dec, status: nextStatus },
        entry: { id: ledId, decision_id: dec.id, title: dec.title, department: dec.department, action, chosen_option, ceo_note, attachments, decided_at: now },
      };
    });
  }

  createDirective({ department, title, instructions, priority = 'high', attachments = [] }) {
    const now = new Date().toISOString();
    return this.runTx(() => {
      const count = this.db.prepare('SELECT COUNT(*) AS c FROM directives').get().c;
      const id = `dir-${String(count + 1).padStart(3, '0')}-${Date.now().toString(36).slice(-3)}`;
      this.db
        .prepare(
          `INSERT INTO directives (id, department, title, instructions, priority, status, unread_reply, attachments_json, created_at)
           VALUES (?, ?, ?, ?, ?, 'open', 0, ?, ?)`
        )
        .run(id, department, title, instructions, priority, JSON.stringify(attachments), now);
      return { id, department, title, instructions, priority, status: 'open', attachments, created_at: now };
    });
  }

  sendChat({ channel = 'chief_of_staff', text = '', attachments = [] }) {
    const now = new Date().toISOString();
    const msgId = `ceo-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const bodyText = text || (attachments.length > 0 ? `Attached ${attachments.length} file(s)` : '');
    return this.runTx(() => {
      this.db
        .prepare(
          `INSERT INTO messages (id, scope_type, scope_id, sender, is_employee, action, text, attachments_json, timestamp)
           VALUES (?, 'chat', ?, 'CEO', 0, 'ceo_chat', ?, ?, ?)`
        )
        .run(msgId, channel, bodyText, JSON.stringify(attachments), now);
      return { id: msgId, sender: 'CEO', is_employee: false, action: 'ceo_chat', text: bodyText, attachments, timestamp: now };
    });
  }

  markRead({ decision_id, directive_id, channel }) {
    this.runTx(() => {
      if (decision_id) this.db.prepare('UPDATE decisions SET unread_reply = 0 WHERE id = ?').run(decision_id);
      if (directive_id) this.db.prepare('UPDATE directives SET unread_reply = 0 WHERE id = ?').run(directive_id);
      if (channel) this.db.prepare('INSERT OR REPLACE INTO unread_chats (channel, count) VALUES (?, 0)').run(channel);
    });
  }

  reopenDecision(decision_id) {
    this.runTx(() => {
      this.db.prepare("UPDATE decisions SET status = 'pending' WHERE id = ?").run(decision_id);
    });
  }

  registerWorker({ scope_type, scope_id, department, title, conversation_id = null, mode = 'parallel_dept', current_step = 'Thinking & analyzing request...' }) {
    const now = new Date().toISOString();
    const id = `wrk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    this.runTx(() => {
      this.db
        .prepare(
          `INSERT INTO active_workers (id, scope_type, scope_id, department, title, conversation_id, mode, status, current_step, started_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'running', ?, ?, ?)`
        )
        .run(id, scope_type, scope_id, department, title, conversation_id, mode, current_step, now, now);
      this.db
        .prepare('INSERT INTO activity_log (id, department, role, state, summary, scope_type, scope_id, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .run(`act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, department, department, 'thinking', `${mode === 'teamwork' ? '[TEAMWORK] ' : ''}Started: ${title.slice(0, 90)}`, scope_type, scope_id, now);
    });
    return id;
  }

  clearWorker(worker_id) {
    const now = new Date().toISOString();
    this.runTx(() => {
      this.db.prepare("UPDATE active_workers SET status = 'done', updated_at = ? WHERE id = ?").run(now, worker_id);
    });
  }
}
