import { useEffect, useMemo, useRef } from 'react';
import { EditorState, RangeSetBuilder, StateEffect, StateField } from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  GutterMarker,
  gutter,
  keymap,
} from '@codemirror/view';
import { basicSetup } from 'codemirror';
import { python } from '@codemirror/lang-python';
import { oneDark } from '@codemirror/theme-one-dark';
import type { SecurityFinding, SeverityLevel } from '../types/soteria';

interface LineAnnotation {
  line: number;
  severity: SeverityLevel;
  selected: boolean;
}

const setLineAnnotationsEffect = StateEffect.define<LineAnnotation[]>();

const SEVERITY_RANK: Record<SeverityLevel, number> = {
  CRITICAL: 5,
  HIGH: 4,
  MEDIUM: 3,
  LOW: 2,
  UNDEFINED: 1,
};

function lineClassForSeverity(severity: SeverityLevel): string {
  switch (severity) {
    case 'CRITICAL':
      return 'cm-soteria-line-critical';
    case 'HIGH':
      return 'cm-soteria-line-high';
    case 'MEDIUM':
      return 'cm-soteria-line-medium';
    default:
      return 'cm-soteria-line-low';
  }
}

class FindingDotMarker extends GutterMarker {
  severity: SeverityLevel;
  count: number;

  constructor(severity: SeverityLevel, count: number) {
    super();
    this.severity = severity;
    this.count = count;
  }

  override toDOM(): HTMLElement {
    const el = document.createElement('span');
    const sevClass =
      this.severity === 'CRITICAL'
        ? 'cm-soteria-gutter-critical'
        : this.severity === 'HIGH'
          ? 'cm-soteria-gutter-high'
          : this.severity === 'MEDIUM'
            ? 'cm-soteria-gutter-medium'
            : 'cm-soteria-gutter-low';
    el.className = `cm-soteria-gutter-dot ${sevClass}`;
    el.title = `${this.count} finding(s) — ${this.severity}`;
    return el;
  }
}

const lineDecorationsField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(decorations, tr) {
    let next = decorations.map(tr.changes);
    for (const effect of tr.effects) {
      if (effect.is(setLineAnnotationsEffect)) {
        const builder = new RangeSetBuilder<Decoration>();
        const sorted = [...effect.value].sort((a, b) => a.line - b.line);
        for (const item of sorted) {
          if (item.line < 1 || item.line > tr.state.doc.lines) continue;
          const lineInfo = tr.state.doc.line(item.line);
          const classes = [lineClassForSeverity(item.severity)];
          if (item.selected) {
            classes.push('cm-soteria-line-selected');
          }
          builder.add(
            lineInfo.from,
            lineInfo.from,
            Decoration.line({ attributes: { class: classes.join(' ') } })
          );
        }
        next = builder.finish();
      }
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

interface CodeEditorPaneProps {
  code: string;
  onChange: (nextCode: string) => void;
  findings: SecurityFinding[];
  selectedFinding: SecurityFinding | null;
  jumpRequest: { line: number; nonce: number } | null;
  onAnalyzeShortcut: () => void;
  onSelectFindingByLine: (line: number) => void;
}

export function CodeEditorPane({
  code,
  onChange,
  findings,
  selectedFinding,
  jumpRequest,
  onAnalyzeShortcut,
  onSelectFindingByLine,
}: CodeEditorPaneProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const onAnalyzeRef = useRef(onAnalyzeShortcut);
  const onSelectLineRef = useRef(onSelectFindingByLine);

  useEffect(() => {
    onChangeRef.current = onChange;
    onAnalyzeRef.current = onAnalyzeShortcut;
    onSelectLineRef.current = onSelectFindingByLine;
  });

  const lineAnnotations = useMemo<LineAnnotation[]>(() => {
    const byLine = new Map<number, SeverityLevel>();
    for (const f of findings) {
      if (!f.line || f.line < 1) continue;
      const existing = byLine.get(f.line);
      if (!existing || SEVERITY_RANK[f.severity] > SEVERITY_RANK[existing]) {
        byLine.set(f.line, f.severity);
      }
    }

    const selectedLine = selectedFinding?.line ?? null;
    if (selectedLine && !byLine.has(selectedLine)) {
      byLine.set(selectedLine, selectedFinding?.severity ?? 'LOW');
    }

    return Array.from(byLine.entries()).map(([line, severity]) => ({
      line,
      severity,
      selected: selectedLine === line,
    }));
  }, [findings, selectedFinding]);

  const gutterCountByLine = useMemo(() => {
    const counts = new Map<number, { severity: SeverityLevel; count: number }>();
    for (const f of findings) {
      if (!f.line || f.line < 1) continue;
      const prev = counts.get(f.line);
      if (!prev) {
        counts.set(f.line, { severity: f.severity, count: 1 });
      } else {
        counts.set(f.line, {
          severity:
            SEVERITY_RANK[f.severity] > SEVERITY_RANK[prev.severity]
              ? f.severity
              : prev.severity,
          count: prev.count + 1,
        });
      }
    }
    return counts;
  }, [findings]);

  const gutterCountsRef = useRef(gutterCountByLine);
  useEffect(() => {
    gutterCountsRef.current = gutterCountByLine;
  });

  useEffect(() => {
    if (!hostRef.current) return;

    const findingGutter = gutter({
      class: 'cm-soteria-gutter',
      lineMarker(view, line) {
        const lineNumber = view.state.doc.lineAt(line.from).number;
        const info = gutterCountsRef.current.get(lineNumber);
        return info ? new FindingDotMarker(info.severity, info.count) : null;
      },
      domEventHandlers: {
        click(view, line) {
          const lineNumber = view.state.doc.lineAt(line.from).number;
          onSelectLineRef.current(lineNumber);
          return false;
        },
      },
    });

    const state = EditorState.create({
      doc: code,
      extensions: [
        findingGutter,
        basicSetup,
        python(),
        oneDark,
        lineDecorationsField,
        keymap.of([
          {
            key: 'Mod-Enter',
            run: () => {
              onAnalyzeRef.current();
              return true;
            },
          },
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
      ],
    });

    const view = new EditorView({
      state,
      parent: hostRef.current,
    });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Intentionally mount CodeMirror once; external code updates are synced below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync external code changes (e.g., loading sample, applying verified patch, reverting)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const currentDoc = view.state.doc.toString();
    if (currentDoc !== code) {
      view.dispatch({
        changes: { from: 0, to: currentDoc.length, insert: code },
      });
    }
  }, [code]);

  // Sync line highlights whenever findings or selected finding change
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: setLineAnnotationsEffect.of(lineAnnotations),
    });
  }, [lineAnnotations, code]);

  // Scroll & focus requested line
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !jumpRequest) return;
    const clampedLine = Math.max(1, Math.min(jumpRequest.line, view.state.doc.lines));
    const lineInfo = view.state.doc.line(clampedLine);
    view.dispatch({
      selection: { anchor: lineInfo.from },
      effects: EditorView.scrollIntoView(lineInfo.from, { y: 'center' }),
    });
    view.focus();
  }, [jumpRequest]);

  const lineCount = useMemo(() => code.split('\n').length, [code]);
  const annotatedLineCount = useMemo(
    () => new Set(findings.map((f) => f.line).filter(Boolean)).size,
    [findings]
  );

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        minHeight: 0,
        background: '#090e1a',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '6px 14px',
          background: '#0b1120',
          borderBottom: '1px solid var(--border-subtle)',
          fontSize: 11,
          color: 'var(--text-secondary)',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span className="mono">{lineCount} lines</span>
          <span>•</span>
          <span>
            <strong style={{ color: annotatedLineCount > 0 ? '#fda4af' : '#6ee7b7' }}>
              {annotatedLineCount}
            </strong>{' '}
            flagged line(s)
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 11 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 7, height: 7, borderRadius: 99, background: '#f43f5e' }} />
            Critical
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 7, height: 7, borderRadius: 99, background: '#f97316' }} />
            High
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 7, height: 7, borderRadius: 99, background: '#eab308' }} />
            Medium
          </span>
          <span style={{ color: 'var(--text-muted)' }}>Ctrl+Enter to analyze</span>
        </div>
      </div>

      <div ref={hostRef} style={{ flex: 1, minHeight: 0, overflow: 'hidden' }} />
    </div>
  );
}
