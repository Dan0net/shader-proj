import React, { useRef, useEffect, useState } from 'react';

interface ShaderPreviewProps {
  fragmentShader: string;
  isHovered: boolean;
  className?: string;
  uniformValues?: Record<string, number | [number, number] | [number, number, number] | [number, number, number, number] | { 
    value: number | [number, number] | [number, number, number] | [number, number, number, number]; 
    min?: number; 
    max?: number; 
    step?: number 
  }>;
}

export default function ShaderPreview({ fragmentShader, isHovered, className = '', uniformValues }: ShaderPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glRef = useRef<WebGL2RenderingContext | null>(null);
  const programRef = useRef<WebGLProgram | null>(null);
  const animationFrameRef = useRef<number>();
  const shaderTimeRef = useRef<number>(1.0);
  const vaoRef = useRef<WebGLVertexArrayObject | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const mouseRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const animationSpeedRef = useRef<number>(0.0);
  const lastFrameTimeRef = useRef<number>(1000);
  const isFirstFrameRef = useRef<boolean>(true);

  const vertexShaderSource = `#version 300 es
    in vec4 a_position;
    void main() {
      gl_Position = a_position;
    }
  `;

  const createShader = (gl: WebGL2RenderingContext, type: number, source: string) => {
    const shader = gl.createShader(type);
    if (!shader) return null;

    gl.shaderSource(shader, source);
    gl.compileShader(shader);

    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }

    return shader;
  };

  const createProgram = (gl: WebGL2RenderingContext, vertexShader: WebGLShader, fragmentShader: WebGLShader) => {
    const program = gl.createProgram();
    if (!program) return null;

    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return null;
    }

    return program;
  };

  const initWebGL = () => {
    const canvas = canvasRef.current;
    if (!canvas) return null;

    const gl = canvas.getContext('webgl2', { 
      antialias: false,
      alpha: false,
      preserveDrawingBuffer: false
    });
    
    if (!gl) return null;

    glRef.current = gl;

    // Create VAO
    const vao = gl.createVertexArray();
    if (!vao) return null;
    
    vaoRef.current = vao;
    gl.bindVertexArray(vao);

    // Create buffer for fullscreen quad
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -1, -1,  1, -1,  -1,  1,
      -1,  1,   1, -1,   1,  1
    ]), gl.STATIC_DRAW);

    return gl;
  };

  const compileShader = () => {
    const gl = glRef.current;
    if (!gl) return;

    try {
      // Check if shader uses mainImage function (Shadertoy style)
      const hasMainImage = fragmentShader.includes('mainImage');
      const hasMainFunction = fragmentShader.includes('void main()');
      
      let finalShader = '';
      
      if (hasMainImage) {
        // Shadertoy style - wrap mainImage with proper WebGL main function
        const shaderPrefix = `#version 300 es
precision mediump float;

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
precision mediump float;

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
      
      if (!vertexShader || !fragmentShaderObj) return;

      const program = createProgram(gl, vertexShader, fragmentShaderObj);
      if (!program) return;

      if (programRef.current) {
        gl.deleteProgram(programRef.current);
      }

      programRef.current = program;
      gl.useProgram(program);

      gl.bindVertexArray(vaoRef.current);
      const positionLocation = gl.getAttribLocation(program, 'a_position');
      if (positionLocation >= 0) {
        gl.enableVertexAttribArray(positionLocation);
        gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);
      }

      setIsInitialized(true);
      
    } catch (error) {
      console.error('Shader compilation failed:', error);
    }
  };

  const render = (time: number) => {
    const gl = glRef.current;
    const program = programRef.current;
    const canvas = canvasRef.current;

    if (!gl || !program || !canvas) return;

    // Initialize timing on first frame
    if (isFirstFrameRef.current) {
      lastFrameTimeRef.current = time;
      isFirstFrameRef.current = false;
      animationFrameRef.current = requestAnimationFrame(render);
      return;
    }

    // Calculate delta time in seconds
    const deltaTime = (time - lastFrameTimeRef.current) / 1000;
    lastFrameTimeRef.current = time;

    // Smooth easing for animation speed
    const easeSpeed = 4.0; // Higher = faster easing (4.0 = ~500ms for 95% completion)
    const targetAnimationSpeed = isHovered ? 1.0 : 0.0;
    
    // Exponential easing with proper clamping
    const speedDiff = targetAnimationSpeed - animationSpeedRef.current;
    animationSpeedRef.current += speedDiff * easeSpeed * deltaTime;
    animationSpeedRef.current = Math.max(0.0, Math.min(1.0, animationSpeedRef.current));
    
    // Update shader time based on animation speed
    shaderTimeRef.current += animationSpeedRef.current * deltaTime;

    // Set canvas size
    const rect = canvas.getBoundingClientRect();
    const displayWidth = Math.floor(rect.width);
    const displayHeight = Math.floor(rect.height);

    // Render at double resolution for better quality
    const renderWidth = displayWidth * 2;
    const renderHeight = displayHeight * 2;

    if (canvas.width !== renderWidth || canvas.height !== renderHeight) {
      canvas.width = renderWidth;
      canvas.height = renderHeight;
      // canvas.style.width = `${displayWidth}px`;
      // canvas.style.height = `${displayHeight}px`;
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
      gl.uniform1f(timeLocation, shaderTimeRef.current);
    }

    if (resolutionLocation) {
      gl.uniform2f(resolutionLocation, renderWidth, renderHeight);
    }

    if (mouseLocation) {
      gl.uniform2f(mouseLocation, mouseRef.current.x, mouseRef.current.y);
    }

    // Set custom uniform values
    if (uniformValues) {
      Object.entries(uniformValues).forEach(([name, uniformData]) => {
        const location = gl.getUniformLocation(program, name);
        if (location !== null) {
          // Handle different uniform types (float, vec2, vec3, vec4)
          if (Array.isArray(uniformData)) {
            // Handle vector types based on array length
            switch (uniformData.length) {
              case 2:
                gl.uniform2f(location, uniformData[0], uniformData[1]);
                break;
              case 3:
                gl.uniform3f(location, uniformData[0], uniformData[1], uniformData[2]);
                break;
              case 4:
                gl.uniform4f(location, uniformData[0], uniformData[1], uniformData[2], uniformData[3]);
                break;
              default:
                gl.uniform1f(location, uniformData[0]);
            }
          } else if (typeof uniformData === 'object' && uniformData !== null) {
            // This is the old format with objects
            const value = uniformData.value;
            if (Array.isArray(value)) {
              // Handle vector types based on array length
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
                  gl.uniform1f(location, value[0]);
              }
            } else {
              gl.uniform1f(location, value);
            }
          } else {
            // This is a simple float
            gl.uniform1f(location, uniformData as number);
          }
        }
      });
    }

    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // Continue animation loop
    if (isHovered || animationSpeedRef.current > 0.001) {
      animationFrameRef.current = requestAnimationFrame(render);
    } else {
      // Animation has stopped
      animationFrameRef.current = undefined;
    }
  };

  // Initialize WebGL
  useEffect(() => {
    initWebGL();
  }, []);

  // Compile shader when it changes
  useEffect(() => {
    if (glRef.current) {
      compileShader();
    }
  }, [fragmentShader]);

  // Control animation based on hover state
  useEffect(() => {
    if (isInitialized && programRef.current && !animationFrameRef.current) {
      // Only start animation if not already running
      isFirstFrameRef.current = true;
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      animationFrameRef.current = requestAnimationFrame(render);
    }

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = undefined;
      }
    };
  }, [isHovered, isInitialized]);

  // Handle mouse movement
  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = canvas.height - ((e.clientY - rect.top) / rect.height) * canvas.height; // Flip Y coordinate
    
    mouseRef.current = { x, y };
  };

  return (
    <canvas
      ref={canvasRef}
      className={`w-full h-full ${className}`}
      onMouseMove={handleMouseMove}
    />
  );
}