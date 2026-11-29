'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Editor, { type Monaco, type OnMount } from '@monaco-editor/react';
import { useTheme } from 'next-themes';
import { hslTripletToHex, type BodyLanguage } from './logic';

type ThemeMode = 'light' | 'dark';

const THEME_NAME: Record<ThemeMode, string> = {
  light: 'moqa-light',
  dark: 'moqa-dark',
};

/**
 * Themes Monaco from the design tokens. The colours are read from the live CSS
 * custom properties, so the editor follows the tokens in both themes instead of
 * keeping a second palette. If a token cannot be read the stock `vs` /
 * `vs-dark` theme (already applied through the `theme` prop) simply stays.
 */
function applyInstrumentTheme(monaco: Monaco, mode: ThemeMode) {
  const styles = getComputedStyle(document.documentElement);
  const token = (name: string, alpha?: number) =>
    hslTripletToHex(styles.getPropertyValue(name), alpha);

  const background = token('--panel');
  const foreground = token('--foreground');
  if (!background || !foreground) return;

  const rule = (scope: string, name: string) => {
    const colour = token(name);
    return colour ? [{ token: scope, foreground: colour.slice(1) }] : [];
  };

  const colors: Record<string, string> = {
    'editor.background': background,
    'editor.foreground': foreground,
    'editorGutter.background': background,
    'editor.lineHighlightBackground': background,
    'editor.lineHighlightBorder': background,
    'scrollbar.shadow': background,
    'editorWidget.background': token('--elevated') ?? background,
  };
  const optional: Array<[string, string | null]> = [
    ['editor.selectionBackground', token('--accent', 0.24)],
    ['editor.inactiveSelectionBackground', token('--accent', 0.14)],
    ['editorCursor.foreground', token('--accent')],
    ['editorIndentGuide.background1', token('--border')],
    ['editorBracketMatch.border', token('--border-strong')],
    ['editorBracketMatch.background', token('--inset')],
    ['scrollbarSlider.background', token('--border-strong', 0.7)],
    ['scrollbarSlider.hoverBackground', token('--muted-foreground', 0.5)],
    ['scrollbarSlider.activeBackground', token('--muted-foreground', 0.6)],
    ['focusBorder', token('--ring')],
    ['editorBracketHighlight.unexpectedBracket.foreground', token('--danger-fg')],
  ];
  // Rainbow brackets are colour without meaning: every nesting level is the
  // same quiet punctuation colour, and the values keep the colour.
  const punctuation = token('--muted-foreground');
  [1, 2, 3, 4, 5, 6].forEach((level) => {
    optional.push([`editorBracketHighlight.foreground${level}`, punctuation]);
  });
  optional.forEach(([key, value]) => {
    if (value) colors[key] = value;
  });

  monaco.editor.defineTheme(THEME_NAME[mode], {
    base: mode === 'dark' ? 'vs-dark' : 'vs',
    inherit: true,
    rules: [
      // Keys stay ink; values carry the colour, from the data-encoding tokens.
      ...rule('string.key.json', '--foreground'),
      ...rule('string.value.json', '--post-fg'),
      ...rule('number.json', '--put-fg'),
      ...rule('keyword.json', '--patch-fg'),
      ...rule('delimiter', '--muted-foreground'),
      ...rule('tag.xml', '--get-fg'),
      ...rule('metatag.xml', '--muted-foreground'),
      ...rule('attribute.name.xml', '--patch-fg'),
      ...rule('attribute.value.xml', '--post-fg'),
      ...rule('delimiter.xml', '--muted-foreground'),
      ...rule('comment', '--muted-foreground'),
    ],
    colors,
  });
  monaco.editor.setTheme(THEME_NAME[mode]);
}

function monoFontFamily(): string {
  const declared = getComputedStyle(document.body).getPropertyValue('--font-mono').trim();
  return [declared, 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace']
    .filter(Boolean)
    .join(', ');
}

/** Shown while Monaco loads from its CDN — and for good if it never does. */
function PlainBody({ value }: { value: string }) {
  return (
    <pre
      tabIndex={0}
      aria-label="Request body"
      className="mono h-full w-full self-stretch overflow-auto whitespace-pre-wrap break-words px-4 py-3 text-xs leading-5 text-foreground sm:px-5"
    >
      {value}
    </pre>
  );
}

export function BodyViewer({
  value,
  language,
  resetKey,
}: {
  value: string;
  language: BodyLanguage;
  /** Changes when a different request is shown, to scroll back to the top. */
  resetKey: string;
}) {
  const { resolvedTheme } = useTheme();
  const mode: ThemeMode = resolvedTheme === 'dark' ? 'dark' : 'light';
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const [monaco, setMonaco] = useState<Monaco | null>(null);
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);

  const handleMount = useCallback<OnMount>((editor, instance) => {
    editorRef.current = editor;
    editor.updateOptions({ fontFamily: monoFontFamily() });
    applyInstrumentTheme(instance, modeRef.current);
    setMonaco(instance);

    // Monaco measures glyphs once; re-measure when the webfont has arrived.
    if (typeof document !== 'undefined' && 'fonts' in document) {
      void document.fonts.ready.then(() => instance.editor.remeasureFonts());
    }
  }, []);

  // next-themes swaps the `.dark` class in its own effect, which runs after
  // this one, so the tokens are read on the next frame.
  useEffect(() => {
    if (!monaco) return;
    const frame = requestAnimationFrame(() => applyInstrumentTheme(monaco, mode));
    return () => cancelAnimationFrame(frame);
  }, [monaco, mode]);

  useEffect(() => {
    editorRef.current?.setScrollPosition({ scrollTop: 0, scrollLeft: 0 });
  }, [resetKey]);

  return (
    <Editor
      height="100%"
      width="100%"
      language={language}
      value={value}
      theme={mode === 'dark' ? 'vs-dark' : 'vs'}
      loading={<PlainBody value={value} />}
      onMount={handleMount}
      options={{
        readOnly: true,
        domReadOnly: true,
        ariaLabel: 'Request body',
        minimap: { enabled: false },
        lineNumbers: 'off',
        folding: true,
        showFoldingControls: 'mouseover',
        glyphMargin: false,
        lineDecorationsWidth: 4,
        scrollBeyondLastLine: false,
        automaticLayout: true,
        wordWrap: 'on',
        wrappingIndent: 'indent',
        fontSize: 12.5,
        lineHeight: 20,
        fontLigatures: false,
        renderLineHighlight: 'none',
        renderValidationDecorations: 'off',
        occurrencesHighlight: 'off',
        selectionHighlight: false,
        matchBrackets: 'near',
        guides: { indentation: false },
        stickyScroll: { enabled: false },
        overviewRulerLanes: 0,
        overviewRulerBorder: false,
        hideCursorInOverviewRuler: true,
        contextmenu: false,
        links: false,
        padding: { top: 12, bottom: 12 },
        scrollbar: {
          verticalScrollbarSize: 10,
          horizontalScrollbarSize: 10,
          useShadows: false,
        },
        unicodeHighlight: { ambiguousCharacters: false, invisibleCharacters: false },
      }}
    />
  );
}
