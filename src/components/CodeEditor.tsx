import React, { useRef, useEffect } from 'react';

interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  error: string | null;
  uniformValues?: Record<string, number | [number, number] | [number, number, number] | [number, number, number, number]>;
}

export default function CodeEditor({ value, onChange, error, uniformValues }: CodeEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lineNumbersRef = useRef<HTMLDivElement>(null);

  // Highlight uniform variables in the code
  const highlightUniforms = (code: string) => {
    if (!uniformValues) return code;
    
    let highlightedCode = code;
    Object.keys(uniformValues).forEach(uniformName => {
      const regex = new RegExp(`\\b${uniformName}\\b`, 'g');
      highlightedCode = highlightedCode.replace(regex, `<mark class="bg-purple-600/30 text-purple-200">${uniformName}</mark>`);
    });
    
    return highlightedCode;
  };

  useEffect(() => {
    if (textareaRef.current) {
      const textarea = textareaRef.current;
      const savedSelectionStart = textarea.selectionStart;
      const savedSelectionEnd = textarea.selectionEnd;
      
      // Restore cursor position after value update
      requestAnimationFrame(() => {
        textarea.setSelectionRange(savedSelectionStart, savedSelectionEnd);
      });
    }
  }, [value]);

  const handleScroll = (e: React.UIEvent<HTMLTextAreaElement>) => {
    if (lineNumbersRef.current) {
      lineNumbersRef.current.scrollTop = e.currentTarget.scrollTop;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const textarea = e.currentTarget;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const newValue = value.substring(0, start) + '    ' + value.substring(end);
      onChange(newValue);
      
      // Set cursor position after the inserted tab
      setTimeout(() => {
        textarea.setSelectionRange(start + 4, start + 4);
      }, 0);
    }
  };

  return (
    <div className="h-full flex flex-col bg-gray-900">
      <div className="flex-1 flex overflow-hidden">
        {/* Line numbers */}
        <div 
          ref={lineNumbersRef}
          className="bg-gray-800 text-gray-500 font-mono text-sm leading-relaxed select-none flex-shrink-0 overflow-hidden"
          style={{ width: '60px' }}
        >
          <div className="p-4 pr-2">
            {value.split('\n').map((_, index) => (
              <div key={index} className="text-right" style={{ height: '21px', lineHeight: '21px' }}>
                {index + 1}
              </div>
            ))}
          </div>
        </div>
        
        {/* Code editor */}
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onScroll={handleScroll}
          onKeyDown={handleKeyDown}
          className="flex-1 p-4 pl-2 bg-gray-900 text-gray-100 font-mono text-sm leading-relaxed border-0 resize-none outline-none"
          style={{
            fontFamily: '"Fira Code", "SF Mono", Monaco, Inconsolata, "Roboto Mono", Consolas, "Courier New", monospace',
            fontSize: '14px',
            lineHeight: '1.5',
            tabSize: 4,
          }}
          spellCheck={false}
          placeholder="Enter your GLSL fragment shader code here..."
        />
      </div>
      
      {/* Error display */}
      {error && (
        <div className="bg-red-900/50 border-t border-red-700 p-4">
          <div className="text-red-200 font-mono text-sm whitespace-pre-wrap">
            {error}
          </div>
        </div>
      )}
    </div>
  );
}