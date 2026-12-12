import type { AnalysisReport, RemediationResponse, SecurityFinding } from '../types/soteria';

export interface ApplyPatchResult {
  ok: boolean;
  updatedSource: string;
  error?: string;
}

/**
 * Safely splices a validated AI replacement snippet into source code.
 * Normalizes line endings during matching and preserves the file's original
 * line-ending convention. Never mutates anything unless exact lines match.
 */
export function applyRemediationPatch(
  sourceCode: string,
  remediation: RemediationResponse
): ApplyPatchResult {
  if (remediation.status !== 'ok' || !remediation.replacement_code.trim()) {
    return {
      ok: false,
      updatedSource: sourceCode,
      error: 'Only validated patches with status "ok" can be applied.',
    };
  }

  const startLine = remediation.start_line;
  const endLine = remediation.end_line;

  if (!startLine || !endLine || startLine < 1 || endLine < startLine) {
    return {
      ok: false,
      updatedSource: sourceCode,
      error: 'Remediation payload is missing valid start/end line bounds.',
    };
  }

  const lineEnding = sourceCode.includes('\r\n') ? '\r\n' : '\n';
  const normalizedSource = sourceCode.replace(/\r\n/g, '\n');
  const lines = normalizedSource.split('\n');

  if (endLine > lines.length) {
    return {
      ok: false,
      updatedSource: sourceCode,
      error: `Patch line range (${startLine}-${endLine}) exceeds current buffer length (${lines.length} lines).`,
    };
  }

  const targetSlice = lines.slice(startLine - 1, endLine).join('\n');
  const expectedOriginal = remediation.original_code.replace(/\r\n/g, '\n');

  if (expectedOriginal && targetSlice.trimEnd() !== expectedOriginal.trimEnd()) {
    return {
      ok: false,
      updatedSource: sourceCode,
      error:
        'Editor buffer has changed since the patch was generated. Re-analyze and generate a fresh suggestion.',
    };
  }

  const replacementLines = remediation.replacement_code
    .replace(/\r\n/g, '\n')
    .replace(/\n+$/, '')
    .split('\n');

  const updatedLines = [
    ...lines.slice(0, startLine - 1),
    ...replacementLines,
    ...lines.slice(endLine),
  ];

  return {
    ok: true,
    updatedSource: updatedLines.join(lineEnding),
  };
}

/**
 * Semantic fingerprint for comparing findings across edits even when line
 * numbers shift (per docs/api_contract.md Section 6: do not rely exclusively
 * on finding_id when comparing original and modified reports).
 */
export function getFindingSemanticKey(finding: SecurityFinding): string {
  return [
    finding.rule_id || '',
    finding.category || '',
    finding.function || '',
    finding.endpoint || '',
    finding.cwe || '',
  ].join('|');
}

export interface ReportComparison {
  resolved: SecurityFinding[];
  remaining: Array<{
    baseline: SecurityFinding;
    current: SecurityFinding;
  }>;
  introduced: SecurityFinding[];
  totalDelta: number;
  highestScoreDelta: number;
}

export function compareReports(
  baseline: AnalysisReport,
  current: AnalysisReport
): ReportComparison {
  const remaining: Array<{ baseline: SecurityFinding; current: SecurityFinding }> = [];
  const usedCurrentIndices = new Set<number>();

  // First pass: exact finding_id match
  const resolvedCandidates: SecurityFinding[] = [];
  for (const baseFinding of baseline.findings) {
    const exactIdx = current.findings.findIndex(
      (curr, idx) => !usedCurrentIndices.has(idx) && curr.finding_id === baseFinding.finding_id
    );
    if (exactIdx !== -1) {
      usedCurrentIndices.add(exactIdx);
      remaining.push({ baseline: baseFinding, current: current.findings[exactIdx] });
    } else {
      resolvedCandidates.push(baseFinding);
    }
  }

  // Second pass: semantic match (rule + category + function + endpoint + cwe)
  const resolved: SecurityFinding[] = [];
  for (const baseFinding of resolvedCandidates) {
    const baseKey = getFindingSemanticKey(baseFinding);
    const semanticIdx = current.findings.findIndex(
      (curr, idx) => !usedCurrentIndices.has(idx) && getFindingSemanticKey(curr) === baseKey
    );
    if (semanticIdx !== -1) {
      usedCurrentIndices.add(semanticIdx);
      remaining.push({ baseline: baseFinding, current: current.findings[semanticIdx] });
    } else {
      resolved.push(baseFinding);
    }
  }

  const introduced = current.findings.filter((_, idx) => !usedCurrentIndices.has(idx));

  return {
    resolved,
    remaining,
    introduced,
    totalDelta: current.summary.total_findings - baseline.summary.total_findings,
    highestScoreDelta: Number(
      (current.summary.highest_risk_score - baseline.summary.highest_risk_score).toFixed(2)
    ),
  };
}
