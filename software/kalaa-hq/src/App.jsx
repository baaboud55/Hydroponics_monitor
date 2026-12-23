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
} from 'lucide-react';

const DEPT_LABELS = {
  industrial_design: 'Industrial Design & CAD',
  hardware_firmware: 'Hardware & Firmware',
  agronomy_chemistry: 'Agronomy & Chemistry',
  supply_chain_finance: 'Supply Chain & Finance',
  growth_sales: 'Growth, Brand & Sales',
  fleet_ops: 'Cloud Fleet & Ops',
};

const APPROVED_VAULT = [
  { name: 'Monolith v6.1 STLs (8 files, 0 supports)', dept: 'industrial_design', path: 'hardware/enclosure/batch1_monolith/generate-unified-monolith.js' },
  { name: 'Batch 1 Print & 10-Min Assembly Manual', dept: 'industrial_design', path: 'docs/kalaa_batch1_print_and_assembly_guide.md' },
  { name: 'Agronomy & 100x Nutrient Recipes Playbook', dept: 'agronomy_chemistry', path: 'docs/kalaa_agronomy_and_nutrients.md' },
  { name: 'KSA & Global Supply Chain Sourcing Playbook', dept: 'supply_chain_finance', path: 'docs/kalaa_supply_chain_and_sourcing.md' },
  { name: 'Customer Pilot Agreement & Warranty', dept: 'growth_sales', path: 'docs/kalaa_pilot_agreement.md' },
  { name: 'Bilingual A4 Sales Brochure (AR/EN)', dept: 'growth_sales', path: 'docs/kalaa_brochure.html' },
  { name: 'api.kalaa.sa Cloud Fleet & OTA Setup Guide', dept: 'fleet_ops', path: 'docs/kalaa_sa_server_setup.md' },
  { name: '48-Hour Hardware QA & Calibration Protocol', dept: 'hardware_firmware', path: 'docs/kalaa_qa_protocol.md' },
];

export default function KalaaHqApp() {
  const appRef = useRef(null);
  const [connected, setConnected] = useState(false);
  const [canMessage, setCanMessage] = useState(false);
  const [state, setState] = useState(null);
  const [repoDir, setRepoDir] = useState('d:/Github/Hydromonitor');
  const [esp, setEsp] = useState(null);
  const [pingingEsp, setPingingEsp] = useState(false);

  const [tab, setTab] = useState('decisions');
  const [queueFilter, setQueueFilter] = useState('pending');
  const [selectedId, setSelectedId] = useState(null);
  const [chosenOption, setChosenOption] = useState('');
  const [ceoNote, setCeoNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [dispatchPrompt, setDispatchPrompt] = useState('');
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState('');

  const [previews, setPreviews] = useState({});
  const [lightboxSrc, setLightboxSrc] = useState(null);

  const [directiveModal, setDirectiveModal] = useState(false);
  const [dirDept, setDirDept] = useState('all');
  const [dirTitle, setDirTitle] = useState('');
  const [dirBody, setDirBody] = useState('');

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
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

  // Connect MCP App SDK strictly registering handlers BEFORE connect()
  useEffect(() => {
    const app = new App({ name: 'Kalaa CEO HQ', version: '1.0.0' }, {});
    appRef.current = app;

    app.ontoolinput = () => {};
    app.ontoolresult = (result) => {
      const sc = result?.structuredContent;
      if (sc?.initialTab) setTab(sc.initialTab);
      if (sc?.focusDecisionId) setSelectedId(sc.focusDecisionId);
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

  const selectedDecision = state?.decisions?.find((d) => d.id === selectedId) || null;

  // Reset form & fetch previews when selected decision changes
  useEffect(() => {
    if (!selectedDecision) return;
    setChosenOption(selectedDecision.chosen_option || selectedDecision.options?.[0] || '');
    setCeoNote(selectedDecision.ceo_note || '');
    setDispatchPrompt('');

    const imgs = selectedDecision.preview_images || [];
    imgs.forEach(async (img) => {
      if (previews[img.path] || !appRef.current) return;
      try {
        const res = await appRef.current.callServerTool({
          name: 'app_get_preview',
          arguments: { relative_path: img.path },
        });
        if (res?.structuredContent?.found) {
          setPreviews((prev) => ({ ...prev, [img.path]: res.structuredContent.dataUrl }));
        }
      } catch {
        // Ignore missing preview gracefully
      }
    });
  }, [selectedDecision?.id]);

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
        },
      });
      const sc = res?.structuredContent;
      if (sc?.state) setState(sc.state);
      if (sc?.dispatchPrompt) setDispatchPrompt(sc.dispatchPrompt);
      showToast(`Decision ${action.toUpperCase()} & saved to Kalaa HQ Ledger`);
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
      const res = await appRef.current.callServerTool({
        name: 'app_create_directive',
        arguments: {
          department: dirDept,
          title: dirTitle.trim(),
          instructions: dirBody.trim(),
          priority: 'high',
        },
      });
      const sc = res?.structuredContent;
      if (sc?.state) setState(sc.state);
      if (sc?.dispatchPrompt) {
        setDispatchPrompt(sc.dispatchPrompt);
        if (canMessage) {
          await appRef.current.sendMessage({
            role: 'user',
            content: [{ type: 'text', text: sc.dispatchPrompt }],
          });
          showToast('Directive dispatched to active Antigravity chat!');
        } else {
          navigator.clipboard?.writeText(sc.dispatchPrompt).catch(() => {});
          showToast('Directive logged & /teamwork prompt copied!');
        }
      }
      setDirTitle('');
      setDirBody('');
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
      showToast('Copied /teamwork dispatch prompt to clipboard');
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
      showToast(asNewThread ? 'Dispatched to new background /teamwork thread!' : 'Sent ruling to active chat!');
    } catch (e) {
      showToast(`Send failed: ${e.message || e}`);
    }
  };

  const openWorkspaceFile = async (relPath) => {
    const cleanRoot = repoDir.replace(/\\/g, '/').replace(/\/$/, '');
    const uri = `file:///${cleanRoot}/${relPath.replace(/^\/+/, '')}`;
    if (!appRef.current) return;
    try {
      const r = await appRef.current.request(
        { method: 'com.google.antigravity/toggle-aux-pane', params: { tabType: 'fileView', uri } },
        z.object({ isError: z.boolean().optional() }).passthrough()
      );
      if (r?.isError) {
        await navigator.clipboard?.writeText(`${cleanRoot}/${relPath}`).catch(() => {});
        showToast(`Path copied (open in editor): ${relPath}`);
      }
    } catch {
      await navigator.clipboard?.writeText(`${cleanRoot}/${relPath}`).catch(() => {});
      showToast(`Path copied: ${relPath}`);
    }
  };

  const decisions = state?.decisions || [];
  const pendingDecisions = decisions.filter((d) => d.status === 'pending');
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
            <div className="hq-brand-sub">Executive Command Center · kalaa.sa · Single Source of Truth</div>
          </div>
        </div>

        <nav className="hq-tabs">
          <button className={`hq-tab ${tab === 'decisions' ? 'active' : ''}`} onClick={() => setTab('decisions')}>
            <ClipboardCheck size={14} />
            Decision Queue
            {pendingDecisions.length > 0 && <span className="hq-count-badge">{pendingDecisions.length}</span>}
          </button>
          <button className={`hq-tab ${tab === 'departments' ? 'active' : ''}`} onClick={() => setTab('departments')}>
            <Building2 size={14} />
            Departments (6)
          </button>
          <button className={`hq-tab ${tab === 'vault' ? 'active' : ''}`} onClick={() => setTab('vault')}>
            <Archive size={14} />
            Ledger &amp; Vault
          </button>
        </nav>

        <div className="hq-topbar-actions">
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
            className="btn btn-primary btn-sm"
            onClick={() => {
              setDirDept('all');
              setDirectiveModal(true);
            }}
          >
            <Plus size={14} />
            New Directive
          </button>
        </div>
      </header>

      {/* Executive KPI Strip */}
      <section className="hq-kpi-strip">
        <div className="hq-kpi-card">
          <span className="hq-kpi-label">Awaiting CEO Sign-Off</span>
          <span className="hq-kpi-value">
            {pendingDecisions.length} {pendingDecisions.length === 1 ? 'Decision' : 'Decisions'}
          </span>
          <span className="hq-kpi-sub">{state?.ledger?.length || 0} rulings logged in ledger</span>
        </div>
        <div className="hq-kpi-card">
          <span className="hq-kpi-label">Batch 1 Pilot Pipeline</span>
          <span className="hq-kpi-value">
            {kpis.batch1_units_sold ?? 1} / {kpis.batch1_units_total ?? 5} Sold
          </span>
          <span className="hq-kpi-sub">Monolith v6.1 STLs print-ready</span>
        </div>
        <div className="hq-kpi-card">
          <span className="hq-kpi-label">Unit Economics (SAR)</span>
          <span className="hq-kpi-value">
            {kpis.target_unit_price_sar ?? 1499} SAR
          </span>
          <span className="hq-kpi-sub">B1 COGS {kpis.batch1_cogs_sar ?? 1095} → B2 {kpis.batch2_target_cogs_sar ?? 498} SAR</span>
        </div>
        <div className="hq-kpi-card">
          <span className="hq-kpi-label">Harvest Club Refills</span>
          <span className="hq-kpi-value">
            {kpis.monthly_sub_sar ?? 169} SAR/mo
          </span>
          <span className="hq-kpi-sub">&gt;{kpis.refill_margin_pct ?? 85}% gross margin (KSA raw mix)</span>
        </div>
        <div className="hq-kpi-card">
          <span className="hq-kpi-label">Active Directives</span>
          <span className="hq-kpi-value">{(state?.directives || []).length} Queued</span>
          <span className="hq-kpi-sub">Integrated with /teamwork board</span>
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
                        <span className={`badge badge-${d.status === 'pending' ? d.urgency : d.status}`}>
                          {d.status === 'pending' ? `${d.urgency.toUpperCase()} PRIORITY` : d.status.toUpperCase()}
                        </span>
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

            {/* CENTER PANE: Context, Debate & Visual Previews */}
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
                    <p style={{ margin: '6px 0 0', color: 'var(--kalaa-text-muted)' }}>{selectedDecision.summary}</p>

                    <div className="hq-rec-box">
                      <div className="hq-rec-label">Department Consensus Recommendation</div>
                      <div style={{ fontWeight: 600 }}>{selectedDecision.recommendation}</div>
                    </div>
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

                  {/* Multi-Agent Debate */}
                  {selectedDecision.agent_debate?.length > 0 && (
                    <div className="hq-stage-card">
                      <h3 className="hq-section-title">
                        <Building2 size={13} /> Department &amp; Agent Perspectives
                      </h3>
                      <div className="hq-debate-grid">
                        {selectedDecision.agent_debate.map((item, i) => (
                          <div key={i} className="hq-debate-card">
                            <div className="hq-debate-role">{item.role}</div>
                            <div className="hq-debate-stance">{item.stance}</div>
                            <div className="hq-debate-arg">{item.argument}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Linked Artifacts */}
                  {selectedDecision.artifacts?.length > 0 && (
                    <div className="hq-stage-card">
                      <h3 className="hq-section-title">
                        <FileText size={13} /> Supporting Workspace Files
                      </h3>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {selectedDecision.artifacts.map((art) => (
                          <button key={art} className="hq-artifact-pill" onClick={() => openWorkspaceFile(art)}>
                            <FileText size={12} />
                            {art}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>

            {/* RIGHT PANE: Sticky CEO Executive Controls */}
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
                      2. CEO Conditions / Modifications (Optional)
                    </div>
                    <textarea
                      className="hq-textarea"
                      rows={4}
                      placeholder="Add budget cap, deadline, design tweak, or question for the department..."
                      value={ceoNote}
                      onChange={(e) => setCeoNote(e.target.value)}
                    />
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <button
                      className="btn btn-primary"
                      disabled={submitting}
                      onClick={() => handleDecision('approved')}
                    >
                      <CheckCircle2 size={15} />
                      Approve &amp; Execute
                    </button>
                    <button
                      className="btn btn-oak"
                      disabled={submitting}
                      onClick={() => handleDecision('modified')}
                    >
                      <Sliders size={15} />
                      Modify &amp; Approve
                    </button>
                    <div className="hq-action-grid">
                      <button
                        className="btn btn-outline btn-sm"
                        disabled={submitting}
                        onClick={() => handleDecision('asked_dept')}
                      >
                        <MessageSquare size={13} />
                        Ask Dept
                      </button>
                      <button
                        className="btn btn-danger btn-sm"
                        disabled={submitting}
                        onClick={() => handleDecision('rejected')}
                      >
                        <XCircle size={13} />
                        Reject
                      </button>
                    </div>
                  </div>

                  {selectedDecision.status !== 'pending' && (
                    <button
                      className="btn btn-outline btn-sm"
                      onClick={() => handleReopen(selectedDecision.id)}
                    >
                      <RotateCcw size={13} />
                      Reopen Decision
                    </button>
                  )}

                  {dispatchPrompt && (
                    <div className="hq-dispatch-box">
                      <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--kalaa-sage)' }}>
                        READY FOR /teamwork EXECUTION
                      </div>
                      <pre className="hq-dispatch-pre">{dispatchPrompt}</pre>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button className="btn btn-outline btn-sm" onClick={() => copyPrompt(dispatchPrompt)}>
                          {copied ? <Check size={12} /> : <Copy size={12} />}
                          {copied ? 'Copied' : 'Copy /teamwork'}
                        </button>
                        {canMessage && (
                          <button className="btn btn-primary btn-sm" onClick={() => sendToAgent(dispatchPrompt, false)}>
                            <Send size={12} />
                            Dispatch Now
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </aside>
          </div>
        ) : tab === 'departments' ? (
          <div className="hq-scroll-page">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Kalaa Virtual Company — 6 Departments</h2>
                <p style={{ margin: '2px 0 0', color: 'var(--kalaa-text-muted)', fontSize: 12.5 }}>
                  Isolated status briefs from every department head — zero chat clutter.
                </p>
              </div>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setDirDept('all');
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

                    <div style={{ fontSize: 13, fontWeight: 600 }}>{dept.headline}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--kalaa-text-muted)' }}>
                      <strong>Latest Deliverable:</strong> {dept.latest_deliverable}
                    </div>
                    {dept.blockers && (
                      <div style={{ fontSize: 11.5, color: 'var(--kalaa-oak)', background: 'var(--kalaa-oak-soft)', padding: '6px 9px', borderRadius: 8 }}>
                        <strong>Blocker / Needs CEO:</strong> {dept.blockers}
                      </div>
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
                          setDirDept(dept.id);
                          setDirectiveModal(true);
                        }}
                      >
                        <Send size={12} />
                        Issue Directive
                      </button>
                    </div>
                  </div>
                );
              })}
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
                  </div>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="hq-stage-card">
                <h3 className="hq-section-title">
                  <Archive size={14} /> Approved Company Assets Vault (Single Source of Truth)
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
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {state.directives.map((d) => (
                      <div key={d.id} style={{ padding: 10, borderRadius: 9, background: 'var(--kalaa-surface-soft)', border: '1px solid var(--kalaa-border)' }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--kalaa-oak)' }}>
                          {d.department === 'all' ? 'ALL DEPARTMENTS (/teamwork)' : DEPT_LABELS[d.department] || d.department}
                        </div>
                        <div style={{ fontWeight: 700, fontSize: 13 }}>{d.title}</div>
                        <div style={{ fontSize: 12, color: 'var(--kalaa-text-muted)' }}>{d.instructions}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* New Directive Modal */}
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
                placeholder="e.g., Prepare Customer #1 delivery checklist & Riyadh delivery route"
                value={dirTitle}
                onChange={(e) => setDirTitle(e.target.value)}
                required
              />
            </div>
            <div>
              <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 4 }}>Executive Instructions</label>
              <textarea
                className="hq-textarea"
                rows={4}
                placeholder="Write your strategic intent, constraints, budget, or deadline..."
                value={dirBody}
                onChange={(e) => setDirBody(e.target.value)}
                required
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setDirectiveModal(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={submitting}>
                <Send size={13} />
                {canMessage ? 'Log & Dispatch to Chat' : 'Log & Copy /teamwork Prompt'}
              </button>
            </div>
          </form>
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
