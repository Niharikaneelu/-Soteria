import { useRef } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  FileCode2,
  FolderOpen,
  RotateCcw,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import type {
  AnalysisReport,
  PriorityLevel,
  SeverityLevel,
} from '../types/soteria';
import { SAMPLE_FILES, type SampleProjectFile } from '../data/sampleFiles';
import {
  OVERALL_RISK_STYLES,
  PRIORITY_COLORS,
  SEVERITY_STYLES,
} from '../utils/severityStyles';

interface RiskSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  activeSampleId: string | null;
  onSelectSample: (sample: SampleProjectFile) => void;
  onUploadFile: (filename: string, content: string) => void;
  onDownloadSource: () => void;
  onResetBaseline: () => void;
  canResetBaseline: boolean;
  report: AnalysisReport | null;
  selectedSeverityFilter: SeverityLevel | 'ALL';
  onSelectSeverityFilter: (sev: SeverityLevel | 'ALL') => void;
  selectedPriorityFilter: PriorityLevel | 'ALL';
  onSelectPriorityFilter: (pri: PriorityLevel | 'ALL') => void;
}

const SEVERITY_ORDER: SeverityLevel[] = [
  'CRITICAL',
  'HIGH',
  'MEDIUM',
  'LOW',
  'UNDEFINED',
];
const PRIORITY_ORDER: PriorityLevel[] = ['P1', 'P2', 'P3', 'P4'];

export function RiskSidebar({
  collapsed,
  onToggleCollapse,
  activeSampleId,
  onSelectSample,
  onUploadFile,
  onDownloadSource,
  onResetBaseline,
  canResetBaseline,
  report,
  selectedSeverityFilter,
  onSelectSeverityFilter,
  selectedPriorityFilter,
  onSelectPriorityFilter,
}: RiskSidebarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (collapsed) {
    return (
      <aside
        style={{
          background: 'var(--bg-panel)',
          borderRight: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          paddingTop: 10,
          gap: 12,
        }}
      >
        <button
          type="button"
          className="btn btn-ghost"
          onClick={onToggleCollapse}
          title="Expand Project & Risk Sidebar"
          style={{ padding: 6 }}
        >
          <ChevronRight size={16} />
        </button>
        <FolderOpen size={16} color="#64748b" />
        <ShieldAlert size={16} color="#64748b" />
      </aside>
    );
  }

  const summary = report?.summary;
  const riskTone = summary
    ? OVERALL_RISK_STYLES[summary.overall_risk]
    : OVERALL_RISK_STYLES.NO_FINDINGS;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const safeName = file.name.endsWith('.py') ? file.name : `${file.name}.py`;
    onUploadFile(safeName, text);
    e.target.value = '';
  };

  return (
    <aside
      style={{
        background: 'var(--bg-panel)',
        borderRight: '1px solid var(--border-subtle)',
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        overflow: 'hidden',
      }}
    >
      <div className="panel-header">
        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <FolderOpen size={13} color="#38bdf8" />
          Workspace &amp; Posture
        </span>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={onToggleCollapse}
          title="Collapse Sidebar"
          style={{ padding: 3 }}
        >
          <ChevronLeft size={15} />
        </button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 14 }}>
        {/* Sample Files + Upload/Export */}
        <section>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 8,
            }}
          >
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Python Targets
            </span>
            <div style={{ display: 'flex', gap: 4 }}>
              <input
                ref={fileInputRef}
                type="file"
                accept=".py,text/x-python"
                style={{ display: 'none' }}
                onChange={handleFileChange}
              />
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: '3px 6px', fontSize: 11 }}
                onClick={() => fileInputRef.current?.click()}
                title="Load local .py file into IDE"
              >
                <Upload size={12} />
                Load
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: '3px 6px', fontSize: 11 }}
                onClick={onDownloadSource}
                title="Download current Python file"
              >
                <Download size={12} />
                Save
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {SAMPLE_FILES.map((sample) => {
              const active = activeSampleId === sample.id;
              return (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => onSelectSample(sample)}
                  style={{
                    textAlign: 'left',
                    padding: '8px 10px',
                    borderRadius: 7,
                    border: `1px solid ${
                      active ? 'rgba(56, 189, 248, 0.5)' : 'var(--border-subtle)'
                    }`,
                    background: active
                      ? 'rgba(56, 189, 248, 0.09)'
                      : 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                    <FileCode2 size={13} color={active ? '#38bdf8' : '#94a3b8'} />
                    <span className="mono" style={{ fontSize: 12, fontWeight: 600 }}>
                      {sample.label}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.35 }}>
                    {sample.description}
                  </div>
                </button>
              );
            })}
          </div>

          {canResetBaseline && (
            <button
              type="button"
              className="btn"
              onClick={onResetBaseline}
              style={{ width: '100%', marginTop: 8, fontSize: 11 }}
            >
              <RotateCcw size={12} />
              Revert to Pre-Patch Baseline
            </button>
          )}
        </section>

        {/* Risk Posture Summary */}
        <section
          style={{
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 8,
            padding: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Risk Posture
            </span>
            {summary && (
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  padding: '2px 7px',
                  borderRadius: 999,
                  color: riskTone.text,
                  background: riskTone.bg,
                  border: `1px solid ${riskTone.border}`,
                }}
              >
                {summary.overall_risk}
              </span>
            )}
          </div>

          {summary ? (
            <>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 8,
                  marginBottom: 12,
                }}
              >
                <div
                  style={{
                    background: 'var(--bg-canvas)',
                    borderRadius: 6,
                    padding: '8px 10px',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>TOTAL FINDINGS</div>
                  <div className="mono" style={{ fontSize: 20, fontWeight: 700 }}>
                    {summary.total_findings}
                  </div>
                </div>
                <div
                  style={{
                    background: 'var(--bg-canvas)',
                    borderRadius: 6,
                    padding: '8px 10px',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>MAX SCORE</div>
                  <div
                    className="mono"
                    style={{ fontSize: 20, fontWeight: 700, color: riskTone.text }}
                  >
                    {summary.highest_risk_score.toFixed(1)}
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>/10</span>
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 11,
                  padding: '6px 8px',
                  borderRadius: 6,
                  background: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                  marginBottom: 12,
                }}
              >
                <span style={{ color: '#fca5a5' }}>
                  Vulnerabilities: <strong>{summary.vulnerabilities}</strong>
                </span>
                <span style={{ color: '#d8b4fe' }}>
                  Security Gaps: <strong>{summary.security_gaps}</strong>
                </span>
              </div>

              {/* Severity Distribution */}
              <div style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-muted)', marginBottom: 6 }}>
                  <span>SEVERITY DISTRIBUTION</span>
                  {selectedSeverityFilter !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => onSelectSeverityFilter('ALL')}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#38bdf8',
                        cursor: 'pointer',
                        padding: 0,
                        fontSize: 10,
                      }}
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {SEVERITY_ORDER.map((sev) => {
                    const count = summary.severity_counts[sev] ?? 0;
                    const pct = summary.total_findings
                      ? Math.round((count / summary.total_findings) * 100)
                      : 0;
                    const tone = SEVERITY_STYLES[sev];
                    const isSelected = selectedSeverityFilter === sev;
                    return (
                      <button
                        key={sev}
                        type="button"
                        onClick={() =>
                          onSelectSeverityFilter(isSelected ? 'ALL' : sev)
                        }
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '68px 1fr 24px',
                          alignItems: 'center',
                          gap: 6,
                          background: isSelected ? 'var(--bg-elevated)' : 'transparent',
                          border: isSelected
                            ? `1px solid ${tone.border}`
                            : '1px solid transparent',
                          borderRadius: 5,
                          padding: '3px 5px',
                          cursor: 'pointer',
                          color: 'var(--text-secondary)',
                          fontSize: 11,
                        }}
                      >
                        <span style={{ textAlign: 'left', color: count > 0 ? tone.text : 'var(--text-muted)', fontWeight: 600, fontSize: 10 }}>
                          {sev}
                        </span>
                        <div
                          style={{
                            height: 6,
                            borderRadius: 999,
                            background: 'var(--bg-canvas)',
                            overflow: 'hidden',
                          }}
                        >
                          <div
                            style={{
                              width: `${pct}%`,
                              height: '100%',
                              background: tone.dot,
                              borderRadius: 999,
                              transition: 'width 0.25s ease',
                            }}
                          />
                        </div>
                        <span className="mono" style={{ textAlign: 'right', fontSize: 11 }}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Priority Distribution */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-muted)', marginBottom: 6 }}>
                  <span>REMEDIATION PRIORITIES</span>
                  {selectedPriorityFilter !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => onSelectPriorityFilter('ALL')}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#38bdf8',
                        cursor: 'pointer',
                        padding: 0,
                        fontSize: 10,
                      }}
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
                  {PRIORITY_ORDER.map((pri) => {
                    const count = summary.priority_counts[pri] ?? 0;
                    const active = selectedPriorityFilter === pri;
                    return (
                      <button
                        key={pri}
                        type="button"
                        onClick={() =>
                          onSelectPriorityFilter(active ? 'ALL' : pri)
                        }
                        style={{
                          padding: '6px 4px',
                          borderRadius: 6,
                          background: active ? 'var(--bg-elevated)' : 'var(--bg-canvas)',
                          border: `1px solid ${
                            active ? PRIORITY_COLORS[pri] : 'var(--border-subtle)'
                          }`,
                          cursor: 'pointer',
                          textAlign: 'center',
                        }}
                      >
                        <div
                          className="mono"
                          style={{ fontSize: 10, fontWeight: 700, color: PRIORITY_COLORS[pri] }}
                        >
                          {pri}
                        </div>
                        <div className="mono" style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>
                          {count}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '8px 0' }}>
              Click <strong>Analyze &amp; Map</strong> to compute risk scores and security posture.
            </div>
          )}
        </section>

        {/* Limitations */}
        {report?.limitations && report.limitations.length > 0 && (
          <section
            style={{
              background: 'rgba(245, 158, 11, 0.06)',
              border: '1px solid rgba(245, 158, 11, 0.25)',
              borderRadius: 8,
              padding: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 600, color: '#fcd34d', marginBottom: 6 }}>
              <AlertTriangle size={13} />
              Analysis Scope &amp; Limitations
            </div>
            <ul style={{ margin: 0, paddingLeft: 16, fontSize: 11, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 3 }}>
              {report.limitations.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </aside>
  );
}
