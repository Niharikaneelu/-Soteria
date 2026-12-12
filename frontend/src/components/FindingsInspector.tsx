import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Check,
  CheckCircle2,
  Crosshair,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import type {
  AiHealth,
  FindingCategory,
  PriorityLevel,
  RemediationRequirement,
  RemediationResponse,
  SecurityFinding,
  SeverityLevel,
} from '../types/soteria';
import {
  CATEGORY_STYLES,
  PRIORITY_COLORS,
  SEVERITY_STYLES,
} from '../utils/severityStyles';

interface FindingsInspectorProps {
  findings: SecurityFinding[];
  requirements: RemediationRequirement[];
  selectedFindingId: string | null;
  onSelectFinding: (finding: SecurityFinding) => void;
  onJumpToLine: (line: number) => void;
  severityFilter: SeverityLevel | 'ALL';
  priorityFilter: PriorityLevel | 'ALL';
  onClearFilters: () => void;
  aiHealth: AiHealth | null;
  onRefreshAiHealth: () => void;
  remediation: RemediationResponse | null;
  remediationLoading: boolean;
  remediationError: string | null;
  onRequestRemediation: (finding: SecurityFinding) => void;
  onApprovePatch: (remediation: RemediationResponse, finding: SecurityFinding) => void;
  onDiscardPatch: () => void;
}

export function FindingsInspector({
  findings,
  requirements,
  selectedFindingId,
  onSelectFinding,
  onJumpToLine,
  severityFilter,
  priorityFilter,
  onClearFilters,
  aiHealth,
  onRefreshAiHealth,
  remediation,
  remediationLoading,
  remediationError,
  onRequestRemediation,
  onApprovePatch,
  onDiscardPatch,
}: FindingsInspectorProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<FindingCategory | 'ALL'>('ALL');
  const [showRawReplacement, setShowRawReplacement] = useState(false);

  const filteredFindings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return findings.filter((f) => {
      if (categoryFilter !== 'ALL' && f.category !== categoryFilter) return false;
      if (severityFilter !== 'ALL' && f.severity !== severityFilter) return false;
      if (priorityFilter !== 'ALL' && f.priority !== priorityFilter) return false;
      if (!q) return true;
      return (
        f.title.toLowerCase().includes(q) ||
        f.rule_id.toLowerCase().includes(q) ||
        (f.cwe ?? '').toLowerCase().includes(q) ||
        (f.function ?? '').toLowerCase().includes(q) ||
        (f.endpoint ?? '').toLowerCase().includes(q) ||
        (f.description ?? '').toLowerCase().includes(q)
      );
    });
  }, [findings, categoryFilter, severityFilter, priorityFilter, searchQuery]);

  const selectedFinding = useMemo(
    () => findings.find((f) => f.finding_id === selectedFindingId) ?? filteredFindings[0] ?? null,
    [findings, filteredFindings, selectedFindingId]
  );

  const selectedRequirement = useMemo(() => {
    if (!selectedFinding) return null;
    return requirements.find((r) => r.finding_id === selectedFinding.finding_id) ?? null;
  }, [requirements, selectedFinding]);

  const ollamaAvailable = Boolean(aiHealth?.ollama_available);
  const activeRemediationMatchesSelected =
    remediation && selectedFinding && remediation.finding_id === selectedFinding.finding_id;

  return (
    <aside
      style={{
        background: 'var(--bg-panel)',
        borderLeft: '1px solid var(--border-subtle)',
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        overflow: 'hidden',
      }}
    >
      <div className="panel-header">
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <ShieldAlert size={13} color="#f97316" />
          Findings &amp; AI Studio
        </span>
        <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          {filteredFindings.length}/{findings.length}
        </span>
      </div>

      {/* Filter & Search Bar */}
      <div
        style={{
          padding: '10px 12px',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div style={{ position: 'relative' }}>
          <Search
            size={13}
            color="#64748b"
            style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)' }}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter rule, CWE, endpoint, function..."
            style={{
              width: '100%',
              padding: '6px 28px 6px 28px',
              borderRadius: 6,
              background: 'var(--bg-canvas)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-primary)',
              fontSize: 12,
              outline: 'none',
            }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              style={{
                position: 'absolute',
                right: 6,
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
              }}
            >
              <X size={13} />
            </button>
          )}
        </div>

        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
          {(['ALL', 'VULNERABILITY', 'SECURITY_GAP'] as const).map((cat) => {
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                style={{
                  padding: '3px 8px',
                  borderRadius: 999,
                  fontSize: 11,
                  fontWeight: 500,
                  cursor: 'pointer',
                  border: `1px solid ${active ? 'rgba(56, 189, 248, 0.55)' : 'var(--border-subtle)'}`,
                  background: active ? 'rgba(56, 189, 248, 0.14)' : 'var(--bg-surface)',
                  color: active ? '#bae6fd' : 'var(--text-secondary)',
                }}
              >
                {cat === 'ALL'
                  ? 'All'
                  : cat === 'VULNERABILITY'
                    ? 'Vulnerabilities'
                    : 'Security Gaps'}
              </button>
            );
          })}

          {(severityFilter !== 'ALL' || priorityFilter !== 'ALL') && (
            <button
              type="button"
              onClick={onClearFilters}
              style={{
                marginLeft: 'auto',
                background: 'none',
                border: 'none',
                color: '#38bdf8',
                fontSize: 11,
                cursor: 'pointer',
              }}
            >
              Reset sidebar filter
            </button>
          )}
        </div>
      </div>

      {/* Prioritized Findings List */}
      <div
        style={{
          flex: '1 1 46%',
          minHeight: 150,
          overflowY: 'auto',
          padding: 10,
          display: 'flex',
          flexDirection: 'column',
          gap: 7,
          borderBottom: '1px solid var(--border-subtle)',
        }}
      >
        {filteredFindings.length === 0 ? (
          <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12 }}>
            {findings.length === 0
              ? 'No security findings reported for the current analysis.'
              : 'No findings match the current filter.'}
          </div>
        ) : (
          filteredFindings.map((finding) => {
            const selected = selectedFinding?.finding_id === finding.finding_id;
            const sevTone = SEVERITY_STYLES[finding.severity];
            const catTone = CATEGORY_STYLES[finding.category];
            return (
              <button
                key={finding.finding_id}
                type="button"
                onClick={() => {
                  onSelectFinding(finding);
                  if (finding.line) {
                    onJumpToLine(finding.line);
                  }
                }}
                style={{
                  textAlign: 'left',
                  padding: '9px 10px',
                  borderRadius: 8,
                  border: `1px solid ${
                    selected ? 'rgba(129, 140, 248, 0.7)' : 'var(--border-subtle)'
                  }`,
                  background: selected ? 'rgba(129, 140, 248, 0.1)' : 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 5,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                    <span
                      className="mono"
                      style={{
                        fontSize: 10,
                        fontWeight: 700,
                        color: PRIORITY_COLORS[finding.priority],
                      }}
                    >
                      {finding.priority}
                    </span>
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 700,
                        padding: '1px 6px',
                        borderRadius: 999,
                        background: sevTone.bg,
                        color: sevTone.text,
                        border: `1px solid ${sevTone.border}`,
                      }}
                    >
                      {finding.severity}
                    </span>
                    <span
                      style={{
                        fontSize: 10,
                        padding: '1px 6px',
                        borderRadius: 999,
                        background: catTone.bg,
                        color: catTone.text,
                      }}
                    >
                      {catTone.label}
                    </span>
                  </div>
                  <span className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                    Score {finding.risk_score}
                  </span>
                </div>

                <div style={{ fontWeight: 600, fontSize: 12.5 }}>{finding.title}</div>

                <div
                  className="mono"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 10.5,
                    color: 'var(--text-muted)',
                    flexWrap: 'wrap',
                  }}
                >
                  <span>{finding.rule_id}</span>
                  {finding.cwe && <span>• {finding.cwe}</span>}
                  {finding.line && <span>• L{finding.line}</span>}
                  {finding.endpoint && <span>• {finding.endpoint}</span>}
                  {!finding.endpoint && finding.function && <span>• {finding.function}()</span>}
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Selected Finding Detail & AI Remediation Studio */}
      <div
        style={{
          flex: '1 1 54%',
          minHeight: 220,
          overflowY: 'auto',
          padding: 12,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          background: '#0a0f1c',
        }}
      >
        {!selectedFinding ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 12, textAlign: 'center', marginTop: 24 }}>
            Select a finding above to inspect remediation guidance and generate an AI patch.
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
              <div>
                <div className="mono" style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 2 }}>
                  {selectedFinding.finding_id} • {selectedFinding.rule_id}
                  {selectedFinding.cwe ? ` • ${selectedFinding.cwe}` : ''}
                </div>
                <div style={{ fontSize: 13.5, fontWeight: 700 }}>{selectedFinding.title}</div>
              </div>
              {selectedFinding.line && (
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '4px 8px', fontSize: 11, flexShrink: 0 }}
                  onClick={() => onJumpToLine(selectedFinding.line!)}
                >
                  <Crosshair size={12} />
                  L{selectedFinding.line}
                </button>
              )}
            </div>

            <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
              {selectedFinding.description}
            </div>

            {/* Metadata grid for Security Gaps / Vulnerabilities */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: 6,
                fontSize: 11,
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 7,
                padding: 9,
              }}
            >
              <div>
                <span style={{ color: 'var(--text-muted)' }}>Function: </span>
                <span className="mono">{selectedFinding.function || '<module>'}</span>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)' }}>Confidence: </span>
                <span className="mono">{selectedFinding.confidence}</span>
              </div>
              {selectedFinding.endpoint && (
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>Endpoint: </span>
                  <span className="mono">{selectedFinding.endpoint}</span>
                </div>
              )}
              {selectedFinding.behavior && (
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>Behavior: </span>
                  <span className="mono">{selectedFinding.behavior}</span>
                </div>
              )}
              {selectedFinding.required_mechanism && (
                <div style={{ gridColumn: '1 / -1' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Required Mechanism: </span>
                  <strong style={{ color: '#d8b4fe' }}>
                    {selectedFinding.required_mechanism}
                  </strong>
                </div>
              )}
            </div>

            {/* Recommendation */}
            {(selectedRequirement?.required_action || selectedFinding.recommendation) && (
              <div
                style={{
                  background: 'rgba(16, 185, 129, 0.07)',
                  border: '1px solid rgba(16, 185, 129, 0.25)',
                  borderRadius: 7,
                  padding: 9,
                  fontSize: 11.5,
                }}
              >
                <div style={{ fontWeight: 600, color: '#6ee7b7', marginBottom: 3, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Wrench size={12} />
                  Recommended Action
                </div>
                <div style={{ color: 'var(--text-primary)' }}>
                  {selectedRequirement?.required_action || selectedFinding.recommendation}
                </div>
              </div>
            )}

            {/* AI Remediation Studio */}
            <div
              style={{
                border: '1px solid rgba(129, 140, 248, 0.35)',
                background: 'rgba(15, 23, 42, 0.8)',
                borderRadius: 8,
                padding: 10,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: '#c7d2fe', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Sparkles size={13} color="#818cf8" />
                  AI Patch Studio
                </span>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ padding: '5px 10px', fontSize: 11.5 }}
                  disabled={!ollamaAvailable || remediationLoading}
                  onClick={() => onRequestRemediation(selectedFinding)}
                  title={
                    ollamaAvailable
                      ? `Generate defensive patch using ${aiHealth?.model}`
                      : 'Ollama runtime must be online to generate AI patches'
                  }
                >
                  {remediationLoading ? (
                    <>
                      <RefreshCw size={12} className="spin" />
                      Generating...
                    </>
                  ) : (
                    <>
                      <Bot size={13} />
                      Suggest Patch
                    </>
                  )}
                </button>
              </div>

              {!ollamaAvailable && (
                <div
                  style={{
                    fontSize: 11,
                    color: 'var(--text-secondary)',
                    background: 'var(--bg-canvas)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 6,
                    padding: 8,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <span>
                    Local Ollama ({aiHealth?.model || 'qwen3.5:2b-q8_0'}) is offline. Start Ollama to enable AI patch generation.
                  </span>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '3px 7px', fontSize: 10.5 }}
                    onClick={onRefreshAiHealth}
                  >
                    Re-check
                  </button>
                </div>
              )}

              {remediationError && (
                <div
                  style={{
                    fontSize: 11.5,
                    color: '#fda4af',
                    background: 'rgba(244, 63, 94, 0.1)',
                    border: '1px solid rgba(244, 63, 94, 0.35)',
                    borderRadius: 6,
                    padding: 8,
                  }}
                >
                  {remediationError}
                </div>
              )}

              {activeRemediationMatchesSelected && remediation && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {/* Status + Human Review Warning */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 6,
                      padding: '6px 8px',
                      borderRadius: 6,
                      background:
                        remediation.status === 'ok'
                          ? 'rgba(16, 185, 129, 0.12)'
                          : 'rgba(245, 158, 11, 0.12)',
                      border: `1px solid ${
                        remediation.status === 'ok'
                          ? 'rgba(16, 185, 129, 0.35)'
                          : 'rgba(245, 158, 11, 0.35)'
                      }`,
                      fontSize: 11,
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 600 }}>
                      {remediation.status === 'ok' ? (
                        <CheckCircle2 size={13} color="#34d399" />
                      ) : (
                        <AlertCircle size={13} color="#fbbf24" />
                      )}
                      Status: <span className="mono">{remediation.status}</span>
                    </span>
                    {remediation.review_required && (
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          color: '#fcd34d',
                          background: 'rgba(245, 158, 11, 0.18)',
                          padding: '1px 6px',
                          borderRadius: 999,
                        }}
                      >
                        REVIEW REQUIRED
                      </span>
                    )}
                  </div>

                  {/* Plain-text Explanation */}
                  <div style={{ fontSize: 11.5, color: 'var(--text-primary)', whiteSpace: 'pre-wrap' }}>
                    {remediation.explanation}
                  </div>

                  {remediation.validation && (
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                      Validation: <span className="mono">{remediation.validation.message}</span>
                    </div>
                  )}

                  {remediation.status === 'ok' && (
                    <>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                          Lines {remediation.start_line}–{remediation.end_line}
                        </span>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          style={{ padding: '2px 6px', fontSize: 10.5 }}
                          onClick={() => setShowRawReplacement((p) => !p)}
                        >
                          {showRawReplacement ? 'Show Unified Diff' : 'Show Replacement Snippet'}
                        </button>
                      </div>

                      <pre
                        className="mono"
                        style={{
                          margin: 0,
                          padding: 9,
                          borderRadius: 6,
                          background: 'var(--bg-canvas)',
                          border: '1px solid var(--border-subtle)',
                          fontSize: 11,
                          overflowX: 'auto',
                          color: '#e2e8f0',
                          maxHeight: 200,
                        }}
                      >
                        {showRawReplacement
                          ? remediation.replacement_code
                          : remediation.diff || remediation.replacement_code}
                      </pre>

                      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="btn"
                          onClick={onDiscardPatch}
                          style={{ fontSize: 11.5 }}
                        >
                          Discard
                        </button>
                        <button
                          type="button"
                          className="btn btn-success"
                          onClick={() => onApprovePatch(remediation, selectedFinding)}
                          style={{ fontSize: 11.5 }}
                        >
                          <Check size={13} />
                          Approve, Apply &amp; Re-Analyze
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
