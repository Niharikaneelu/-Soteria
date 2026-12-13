import type {
  FindingCategory,
  GraphEdgeRelationship,
  GraphNodeType,
  OverallRisk,
  PriorityLevel,
  SeverityLevel,
} from '../types/soteria';

export interface BadgeTone {
  text: string;
  bg: string;
  border: string;
  dot: string;
}

export const SEVERITY_STYLES: Record<SeverityLevel, BadgeTone> = {
  CRITICAL: {
    text: '#fda4af',
    bg: 'rgba(244, 63, 94, 0.16)',
    border: 'rgba(244, 63, 94, 0.45)',
    dot: '#f43f5e',
  },
  HIGH: {
    text: '#fdba74',
    bg: 'rgba(249, 115, 22, 0.16)',
    border: 'rgba(249, 115, 22, 0.45)',
    dot: '#f97316',
  },
  MEDIUM: {
    text: '#fde047',
    bg: 'rgba(234, 179, 8, 0.14)',
    border: 'rgba(234, 179, 8, 0.42)',
    dot: '#eab308',
  },
  LOW: {
    text: '#7dd3fc',
    bg: 'rgba(56, 189, 248, 0.14)',
    border: 'rgba(56, 189, 248, 0.4)',
    dot: '#38bdf8',
  },
  UNDEFINED: {
    text: '#cbd5e1',
    bg: 'rgba(148, 163, 184, 0.14)',
    border: 'rgba(148, 163, 184, 0.35)',
    dot: '#94a3b8',
  },
};

export const OVERALL_RISK_STYLES: Record<OverallRisk, BadgeTone> = {
  CRITICAL: SEVERITY_STYLES.CRITICAL,
  HIGH: SEVERITY_STYLES.HIGH,
  MEDIUM: SEVERITY_STYLES.MEDIUM,
  LOW: SEVERITY_STYLES.LOW,
  NO_FINDINGS: {
    text: '#6ee7b7',
    bg: 'rgba(16, 185, 129, 0.15)',
    border: 'rgba(16, 185, 129, 0.45)',
    dot: '#10b981',
  },
};

export const CATEGORY_STYLES: Record<FindingCategory, BadgeTone & { label: string }> = {
  VULNERABILITY: {
    label: 'Vulnerability',
    text: '#fca5a5',
    bg: 'rgba(239, 68, 68, 0.14)',
    border: 'rgba(239, 68, 68, 0.35)',
    dot: '#ef4444',
  },
  SECURITY_GAP: {
    label: 'Security Gap',
    text: '#d8b4fe',
    bg: 'rgba(168, 85, 247, 0.15)',
    border: 'rgba(168, 85, 247, 0.38)',
    dot: '#a855f7',
  },
};

export const PRIORITY_COLORS: Record<PriorityLevel, string> = {
  P1: '#f43f5e',
  P2: '#f97316',
  P3: '#eab308',
  P4: '#38bdf8',
};

export const NODE_TYPE_STYLES: Record<
  GraphNodeType,
  { color: string; bg: string; border: string; label: string }
> = {
  FILE: {
    color: '#38bdf8',
    bg: '#0c233a',
    border: '#0284c7',
    label: 'File',
  },
  ENDPOINT: {
    color: '#f472b6',
    bg: '#341227',
    border: '#db2777',
    label: 'Endpoint',
  },
  FUNCTION: {
    color: '#818cf8',
    bg: '#1b1d45',
    border: '#6366f1',
    label: 'Function',
  },
  CLASS: {
    color: '#34d399',
    bg: '#0b2b22',
    border: '#10b981',
    label: 'Class',
  },
  IMPORT: {
    color: '#94a3b8',
    bg: '#162033',
    border: '#475569',
    label: 'Import',
  },
  VARIABLE: {
    color: '#fbbf24',
    bg: '#2b200c',
    border: '#d97706',
    label: 'Variable',
  },
  EXTERNAL_CALL: {
    color: '#fb923c',
    bg: '#331a0c',
    border: '#ea580c',
    label: 'External Call',
  },
};

export const EDGE_TYPE_COLORS: Record<GraphEdgeRelationship, string> = {
  IMPORTS: '#475569',
  CONTAINS: '#38bdf8',
  HANDLED_BY: '#ec4899',
  ASSIGNS: '#eab308',
  CALLS: '#f97316',
};
