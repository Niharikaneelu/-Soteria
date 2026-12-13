import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Code2,
  GitBranch,
  GitCompare,
  X,
} from 'lucide-react';
import { CommandBar } from './components/CommandBar';
import { RiskSidebar } from './components/RiskSidebar';
import { CodeEditorPane } from './components/CodeEditorPane';
import { SecurityGraphPane } from './components/SecurityGraphPane';
import { VerificationDiffPane } from './components/VerificationDiffPane';
import { FindingsInspector } from './components/FindingsInspector';
import { RulesModal } from './components/RulesModal';
import {
  ApiError,
  DEFAULT_API_BASE_URL,
  soteriaApi,
  validateFilename,
} from './api/soteriaClient';
import { SAMPLE_FILES, type SampleProjectFile } from './data/sampleFiles';
import { applyRemediationPatch } from './utils/patchUtils';
import type {
  AiHealth,
  AnalysisReport,
  EngineHealth,
  GraphResponse,
  PatchHistoryEntry,
  PriorityLevel,
  RemediationResponse,
  SecurityFinding,
  SecurityRule,
  SeverityLevel,
} from './types/soteria';

type CenterTab = 'editor' | 'graph' | 'verify';

export function App() {
  const [apiBaseUrl, setApiBaseUrl] = useState(DEFAULT_API_BASE_URL);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [activeSampleId, setActiveSampleId] = useState<string | null>(SAMPLE_FILES[0].id);
  const [filename, setFilename] = useState(SAMPLE_FILES[0].filename);
  const [sourceCode, setSourceCode] = useState(SAMPLE_FILES[0].code);
  const [lastAnalyzedCode, setLastAnalyzedCode] = useState<string | null>(null);
  const [includeBandit, setIncludeBandit] = useState(true);

  const [centerTab, setCenterTab] = useState<CenterTab>('editor');
  const [jumpRequest, setJumpRequest] = useState<{ line: number; nonce: number } | null>(null);

  const [engineHealth, setEngineHealth] = useState<EngineHealth | null>(null);
  const [engineError, setEngineError] = useState(false);
  const [aiHealth, setAiHealth] = useState<AiHealth | null>(null);
  const [rules, setRules] = useState<SecurityRule[]>([]);
  const [rulesOpen, setRulesOpen] = useState(false);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [report, setReport] = useState<AnalysisReport | null>(null);
  const [baselineReport, setBaselineReport] = useState<AnalysisReport | null>(null);
  const [baselineSource, setBaselineSource] = useState<string | null>(null);
  const [graph, setGraph] = useState<GraphResponse | null>(null);

  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);
  const [severityFilter, setSeverityFilter] = useState<SeverityLevel | 'ALL'>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<PriorityLevel | 'ALL'>('ALL');

  const [remediation, setRemediation] = useState<RemediationResponse | null>(null);
  const [remediationLoading, setRemediationLoading] = useState(false);
  const [remediationError, setRemediationError] = useState<string | null>(null);
  const [patchHistory, setPatchHistory] = useState<PatchHistoryEntry[]>([]);

  const refreshHealthAndRules = useCallback(async () => {
    try {
      const [healthRes, aiRes, rulesRes] = await Promise.all([
        soteriaApi.getHealth(apiBaseUrl),
        soteriaApi.getAiHealth(apiBaseUrl).catch(() => null),
        soteriaApi.getRules(apiBaseUrl).catch(() => null),
      ]);
      setEngineHealth(healthRes);
      setEngineError(false);
      if (aiRes) setAiHealth(aiRes);
      if (rulesRes) setRules(rulesRes.rules);
    } catch {
      setEngineHealth(null);
      setEngineError(true);
    }
  }, [apiBaseUrl]);

  const runAnalysis = useCallback(
    async (overrideCode?: string, overrideFilename?: string, preserveBaseline = true) => {
      const targetCode = overrideCode ?? sourceCode;
      const targetName = (overrideFilename ?? filename).trim();
      const nameError = validateFilename(targetName);
      if (nameError) {
        setAnalysisError(nameError);
        return;
      }
      if (!targetCode.trim()) {
        setAnalysisError('Source code cannot be empty.');
        return;
      }

      setIsAnalyzing(true);
      setAnalysisError(null);

      try {
        const payload = {
          filename: targetName,
          source_code: targetCode,
          include_bandit: includeBandit,
        };
        const [analyzeRes, graphRes] = await Promise.all([
          soteriaApi.analyzeSource(apiBaseUrl, payload),
          soteriaApi.generateGraph(apiBaseUrl, payload),
        ]);

        setReport(analyzeRes);
        setGraph(graphRes);
        setLastAnalyzedCode(targetCode);
        setEngineError(false);

        if (!preserveBaseline || !baselineReport) {
          setBaselineReport(analyzeRes);
          setBaselineSource(targetCode);
        }

        setSelectedFindingId((prev) => {
          if (prev && analyzeRes.findings.some((f) => f.finding_id === prev)) {
            return prev;
          }
          return analyzeRes.findings[0]?.finding_id ?? null;
        });
      } catch (err) {
        if (err instanceof ApiError) {
          setAnalysisError(err.message);
        } else {
          setAnalysisError(
            `Cannot reach Soteria backend at ${apiBaseUrl}. Ensure uvicorn is running.`
          );
          setEngineError(true);
        }
      } finally {
        setIsAnalyzing(false);
      }
    },
    [apiBaseUrl, baselineReport, filename, includeBandit, sourceCode]
  );

  useEffect(() => {
    void refreshHealthAndRules();
  }, [refreshHealthAndRules]);

  // Run initial analysis automatically on first mount when backend is reachable
  useEffect(() => {
    void runAnalysis(SAMPLE_FILES[0].code, SAMPLE_FILES[0].filename, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectSample = (sample: SampleProjectFile) => {
    setActiveSampleId(sample.id);
    setFilename(sample.filename);
    setSourceCode(sample.code);
    setRemediation(null);
    setRemediationError(null);
    setPatchHistory([]);
    setBaselineReport(null);
    setBaselineSource(null);
    setSeverityFilter('ALL');
    setPriorityFilter('ALL');
    void runAnalysis(sample.code, sample.filename, false);
  };

  const handleUploadFile = (uploadedName: string, content: string) => {
    setActiveSampleId(null);
    setFilename(uploadedName);
    setSourceCode(content);
    setRemediation(null);
    setRemediationError(null);
    setPatchHistory([]);
    setBaselineReport(null);
    setBaselineSource(null);
    void runAnalysis(content, uploadedName, false);
  };

  const handleDownloadSource = () => {
    const blob = new Blob([sourceCode], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || 'app.py';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleResetBaseline = () => {
    if (!baselineSource) return;
    setSourceCode(baselineSource);
    setRemediation(null);
    setRemediationError(null);
    void runAnalysis(baselineSource, filename, true);
  };

  const handleJumpToLine = (line: number) => {
    setCenterTab('editor');
    setJumpRequest({ line, nonce: Date.now() });
  };

  const handleSelectFindingByLine = (line: number) => {
    const match = report?.findings.find((f) => f.line === line);
    if (match) {
      setSelectedFindingId(match.finding_id);
    }
  };

  const handleRequestRemediation = async (finding: SecurityFinding) => {
    setRemediationLoading(true);
    setRemediationError(null);
    try {
      const result = await soteriaApi.requestAiRemediation(apiBaseUrl, {
        filename: filename.trim(),
        source_code: sourceCode,
        finding,
      });
      setRemediation(result);
    } catch (err) {
      setRemediationError(
        err instanceof ApiError ? err.message : 'AI remediation request failed.'
      );
    } finally {
      setRemediationLoading(false);
    }
  };

  const handleApprovePatch = (
    approved: RemediationResponse,
    finding: SecurityFinding
  ) => {
    const result = applyRemediationPatch(sourceCode, approved);
    if (!result.ok) {
      setRemediationError(result.error ?? 'Failed to apply patch.');
      return;
    }

    if (!baselineReport) {
      setBaselineReport(report);
      setBaselineSource(sourceCode);
    }

    setSourceCode(result.updatedSource);
    setRemediation(null);
    setRemediationError(null);
    setPatchHistory((prev) => [
      {
        id: `${Date.now()}-${finding.finding_id}`,
        appliedAt: new Date().toLocaleTimeString(),
        findingId: approved.finding_id,
        ruleId: finding.rule_id,
        title: finding.title,
        startLine: approved.start_line ?? 1,
        endLine: approved.end_line ?? 1,
        diff: approved.diff,
      },
      ...prev,
    ]);

    void runAnalysis(result.updatedSource, filename, true);
  };

  const hasUnsavedEdits =
    lastAnalyzedCode !== null && lastAnalyzedCode !== sourceCode;

  return (
    <div className="ide-shell">
      <CommandBar
        filename={filename}
        onFilenameChange={(next) => {
          setFilename(next);
          setActiveSampleId(null);
        }}
        includeBandit={includeBandit}
        onToggleBandit={setIncludeBandit}
        onAnalyze={() => void runAnalysis()}
        isAnalyzing={isAnalyzing}
        hasUnsavedEdits={hasUnsavedEdits}
        engineHealth={engineHealth}
        engineError={engineError}
        aiHealth={aiHealth}
        onRefreshHealth={() => void refreshHealthAndRules()}
        rulesCount={rules.length}
        onOpenRules={() => setRulesOpen(true)}
        apiBaseUrl={apiBaseUrl}
        onApiBaseUrlChange={(next) => setApiBaseUrl(next)}
      />

      {analysisError && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '7px 14px',
            background: 'rgba(244, 63, 94, 0.14)',
            borderBottom: '1px solid rgba(244, 63, 94, 0.4)',
            color: '#fecdd3',
            fontSize: 12,
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={14} color="#f43f5e" />
            {analysisError}
          </span>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setAnalysisError(null)}
            style={{ padding: 2 }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      <main className={`ide-workbench ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
        <RiskSidebar
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          activeSampleId={activeSampleId}
          onSelectSample={handleSelectSample}
          onUploadFile={handleUploadFile}
          onDownloadSource={handleDownloadSource}
          onResetBaseline={handleResetBaseline}
          canResetBaseline={Boolean(baselineSource && baselineSource !== sourceCode)}
          report={report}
          selectedSeverityFilter={severityFilter}
          onSelectSeverityFilter={setSeverityFilter}
          selectedPriorityFilter={priorityFilter}
          onSelectPriorityFilter={setPriorityFilter}
        />

        {/* Center Workbench: Editor / Application Graph / Verification Diff */}
        <section
          style={{
            display: 'flex',
            flexDirection: 'column',
            minWidth: 0,
            minHeight: 0,
            background: '#090e1a',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0 10px',
              height: 38,
              background: 'var(--bg-panel)',
              borderBottom: '1px solid var(--border-subtle)',
            }}
          >
            <div style={{ display: 'flex', height: '100%', gap: 2 }}>
              <button
                type="button"
                onClick={() => setCenterTab('editor')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '0 12px',
                  background: centerTab === 'editor' ? '#090e1a' : 'transparent',
                  color: centerTab === 'editor' ? '#f8fafc' : 'var(--text-secondary)',
                  border: 'none',
                  borderTop: `2px solid ${
                    centerTab === 'editor' ? '#38bdf8' : 'transparent'
                  }`,
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <Code2 size={14} color={centerTab === 'editor' ? '#38bdf8' : '#64748b'} />
                <span className="mono">{filename}</span>
              </button>

              <button
                type="button"
                onClick={() => setCenterTab('graph')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '0 12px',
                  background: centerTab === 'graph' ? '#070b14' : 'transparent',
                  color: centerTab === 'graph' ? '#f8fafc' : 'var(--text-secondary)',
                  border: 'none',
                  borderTop: `2px solid ${
                    centerTab === 'graph' ? '#a855f7' : 'transparent'
                  }`,
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <GitBranch size={14} color={centerTab === 'graph' ? '#a855f7' : '#64748b'} />
                <span>Security Graph</span>
                {graph && (
                  <span
                    className="mono"
                    style={{
                      fontSize: 10,
                      padding: '1px 5px',
                      borderRadius: 999,
                      background: 'var(--bg-elevated)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {graph.summary.total_nodes}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setCenterTab('verify')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '0 12px',
                  background: centerTab === 'verify' ? '#090e1a' : 'transparent',
                  color: centerTab === 'verify' ? '#f8fafc' : 'var(--text-secondary)',
                  border: 'none',
                  borderTop: `2px solid ${
                    centerTab === 'verify' ? '#10b981' : 'transparent'
                  }`,
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <GitCompare size={14} color={centerTab === 'verify' ? '#10b981' : '#64748b'} />
                <span>Verify &amp; Diff</span>
                {patchHistory.length > 0 && (
                  <span
                    className="mono"
                    style={{
                      fontSize: 10,
                      padding: '1px 5px',
                      borderRadius: 999,
                      background: 'rgba(16, 185, 129, 0.2)',
                      color: '#6ee7b7',
                    }}
                  >
                    {patchHistory.length}
                  </span>
                )}
              </button>
            </div>

            {report && (
              <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                {report.risk_model} • Bandit {report.bandit_enabled ? 'ON' : 'OFF'}
              </span>
            )}
          </div>

          {centerTab === 'editor' && (
            <CodeEditorPane
              code={sourceCode}
              onChange={(next) => setSourceCode(next)}
              findings={report?.findings ?? []}
              selectedFinding={
                report?.findings.find((f) => f.finding_id === selectedFindingId) ?? null
              }
              jumpRequest={jumpRequest}
              onAnalyzeShortcut={() => void runAnalysis()}
              onSelectFindingByLine={handleSelectFindingByLine}
            />
          )}

          {centerTab === 'graph' && (
            <SecurityGraphPane
              graph={graph}
              findings={report?.findings ?? []}
              onJumpToLine={handleJumpToLine}
            />
          )}

          {centerTab === 'verify' && (
            <VerificationDiffPane
              baselineReport={baselineReport}
              currentReport={report}
              patchHistory={patchHistory}
              onSetCurrentAsBaseline={() => {
                setBaselineReport(report);
                setBaselineSource(sourceCode);
              }}
              onJumpToLine={handleJumpToLine}
            />
          )}
        </section>

        <FindingsInspector
          findings={report?.findings ?? []}
          requirements={report?.remediation_requirements ?? []}
          selectedFindingId={selectedFindingId}
          onSelectFinding={(f) => setSelectedFindingId(f.finding_id)}
          onJumpToLine={handleJumpToLine}
          severityFilter={severityFilter}
          priorityFilter={priorityFilter}
          onClearFilters={() => {
            setSeverityFilter('ALL');
            setPriorityFilter('ALL');
          }}
          aiHealth={aiHealth}
          onRefreshAiHealth={() => void refreshHealthAndRules()}
          remediation={remediation}
          remediationLoading={remediationLoading}
          remediationError={remediationError}
          onRequestRemediation={(f) => void handleRequestRemediation(f)}
          onApprovePatch={handleApprovePatch}
          onDiscardPatch={() => {
            setRemediation(null);
            setRemediationError(null);
          }}
        />
      </main>

      <RulesModal
        open={rulesOpen}
        rules={rules}
        onClose={() => setRulesOpen(false)}
      />
    </div>
  );
}

export default App;
