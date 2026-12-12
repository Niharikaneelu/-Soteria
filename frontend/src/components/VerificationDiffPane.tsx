import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  GitCompare,
  ShieldCheck,
} from 'lucide-react';
import type { AnalysisReport, PatchHistoryEntry } from '../types/soteria';
import { compareReports } from '../utils/patchUtils';
import { SEVERITY_STYLES } from '../utils/severityStyles';

interface VerificationDiffPaneProps {
  baselineReport: AnalysisReport | null;
  currentReport: AnalysisReport | null;
  patchHistory: PatchHistoryEntry[];
  onSetCurrentAsBaseline: () => void;
  onJumpToLine: (line: number) => void;
}

export function VerificationDiffPane({
  baselineReport,
  currentReport,
  patchHistory,
  onSetCurrentAsBaseline,
  onJumpToLine,
}: VerificationDiffPaneProps) {
  if (!baselineReport || !currentReport) {
    return (
      <div
        style={{
          flex: 1,
          display: 'grid',
          placeItems: 'center',
          padding: 32,
          color: 'var(--text-muted)',
          textAlign: 'center',
        }}
      >
        <div>
          <GitCompare size={32} style={{ marginBottom: 10, opacity: 0.6 }} />
          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>
            Verification &amp; Delta Tracking
          </div>
          <div style={{ fontSize: 12, maxWidth: 420 }}>
            Run an initial analysis to establish a baseline. When you review and apply patches or edit code, re-analysis compares resolved, persistent, and newly introduced findings here.
          </div>
        </div>
      </div>
    );
  }

  const comparison = compareReports(baselineReport, currentReport);

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Verification Guardrail Notice */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 12,
          padding: 12,
          borderRadius: 8,
          background: 'rgba(56, 189, 248, 0.08)',
          border: '1px solid rgba(56, 189, 248, 0.3)',
        }}
      >
        <div style={{ display: 'flex', gap: 10 }}>
          <ShieldCheck size={18} color="#38bdf8" style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ fontSize: 12 }}>
            <div style={{ fontWeight: 600, color: '#bae6fd', marginBottom: 2 }}>
              Independent Verification Required
            </div>
            <div style={{ color: 'var(--text-secondary)' }}>
              Findings are matched across edits by both ID and semantic behavior (rule, function, endpoint, CWE). A missing finding alone does not prove complete remediation—run security and regression tests before accepting changes.
            </div>
          </div>
        </div>
        <button
          type="button"
          className="btn"
          onClick={onSetCurrentAsBaseline}
          style={{ flexShrink: 0, fontSize: 11 }}
        >
          Lock Current as Baseline
        </button>
      </div>

      {/* Baseline -> Current Scoreboard */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          gap: 10,
        }}
      >
        <div
          style={{
            padding: 12,
            borderRadius: 8,
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 4 }}>
            TOTAL FINDINGS DELTA
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="mono" style={{ fontSize: 18, fontWeight: 700 }}>
              {baselineReport.summary.total_findings}
            </span>
            <ArrowRight size={14} color="#64748b" />
            <span className="mono" style={{ fontSize: 18, fontWeight: 700 }}>
              {currentReport.summary.total_findings}
            </span>
            <span
              className="mono"
              style={{
                fontSize: 11,
                fontWeight: 700,
                padding: '1px 6px',
                borderRadius: 999,
                background:
                  comparison.totalDelta <= 0
                    ? 'rgba(16, 185, 129, 0.16)'
                    : 'rgba(244, 63, 94, 0.16)',
                color: comparison.totalDelta <= 0 ? '#6ee7b7' : '#fda4af',
              }}
            >
              {comparison.totalDelta > 0 ? `+${comparison.totalDelta}` : comparison.totalDelta}
            </span>
          </div>
        </div>

        <div
          style={{
            padding: 12,
            borderRadius: 8,
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 4 }}>
            RESOLVED / REMAINING
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span className="mono" style={{ fontSize: 16, fontWeight: 700, color: '#6ee7b7' }}>
              -{comparison.resolved.length} resolved
            </span>
            <span className="mono" style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              {comparison.remaining.length} open
            </span>
          </div>
        </div>

        <div
          style={{
            padding: 12,
            borderRadius: 8,
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 4 }}>
            HIGHEST RISK SCORE
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="mono" style={{ fontSize: 18, fontWeight: 700 }}>
              {baselineReport.summary.highest_risk_score.toFixed(1)}
            </span>
            <ArrowRight size={14} color="#64748b" />
            <span className="mono" style={{ fontSize: 18, fontWeight: 700 }}>
              {currentReport.summary.highest_risk_score.toFixed(1)}
            </span>
          </div>
        </div>
      </div>

      {/* Resolved Findings */}
      <section>
        <div style={{ fontSize: 12, fontWeight: 600, color: '#6ee7b7', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
          <CheckCircle2 size={14} />
          No Longer Triggered ({comparison.resolved.length})
        </div>
        {comparison.resolved.length === 0 ? (
          <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '8px 10px', background: 'var(--bg-surface)', borderRadius: 6 }}>
            No baseline findings have been resolved yet.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {comparison.resolved.map((f) => (
              <div
                key={f.finding_id}
                style={{
                  padding: '8px 10px',
                  borderRadius: 7,
                  background: 'rgba(16, 185, 129, 0.08)',
                  border: '1px solid rgba(16, 185, 129, 0.25)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <span className="mono" style={{ fontSize: 11, color: '#6ee7b7', marginRight: 8 }}>
                    {f.rule_id}
                  </span>
                  <span style={{ fontWeight: 600 }}>{f.title}</span>
                </div>
                <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Line {f.line ?? '-'}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Newly Introduced Findings */}
      {comparison.introduced.length > 0 && (
        <section>
          <div style={{ fontSize: 12, fontWeight: 600, color: '#fda4af', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
            <AlertTriangle size={14} />
            Newly Introduced Findings ({comparison.introduced.length})
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {comparison.introduced.map((f) => {
              const tone = SEVERITY_STYLES[f.severity];
              return (
                <div
                  key={f.finding_id}
                  onClick={() => f.line && onJumpToLine(f.line)}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 7,
                    background: tone.bg,
                    border: `1px solid ${tone.border}`,
                    cursor: f.line ? 'pointer' : 'default',
                    display: 'flex',
                    justifyContent: 'space-between',
                  }}
                >
                  <div>
                    <span className="mono" style={{ fontSize: 11, color: tone.text, marginRight: 8 }}>
                      {f.rule_id} ({f.severity})
                    </span>
                    <span style={{ fontWeight: 600 }}>{f.title}</span>
                  </div>
                  <span className="mono" style={{ fontSize: 11 }}>
                    Line {f.line ?? '-'}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Applied Patch Log */}
      <section>
        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>
          Applied Patch History ({patchHistory.length})
        </div>
        {patchHistory.length === 0 ? (
          <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '8px 10px', background: 'var(--bg-surface)', borderRadius: 6 }}>
            No AI patches have been approved and applied in this session.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {patchHistory.map((entry) => (
              <div
                key={entry.id}
                style={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 8,
                  padding: 10,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: 11 }}>
                  <span>
                    <strong className="mono" style={{ color: '#38bdf8', marginRight: 6 }}>
                      {entry.ruleId}
                    </strong>
                    {entry.title}
                  </span>
                  <span className="mono" style={{ color: 'var(--text-muted)' }}>
                    L{entry.startLine}–{entry.endLine} • {entry.appliedAt}
                  </span>
                </div>
                <pre
                  className="mono"
                  style={{
                    margin: 0,
                    padding: 8,
                    borderRadius: 6,
                    background: 'var(--bg-canvas)',
                    fontSize: 11,
                    overflowX: 'auto',
                    color: '#cbd5e1',
                  }}
                >
                  {entry.diff}
                </pre>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
