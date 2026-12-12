import { BookOpen, Shield, X } from 'lucide-react';
import type { SecurityRule } from '../types/soteria';
import { SEVERITY_STYLES } from '../utils/severityStyles';

interface RulesModalProps {
  open: boolean;
  rules: SecurityRule[];
  onClose: () => void;
}

export function RulesModal({ open, rules, onClose }: RulesModalProps) {
  if (!open) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(2, 6, 23, 0.78)',
        backdropFilter: 'blur(4px)',
        display: 'grid',
        placeItems: 'center',
        padding: 20,
        zIndex: 100,
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: 'min(820px, 96vw)',
          maxHeight: '85vh',
          background: 'var(--bg-panel)',
          border: '1px solid var(--border-strong)',
          borderRadius: 12,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.65)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-surface)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 14 }}>
            <BookOpen size={16} color="#38bdf8" />
            <span>Soteria Security Knowledge Base ({rules.length} Gap Rules)</span>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose} style={{ padding: 4 }}>
            <X size={16} />
          </button>
        </div>

        <div style={{ overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {rules.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>
              Unable to load rules from backend. Verify the Security Engine is running.
            </div>
          ) : (
            rules.map((rule) => {
              const tone = SEVERITY_STYLES[rule.severity] ?? SEVERITY_STYLES.MEDIUM;
              return (
                <div
                  key={rule.rule_id}
                  style={{
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 8,
                    padding: 12,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: 6,
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span
                        className="mono"
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          padding: '2px 7px',
                          borderRadius: 5,
                          background: 'rgba(168, 85, 247, 0.16)',
                          color: '#d8b4fe',
                          border: '1px solid rgba(168, 85, 247, 0.35)',
                        }}
                      >
                        {rule.rule_id}
                      </span>
                      <span style={{ fontWeight: 600, fontSize: 13 }}>{rule.title}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {rule.cwe}
                      </span>
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          padding: '2px 7px',
                          borderRadius: 999,
                          background: tone.bg,
                          color: tone.text,
                          border: `1px solid ${tone.border}`,
                        }}
                      >
                        {rule.severity}
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 16, fontSize: 11, color: 'var(--text-secondary)', marginBottom: 8 }}>
                    <span>
                      Behavior: <strong className="mono">{rule.behavior}</strong>
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Shield size={11} color="#10b981" />
                      Required Mechanism: <strong>{rule.required_mechanism}</strong>
                    </span>
                  </div>

                  <div style={{ fontSize: 12, color: 'var(--text-primary)', marginBottom: 8 }}>
                    {rule.recommendation}
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
                    <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>Markers:</span>
                    {rule.protection_markers.map((marker) => (
                      <code
                        key={marker}
                        className="mono"
                        style={{
                          fontSize: 10,
                          padding: '1px 6px',
                          borderRadius: 4,
                          background: 'var(--bg-canvas)',
                          border: '1px solid var(--border-subtle)',
                          color: '#7dd3fc',
                        }}
                      >
                        {marker}
                      </code>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
