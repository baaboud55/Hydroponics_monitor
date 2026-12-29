import React, { useEffect, useState, useRef, useCallback } from 'react';
import { App, applyDocumentTheme, applyHostStyleVariables } from '@modelcontextprotocol/ext-apps';
import { z } from 'zod';
import {
  CheckCircle2,
  Sliders,
  XCircle,
  MessageSquare,
  Building2,
  ClipboardCheck,
  Archive,
  Plus,
  Copy,
  Send,
  RefreshCw,
  FileText,
  Sparkles,
  Wifi,
  WifiOff,
  ZoomIn,
  RotateCcw,
  Check,
  Paperclip,
  Image as ImageIcon,
  X,
  HelpCircle,
  ExternalLink,
  FolderOpen,
  Users,
  Zap,
  Activity,
} from 'lucide-react';

const DEPT_LABELS = {
  industrial_design: 'Industrial Design & CAD',
  hardware_firmware: 'Hardware & Firmware',
  agronomy_chemistry: 'Agronomy & Chemistry',
  supply_chain_finance: 'Supply Chain & Finance',
  growth_sales: 'Growth, Brand & Sales',
  fleet_ops: 'Cloud Fleet & Ops',
  market_scout: 'Market & Lead Scout (KSA)',
};

const CHAT_CHANNELS = [
  { id: 'chief_of_staff', name: 'Chief of Staff (Me)', sub: 'Full company orchestrator — talk directly to me here!' },
  { id: 'market_scout', name: 'Market & Lead Scout (KSA)', sub: 'YouTube, X, Haraj & Reddit hydroponics leads + automation requests' },
  { id: 'industrial_design', name: 'Industrial Design & CAD', sub: 'Enclosure, STLs, ABS/PETG print settings' },
  { id: 'hardware_firmware', name: 'Hardware & Firmware', sub: 'ESP32, PCB, dosing pumps, calibration' },
  { id: 'agronomy_chemistry', name: 'Agronomy & Chemistry', sub: '100x nutrients, pH/EC recipes, crops' },
  { id: 'supply_chain_finance', name: 'Supply Chain & Finance', sub: 'Exact Batch 1/2 COGS, Riyadh sourcing' },
  { id: 'growth_sales', name: 'Growth, Brand & Sales', sub: 'Customer #1 offer, brochure, pricing' },
  { id: 'fleet_ops', name: 'Cloud Fleet & Ops', sub: 'api.kalaa.sa, remote OTA, monitoring' },
];

const APPROVED_VAULT = [
  { name: 'Visual Master Execution Roadmap (Phases 1–4)', dept: 'chief_of_staff', path: 'docs/kalaa_master_roadmap.html' },
  { name: 'Visual 1-Page Riyadh Shopping & Bench Checklist', dept: 'supply_chain_finance', path: 'docs/kalaa_ceo_physical_checklist.html' },
  { name: 'Kalaa Box (1,500 SAR) Zero-Spend Launch Copy Pack', dept: 'growth_sales', path: 'docs/kalaa_box_launch_copy.md' },
  { name: 'Kalaa Full Kit: Rolling Rack vs. Vertical Tower Spec', dept: 'industrial_design', path: 'docs/kalaa_rack_vs_tower_spec.md' },
  { name: 'KSA Hydroponics Social Leads & Automation Scout Report #1', dept: 'market_scout', path: 'docs/kalaa_ksa_social_leads.md' },
  { name: 'Monolith v6.1 STLs (8 files, 0 supports)', dept: 'industrial_design', path: 'hardware/enclosure/batch1_monolith/generate-unified-monolith.js' },
  { name: 'Batch 1 Print & 10-Min Assembly Manual', dept: 'industrial_design', path: 'docs/kalaa_batch1_print_and_assembly_guide.md' },
  { name: 'Agronomy & 100x Nutrient Recipes Playbook', dept: 'agronomy_chemistry', path: 'docs/kalaa_agronomy_and_nutrients.md' },
  { name: 'KSA & Global Supply Chain Sourcing Playbook', dept: 'supply_chain_finance', path: 'docs/kalaa_supply_chain_and_sourcing.md' },
  { name: 'Customer Pilot Agreement & Warranty', dept: 'growth_sales', path: 'docs/kalaa_pilot_agreement.md' },
  { name: 'Bilingual A4 Sales Brochure (AR/EN)', dept: 'growth_sales', path: 'docs/kalaa_brochure.html' },
  { name: 'api.kalaa.sa Cloud Fleet & OTA Setup Guide', dept: 'fleet_ops', path: 'docs/kalaa_sa_server_setup.md' },
  { name: '48-Hour Hardware QA & Calibration Protocol', dept: 'hardware_firmware', path: 'docs/kalaa_qa_protocol.md' },
];

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve({
        dataUrl: result,
        base64: comma >= 0 ? result.slice(comma + 1) : result,
      });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function renderInlineMd(text) {
  const parts = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let m;
  let k = 0;
  while ((m = regex.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith('**')) {
      parts.push(<strong key={k++}>{tok.slice(2, -2)}</strong>);
    } else if (tok.startsWith('`')) {
      parts.push(<code key={k++}>{tok.slice(1, -1)}</code>);
    }
    last = m.index + tok.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

function renderMarkdownBlocks(md) {
  const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let i = 0;
  let key = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim().startsWith('```')) {
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      blocks.push(
        <pre key={key++} className="hq-code-view">
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }
    if (line.trim().startsWith('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|/.test(lines[i + 1])) {
      const parseRow = (r) =>
        r
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
      const headers = parseRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseRow(lines[i]));
        i++;
      }
      blocks.push(
        <div key={key++} className="hq-md-table-wrap">
          <table className="hq-md-table">
            <thead>
              <tr>
                {headers.map((h, idx) => (
                  <th key={idx}>{renderInlineMd(h)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx}>{renderInlineMd(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }
    if (/^###\s+/.test(line)) {
      blocks.push(<h3 key={key++}>{renderInlineMd(line.replace(/^###\s+/, ''))}</h3>);
      i++;
      continue;
    }
    if (/^##\s+/.test(line)) {
      const headingText = line.replace(/^##\s+/, '');
      const slug = `md-sec-${key}`;
      blocks.push(<h2 key={key++} id={slug}>{renderInlineMd(headingText)}</h2>);
      i++;
      continue;
    }
    if (/^#\s+/.test(line)) {
      blocks.push(<h1 key={key++}>{renderInlineMd(line.replace(/^#\s+/, ''))}</h1>);
      i++;
      continue;
    }
    if (/^---+$/.test(line.trim())) {
      blocks.push(<hr key={key++} />);
      i++;
      continue;
    }
    if (/^>\s?/.test(line)) {
      const qLines = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        qLines.push(lines[i].replace(/^>\s?/, ''));
        i++;
      }
      blocks.push(<blockquote key={key++}>{renderInlineMd(qLines.join(' '))}</blockquote>);
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={key++}>
          {items.map((it, idx) => {
            const cbMatch = it.match(/^\[( |x|X)\]\s+(.*)$/);
            if (cbMatch) {
              return (
                <li key={idx} style={{ listStyle: 'none', marginLeft: -18, display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                  <input type="checkbox" defaultChecked={cbMatch[1].toLowerCase() === 'x'} style={{ marginTop: 5, accentColor: '#1B4332' }} />
                  <span>{renderInlineMd(cbMatch[2])}</span>
                </li>
              );
            }
            return <li key={idx}>{renderInlineMd(it)}</li>;
          })}
        </ul>
      );
      continue;
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={key++}>
          {items.map((it, idx) => (
            <li key={idx}>{renderInlineMd(it)}</li>
          ))}
        </ol>
      );
      continue;
    }
    if (!line.trim()) {
      i++;
      continue;
    }
    blocks.push(<p key={key++}>{renderInlineMd(line)}</p>);
    i++;
  }
  return blocks;
}

function sanitizeHtmlForPreview(rawHtml) {
  return String(rawHtml || '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
}

function formatAgo(iso, nowMs) {
  if (!iso) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s`;
  const m = Math.floor(diffSec / 60);
  const s = diffSec % 60;
  if (m < 60) return `${m}m ${s}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

function ExpandableText({ text, maxLines = 5 }) {
  const [open, setOpen] = useState(false);
  const lines = String(text || '')
    .trim()
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const needsClamp = lines.length > maxLines;
  const visible = open || !needsClamp ? lines : lines.slice(0, maxLines);

  return (
    <div className="hq-brief-body">
      {visible.map((line, idx) => {
        const isBullet = /^[•\-*]\s+/.test(line);
        const clean = isBullet ? line.replace(/^[•\-*]\s+/, '') : line;
        if (isBullet) {
          return (
            <div key={idx} className="hq-brief-bullet">
              <span className="hq-brief-dot" />
              <span>{renderInlineMd(clean)}</span>
            </div>
          );
        }
        return (
          <div key={idx} className={idx === 0 ? 'hq-brief-lead' : 'hq-brief-line'}>
            {renderInlineMd(clean)}
          </div>
        );
      })}
      {needsClamp && (
        <button type="button" className="hq-more-btn" onClick={() => setOpen((v) => !v)}>
          {open ? 'Show less ▴' : `Show ${lines.length - maxLines} more line${lines.length - maxLines > 1 ? 's' : ''} ▾`}
        </button>
      )}
    </div>
  );
}

export default function KalaaHqApp() {
  const appRef = useRef(null);
  const rulingFileRef = useRef(null);
  const dirFileRef = useRef(null);
  const chatFileRef = useRef(null);
  const chatEndRef = useRef(null);

  const [connected, setConnected] = useState(false);
  const [canMessage, setCanMessage] = useState(false);
  const [canAutoDispatch, setCanAutoDispatch] = useState(false);
  const [state, setState] = useState(null);
  const [repoDir, setRepoDir] = useState('d:/Github/Hydromonitor');
  const [esp, setEsp] = useState(null);
  const [pingingEsp, setPingingEsp] = useState(false);

  const [showGuide, setShowGuide] = useState(false);
  const [tab, setTab] = useState('decisions');
  const [queueFilter, setQueueFilter] = useState('pending');
  const [selectedId, setSelectedId] = useState(null);
  const [chosenOption, setChosenOption] = useState('');
  const [ceoNote, setCeoNote] = useState('');
  const [rulingAttachments, setRulingAttachments] = useState([]);
  const [draggingRuling, setDraggingRuling] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [dispatchPrompt, setDispatchPrompt] = useState('');
  const [launchedConvId, setLaunchedConvId] = useState('');
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState('');

  const [previews, setPreviews] = useState({});
  const [lightboxSrc, setLightboxSrc] = useState(null);
  const [viewerFile, setViewerFile] = useState(null);
  const [viewerLoading, setViewerLoading] = useState(false);
  const [readerPaper, setReaderPaper] = useState(true);
  const [readerFont, setReaderFont] = useState(16);

  const [directiveModal, setDirectiveModal] = useState(false);
  const [dirDept, setDirDept] = useState('all');
  const [dirTitle, setDirTitle] = useState('');
  const [dirBody, setDirBody] = useState('');
  const [dirAttachments, setDirAttachments] = useState([]);

  const [activeChannel, setActiveChannel] = useState('chief_of_staff');
  const [chatInput, setChatInput] = useState('');
  const [chatAttachments, setChatAttachments] = useState([]);
  const [draggingChat, setDraggingChat] = useState(false);
  const [chatSending, setChatSending] = useState(false);
  const [chatLastDispatch, setChatLastDispatch] = useState('');
  const [chatTeamwork, setChatTeamwork] = useState(false);
  const [rulingTeamwork, setRulingTeamwork] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDept, setNewTaskDept] = useState('industrial_design');
  const [newTaskZone, setNewTaskZone] = useState('auto_green');
  const [runningStandup, setRunningStandup] = useState(false);

  const handleRunStandup = async () => {
    if (!appRef.current || runningStandup) return;
    setRunningStandup(true);
    try {
      const res = await appRef.current.callServerTool({
        name: 'app_trigger_standup',
        arguments: { max_tasks: 2 },
      });
      const sc = res?.structuredContent;
      if (sc?.state) setState(sc.state);
      if (canMessage && sc?.dispatchPrompt) {
        await dispatchViaHost(sc.dispatchPrompt, {
          asNewThread: true,
          scopeType: 'chat',
          scopeId: 'chief_of_staff',
          department: 'chief_of_staff',
          title: 'Autonomous Company Standup',
          mode: 'teamwork',
        });
      }
      setTab('activity');
      showToast('Autonomous Standup started! Watch live progress below.');
    } catch (e) {
      showToast(`Standup failed: ${e.message || e}`);
    } finally {
      setRunningStandup(false);
    }
  };

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3600);
  }, []);

  const loadState = useCallback(async (includeEsp = false) => {
    if (!appRef.current) return;
    if (includeEsp) setPingingEsp(true);
    try {
      const res = await appRef.current.callServerTool({
        name: 'app_get_state',
        arguments: { include_live_esp: includeEsp },
      });
      const sc = res?.structuredContent;
      if (sc?.state) {
        setState(sc.state);
        if (sc.repoDir) setRepoDir(sc.repoDir);
        setCanAutoDispatch(Boolean(sc.canAutoDispatch));
        if (includeEsp) setEsp(sc.esp);
        setSelectedId((prev) => {
          if (prev && sc.state.decisions.some((d) => d.id === prev)) return prev;
          const firstPending = sc.state.decisions.find((d) => d.status === 'pending');
          return firstPending?.id || sc.state.decisions[0]?.id || null;
        });
      }
    } catch (e) {
      showToast(`Sync error: ${e.message || e}`);
    } finally {
      if (includeEsp) setPingingEsp(false);
    }
  }, [showToast]);

  // Register MCP App handlers BEFORE connect()
  useEffect(() => {
    const app = new App({ name: 'Kalaa CEO HQ', version: '1.2.0' }, {});
    appRef.current = app;

    app.ontoolinput = () => {};
    app.ontoolresult = (result) => {
      const sc = result?.structuredContent;
      if (sc?.initialTab) setTab(sc.initialTab);
      if (sc?.focusDecisionId) setSelectedId(sc.focusDecisionId);
      if (sc?.focusChannel) setActiveChannel(sc.focusChannel);
      loadState(false);
    };
    app.onhostcontextchanged = (ctx) => {
      if (ctx?.theme) {
        applyDocumentTheme(ctx.theme);
        document.documentElement.setAttribute('data-theme', ctx.theme);
      }
      if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
    };

    (async () => {
      try {
        await app.connect();
        setConnected(true);
        const ctx = app.getHostContext();
        if (ctx?.theme) {
          applyDocumentTheme(ctx.theme);
          document.documentElement.setAttribute('data-theme', ctx.theme);
        }
        if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
        const caps = app.getHostCapabilities();
        setCanMessage(Boolean(caps?.message));
        await loadState(false);
      } catch (e) {
        showToast(`Connect failed: ${e.message || e}`);
      }
    })();
  }, [loadState, showToast]);

  // Silent background poll every 2.5s so live agent thinking & replies appear smoothly
  useEffect(() => {
    if (!connected) return undefined;
    const poll = setInterval(() => {
      loadState(false);
    }, 2500);
    const clock = setInterval(() => {
      setNowTick(Date.now());
    }, 1000);
    return () => {
      clearInterval(poll);
      clearInterval(clock);
    };
  }, [connected, loadState]);

  const selectedDecision = state?.decisions?.find((d) => d.id === selectedId) || null;

  const fetchPreviewPath = useCallback(async (relPath) => {
    if (!relPath || !appRef.current) return;
    try {
      const res = await appRef.current.callServerTool({
        name: 'app_get_preview',
        arguments: { relative_path: relPath },
      });
      if (res?.structuredContent?.found) {
        setPreviews((prev) => (prev[relPath] ? prev : { ...prev, [relPath]: res.structuredContent.dataUrl }));
      }
    } catch {
      // Ignore missing preview
    }
  }, []);

  // Mark unread employee reply as read when the CEO views this card
  useEffect(() => {
    if (!selectedDecision?.unread_reply || !appRef.current) return;
    appRef.current
      .callServerTool({
        name: 'app_mark_read',
        arguments: { decision_id: selectedDecision.id },
      })
      .then((res) => {
        if (res?.structuredContent?.state) setState(res.structuredContent.state);
      })
      .catch(() => {});
  }, [selectedDecision?.id, selectedDecision?.unread_reply]);

  // Keep chosenOption synced when department updates options dynamically
  const optionsSig = (selectedDecision?.options || []).join('||');
  useEffect(() => {
    if (!selectedDecision) return;
    const opts = selectedDecision.options || [];
    setChosenOption((prev) => (opts.includes(prev) ? prev : opts[0] || ''));
  }, [selectedDecision?.id, optionsSig]);

  // Reset form & fetch previews (both card previews and thread attachment thumbnails)
  useEffect(() => {
    if (!selectedDecision) return;
    setChosenOption(selectedDecision.chosen_option || selectedDecision.options?.[0] || '');
    setCeoNote('');
    setRulingAttachments([]);
    setDispatchPrompt('');
    setLaunchedConvId('');

    (selectedDecision.preview_images || []).forEach((img) => {
      if (!previews[img.path]) fetchPreviewPath(img.path);
    });
    (selectedDecision.thread || []).forEach((m) => {
      (m.attachments || []).forEach((a) => {
        if (a.is_image && !previews[a.path]) fetchPreviewPath(a.path);
      });
    });
  }, [selectedDecision?.id, selectedDecision?.thread?.length]);

  // Fetch image previews & mark read inside active CEO Chat channel
  const activeChatMsgs = state?.chats?.[activeChannel] || [];
  useEffect(() => {
    activeChatMsgs.forEach((m) => {
      (m.attachments || []).forEach((a) => {
        if (a.is_image && !previews[a.path]) fetchPreviewPath(a.path);
      });
    });
    if (tab === 'chat') {
      setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
      if (state?.unread_chats?.[activeChannel] > 0 && appRef.current) {
        appRef.current
          .callServerTool({ name: 'app_mark_read', arguments: { channel: activeChannel } })
          .then((res) => {
            if (res?.structuredContent?.state) setState(res.structuredContent.state);
          })
          .catch(() => {});
      }
    }
  }, [tab, activeChannel, activeChatMsgs.length]);

  const dispatchViaHost = async (promptText, { asNewThread, scopeType, scopeId, department, title, mode }) => {
    if (!appRef.current || !canMessage) return { ok: false };
    try {
      const msgRes = await appRef.current.sendMessage({
        role: 'user',
        content: [{ type: 'text', text: promptText }],
        ...(asNewThread ? { _meta: { 'com.google.antigravity/message': { target: 'new' } } } : {}),
      });
      const convId = msgRes?._meta?.['com.google.antigravity/message']?.conversationId;
      if (asNewThread) {
        const wRes = await appRef.current.callServerTool({
          name: 'app_register_worker',
          arguments: {
            scope_type: scopeType,
            scope_id: scopeId,
            department,
            title: String(title || scopeId).slice(0, 64),
            conversation_id: convId || undefined,
            mode: mode || 'parallel_dept',
          },
        });
        if (wRes?.structuredContent?.state) setState(wRes.structuredContent.state);
      }
      return { ok: true, convId };
    } catch {
      // Fallback to active chat if background thread creation is unsupported
      if (asNewThread) {
        await appRef.current.sendMessage({
          role: 'user',
          content: [{ type: 'text', text: promptText }],
        });
        return { ok: true, fallback: true };
      }
      throw new Error('Could not send message to host');
    }
  };

  const handleSendChat = async (e) => {
    if (e) e.preventDefault();
    if ((!chatInput.trim() && chatAttachments.length === 0) || !appRef.current) return;
    setChatSending(true);
    const msgPreview = chatInput.trim() || 'Attachment';
    const isDeptChannel = activeChannel !== 'chief_of_staff';
    const spawnParallel = isDeptChannel || chatTeamwork;
    try {
      const res = await appRef.current.callServerTool({
        name: 'app_send_chat',
        arguments: {
          channel: activeChannel,
          text: chatInput.trim(),
          use_teamwork: chatTeamwork,
          attachments: chatAttachments.map(({ name, path, mime_type, is_image }) => ({
            name,
            path,
            mime_type,
            is_image,
          })),
        },
      });
      const sc = res?.structuredContent;
      if (sc?.state) setState(sc.state);
      setChatInput('');
      setChatAttachments([]);
      if (sc?.launchedConversation?.id) {
        setChatLastDispatch('');
        showToast('Parallel agent launched — replying live into this chat!');
      } else if (sc?.dispatchPrompt) {
        if (canMessage) {
          await dispatchViaHost(sc.dispatchPrompt, {
            asNewThread: spawnParallel,
            scopeType: 'chat',
            scopeId: activeChannel,
            department: activeChannel,
            title: msgPreview,
            mode: chatTeamwork ? 'teamwork' : isDeptChannel ? 'parallel_dept' : 'chief_of_staff',
          });
          setChatLastDispatch('');
          showToast(
            chatTeamwork
              ? 'Teamwork multi-department mission launched in parallel!'
              : isDeptChannel
              ? `Launched parallel ${DEPT_LABELS[activeChannel] || activeChannel} chat!`
              : 'Sent live to Chief of Staff!'
          );
        } else {
          setChatLastDispatch('');
          showToast('Sent! Background department agent will reply live right here.');
        }
      }
    } catch (err) {
      showToast(`Send failed: ${err.message || err}`);
    } finally {
      setChatSending(false);
    }
  };

  // Upload one or more files (from file input, drag-drop, or Ctrl+V clipboard paste)
  const uploadFiles = async (fileList, targetSetter) => {
    if (!fileList || fileList.length === 0 || !appRef.current) return;
    setUploading(true);
    try {
      for (const file of Array.from(fileList)) {
        if (file.size > 6 * 1024 * 1024) {
          showToast(`${file.name} exceeds 6 MB limit`);
          continue;
        }
        const { base64, dataUrl } = await fileToBase64(file);
        const res = await appRef.current.callServerTool({
          name: 'app_upload_attachment',
          arguments: {
            filename: file.name || `pasted_${Date.now()}.png`,
            mime_type: file.type || 'application/octet-stream',
            base64_data: base64,
          },
        });
        const att = res?.structuredContent?.attachment;
        if (att) {
          if (att.is_image) {
            setPreviews((prev) => ({ ...prev, [att.path]: dataUrl }));
          }
          targetSetter((prev) => [...prev, att]);
        }
      }
      showToast('Attached file(s) saved to Kalaa HQ');
    } catch (e) {
      showToast(`Upload failed: ${e.message || e}`);
    } finally {
      setUploading(false);
    }
  };

  const handlePasteFiles = (e, targetSetter) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const files = [];
    for (const item of items) {
      if (item.kind === 'file') {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      uploadFiles(files, targetSetter);
    }
  };

  const handleDecision = async (action) => {
    if (!selectedDecision || !appRef.current) return;
    setSubmitting(true);
    try {
      const res = await appRef.current.callServerTool({
        name: 'app_decide',
        arguments: {
          decision_id: selectedDecision.id,
          action,
          chosen_option: chosenOption,
          ceo_note: ceoNote.trim(),
          use_teamwork: rulingTeamwork,
          attachments: rulingAttachments.map(({ name, path, mime_type, is_image }) => ({
            name,
            path,
            mime_type,
            is_image,
          })),
          auto_launch_agent: true,
        },
      });
      const sc = res?.structuredContent;
      if (sc?.state) setState(sc.state);
      setCeoNote('');
      setRulingAttachments([]);

      if (sc?.launchedConversation?.id) {
        setLaunchedConvId(sc.launchedConversation.id);
        setDispatchPrompt(sc.dispatchPrompt || '');
        showToast(`Saved to SQLite DB & parallel AI department agent started!`);
      } else if (sc?.dispatchPrompt) {
        setDispatchPrompt(sc.dispatchPrompt);
        if (canMessage) {
          const disp = await dispatchViaHost(sc.dispatchPrompt, {
            asNewThread: true,
            scopeType: 'decision',
            scopeId: selectedDecision.id,
            department: selectedDecision.department,
            title: selectedDecision.title,
            mode: rulingTeamwork ? 'teamwork' : 'parallel_dept',
          });
          if (disp?.convId) setLaunchedConvId(disp.convId);
          showToast(
            rulingTeamwork
              ? `Launched Cross-Department Teamwork chat in parallel!`
              : `Launched parallel ${DEPT_LABELS[selectedDecision.department] || selectedDecision.department} chat!`
          );
        } else {
          setDispatchPrompt('');
          showToast('Saved! Background department agent will execute & reply live here.');
        }
      }
    } catch (e) {
      showToast(`Failed: ${e.message || e}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReopen = async (decisionId) => {
    if (!appRef.current) return;
    const res = await appRef.current.callServerTool({
      name: 'app_reopen_decision',
      arguments: { decision_id: decisionId },
    });
    if (res?.structuredContent?.state) {
      setState(res.structuredContent.state);
      setSelectedId(decisionId);
      setTab('decisions');
      setQueueFilter('pending');
      showToast('Decision reopened to Pending Queue');
    }
  };

  const handleCreateDirective = async (e) => {
    e.preventDefault();
    if (!dirTitle.trim() || !dirBody.trim() || !appRef.current) return;
    setSubmitting(true);
    try {
      const isTeamwork = dirDept === 'all';
      const res = await appRef.current.callServerTool({
        name: 'app_create_directive',
        arguments: {
          department: dirDept,
          title: dirTitle.trim(),
          instructions: dirBody.trim(),
          priority: 'high',
          use_teamwork: isTeamwork,
          attachments: dirAttachments.map(({ name, path, mime_type, is_image }) => ({
            name,
            path,
            mime_type,
            is_image,
          })),
        },
      });
      const sc = res?.structuredContent;
      if (sc?.state) setState(sc.state);
      if (sc?.launchedConversation?.id) {
        showToast('Directive saved & parallel AI mission launched!');
      } else if (sc?.dispatchPrompt) {
        setDispatchPrompt(sc.dispatchPrompt);
        if (canMessage) {
          await dispatchViaHost(sc.dispatchPrompt, {
            asNewThread: true,
            scopeType: 'directive',
            scopeId: sc.directive?.id || 'dir',
            department: dirDept,
            title: dirTitle.trim(),
            mode: isTeamwork ? 'teamwork' : 'parallel_dept',
          });
          showToast(isTeamwork ? 'Cross-Department Teamwork mission running in parallel!' : 'Parallel department directive launched!');
        } else {
          showToast('Directive saved! Background agent is executing it automatically.');
        }
      }
      setDirTitle('');
      setDirBody('');
      setDirAttachments([]);
      setDirectiveModal(false);
    } finally {
      setSubmitting(false);
    }
  };

  const copyPrompt = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
      showToast('Copied! Paste into any Antigravity chat to execute.');
    } catch {
      showToast('Select & copy prompt text manually');
    }
  };

  const sendToAgent = async (text, asNewThread = false) => {
    if (!appRef.current || !canMessage) return;
    try {
      await appRef.current.sendMessage({
        role: 'user',
        content: [{ type: 'text', text }],
        ...(asNewThread ? { _meta: { 'com.google.antigravity/message': { target: 'new' } } } : {}),
      });
      showToast(asNewThread ? 'Started new background department thread!' : 'Sent straight to active chat!');
    } catch (e) {
      showToast(`Send failed: ${e.message || e}`);
    }
  };

  const openWorkspaceFile = async (relPath) => {
    if (!appRef.current || !relPath) return;
    setViewerLoading(true);
    setViewerFile({ name: relPath.split('/').pop(), path: relPath, loading: true });
    try {
      const res = await appRef.current.callServerTool({
        name: 'app_read_file',
        arguments: { relative_path: relPath },
      });
      const sc = res?.structuredContent;
      if (sc?.found) {
        setViewerFile(sc);
      } else {
        setViewerFile(null);
        showToast(`File not found: ${relPath}`);
      }
    } catch (e) {
      setViewerFile(null);
      showToast(`Could not load file: ${e.message || e}`);
    } finally {
      setViewerLoading(false);
    }
  };

  const openExternal = async (relPath, revealInFolder = false) => {
    if (!appRef.current || !relPath) return;
    try {
      const res = await appRef.current.callServerTool({
        name: 'app_open_external',
        arguments: { relative_path: relPath, reveal_in_folder: revealInFolder },
      });
      if (res?.structuredContent?.ok) {
        showToast(revealInFolder ? 'Opened folder in Windows Explorer' : 'Opened in default Windows app');
      } else {
        showToast('Could not open file externally');
      }
    } catch (e) {
      showToast(`Open failed: ${e.message || e}`);
    }
  };

  const decisions = state?.decisions || [];
  const pendingDecisions = decisions.filter((d) => d.status === 'pending');
  const totalUnreadChats = Object.values(state?.unread_chats || {}).reduce((acc, n) => acc + (Number(n) || 0), 0);
  const filteredDecisions = decisions.filter((d) => {
    if (queueFilter === 'pending') return d.status === 'pending';
    if (queueFilter === 'decided') return d.status !== 'pending';
    return true;
  });

  const kpis = state?.company?.kpis || {};

  return (
    <div className="hq-shell">
      {/* Top Executive Navigation */}
      <header className="hq-topbar">
        <div className="hq-brand">
          <div className="hq-logo-badge">كلأ</div>
          <div>
            <div className="hq-brand-title">
              Kalaa CEO HQ
              <span className="hq-phase-pill">{state?.company?.phase || 'Batch 1'}</span>
            </div>
            <div className="hq-brand-sub">
              {state?.db_engine || 'SQLite WAL'} · Parallel Multi-Chat &amp; Background Auto-Dispatch Active
            </div>
          </div>
        </div>

        <nav className="hq-tabs">
          <button className={`hq-tab ${tab === 'decisions' ? 'active' : ''}`} onClick={() => setTab('decisions')}>
            <ClipboardCheck size={14} />
            Decision Queue
            {pendingDecisions.length > 0 && <span className="hq-count-badge">{pendingDecisions.length}</span>}
          </button>
          <button className={`hq-tab ${tab === 'chat' ? 'active' : ''}`} onClick={() => setTab('chat')}>
            <MessageSquare size={14} />
            CEO Chat
            {totalUnreadChats > 0 && <span className="hq-count-badge" style={{ background: '#16A34A' }}>{totalUnreadChats}</span>}
          </button>
          <button className={`hq-tab ${tab === 'departments' ? 'active' : ''}`} onClick={() => setTab('departments')}>
            <Building2 size={14} />
            Departments ({state?.departments?.length || 7})
          </button>
          <button className={`hq-tab ${tab === 'activity' ? 'active' : ''}`} onClick={() => setTab('activity')}>
            <Activity size={14} />
            Live Activity
            {(state?.active_workers || []).length > 0 && (
              <span className="hq-count-badge" style={{ background: '#16A34A', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <span className="hq-pulse-dot" />
                {state.active_workers.length}
              </span>
            )}
          </button>
          <button className={`hq-tab ${tab === 'vault' ? 'active' : ''}`} onClick={() => setTab('vault')}>
            <Archive size={14} />
            Ledger &amp; Vault
          </button>
        </nav>

        <div className="hq-topbar-actions">
          <button className="btn btn-outline btn-sm" onClick={() => setShowGuide((v) => !v)} title="How to use Kalaa HQ">
            <HelpCircle size={13} />
            How to Use
          </button>
          <button
            className="btn btn-outline btn-sm"
            onClick={() => loadState(true)}
            disabled={pingingEsp}
            title="Ping desk ESP32 (192.168.100.102) on demand"
          >
            {esp?.online ? <Wifi size={13} color="#16A34A" /> : <WifiOff size={13} />}
            {pingingEsp ? 'Pinging...' : esp?.online ? `ESP32 v${esp.fw} · pH ${esp.ph}` : 'Ping Desk Unit'}
          </button>
          <button className="btn btn-outline btn-sm" onClick={() => loadState(false)} title="Refresh company state">
            <RefreshCw size={13} />
          </button>
          <button
            className="btn btn-outline btn-sm"
            onClick={handleRunStandup}
            disabled={runningStandup}
            title="Run Chief of Staff Autonomous Standup on demand (executes next 2 unblocked roadmap tasks)"
            style={{ borderColor: 'var(--kalaa-sage)', color: 'var(--kalaa-sage)' }}
          >
            <Zap size={13} />
            {runningStandup ? 'Starting...' : 'Run Standup'}
          </button>
          <button
            className="btn btn-primary btn-sm"
            onClick={() => {
              setDirDept('all');
              setDirAttachments([]);
              setDirectiveModal(true);
            }}
          >
            <Plus size={14} />
            New Directive
          </button>
        </div>
      </header>

      {/* Always-Visible Live Agent Activity & Heartbeat Pulse Bar */}
      {(state?.active_workers || []).length > 0 ? (
        <div className="hq-workers-bar is-active">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontWeight: 800, color: 'var(--kalaa-sage)' }}>
            <span className="hq-pulse-dot" />
            <Zap size={14} />
            {state.active_workers.length} Agent{state.active_workers.length > 1 ? 's' : ''} Working Live:
          </span>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', flex: 1 }}>
            {state.active_workers.map((w) => (
              <span key={w.id} className="hq-worker-pill">
                <span className="hq-thinking-dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
                <strong>{w.mode === 'teamwork' ? 'TEAMWORK' : DEPT_LABELS[w.department] || w.department}</strong>
                <span style={{ color: 'var(--kalaa-text-muted)' }}>— {w.current_step || w.title}</span>
                <span className="hq-elapsed-tag">{formatAgo(w.started_at, nowTick)}</span>
                <button
                  type="button"
                  style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, color: 'var(--kalaa-text-muted)' }}
                  title="Dismiss indicator"
                  onClick={async () => {
                    const r = await appRef.current?.callServerTool({ name: 'app_clear_worker', arguments: { worker_id: w.id } });
                    if (r?.structuredContent?.state) setState(r.structuredContent.state);
                  }}
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
          <button className="btn btn-outline btn-sm" onClick={() => setTab('activity')}>
            View Live Feed
          </button>
        </div>
      ) : (
        <div className="hq-workers-bar is-idle">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontWeight: 700, color: 'var(--kalaa-sage)' }}>
            <span className="hq-idle-dot" />
            All {state?.departments?.length || 7} departments standing by
          </span>
          {state?.activity_log?.[0] && (
            <span style={{ color: 'var(--kalaa-text-muted)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              Last activity ({formatAgo(state.activity_log[0].timestamp, nowTick)} ago):{' '}
              <strong style={{ color: 'var(--kalaa-text)' }}>{state.activity_log[0].role}</strong> — {state.activity_log[0].summary}
            </span>
          )}
          <button className="btn btn-outline btn-sm" onClick={() => setTab('activity')}>
            <Activity size={12} />
            Live Activity
          </button>
        </div>
      )}

      {/* Clear 3-Step CEO Quick-Start Guide */}
      {showGuide && (
        <div className="hq-guide-banner">
          <div className="hq-guide-step">
            <span className="hq-guide-num">1</span>
            <div>
              <strong>Review on Left &amp; Center:</strong> Click any pending card to see the department debate, SAR cost, and zoomed visual previews.
            </div>
          </div>
          <div className="hq-guide-step">
            <span className="hq-guide-num">2</span>
            <div>
              <strong>Rule &amp; Attach Files on Right:</strong> Pick an option, type notes, <strong>paste (Ctrl+V) or attach images/PDFs</strong>, then click <strong>Approve / Modify / Ask Dept</strong>.
            </div>
          </div>
          <div className="hq-guide-step">
            <span className="hq-guide-num">3</span>
            <div>
              <strong>Departments Execute Automatically:</strong> Every ruling, chat &amp; attached file saves to our shared SQLite DB — parallel department agents wake up automatically and stream answers straight back into Kalaa HQ!
            </div>
          </div>
          <button className="btn btn-outline btn-sm" onClick={() => setShowGuide(false)} title="Hide guide">
            <X size={13} />
          </button>
        </div>
      )}

      {/* Compact 1-Row Executive KPI Strip */}
      <section className="hq-kpi-strip">
        <div className="hq-kpi-card">
          <span className="hq-kpi-label">Pending</span>
          <span className="hq-kpi-value">{pendingDecisions.length}</span>
        </div>
        <div className="hq-kpi-card">
          <span className="hq-kpi-label">Batch 1 Units</span>
          <span className="hq-kpi-value">
            {kpis.batch1_units_sold ?? 1} / {kpis.batch1_units_total ?? 5} Sold
          </span>
        </div>
        <div className="hq-kpi-card">
          <span className="hq-kpi-label">Unit Economics</span>
          <span className="hq-kpi-value">
            {kpis.batch1_cogs_sar ?? 944} → {kpis.target_unit_price_sar ?? 1499} SAR
          </span>
        </div>
        <div className="hq-kpi-card">
          <span className="hq-kpi-label">Harvest Club</span>
          <span className="hq-kpi-value">
            {kpis.monthly_sub_sar ?? 169} SAR/mo ({kpis.refill_margin_pct ?? 85}%)
          </span>
        </div>
      </section>

      {/* Main Content */}
      <main className="hq-main">
        {!state ? (
          <div style={{ margin: 'auto', textAlign: 'center', color: 'var(--kalaa-text-muted)' }}>
            {connected ? 'Loading Kalaa CEO HQ...' : 'Connecting to Kalaa HQ MCP server...'}
          </div>
        ) : tab === 'decisions' ? (
          <div className="hq-triage-layout">
            {/* LEFT PANE: Triage Queue */}
            <aside className="hq-queue-pane">
              <div className="hq-pane-header">
                <span className="hq-pane-title">Triage Queue</span>
                <div className="hq-filter-pills">
                  {['pending', 'decided', 'all'].map((f) => (
                    <button
                      key={f}
                      className={`hq-filter-pill ${queueFilter === f ? 'active' : ''}`}
                      onClick={() => setQueueFilter(f)}
                    >
                      {f[0].toUpperCase() + f.slice(1)}
                    </button>
                  ))}
                </div>
              </div>
              <div className="hq-queue-list">
                {filteredDecisions.length === 0 ? (
                  <div style={{ padding: 20, textAlign: 'center', color: 'var(--kalaa-text-muted)', fontSize: 12.5 }}>
                    All caught up! Zero {queueFilter} decisions.
                  </div>
                ) : (
                  filteredDecisions.map((d) => (
                    <button
                      key={d.id}
                      className={`hq-queue-item ${d.id === selectedId ? 'selected' : ''}`}
                      onClick={() => setSelectedId(d.id)}
                    >
                      <div className="hq-queue-meta">
                        <div style={{ display: 'flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
                          <span className={`badge badge-${d.status === 'pending' ? d.urgency : d.status}`}>
                            {d.status === 'pending' ? `${d.urgency.toUpperCase()} PRIORITY` : d.status.toUpperCase()}
                          </span>
                          {d.unread_reply && (
                            <span className="badge badge-reply">
                              <span className="hq-unread-dot" />
                              NEW REPLY
                            </span>
                          )}
                        </div>
                        <span className="badge badge-dept">{DEPT_LABELS[d.department] || d.department}</span>
                      </div>
                      <div className="hq-queue-title">{d.title}</div>
                      <div className="hq-queue-impact">
                        <Sparkles size={11} />
                        {d.sar_impact}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </aside>

            {/* CENTER PANE: Context, Visual Previews, Debate & CEO Thread */}
            <section className="hq-stage-pane">
              {!selectedDecision ? (
                <div className="hq-stage-card" style={{ textAlign: 'center', padding: 40, color: 'var(--kalaa-text-muted)' }}>
                  Select a decision card from the queue on the left.
                </div>
              ) : (
                <>
                  <div className="hq-stage-card">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <span className="badge badge-dept">{DEPT_LABELS[selectedDecision.department] || selectedDecision.department}</span>
                        <span className={`badge badge-${selectedDecision.urgency}`}>{selectedDecision.urgency.toUpperCase()} URGENCY</span>
                        <span className={`badge badge-${selectedDecision.status}`}>{selectedDecision.status.toUpperCase()}</span>
                      </div>
                      <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--kalaa-oak)' }}>
                        Impact: {selectedDecision.sar_impact}
                      </span>
                    </div>

                    <h1 className="hq-stage-h1">{selectedDecision.title}</h1>

                    <div className="hq-rec-box">
                      <div className="hq-rec-label">Bottom-Line Recommendation</div>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{selectedDecision.recommendation}</div>
                    </div>

                    {selectedDecision.summary && (
                      <details className="hq-fold" style={{ marginTop: 10 }}>
                        <summary>Background Details</summary>
                        <p style={{ margin: '8px 0 0', fontSize: 12.5, color: 'var(--kalaa-text-muted)' }}>
                          {selectedDecision.summary}
                        </p>
                      </details>
                    )}
                  </div>

                  {/* Visual Previews */}
                  {selectedDecision.preview_images?.length > 0 && (
                    <div className="hq-stage-card">
                      <h3 className="hq-section-title">
                        <ZoomIn size={13} /> Visual Previews (Click to Enlarge)
                      </h3>
                      <div className="hq-preview-grid">
                        {selectedDecision.preview_images.map((img) => {
                          const src = previews[img.path];
                          return (
                            <div
                              key={img.path}
                              className="hq-preview-card"
                              onClick={() => src && setLightboxSrc(src)}
                            >
                              {src ? (
                                <img src={src} alt={img.label} />
                              ) : (
                                <div style={{ height: 175, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--kalaa-text-muted)', fontSize: 12 }}>
                                  Loading preview...
                                </div>
                              )}
                              <div className="hq-preview-cap">
                                <span>{img.label}</span>
                                <ZoomIn size={13} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Collapsible Multi-Agent Debate (1-Line Stances by Default) */}
                  {selectedDecision.agent_debate?.length > 0 && (
                    <details className="hq-stage-card hq-fold-card">
                      <summary className="hq-fold-summary">
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <Building2 size={13} /> Department Views ({selectedDecision.agent_debate.length})
                        </span>
                        <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap', fontWeight: 600, fontSize: 11, color: 'var(--kalaa-sage)' }}>
                          {selectedDecision.agent_debate.map((item, i) => (
                            <span key={i} className="badge badge-dept">
                              {item.role.split(' ')[0]}: {item.stance.slice(0, 26)}
                            </span>
                          ))}
                        </span>
                      </summary>
                      <div className="hq-debate-grid" style={{ marginTop: 10 }}>
                        {selectedDecision.agent_debate.map((item, i) => (
                          <div key={i} className="hq-debate-card">
                            <div className="hq-debate-role">{item.role}</div>
                            <div className="hq-debate-stance">{item.stance}</div>
                            <div className="hq-debate-arg">{item.argument}</div>
                          </div>
                        ))}
                      </div>
                    </details>
                  )}

                  {/* Topic Discussion & Attachments Thread (Two-Way CEO <-> Employee Chat) */}
                  {(selectedDecision.thread || []).length > 0 && (
                    <div className="hq-stage-card">
                      <h3 className="hq-section-title">
                        <MessageSquare size={13} /> CEO ↔ Department Thread ({selectedDecision.thread.length})
                      </h3>
                      <div className="hq-thread-list">
                        {selectedDecision.thread.map((msg) => {
                          const isEmp = Boolean(msg.is_employee || msg.action === 'employee_reply');
                          return (
                            <div key={msg.id} className={`hq-thread-msg ${isEmp ? 'is-employee' : 'is-ceo'}`}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                                  <strong style={{ fontSize: 12 }}>{msg.sender}</strong>
                                  <span
                                    className={`badge badge-${
                                      isEmp ? 'reply' : msg.action === 'asked_dept' ? 'pending' : msg.action
                                    }`}
                                  >
                                    {isEmp ? 'EMPLOYEE ANSWER' : msg.action.replace('_', ' ').toUpperCase()}
                                  </span>
                                </div>
                                <span style={{ fontSize: 11, color: 'var(--kalaa-text-subtle)' }}>
                                  {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </div>
                              {msg.chosen_option && (
                                <div style={{ fontSize: 11.5, color: 'var(--kalaa-sage)', fontWeight: 600 }}>
                                  Option: {msg.chosen_option}
                                </div>
                              )}
                              <ExpandableText text={msg.text} maxLines={5} />
                              {msg.attachments?.length > 0 && (
                                <div className="hq-attach-chips">
                                  {msg.attachments.map((att) => (
                                    <div
                                      key={att.path}
                                      className="hq-attach-chip"
                                      style={{ cursor: 'pointer' }}
                                      onClick={() =>
                                        att.is_image && previews[att.path]
                                          ? setLightboxSrc(previews[att.path])
                                          : openWorkspaceFile(att.path)
                                      }
                                    >
                                      {att.is_image && previews[att.path] ? (
                                        <img
                                          src={previews[att.path]}
                                          alt={att.name}
                                          className="hq-attach-thumb"
                                        />
                                      ) : (
                                        <FileText size={13} />
                                      )}
                                      <span>{att.name}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Compact Linked Files */}
                  {selectedDecision.artifacts?.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--kalaa-text-muted)' }}>Files:</span>
                      {selectedDecision.artifacts.map((art) => (
                        <button key={art} className="hq-artifact-pill" onClick={() => openWorkspaceFile(art)} title={art}>
                          <FileText size={11} />
                          {art.split('/').pop()}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </section>

            {/* RIGHT PANE: Sticky CEO Executive Controls + Attachments */}
            <aside className="hq-action-pane">
              <div className="hq-pane-title">CEO Executive Ruling</div>
              {!selectedDecision ? (
                <div style={{ color: 'var(--kalaa-text-muted)', fontSize: 12 }}>No decision selected.</div>
              ) : (
                <>
                  <div>
                    <div style={{ fontSize: 11.5, fontWeight: 700, marginBottom: 6, color: 'var(--kalaa-text-muted)' }}>
                      1. Select Strategic Option
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {(selectedDecision.options || []).map((opt) => (
                        <button
                          key={opt}
                          className={`hq-option-btn ${chosenOption === opt ? 'selected' : ''}`}
                          onClick={() => setChosenOption(opt)}
                        >
                          <span style={{ marginTop: 1 }}>{chosenOption === opt ? '●' : '○'}</span>
                          <span>{opt}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: 11.5, fontWeight: 700, marginBottom: 6, color: 'var(--kalaa-text-muted)' }}>
                      2. Message, Modification &amp; Attachments
                    </div>
                    <textarea
                      className="hq-textarea"
                      rows={3}
                      placeholder="Type instructions or press Ctrl+V to paste a screenshot directly..."
                      value={ceoNote}
                      onChange={(e) => setCeoNote(e.target.value)}
                      onPaste={(e) => handlePasteFiles(e, setRulingAttachments)}
                    />
                  </div>

                  {/* Image / File Dropzone & Picker */}
                  <div
                    className={`hq-attach-zone ${draggingRuling ? 'dragging' : ''}`}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDraggingRuling(true);
                    }}
                    onDragLeave={() => setDraggingRuling(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDraggingRuling(false);
                      uploadFiles(e.dataTransfer.files, setRulingAttachments);
                    }}
                  >
                    <input
                      ref={rulingFileRef}
                      type="file"
                      multiple
                      accept="image/*,.pdf,.stl,.csv,.xlsx,.txt,.md,.doc,.docx"
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        uploadFiles(e.target.files, setRulingAttachments);
                        e.target.value = '';
                      }}
                    />
                    <div className="hq-attach-row">
                      <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <ImageIcon size={13} />
                        {uploading ? 'Saving file...' : 'Drop, Paste (Ctrl+V), or Attach'}
                      </span>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        style={{ padding: '4px 8px' }}
                        onClick={() => rulingFileRef.current?.click()}
                      >
                        <Paperclip size={12} />
                        Attach
                      </button>
                    </div>

                    {rulingAttachments.length > 0 && (
                      <div className="hq-attach-chips">
                        {rulingAttachments.map((att, idx) => (
                          <div key={att.path} className="hq-attach-chip">
                            {att.is_image && previews[att.path] ? (
                              <img
                                src={previews[att.path]}
                                alt={att.name}
                                className="hq-attach-thumb"
                                onClick={() => setLightboxSrc(previews[att.path])}
                              />
                            ) : (
                              <FileText size={12} />
                            )}
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 140 }}>
                              {att.name}
                            </span>
                            <button
                              type="button"
                              style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, color: 'var(--kalaa-text-muted)' }}
                              onClick={() => setRulingAttachments((prev) => prev.filter((_, i) => i !== idx))}
                            >
                              <X size={12} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Cross-Department Teamwork Toggle */}
                  <label className="hq-teamwork-toggle">
                    <input
                      type="checkbox"
                      checked={rulingTeamwork}
                      onChange={(e) => setRulingTeamwork(e.target.checked)}
                    />
                    <Users size={13} />
                    <span>
                      <strong>Teamwork Mode</strong> (collaborate across multiple departments in parallel)
                    </span>
                  </label>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <button
                      className="btn btn-primary"
                      disabled={submitting || uploading}
                      onClick={() => handleDecision('approved')}
                    >
                      <CheckCircle2 size={15} />
                      Approve &amp; Execute
                    </button>
                    <button
                      className="btn btn-oak"
                      disabled={submitting || uploading}
                      onClick={() => handleDecision('modified')}
                    >
                      <Sliders size={15} />
                      Modify &amp; Approve
                    </button>
                    <div className="hq-action-grid">
                      <button
                        className="btn btn-outline btn-sm"
                        disabled={submitting || uploading}
                        onClick={() => handleDecision('asked_dept')}
                      >
                        <MessageSquare size={13} />
                        Ask Dept
                      </button>
                      <button
                        className="btn btn-danger btn-sm"
                        disabled={submitting || uploading}
                        onClick={() => handleDecision('rejected')}
                      >
                        <XCircle size={13} />
                        Reject
                      </button>
                    </div>
                  </div>

                  {selectedDecision.status !== 'pending' && (
                    <button className="btn btn-outline btn-sm" onClick={() => handleReopen(selectedDecision.id)}>
                      <RotateCcw size={13} />
                      Reopen Decision
                    </button>
                  )}

                  {launchedConvId && (
                    <div className="hq-dispatch-box">
                      <div style={{ fontSize: 11.5, fontWeight: 800, color: '#16A34A' }}>
                        LIVE DEPARTMENT AGENT LAUNCHED
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--kalaa-text-muted)' }}>
                        Check your Antigravity Conversations list — a dedicated department thread is now executing your ruling!
                      </div>
                    </div>
                  )}

                  {dispatchPrompt && !launchedConvId && canMessage && (
                    <div className="hq-dispatch-box">
                      <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--kalaa-sage)' }}>
                        SAVED TO KALAA HQ — READY TO EXECUTE
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--kalaa-text-muted)' }}>
                        {canMessage
                          ? 'Already sent to your active chat — or start a fresh thread:'
                          : 'Copy below (or simply type "Execute my Kalaa HQ decisions" in any chat):'}
                      </div>
                      <pre className="hq-dispatch-pre">{dispatchPrompt}</pre>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button className="btn btn-outline btn-sm" onClick={() => copyPrompt(dispatchPrompt)}>
                          {copied ? <Check size={12} /> : <Copy size={12} />}
                          {copied ? 'Copied' : 'Copy Command'}
                        </button>
                        {canMessage && (
                          <button className="btn btn-primary btn-sm" onClick={() => sendToAgent(dispatchPrompt, true)}>
                            <Send size={12} />
                            New Dept Thread
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </aside>
          </div>
        ) : tab === 'chat' ? (
          <div className="hq-chat-layout">
            {/* LEFT: Channels (Chief of Staff + 6 Departments) */}
            <aside className="hq-chat-sidebar">
              <div className="hq-pane-title">Direct Executive Channels</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {CHAT_CHANNELS.map((ch) => {
                  const unread = Number(state?.unread_chats?.[ch.id] || 0);
                  const count = (state?.chats?.[ch.id] || []).length;
                  return (
                    <button
                      key={ch.id}
                      className={`hq-queue-item ${activeChannel === ch.id ? 'selected' : ''}`}
                      onClick={() => {
                        setActiveChannel(ch.id);
                        setChatLastDispatch('');
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontWeight: 800, fontSize: 12.5 }}>{ch.name}</span>
                        {unread > 0 ? (
                          <span className="badge badge-reply">{unread} NEW</span>
                        ) : count > 0 ? (
                          <span style={{ fontSize: 10.5, color: 'var(--kalaa-text-subtle)' }}>{count}</span>
                        ) : null}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--kalaa-text-muted)' }}>{ch.sub}</div>
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* RIGHT: Two-Way Chat Window */}
            <section className="hq-chat-main">
              <div className="hq-chat-header">
                <div>
                  <div style={{ fontWeight: 800, fontSize: 15 }}>
                    {CHAT_CHANNELS.find((c) => c.id === activeChannel)?.name || activeChannel}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--kalaa-text-muted)' }}>
                    {CHAT_CHANNELS.find((c) => c.id === activeChannel)?.sub} · Parallel Auto-Dispatch &amp; Live 5s Sync
                  </div>
                </div>
                <button className="btn btn-outline btn-sm" onClick={() => loadState(false)}>
                  <RefreshCw size={12} />
                  Refresh
                </button>
              </div>

              <div className="hq-chat-messages">
                {activeChatMsgs.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: 48, color: 'var(--kalaa-text-muted)', fontSize: 13 }}>
                    <MessageSquare size={28} style={{ opacity: 0.4, marginBottom: 8 }} />
                    <div>Start talking directly to <strong>{CHAT_CHANNELS.find((c) => c.id === activeChannel)?.name}</strong>.</div>
                    <div style={{ fontSize: 11.5, marginTop: 4 }}>Type a message, drag-and-drop receipts/photos, or press Ctrl+V to paste screenshots!</div>
                  </div>
                ) : (
                  activeChatMsgs.map((msg) => {
                    const isEmp = Boolean(msg.is_employee || msg.sender !== 'CEO');
                    return (
                      <div key={msg.id} className={`hq-chat-bubble ${isEmp ? 'from-emp' : 'from-ceo'}`}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                          <strong style={{ fontSize: 12 }}>{msg.sender}</strong>
                          <span style={{ fontSize: 10.5, opacity: 0.7 }}>
                            {new Date(msg.timestamp).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <ExpandableText text={msg.text} maxLines={6} />
                        {msg.attachments?.length > 0 && (
                          <div className="hq-attach-chips" style={{ marginTop: 8 }}>
                            {msg.attachments.map((att) => (
                              <div
                                key={att.path}
                                className="hq-attach-chip"
                                style={{ cursor: 'pointer' }}
                                onClick={() =>
                                  att.is_image && previews[att.path]
                                    ? setLightboxSrc(previews[att.path])
                                    : openWorkspaceFile(att.path)
                                }
                              >
                                {att.is_image && previews[att.path] ? (
                                  <img src={previews[att.path]} alt={att.name} className="hq-attach-thumb" />
                                ) : (
                                  <FileText size={13} />
                                )}
                                <span>{att.name}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              {chatLastDispatch && !canMessage && (
                <div style={{ padding: '7px 16px', background: 'var(--kalaa-sage-soft)', borderTop: '1px solid rgba(45, 106, 79, 0.25)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, fontSize: 11.5 }}>
                  <span>Saved to SQLite DB — <strong>Kalaa HQ Inbox Watcher</strong> will auto-reply within ~60s (or open Side Pane for 1s instant reply).</span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button className="btn btn-outline btn-sm" onClick={() => copyPrompt(chatLastDispatch)}>
                      <Copy size={11} /> Copy
                    </button>
                    <button className="btn btn-outline btn-sm" onClick={() => setChatLastDispatch('')}>
                      <X size={11} />
                    </button>
                  </div>
                </div>
              )}

              <form
                className={`hq-chat-composer ${draggingChat ? 'dragging' : ''}`}
                onSubmit={handleSendChat}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDraggingChat(true);
                }}
                onDragLeave={() => setDraggingChat(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDraggingChat(false);
                  uploadFiles(e.dataTransfer.files, setChatAttachments);
                }}
              >
                <input
                  ref={chatFileRef}
                  type="file"
                  multiple
                  accept="image/*,.pdf,.stl,.csv,.xlsx,.txt,.md,.doc,.docx"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    uploadFiles(e.target.files, setChatAttachments);
                    e.target.value = '';
                  }}
                />
                {chatAttachments.length > 0 && (
                  <div className="hq-attach-chips" style={{ marginBottom: 8 }}>
                    {chatAttachments.map((att, idx) => (
                      <div key={att.path} className="hq-attach-chip">
                        {att.is_image && previews[att.path] ? (
                          <img
                            src={previews[att.path]}
                            alt={att.name}
                            className="hq-attach-thumb"
                            onClick={() => setLightboxSrc(previews[att.path])}
                          />
                        ) : (
                          <FileText size={12} />
                        )}
                        <span>{att.name}</span>
                        <button
                          type="button"
                          style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, color: 'var(--kalaa-text-muted)' }}
                          onClick={() => setChatAttachments((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${chatTeamwork ? 'btn-primary' : 'btn-outline'}`}
                    style={{ height: 38 }}
                    onClick={() => setChatTeamwork((v) => !v)}
                    title="Enable multi-department Teamwork fan-out for complex tasks"
                  >
                    <Users size={13} />
                    {chatTeamwork ? 'Teamwork ON' : 'Teamwork'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    style={{ height: 38 }}
                    onClick={() => chatFileRef.current?.click()}
                    disabled={uploading}
                    title="Attach image or file"
                  >
                    <Paperclip size={14} />
                  </button>
                  <textarea
                    className="hq-textarea"
                    rows={2}
                    style={{ flex: 1 }}
                    placeholder={`Message ${CHAT_CHANNELS.find((c) => c.id === activeChannel)?.name}... (Ctrl+V to paste screenshot, Enter to send)`}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onPaste={(e) => handlePasteFiles(e, setChatAttachments)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendChat();
                      }
                    }}
                  />
                  <button type="submit" className="btn btn-primary" style={{ height: 38 }} disabled={chatSending || uploading}>
                    <Send size={14} />
                    Send
                  </button>
                </div>
              </form>
            </section>
          </div>
        ) : tab === 'departments' ? (
          <div className="hq-scroll-page">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Kalaa Virtual Company — {state?.departments?.length || 7} Departments</h2>
                <p style={{ margin: '2px 0 0', color: 'var(--kalaa-text-muted)', fontSize: 12.5 }}>
                  Isolated status briefs from every department head — zero chat clutter.
                </p>
              </div>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setDirDept('all');
                  setDirAttachments([]);
                  setDirectiveModal(true);
                }}
              >
                <Plus size={14} />
                Broadcast /teamwork Directive
              </button>
            </div>
            <div className="hq-dept-grid">
              {(state.departments || []).map((dept) => {
                const pendingForDept = decisions.filter((d) => d.department === dept.id && d.status === 'pending');
                return (
                  <div key={dept.id} className="hq-dept-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 800, fontSize: 14.5 }}>
                          <span className={`hq-dot dot-${dept.health || 'green'}`} />
                          {dept.name}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--kalaa-text-muted)' }}>{dept.lead}</div>
                      </div>
                      <span className={`badge badge-${dept.status === 'awaiting_ceo' ? 'pending' : dept.status === 'shipped' ? 'approved' : 'dept'}`}>
                        {dept.status.replace('_', ' ').toUpperCase()}
                      </span>
                    </div>

                    <div style={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.4 }}>{dept.headline}</div>
                    {dept.blockers && (
                      <div style={{ fontSize: 11.5, color: 'var(--kalaa-oak)', background: 'var(--kalaa-oak-soft)', padding: '5px 8px', borderRadius: 7 }}>
                        <strong>Needs CEO:</strong> {dept.blockers}
                      </div>
                    )}
                    {dept.latest_deliverable && (
                      <details className="hq-fold">
                        <summary>Latest Deliverable</summary>
                        <div style={{ fontSize: 11.5, color: 'var(--kalaa-text-muted)', marginTop: 4 }}>{dept.latest_deliverable}</div>
                      </details>
                    )}

                    <div style={{ display: 'flex', gap: 8, marginTop: 'auto', paddingTop: 6 }}>
                      {pendingForDept.length > 0 && (
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => {
                            setSelectedId(pendingForDept[0].id);
                            setQueueFilter('pending');
                            setTab('decisions');
                          }}
                        >
                          Review {pendingForDept.length} Decision{pendingForDept.length > 1 ? 's' : ''}
                        </button>
                      )}
                      <button
                        className="btn btn-outline btn-sm"
                        onClick={() => {
                          setActiveChannel(dept.id);
                          setTab('chat');
                        }}
                      >
                        <MessageSquare size={12} />
                        Chat Dept
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : tab === 'activity' ? (
          <div className="hq-scroll-page" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>Live Agent Activity &amp; Thinking Pulse</h2>
                <p style={{ margin: '3px 0 0', color: 'var(--kalaa-text-muted)', fontSize: 13.5 }}>
                  See which departments are actively thinking, editing files, or researching right now (auto-updates every 2.5s).
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn btn-primary btn-sm" onClick={handleRunStandup} disabled={runningStandup}>
                  <Zap size={13} /> {runningStandup ? 'Starting Standup...' : 'Run Autonomous Standup Now'}
                </button>
                <button className="btn btn-outline btn-sm" onClick={() => openWorkspaceFile('docs/kalaa_master_roadmap.html')}>
                  <FileText size={13} /> Master Roadmap
                </button>
                <button className="btn btn-outline btn-sm" onClick={() => loadState(false)}>
                  <RefreshCw size={13} /> Refresh
                </button>
              </div>
            </div>

            <div className="hq-stage-card">
              <h3 className="hq-section-title">
                <Zap size={14} /> Active Agents Right Now ({(state?.active_workers || []).length})
              </h3>
              {(state?.active_workers || []).length === 0 ? (
                <div style={{ padding: '16px 4px', color: 'var(--kalaa-text-muted)', fontSize: 14, display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="hq-idle-dot" />
                  All 7 departments are idle &amp; ready. Send a message in CEO Chat or click Ask Dept / Approve to see live agent activity here.
                </div>
              ) : (
                <div className="hq-active-grid">
                  {state.active_workers.map((w) => (
                    <div key={w.id} className="hq-active-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontWeight: 800, fontSize: 14.5 }}>
                          <span className="hq-pulse-dot" />
                          {w.mode === 'teamwork' ? 'TEAMWORK COUNCIL' : DEPT_LABELS[w.department] || w.department}
                        </span>
                        <span className="hq-elapsed-tag">{formatAgo(w.started_at, nowTick)}</span>
                      </div>
                      <div style={{ fontSize: 13.5, fontWeight: 600 }}>{w.title}</div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--kalaa-sage)' }}>
                        <span className="hq-thinking-dots" aria-hidden="true">
                          <span />
                          <span />
                          <span />
                        </span>
                        <span>{w.current_step || 'Thinking & analyzing...'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="hq-stage-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
                <h3 className="hq-section-title" style={{ margin: 0 }}>
                  <ClipboardCheck size={14} /> Autonomous Company Backlog ({(state?.backlog || []).filter((b) => b.status !== 'done').length} open)
                </h3>
                <span style={{ fontSize: 12, color: 'var(--kalaa-text-muted)' }}>
                  Green = Agents auto-execute daily · Red = Physical / CEO gate
                </span>
              </div>

              <form
                style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newTaskTitle.trim() || !appRef.current) return;
                  const r = await appRef.current.callServerTool({
                    name: 'app_manage_backlog',
                    arguments: { action: 'add', title: newTaskTitle.trim(), department: newTaskDept, zone: newTaskZone, priority: 'high' },
                  });
                  if (r?.structuredContent?.state) setState(r.structuredContent.state);
                  setNewTaskTitle('');
                  showToast('Added to Autonomous Backlog!');
                }}
              >
                <input
                  className="hq-input"
                  style={{ flex: 1, minWidth: 220 }}
                  placeholder="Add an autonomous task for the team..."
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                />
                <select className="hq-select" style={{ width: 190 }} value={newTaskDept} onChange={(e) => setNewTaskDept(e.target.value)}>
                  {Object.entries(DEPT_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
                <select className="hq-select" style={{ width: 155 }} value={newTaskZone} onChange={(e) => setNewTaskZone(e.target.value)}>
                  <option value="auto_green">Green: Auto-Run</option>
                  <option value="ceo_red">Red: CEO Gate</option>
                </select>
                <button type="submit" className="btn btn-primary btn-sm">
                  <Plus size={13} /> Add
                </button>
              </form>

              <div className="hq-timeline">
                {(state?.backlog || []).map((item) => (
                  <div key={item.id} className="hq-timeline-row" style={{ cursor: 'default' }}>
                    <span className={`hq-state-pill ${item.zone === 'auto_green' ? 'state-done' : 'state-thinking'}`}>
                      {item.zone === 'auto_green' ? 'AUTO' : 'CEO GATE'}
                    </span>
                    <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                      <div style={{ fontWeight: 700, fontSize: 14, textDecoration: item.status === 'done' ? 'line-through' : 'none', opacity: item.status === 'done' ? 0.6 : 1 }}>
                        {item.title}
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--kalaa-text-muted)', marginTop: 2 }}>
                        {DEPT_LABELS[item.department] || item.department} · Status: <strong>{item.status.replace('_', ' ')}</strong>
                        {item.blocker ? ` · ${item.blocker}` : ''}
                      </div>
                    </div>
                    {item.deliverable_path && (
                      <button type="button" className="hq-artifact-pill" onClick={() => openWorkspaceFile(item.deliverable_path)}>
                        <FileText size={11} />
                        View
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={async () => {
                        const next = item.status === 'done' ? 'queued' : 'done';
                        const r = await appRef.current?.callServerTool({
                          name: 'app_manage_backlog',
                          arguments: { action: 'update', id: item.id, status: next },
                        });
                        if (r?.structuredContent?.state) setState(r.structuredContent.state);
                      }}
                    >
                      {item.status === 'done' ? 'Reopen' : 'Done'}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="hq-stage-card">
              <h3 className="hq-section-title">
                <Activity size={14} /> Recent Company Activity Stream ({(state?.activity_log || []).length})
              </h3>
              <div className="hq-timeline">
                {(state?.activity_log || []).map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    className="hq-timeline-row"
                    onClick={() => {
                      if (ev.scope_type === 'decision' && ev.scope_id) {
                        setSelectedId(ev.scope_id);
                        setQueueFilter('all');
                        setTab('decisions');
                      } else if (ev.scope_type === 'chat' && ev.scope_id) {
                        setActiveChannel(ev.scope_id);
                        setTab('chat');
                      }
                    }}
                  >
                    <span className={`hq-state-pill state-${ev.state}`}>{ev.state.toUpperCase()}</span>
                    <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>
                        {ev.role}{' '}
                        <span style={{ fontWeight: 500, fontSize: 12.5, color: 'var(--kalaa-text-muted)' }}>
                          · {DEPT_LABELS[ev.department] || ev.department}
                        </span>
                      </div>
                      <div style={{ fontSize: 13.5, color: 'var(--kalaa-text-muted)', marginTop: 2 }}>{ev.summary}</div>
                    </div>
                    <span style={{ fontSize: 12, color: 'var(--kalaa-text-subtle)', flexShrink: 0 }}>
                      {formatAgo(ev.timestamp, nowTick)} ago
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="hq-scroll-page" style={{ display: 'grid', gridTemplateColumns: '1.15fr 1fr', gap: 18 }}>
            <div className="hq-stage-card">
              <h3 className="hq-section-title">
                <ClipboardCheck size={14} /> Immutable CEO Decision Ledger ({state.ledger?.length || 0})
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {(state.ledger || []).map((entry) => (
                  <div key={entry.id} style={{ padding: 12, borderRadius: 10, background: 'var(--kalaa-surface-soft)', border: '1px solid var(--kalaa-border)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                      <span className={`badge badge-${entry.action}`}>{entry.action.toUpperCase()}</span>
                      <span style={{ fontSize: 11, color: 'var(--kalaa-text-subtle)' }}>
                        {DEPT_LABELS[entry.department] || entry.department} · {new Date(entry.decided_at).toLocaleDateString()}
                      </span>
                    </div>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{entry.title}</div>
                    {entry.chosen_option && (
                      <div style={{ fontSize: 11.5, color: 'var(--kalaa-sage)', marginTop: 3 }}>
                        Option: {entry.chosen_option}
                      </div>
                    )}
                    {entry.ceo_note && (
                      <div style={{ fontSize: 12, color: 'var(--kalaa-text-muted)', marginTop: 4 }}>
                        CEO Note: {entry.ceo_note}
                      </div>
                    )}
                    {entry.attachments?.length > 0 && (
                      <div className="hq-attach-chips" style={{ marginTop: 6 }}>
                        {entry.attachments.map((att) => (
                          <span key={att.path} className="hq-attach-chip">
                            <Paperclip size={11} />
                            {att.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="hq-stage-card">
                <h3 className="hq-section-title">
                  <Archive size={14} /> Approved Company Assets Vault
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {APPROVED_VAULT.map((item) => (
                    <button
                      key={item.path}
                      className="hq-option-btn"
                      onClick={() => openWorkspaceFile(item.path)}
                      style={{ justifyContent: 'space-between', alignItems: 'center' }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 12.5 }}>{item.name}</div>
                        <div style={{ fontSize: 11, color: 'var(--kalaa-text-muted)', fontFamily: 'monospace' }}>{item.path}</div>
                      </div>
                      <FileText size={14} />
                    </button>
                  ))}
                </div>
              </div>

              {(state.directives || []).length > 0 && (
                <div className="hq-stage-card">
                  <h3 className="hq-section-title">
                    <Send size={14} /> Open CEO Directives
                  </h3>
                  {/* Cross-Department Teamwork Toggle */}
                  <label className="hq-teamwork-toggle">
                    <input
                      type="checkbox"
                      checked={rulingTeamwork}
                      onChange={(e) => setRulingTeamwork(e.target.checked)}
                    />
                    <Users size={13} />
                    <span>
                      <strong>Teamwork Mode</strong> (collaborate across multiple departments in parallel)
                    </span>
                  </label>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {state.directives.map((d) => (
                      <div key={d.id} style={{ padding: 10, borderRadius: 9, background: 'var(--kalaa-surface-soft)', border: '1px solid var(--kalaa-border)' }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--kalaa-oak)' }}>
                          {d.department === 'all' ? 'ALL DEPARTMENTS (/teamwork)' : DEPT_LABELS[d.department] || d.department}
                        </div>
                        <div style={{ fontWeight: 700, fontSize: 13 }}>{d.title}</div>
                        <div style={{ fontSize: 12, color: 'var(--kalaa-text-muted)' }}>{d.instructions}</div>
                        {d.attachments?.length > 0 && (
                          <div className="hq-attach-chips" style={{ marginTop: 6 }}>
                            {d.attachments.map((att) => (
                              <span key={att.path} className="hq-attach-chip">
                                <Paperclip size={11} />
                                {att.name}
                              </span>
                            ))}
                          </div>
                        )}
                        {(d.thread || []).length > 0 && (
                          <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {d.thread.map((m) => (
                              <div key={m.id} className="hq-thread-msg is-employee" style={{ padding: '7px 10px' }}>
                                <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--kalaa-sage)' }}>{m.sender}</div>
                                <div style={{ fontSize: 12, whiteSpace: 'pre-wrap' }}>{m.text}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* New Directive Modal (with Image & File Attachments + Ctrl+V Paste!) */}
      {directiveModal && (
        <div className="hq-modal-backdrop" onClick={() => setDirectiveModal(false)}>
          <form className="hq-modal-card" onClick={(e) => e.stopPropagation()} onSubmit={handleCreateDirective}>
            <div style={{ fontSize: 16, fontWeight: 800 }}>Issue CEO Strategic Directive</div>
            <div>
              <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 4 }}>Target Department</label>
              <select className="hq-select" value={dirDept} onChange={(e) => setDirDept(e.target.value)}>
                <option value="all">All Departments (/teamwork Boardroom)</option>
                {Object.entries(DEPT_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 4 }}>Directive Title</label>
              <input
                className="hq-input"
                placeholder="e.g., Redesign bottle labels with this sketch"
                value={dirTitle}
                onChange={(e) => setDirTitle(e.target.value)}
                required
              />
            </div>
            <div>
              <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                Instructions (Paste Ctrl+V images directly here)
              </label>
              <textarea
                className="hq-textarea"
                rows={4}
                placeholder="Write your instructions, budget, or deadline..."
                value={dirBody}
                onChange={(e) => setDirBody(e.target.value)}
                onPaste={(e) => handlePasteFiles(e, setDirAttachments)}
                required
              />
            </div>
            <div className="hq-attach-zone">
              <input
                ref={dirFileRef}
                type="file"
                multiple
                accept="image/*,.pdf,.stl,.csv,.xlsx,.txt,.md,.doc,.docx"
                style={{ display: 'none' }}
                onChange={(e) => {
                  uploadFiles(e.target.files, setDirAttachments);
                  e.target.value = '';
                }}
              />
              <div className="hq-attach-row">
                <span>Attach reference photos, quotes, PDFs, or STLs</span>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => dirFileRef.current?.click()}
                >
                  <Paperclip size={12} />
                  Attach Image / File
                </button>
              </div>
              {dirAttachments.length > 0 && (
                <div className="hq-attach-chips">
                  {dirAttachments.map((att, idx) => (
                    <div key={att.path} className="hq-attach-chip">
                      {att.is_image && previews[att.path] ? (
                        <img
                          src={previews[att.path]}
                          alt={att.name}
                          className="hq-attach-thumb"
                          onClick={() => setLightboxSrc(previews[att.path])}
                        />
                      ) : (
                        <FileText size={12} />
                      )}
                      <span>{att.name}</span>
                      <button
                        type="button"
                        style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, color: 'var(--kalaa-text-muted)' }}
                        onClick={() => setDirAttachments((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setDirectiveModal(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={submitting || uploading}>
                <Send size={13} />
                Send to Department Now
              </button>
            </div>
          </form>
        </div>
      )}

      {/* In-App Executive Document Reader (Paper/Dark Mode, Font Size, Checkboxes & Visual HTML Cards) */}
      {viewerFile && (
        <div className="hq-modal-backdrop" onClick={() => setViewerFile(null)}>
          <div className="hq-viewer-modal" onClick={(e) => e.stopPropagation()}>
            <div className="hq-viewer-header">
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: 15.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {viewerFile.name}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--kalaa-text-muted)', fontFamily: 'monospace' }}>
                  {viewerFile.path}
                  {viewerFile.size ? ` · ${formatBytes(viewerFile.size)}` : ''}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexShrink: 0, flexWrap: 'wrap', alignItems: 'center' }}>
                {(viewerFile.kind === 'markdown' || viewerFile.kind === 'html') && (
                  <>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => setReaderPaper((v) => !v)}
                      title="Switch between Warm Paper and Dark Studio reading mode"
                    >
                      {readerPaper ? '☀ Paper' : '☾ Dark'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => setReaderFont((f) => Math.max(14, f - 2))}
                      title="Smaller text"
                    >
                      A-
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => setReaderFont((f) => Math.min(22, f + 2))}
                      title="Larger text"
                    >
                      A+
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => openExternal(viewerFile.path, false)}
                  title="Open in Browser / Windows App (Press Ctrl+P to save PDF)"
                >
                  <ExternalLink size={12} />
                  {viewerFile.kind === 'html' ? 'Browser / PDF' : 'Open in Windows'}
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => openExternal(viewerFile.path, true)}
                >
                  <FolderOpen size={12} />
                  Folder
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setViewerFile(null)}
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            <div className={`hq-viewer-body ${readerPaper && (viewerFile.kind === 'markdown' || viewerFile.kind === 'html') ? 'is-paper' : ''}`}>
              {viewerLoading || viewerFile.loading ? (
                <div style={{ padding: 40, textAlign: 'center', color: 'var(--kalaa-text-muted)' }}>
                  Loading executive document...
                </div>
              ) : viewerFile.kind === 'image' ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: 12 }}>
                  <img
                    src={viewerFile.dataUrl}
                    alt={viewerFile.name}
                    style={{ maxWidth: '100%', maxHeight: '72vh', borderRadius: 10, objectFit: 'contain' }}
                  />
                </div>
              ) : viewerFile.kind === 'markdown' ? (
                <div className="hq-md-doc" style={{ fontSize: readerFont }}>
                  {renderMarkdownBlocks(viewerFile.content)}
                </div>
              ) : viewerFile.kind === 'html' ? (
                <div
                  className="hq-html-preview"
                  style={{ fontSize: readerFont }}
                  dangerouslySetInnerHTML={{ __html: sanitizeHtmlForPreview(viewerFile.content) }}
                />
              ) : viewerFile.kind === 'code' ? (
                <pre className="hq-code-view" style={{ margin: 0 }}>
                  <code>{viewerFile.content}</code>
                </pre>
              ) : viewerFile.kind === 'directory' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--kalaa-text-muted)' }}>
                    Folder Contents ({viewerFile.entries?.length || 0} items)
                  </div>
                  {(viewerFile.entries || []).map((entry) => (
                    <button
                      key={entry}
                      className="hq-option-btn"
                      onClick={() => openWorkspaceFile(`${viewerFile.path.replace(/\/$/, '')}/${entry}`)}
                    >
                      <FileText size={13} />
                      <span>{entry}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div style={{ padding: 36, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
                  <FileText size={42} color="var(--kalaa-sage)" />
                  <div style={{ fontWeight: 800, fontSize: 15 }}>{viewerFile.name}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--kalaa-text-muted)', maxWidth: 420 }}>
                    Binary file ({viewerFile.ext || 'file'} · {formatBytes(viewerFile.size)}). Click below to open it directly in your Windows app (3D Slicer / Viewer / PDF Reader) or reveal it in File Explorer.
                  </div>
                  <div style={{ display: 'flex', gap: 10 }}>
                    <button className="btn btn-primary" onClick={() => openExternal(viewerFile.path, false)}>
                      <ExternalLink size={14} />
                      Open in Windows App
                    </button>
                    <button className="btn btn-outline" onClick={() => openExternal(viewerFile.path, true)}>
                      <FolderOpen size={14} />
                      Show in Folder
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Visual Lightbox */}
      {lightboxSrc && (
        <div className="hq-modal-backdrop" onClick={() => setLightboxSrc(null)}>
          <img src={lightboxSrc} alt="Full preview" className="hq-lightbox-img" />
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          style={{
            position: 'fixed',
            bottom: 18,
            right: 18,
            background: '#1B4332',
            color: '#FFFFFF',
            padding: '10px 16px',
            borderRadius: 10,
            fontSize: 12.5,
            fontWeight: 700,
            boxShadow: '0 8px 28px rgba(0,0,0,0.25)',
            zIndex: 1000,
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
