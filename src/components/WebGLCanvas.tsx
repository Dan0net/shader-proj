import React, { useRef, useEffect, useCallback, useMemo } from 'react';

interface WebGLCanvasProps {
  fragmentShader: string;
  isPlaying: boolean;
  renderScale?: number;
  uniformValues?: Record<string, number | [number, number] | [number, number, number] | [number, number, number, number]>;
  onError: (error: string | null) => void;
  onFpsUpdate?: (fps: number) => void;
}

export default function WebGLCanvas({ fragmentShader, isPlaying, renderScale = 1, uniformValues = {}, onError, onFpsUpdate }: WebGLCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glRef = useRef<WebGL2RenderingContext | null>(null);
  const programRef = useRef<WebGLProgram | null>(null);
  const animationFrameRef = useRef<number>();
  const startTimeRef = useRef<number>(0);
  const vaoRef = useRef<WebGLVertexArrayObject | null>(null);
  const mouseRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const renderRef = useRef<((time: number) => void) | null>(null);
  const uniformTypeCacheRef = useRef<Map<string, string>>(new Map());
  const fpsFramesRef = useRef<number>(0);
  const fpsWindowStartRef = useRef<number>(0);

  const vertexShaderSource = useMemo(() => `#version 300 es
    in vec4 a_position;
    void main() {
      gl_Position = a_position;
    }
  `, []);

  const createShader = useCallback((gl: WebGL2RenderingContext, type: number, source: string) => {
    const shader = gl.createShader(type);
    if (!shader) return null;

    gl.shaderSource(shader, source);
    gl.compileShader(shader);

    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const error = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(error || 'Unknown shader compilation error');
    }

    return shader;
  }, []);

  const createProgram = useCallback((gl: WebGL2RenderingContext, vertexShader: WebGLShader, fragmentShader: WebGLShader) => {
    const program = gl.createProgram();
    if (!program) return null;

    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const error = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw new Error(error || 'Program linking failed');
    }

    return program;
  }, []);

  const initWebGL = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return null;

    const gl = canvas.getContext('webgl2', { 
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: false
    });
    
    if (!gl) {
      onError('WebGL2 not supported');
      return null;
    }

    glRef.current = gl;

    // Create VAO
    const vao = gl.createVertexArray();
    if (!vao) {
      onError('Failed to create VAO');
      return null;
    }
    vaoRef.current = vao;
    gl.bindVertexArray(vao);

    // Create buffer for fullscreen quad
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -1, -1,  // bottom left
       1, -1,  // bottom right
      -1,  1,  // top left
      -1,  1,  // top left
       1, -1,  // bottom right
       1,  1   // top right
    ]), gl.STATIC_DRAW);

    return gl;
  }, [onError]);

  const compileShader = useCallback(() => {
    const gl = glRef.current;
    if (!gl || !fragmentShader.trim()) return;

    try {
      // Check if shader uses mainImage function (Shadertoy style)
      const hasMainImage = fragmentShader.includes('mainImage');
      const hasMainFunction = fragmentShader.includes('void main()');
      
      let finalShader = '';
      
      if (hasMainImage) {
        // Shadertoy style - wrap mainImage with proper WebGL main function
        const shaderPrefix = `#version 300 es
precision highp float;

uniform float iTime;
uniform vec2 iResolution;
uniform vec2 iMouse;
out vec4 fragColor;

`;
        
        const mainWrapper = `
void main() {
    mainImage(fragColor, gl_FragCoord.xy);
}`;
        
        // Check if user's shader already has the boilerplate
        const hasVersion = fragmentShader.includes('#version');
        const hasUniforms = fragmentShader.includes('uniform float iTime') && fragmentShader.includes('uniform vec2 iResolution');
        const hasOutput = fragmentShader.includes('out vec4 fragColor');
        
        if (hasVersion && hasUniforms && hasOutput && !hasMainFunction) {
          finalShader = fragmentShader + mainWrapper;
        } else if (hasVersion && hasUniforms && hasOutput && hasMainFunction) {
          // User has complete shader, use as-is
          finalShader = fragmentShader;
        } else {
          finalShader = shaderPrefix + fragmentShader + (hasMainFunction ? '' : mainWrapper);
        }
      } else {
        // Traditional style - prepend standard uniforms and variables to user's shader code
        const shaderPrefix = `#version 300 es
precision highp float;

uniform float iTime;
uniform vec2 iResolution;
uniform vec2 iMouse;
out vec4 fragColor;

`;
        
        // Check if user's shader already has the boilerplate
        const hasVersion = fragmentShader.includes('#version');
        const hasUniforms = fragmentShader.includes('uniform float iTime') && fragmentShader.includes('uniform vec2 iResolution');
        const hasOutput = fragmentShader.includes('out vec4 fragColor');
        
        // Only add prefix if user hasn't included the boilerplate
        finalShader = (hasVersion && hasUniforms && hasOutput && hasMainFunction) 
          ? fragmentShader 
          : (hasMainFunction ? shaderPrefix + fragmentShader : shaderPrefix + fragmentShader);
      }

      const vertexShader = createShader(gl, gl.VERTEX_SHADER, vertexShaderSource);
      const fragmentShaderObj = createShader(gl, gl.FRAGMENT_SHADER, finalShader);
      
      if (!vertexShader || !fragmentShaderObj) {
        throw new Error('Failed to create shaders');
      }

      const program = createProgram(gl, vertexShader, fragmentShaderObj);
      if (!program) {
        throw new Error('Failed to create program');
      }

      // Clean up old program
      if (programRef.current) {
        gl.deleteProgram(programRef.current);
      }

      programRef.current = program;
      gl.useProgram(program);

      // Bind VAO and set up position attribute
      gl.bindVertexArray(vaoRef.current);
      const positionLocation = gl.getAttribLocation(program, 'a_position');
      if (positionLocation >= 0) {
        gl.enableVertexAttribArray(positionLocation);
        gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);
      }

      onError(null);
      
      // Force an immediate render after successful compilation
      setTimeout(() => {
        const currentTime = performance.now();
        if (startTimeRef.current === 0) {
          startTimeRef.current = currentTime;
        }
        renderRef.current?.(currentTime);
      }, 10);
      
    } catch (error) {
      onError(error instanceof Error ? error.message : 'Compilation failed');
    }
  }, [fragmentShader, vertexShaderSource, createShader, createProgram, onError]);
  
  const renderLogic = useCallback((time: number) => {
    const gl = glRef.current;
    const program = programRef.current;
    const canvas = canvasRef.current;

    if (!gl || !program || !canvas) return;

    // Initialize start time on first render
    if (startTimeRef.current === 0) {
      startTimeRef.current = time;
    }

    // Update canvas size
    const rect = canvas.getBoundingClientRect();
    const displayWidth = Math.ceil(rect.width);
    const displayHeight = Math.ceil(rect.height);

    // Render at specified scale
    const renderWidth = Math.ceil(displayWidth * renderScale);
    const renderHeight = Math.ceil(displayHeight * renderScale);

    if (canvas.width !== renderWidth || canvas.height !== renderHeight) {
      canvas.width = renderWidth;
      canvas.height = renderHeight;
    }

    gl.viewport(0, 0, renderWidth, renderHeight);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.useProgram(program);
    gl.bindVertexArray(vaoRef.current);

    // Set uniforms
    const timeLocation = gl.getUniformLocation(program, 'iTime');
    const resolutionLocation = gl.getUniformLocation(program, 'iResolution');
    const mouseLocation = gl.getUniformLocation(program, 'iMouse');

    if (timeLocation) {
      const elapsedTime = (time - startTimeRef.current) / 1000;
      gl.uniform1f(timeLocation, elapsedTime);
    }

    if (resolutionLocation) {
      gl.uniform2f(resolutionLocation, renderWidth, renderHeight);
    }

    if (mouseLocation) {
      gl.uniform2f(mouseLocation, mouseRef.current.x, mouseRef.current.y);
    }

    // Set custom uniform values
    if (uniformValues) {
      Object.entries(uniformValues).forEach(([name, value]) => {
        const location = gl.getUniformLocation(program, name);
        if (location !== null) {
          // Handle different vector types
          if (Array.isArray(value)) {
            switch (value.length) {
              case 2:
                gl.uniform2f(location, value[0], value[1]);
                break;
              case 3:
                gl.uniform3f(location, value[0], value[1], value[2]);
                break;
              case 4:
                gl.uniform4f(location, value[0], value[1], value[2], value[3]);
                break;
              default:
                // Fallback to float for any other array length
                gl.uniform1f(location, value[0]);
            }
          } else {
            // For int uniforms, use uniform1i, otherwise use uniform1f
            const isIntUniform = name.startsWith('i_') || 
                                fragmentShader.includes(`uniform int ${name}`) || 
                                uniformTypeCacheRef.current.get(name) === 'int';
                                
            if (isIntUniform) {
              // Store the type in the cache
              uniformTypeCacheRef.current.set(name, 'int');
              gl.uniform1i(location, Math.round(value as number));
            } else {
              gl.uniform1f(location, value as number);
            }
          }
        }
      });
    }

    // Draw
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // FPS calculation (update roughly every 500ms)
    fpsFramesRef.current += 1;
    if (fpsWindowStartRef.current === 0) {
      fpsWindowStartRef.current = time;
    }
    const windowElapsed = time - fpsWindowStartRef.current;
    if (windowElapsed >= 500) {
      const fps = (fpsFramesRef.current * 1000) / windowElapsed;
      onFpsUpdate?.(Math.round(fps));
      fpsFramesRef.current = 0;
      fpsWindowStartRef.current = time;
    }

    // Continue animation if playing
    if (isPlaying) {
      animationFrameRef.current = requestAnimationFrame((time) => renderRef.current?.(time));
    }
  }, [isPlaying, renderScale, uniformValues, fragmentShader, onFpsUpdate]);

  // Update renderRef with the latest renderLogic
  useEffect(() => {
    renderRef.current = renderLogic;
  }, [renderLogic]);

  // Initialize WebGL on mount
  useEffect(() => {
    initWebGL();
  }, [initWebGL]);

  // Recompile shader when it changes
  useEffect(() => {
    if (glRef.current) {
      compileShader();
      // Force an initial render after shader compilation
      setTimeout(() => {
        if (programRef.current) {
          const currentTime = performance.now();
          if (startTimeRef.current === 0) {
            startTimeRef.current = currentTime;
          }
          renderRef.current?.(currentTime);
        }
      }, 50);
    }
  }, [fragmentShader, compileShader]);

  // Control animation loop based on isPlaying state
  useEffect(() => {
    if (isPlaying && programRef.current) {
      // Cancel any existing animation frame
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      // Start new animation
      startTimeRef.current = 0;
      animationFrameRef.current = requestAnimationFrame((time) => renderRef.current?.(time));
    } else if (!isPlaying) {
      // Stop animation
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      animationFrameRef.current = undefined;
    }

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = undefined;
      }
    };
  }, [isPlaying]);

  // Restart animation when uniforms change
  useEffect(() => {
    if (programRef.current && glRef.current) {
      // Force an immediate render when uniforms change
      const currentTime = performance.now();
      if (startTimeRef.current === 0) {
        startTimeRef.current = currentTime;
      }
      renderRef.current?.(currentTime);
    }
  }, [uniformValues]);

  // Handle canvas resize
  useEffect(() => {
    const handleResize = () => {
      if (programRef.current) {
        renderRef.current?.(Date.now());
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Handle mouse movement
  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = canvas.height - ((e.clientY - rect.top) / rect.height) * canvas.height; // Flip Y coordinate
    
    mouseRef.current = { x, y };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-full block object-cover"
      onMouseMove={handleMouseMove}
    />
  );
}