import { describe, expect, it } from 'vitest';
import { applyRemediationPatch, compareReports } from './patchUtils';
import type { AnalysisReport, RemediationResponse, SecurityFinding } from '../types/soteria';
import { validateFilename } from '../api/soteriaClient';

const makeFinding = (overrides: Partial<SecurityFinding>): SecurityFinding => ({
  finding_id: 'SOT-1',
  rule_id: 'SOT002',
  title: 'Potential SQL injection',
  description: 'String interpolation in SQL',
  category: 'VULNERABILITY',
  severity: 'HIGH',
  confidence: 'HIGH',
  cwe: 'CWE-89',
  file: 'app.py',
  line: 3,
  function: 'login',
  risk_score: 8,
  priority: 'P2',
  status: 'REVIEW_REQUIRED',
  ...overrides,
});

const makeReport = (findings: SecurityFinding[]): AnalysisReport => ({
  project: 'Soteria',
  schema_version: '1.0',
  file: 'app.py',
  bandit_enabled: false,
  analysis_type: 'STATIC_SECURITY_ANALYSIS',
  risk_model: 'SOTERIA_HEURISTIC_V1',
  summary: {
    total_findings: findings.length,
    vulnerabilities: findings.filter((f) => f.category === 'VULNERABILITY').length,
    security_gaps: findings.filter((f) => f.category === 'SECURITY_GAP').length,
    severity_counts: {
      CRITICAL: 0,
      HIGH: findings.length,
      MEDIUM: 0,
      LOW: 0,
      UNDEFINED: 0,
    },
    priority_counts: { P1: 0, P2: findings.length, P3: 0, P4: 0 },
    highest_risk_score: findings.reduce((max, f) => Math.max(max, f.risk_score), 0),
    overall_risk: findings.length ? 'HIGH' : 'NO_FINDINGS',
  },
  findings,
  remediation_requirements: [],
  limitations: [],
});

describe('validateFilename', () => {
  it('accepts simple python filenames', () => {
    expect(validateFilename('sample_app.py')).toBeNull();
    expect(validateFilename('app-v1.py')).toBeNull();
  });

  it('rejects paths and non-python filenames', () => {
    expect(validateFilename('backend/app.py')).not.toBeNull();
    expect(validateFilename('script.js')).not.toBeNull();
  });
});

describe('applyRemediationPatch', () => {
  it('splices replacement code across matching line bounds', () => {
    const src = [
      'def find_user(conn, name):',
      '    q = f"SELECT * FROM users WHERE name = \'{name}\'"',
      '    return conn.execute(q).fetchone()',
    ].join('\n');

    const remediation: RemediationResponse = {
      status: 'ok',
      finding_id: 'SOT-1',
      filename: 'app.py',
      start_line: 1,
      end_line: 3,
      explanation: 'Use parameterized SQL',
      original_code: src,
      replacement_code: [
        'def find_user(conn, name):',
        '    return conn.execute("SELECT * FROM users WHERE name = ?", (name,)).fetchone()',
      ].join('\n'),
      validation: null,
      diff: '',
      review_required: true,
    };

    const result = applyRemediationPatch(src, remediation);
    expect(result.ok).toBe(true);
    expect(result.updatedSource).toContain('WHERE name = ?');
    expect(result.updatedSource).not.toContain('{name}');
  });

  it('rejects patch when editor content diverged from original_code', () => {
    const remediation: RemediationResponse = {
      status: 'ok',
      finding_id: 'SOT-1',
      filename: 'app.py',
      start_line: 1,
      end_line: 1,
      explanation: 'Fix',
      original_code: 'x = "old"',
      replacement_code: 'x = os.environ.get("X")',
      validation: null,
      diff: '',
      review_required: true,
    };

    const result = applyRemediationPatch('x = "edited"', remediation);
    expect(result.ok).toBe(false);
    expect(result.error).toContain('changed');
  });
});

describe('compareReports', () => {
  it('tracks resolved and remaining findings even when line numbers shift', () => {
    const sqli = makeFinding({ finding_id: 'SOT-1', rule_id: 'SOT002', line: 10 });
    const gap = makeFinding({
      finding_id: 'SOT-2',
      rule_id: 'GAP002',
      category: 'SECURITY_GAP',
      function: 'admin',
      endpoint: '/admin',
      line: 25,
    });

    const baseline = makeReport([sqli, gap]);
    const shiftedGap = makeFinding({
      finding_id: 'SOT-2-SHIFTED',
      rule_id: 'GAP002',
      category: 'SECURITY_GAP',
      function: 'admin',
      endpoint: '/admin',
      line: 28,
    });
    const current = makeReport([shiftedGap]);

    const diff = compareReports(baseline, current);
    expect(diff.resolved).toHaveLength(1);
    expect(diff.resolved[0].rule_id).toBe('SOT002');
    expect(diff.remaining).toHaveLength(1);
    expect(diff.introduced).toHaveLength(0);
    expect(diff.totalDelta).toBe(-1);
  });
});
