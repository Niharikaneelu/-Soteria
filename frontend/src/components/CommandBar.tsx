import { useState } from 'react';
import {
  Activity,
  BookOpen,
  Bot,
  Play,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { AiHealth, EngineHealth } from '../types/soteria';
import { DEFAULT_API_BASE_URL, validateFilename } from '../api/soteriaClient';

interface CommandBarProps {
  filename: string;
  onFilenameChange: (name: string) => void;
  includeBandit: boolean;
  onToggleBandit: (next: boolean) => void;
  onAnalyze: () => void;
  isAnalyzing: boolean;
  hasUnsavedEdits: boolean;
  engineHealth: EngineHealth | null;
  engineError: boolean;
  aiHealth: AiHealth | null;
  onRefreshHealth: () => void;
  rulesCount: number;
  onOpenRules: () => void;
  apiBaseUrl: string;
  onApiBaseUrlChange: (url: string) => void;
}

export function CommandBar({
  filename,
  onFilenameChange,
  includeBandit,
  onToggleBandit,
  onAnalyze,
  isAnalyzing,
  hasUnsavedEdits,
  engineHealth,
  engineError,
  aiHealth,
  onRefreshHealth,
  rulesCount,
  onOpenRules,
  apiBaseUrl,
  onApiBaseUrlChange,
}: CommandBarProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draftUrl, setDraftUrl] = useState(apiBaseUrl);

  const filenameError = validateFilename(filename);
  const engineOnline = Boolean(engineHealth && !engineError);
  const ollamaReady = Boolean(aiHealth?.ollama_available);

  return (
    <header
      style={{
        height: 52,
        background: 'var(--bg-panel)',
        borderBottom: '1px solid var(--border-subtle)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 14px',
        gap: 12,
        position: 'relative',
        zIndex: 30,
      }}
    >
      {/* Brand + Active File */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div
            style={{
              width: 30,
              height: 30,
              borderRadius: 8,
              background: 'linear-gradient(135deg, #0ea5e9, #6366f1)',
              display: 'grid',
              placeItems: 'center',
              boxShadow: '0 0 18px rgba(56, 189, 248, 0.25)',
            }}
          >
            <ShieldCheck size={17} color="#fff" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontWeight: 700, fontSize: 14, letterSpacing: '-0.01em' }}>
                Soteria
              </span>
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  padding: '1px 6px',
                  borderRadius: 999,
                  background: 'rgba(56, 189, 248, 0.14)',
                  color: '#7dd3fc',
                  border: '1px solid rgba(56, 189, 248, 0.35)',
                }}
              >
                SECURITY IDE
              </span>
            </div>
          </div>
        </div>

        <div
          style={{
            height: 22,
            width: 1,
            background: 'var(--border-subtle)',
          }}
        />

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <label
            htmlFor="soteria-filename-input"
            style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 500 }}
          >
            File
          </label>
          <input
            id="soteria-filename-input"
            type="text"
            value={filename}
            onChange={(e) => onFilenameChange(e.target.value)}
            spellCheck={false}
            title={filenameError ?? 'Logical Python filename'}
            className="mono"
            style={{
              width: 170,
              padding: '4px 8px',
              borderRadius: 6,
              fontSize: 12,
              background: 'var(--bg-canvas)',
              color: 'var(--text-primary)',
              border: `1px solid ${
                filenameError ? 'rgba(244, 63, 94, 0.7)' : 'var(--border-strong)'
              }`,
              outline: 'none',
            }}
          />
          {hasUnsavedEdits && (
            <span
              title="Editor content changed since last analysis"
              style={{
                fontSize: 10,
                fontWeight: 600,
                padding: '2px 6px',
                borderRadius: 4,
                background: 'rgba(245, 158, 11, 0.16)',
                color: '#fcd34d',
                border: '1px solid rgba(245, 158, 11, 0.35)',
              }}
            >
              Modified
            </span>
          )}
        </div>
      </div>

      {/* Primary Analysis Controls */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '4px 9px',
            borderRadius: 6,
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
            cursor: 'pointer',
            fontSize: 12,
            color: includeBandit ? 'var(--text-primary)' : 'var(--text-secondary)',
          }}
          title="Include Bandit SAST checks alongside Soteria custom & graph gap rules"
        >
          <input
            type="checkbox"
            checked={includeBandit}
            onChange={(e) => onToggleBandit(e.target.checked)}
            style={{ accentColor: '#38bdf8', cursor: 'pointer' }}
          />
          <span>Bandit SAST</span>
        </label>

        <button
          type="button"
          className="btn btn-primary"
          onClick={onAnalyze}
          disabled={isAnalyzing || Boolean(filenameError)}
          title="Run Security Analysis & Graph Builder (Ctrl+Enter)"
        >
          {isAnalyzing ? (
            <>
              <RefreshCw size={14} className="spin" />
              <span>Analyzing...</span>
            </>
          ) : (
            <>
              <Play size={14} />
              <span>Analyze &amp; Map</span>
            </>
          )}
        </button>
      </div>

      {/* Status Pills & Utilities */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button
          type="button"
          onClick={onRefreshHealth}
          title="Click to re-check Engine and Ollama health"
          className="btn"
          style={{
            padding: '4px 9px',
            fontSize: 11,
            background: 'var(--bg-surface)',
            borderColor: engineOnline ? 'rgba(16, 185, 129, 0.35)' : 'rgba(244, 63, 94, 0.45)',
          }}
        >
          <Activity size={13} color={engineOnline ? '#10b981' : '#f43f5e'} />
          <span style={{ color: engineOnline ? '#6ee7b7' : '#fda4af' }}>
            Engine: {engineOnline ? 'Online' : 'Offline'}
          </span>
        </button>

        <button
          type="button"
          onClick={onRefreshHealth}
          title={
            aiHealth
              ? `AI Router: ${aiHealth.api_available ? 'Ready' : 'Down'} | Model: ${aiHealth.model} (${aiHealth.runtime})`
              : 'AI Engine health unavailable'
          }
          className="btn"
          style={{
            padding: '4px 9px',
            fontSize: 11,
            background: 'var(--bg-surface)',
            borderColor: ollamaReady
              ? 'rgba(129, 140, 248, 0.45)'
              : 'rgba(148, 163, 184, 0.25)',
          }}
        >
          <Bot size={13} color={ollamaReady ? '#818cf8' : '#64748b'} />
          <span style={{ color: ollamaReady ? '#c7d2fe' : 'var(--text-secondary)' }}>
            Ollama: {ollamaReady ? aiHealth?.model : 'Offline'}
          </span>
        </button>

        <button
          type="button"
          className="btn"
          onClick={onOpenRules}
          title="View Security Gap Knowledge Base Rules"
          style={{ padding: '4px 9px', fontSize: 11 }}
        >
          <BookOpen size={13} color="#38bdf8" />
          <span>{rulesCount || 5} Rules</span>
        </button>

        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            setDraftUrl(apiBaseUrl);
            setSettingsOpen((prev) => !prev);
          }}
          title="Backend API Settings"
          style={{ padding: '5px 7px' }}
        >
          <Settings size={15} />
        </button>
      </div>

      {settingsOpen && (
        <div
          style={{
            position: 'absolute',
            top: 56,
            right: 14,
            width: 340,
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-strong)',
            borderRadius: 10,
            padding: 14,
            boxShadow: '0 20px 40px rgba(0, 0, 0, 0.5)',
            zIndex: 50,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 8,
            }}
          >
            <span style={{ fontWeight: 600, fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={13} color="#38bdf8" />
              Backend Endpoint
            </span>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ padding: '2px 6px', fontSize: 11 }}
              onClick={() => setDraftUrl(DEFAULT_API_BASE_URL)}
            >
              Reset Default
            </button>
          </div>
          <input
            type="text"
            value={draftUrl}
            onChange={(e) => setDraftUrl(e.target.value)}
            className="mono"
            style={{
              width: '100%',
              padding: '6px 8px',
              borderRadius: 6,
              background: 'var(--bg-canvas)',
              border: '1px solid var(--border-strong)',
              color: 'var(--text-primary)',
              fontSize: 12,
              marginBottom: 10,
            }}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button
              type="button"
              className="btn"
              onClick={() => setSettingsOpen(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                onApiBaseUrlChange(draftUrl.trim() || DEFAULT_API_BASE_URL);
                setSettingsOpen(false);
              }}
            >
              Save URL
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
