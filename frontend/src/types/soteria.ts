export type SeverityLevel = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'UNDEFINED';
export type PriorityLevel = 'P1' | 'P2' | 'P3' | 'P4';
export type FindingCategory = 'VULNERABILITY' | 'SECURITY_GAP';
export type OverallRisk = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'NO_FINDINGS';

export interface SecurityFinding {
  finding_id: string;
  rule_id: string;
  title: string;
  description: string;
  category: FindingCategory;
  severity: SeverityLevel;
  confidence: string;
  cwe?: string | null;
  file: string;
  line?: number | null;
  function?: string | null;
  recommendation?: string | null;
  source?: string | null;
  detectors?: string[];
  risk_score: number;
  priority: PriorityLevel;
  status: string;
  // Security gap specific fields
  behavior?: string | null;
  required_mechanism?: string | null;
  endpoint?: string | null;
  methods?: string[] | string | null;
}

export interface RemediationRequirement {
  finding_id: string;
  rule_id: string;
  category: FindingCategory;
  title: string;
  cwe?: string | null;
  file: string;
  line?: number | null;
  function?: string | null;
  endpoint?: string | null;
  priority: PriorityLevel;
  risk_score: number;
  required_action?: string | null;
  required_mechanism?: string | null;
  verification_required: boolean;
}

export interface AnalysisSummary {
  total_findings: number;
  vulnerabilities: number;
  security_gaps: number;
  severity_counts: Record<SeverityLevel, number>;
  priority_counts: Record<PriorityLevel, number>;
  highest_risk_score: number;
  overall_risk: OverallRisk;
}

export interface AnalysisReport {
  project: string;
  schema_version: string;
  file: string;
  bandit_enabled: boolean;
  analysis_type: string;
  risk_model: string;
  summary: AnalysisSummary;
  findings: SecurityFinding[];
  remediation_requirements: RemediationRequirement[];
  limitations: string[];
}

export type GraphNodeType =
  | 'FILE'
  | 'IMPORT'
  | 'CLASS'
  | 'FUNCTION'
  | 'ENDPOINT'
  | 'VARIABLE'
  | 'EXTERNAL_CALL';

export type GraphEdgeRelationship =
  | 'IMPORTS'
  | 'CONTAINS'
  | 'HANDLED_BY'
  | 'ASSIGNS'
  | 'CALLS';

export interface GraphNode {
  id: string;
  type: GraphNodeType;
  label: string;
  line?: number;
  end_line?: number;
  module?: string;
  bases?: string[];
  parameters?: string[];
  decorators?: string[];
  is_async?: boolean;
  path?: string;
  methods?: string[] | string;
  value?: string;
  scope?: string;
}

export interface GraphEdge {
  source: string;
  target: string;
  key: number;
  relationship: GraphEdgeRelationship;
  line?: number;
  arguments?: string[];
  keywords?: string[];
}

export interface GraphSummary {
  total_nodes: number;
  total_edges: number;
  node_types: Partial<Record<GraphNodeType, number>>;
  edge_types: Partial<Record<GraphEdgeRelationship, number>>;
}

export interface GraphResponse {
  directed: boolean;
  multigraph: boolean;
  nodes: GraphNode[];
  edges: GraphEdge[];
  summary: GraphSummary;
}

export interface SecurityRule {
  rule_id: string;
  title: string;
  behavior: string;
  required_mechanism: string;
  severity: SeverityLevel;
  confidence: string;
  cwe: string;
  protection_markers: string[];
  recommendation: string;
}

export interface RulesResponse {
  total_rules: number;
  rules: SecurityRule[];
}

export interface EngineHealth {
  status: string;
  service: string;
}

export interface AiHealth {
  status: string;
  service: string;
  api_available: boolean;
  ollama_available: boolean;
  model: string;
  runtime: string;
}

export interface PatchValidation {
  valid: boolean;
  message: string;
  syntax_valid: boolean;
  original_code: string;
  replacement_code: string;
  diff: string;
}

export type RemediationStatus =
  | 'ok'
  | 'insufficient_context'
  | 'validation_failed'
  | 'error';

export interface RemediationResponse {
  status: RemediationStatus;
  finding_id: string | null;
  filename: string;
  start_line: number | null;
  end_line: number | null;
  explanation: string;
  original_code: string;
  replacement_code: string;
  validation: PatchValidation | null;
  diff: string;
  review_required: boolean;
}

export interface SourceRequestPayload {
  filename: string;
  source_code: string;
  include_bandit: boolean;
}

export interface PatchHistoryEntry {
  id: string;
  appliedAt: string;
  findingId: string | null;
  ruleId: string;
  title: string;
  startLine: number;
  endLine: number;
  diff: string;
}
