import React, { useState, useCallback } from 'react';
import CodeEditor from './CodeEditor';
import WebGLCanvas from './WebGLCanvas';
import { Play, Pause, RotateCcw } from 'lucide-react';

const defaultFragmentShader = `void main() {
    vec2 fragCoord = gl_FragCoord.xy;
    vec2 uv = gl_FragCoord.xy / iResolution.xy;
    
    // Center coordinates and maintain aspect ratio
    uv = uv * 2.0 - 1.0;  // Convert to -1 to 1 range
    uv.x *= iResolution.x / iResolution.y;  // Correct aspect ratio

    vec3 color = vec3(0.0);
    
    // Create animated rings
    float d = length(uv);  // Distance from center (0,0)
    d = sin(d * 8.0 - iTime * 2.0) / 8.0;
    d = abs(d);
    d = 0.02 / d;
    
    color += d * vec3(0.8, 0.3, 0.9);
    
    // Add some moving waves
    float wave = sin(uv.x * 5.0 + iTime) * sin(uv.y * 5.0 + iTime * 0.5);
    color += wave * 0.1 * vec3(0.2, 0.8, 0.9);
    
    fragColor = vec4(color, 1.0);
}`;

export default function GLSLViewer() {
  const [fragmentShader, setFragmentShader] = useState(defaultFragmentShader);
  const [isPlaying, setIsPlaying] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const handleShaderChange = useCallback((newShader: string) => {
    setFragmentShader(newShader);
  }, []);

  const handleError = useCallback((errorMessage: string | null) => {
    setError(errorMessage);
  }, []);

  const handleReset = useCallback(() => {
    setFragmentShader(defaultFragmentShader);
    setError(null);
  }, []);

  const togglePlayback = useCallback(() => {
    setIsPlaying(!isPlaying);
  }, [isPlaying]);

  return (
    <div className="h-full flex flex-col bg-gray-900">
      {/* Header */}
      <div className="bg-gray-800 border-b border-gray-700 px-4 py-2 flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <h1 className="text-white font-semibold text-lg">GLSL Shader Viewer</h1>
          {error && (
            <div className="text-red-400 text-sm bg-red-900/20 px-2 py-1 rounded">
              Compilation Error
            </div>
          )}
        </div>
        <div className="flex items-center space-x-2">
          <button
            onClick={togglePlayback}
            className="flex items-center space-x-1 bg-blue-600 hover:bg-blue-700 text-white px-3 py-1 rounded transition-colors"
          >
            {isPlaying ? <Pause size={16} /> : <Play size={16} />}
            <span className="text-sm">{isPlaying ? 'Pause' : 'Play'}</span>
          </button>
          <button
            onClick={handleReset}
            className="flex items-center space-x-1 bg-gray-600 hover:bg-gray-700 text-white px-3 py-1 rounded transition-colors"
          >
            <RotateCcw size={16} />
            <span className="text-sm">Reset</span>
          </button>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Code Editor Panel */}
        <div className="w-1/2 border-r border-gray-700 flex flex-col">
          <div className="bg-gray-800 px-4 py-2 border-b border-gray-700">
            <h2 className="text-white text-sm font-medium">Fragment Shader</h2>
          </div>
          <div className="flex-1 overflow-hidden">
            <CodeEditor
              value={fragmentShader}
              onChange={handleShaderChange}
              error={error}
            />
          </div>
        </div>

        {/* Canvas Panel */}
        <div className="w-1/2 flex flex-col bg-black overflow-hidden">
          <div className="bg-gray-800 px-4 py-2 border-b border-gray-700">
            <h2 className="text-white text-sm font-medium">Live Preview</h2>
          </div>
          <div className="flex-1 flex items-center justify-center overflow-hidden">
            <WebGLCanvas
              fragmentShader={fragmentShader}
              isPlaying={isPlaying}
              onError={handleError}
            />
          </div>
        </div>
      </div>
    </div>
  );
}