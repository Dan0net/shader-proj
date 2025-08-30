import React, { useRef, useEffect, useCallback } from 'react';
import { acquireWithEvict, release, withSize, touch, type PooledItem } from '../lib/webglPool';
import { renderThumbnail, type UniformValues } from '../lib/thumbnailRenderer';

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
  const THUMB_SIZE = 512; // px
  const RENDER_SIZE = 1024; // px for hover animation backing store
  const containerRef = useRef<HTMLDivElement>(null);
  const pooledRef = useRef<PooledItem | null>(null);
  const programRef = useRef<WebGLProgram | null>(null);
  const bufferRef = useRef<WebGLBuffer | null>(null);
  const vaoRef = useRef<WebGLVertexArrayObject | null>(null);
  const animationFrameRef = useRef<number>();
  const shaderTimeRef = useRef<number>(0.0);
  const lastFrameRef = useRef<number>(0);
  const animationSpeedRef = useRef<number>(0.0);
  const mouseRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const thumbUrlRef = useRef<string | null>(null);
  const [, force] = React.useReducer((x) => x + 1, 0);
  const isHoveredRef = useRef<boolean>(false);
  const evictedRef = useRef<boolean>(false);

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

  const attachPooledCanvas = () => {
    if (!containerRef.current) return null;
    if (pooledRef.current) return pooledRef.current;
    const pooled = acquireWithEvict({
      onEvict: (item) => {
        // Another preview needs this context now — stop immediately without releasing to pool.
        evictedRef.current = true;
        // Stop RAF
        if (animationFrameRef.current) {
          cancelAnimationFrame(animationFrameRef.current);
          animationFrameRef.current = undefined;
        }
        // Delete GL resources bound to this program
        try {
          if (programRef.current) {
            item.gl.deleteProgram(programRef.current);
            programRef.current = null;
          }
          if (vaoRef.current) {
            item.gl.deleteVertexArray(vaoRef.current);
            vaoRef.current = null;
          }
          if (bufferRef.current) {
            item.gl.deleteBuffer(bufferRef.current);
            bufferRef.current = null;
          }
        } catch {
          // ignore
        }
        // Clear our reference to the pooled item; the pool will detach and reassign it.
        pooledRef.current = null;
        lastFrameRef.current = 0;
        animationSpeedRef.current = 0;
      },
    });
    if (!pooled) return null;
    // Place pooled canvas into our container
  containerRef.current.appendChild(pooled.canvas);
  pooledRef.current = pooled;
  evictedRef.current = false;
    return pooled;
  };

  const compileShader = useCallback(() => {
  const pooled = pooledRef.current;
  const gl = pooled?.gl || null;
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

      // Setup geometry (VAO + buffer) once per program
      const vao = gl.createVertexArray();
      if (!vao) return;
      vaoRef.current = vao;
      gl.bindVertexArray(vao);
      const buffer = gl.createBuffer();
      if (!buffer) return;
      bufferRef.current = buffer;
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        -1, -1,  1, -1,  -1,  1,
        -1,  1,   1, -1,   1,  1
      ]), gl.STATIC_DRAW);
      const positionLocation = gl.getAttribLocation(program, 'a_position');
      if (positionLocation >= 0) {
        gl.enableVertexAttribArray(positionLocation);
        gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);
      }
      
    } catch (error) {
      console.error('Shader compilation failed:', error);
    }
  }, [fragmentShader, vertexShaderSource]);

  const render = useCallback((time: number) => {
    const pooled = pooledRef.current;
    const gl = pooled?.gl || null;
    const program = programRef.current;
    const canvas = pooled?.canvas || null;

    if (!gl || !program || !canvas) return;

  // Keep this context "recent" in the pool while active
  if (pooled) touch(pooled);

    // Initialize timing on first frame
    if (lastFrameRef.current === 0) {
      lastFrameRef.current = time;
    }

    // Calculate delta time in seconds
    const deltaTime = Math.max(0, (time - lastFrameRef.current) / 1000);
    lastFrameRef.current = time;

    // Smooth easing for animation speed
  const easeSpeed = 4.0; // Higher = faster easing (4.0 = ~500ms for 95% completion)
  const targetAnimationSpeed = isHoveredRef.current ? 1.0 : 0.0;
    
    // Exponential easing with proper clamping
    const speedDiff = targetAnimationSpeed - animationSpeedRef.current;
    animationSpeedRef.current += speedDiff * easeSpeed * deltaTime;
    animationSpeedRef.current = Math.max(0.0, Math.min(1.0, animationSpeedRef.current));
    
    // Update shader time based on animation speed
    shaderTimeRef.current += animationSpeedRef.current * deltaTime;

  // Set canvas size to container client rect
  const parent = containerRef.current;
  if (!parent) return;
  const renderWidth = RENDER_SIZE;
  const renderHeight = RENDER_SIZE;
    if (pooled) {
      withSize(pooled, renderWidth, renderHeight);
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
  if (isHoveredRef.current || animationSpeedRef.current > 0.001) {
      animationFrameRef.current = requestAnimationFrame(render);
    } else {
      // Animation has stopped
      animationFrameRef.current = undefined;
      // Render a fresh thumbnail using the shared offscreen context at the final time
      (async () => {
        try {
          const parent = containerRef.current;
          if (parent) {
            const url = await renderThumbnail({
              fragmentShader,
              uniforms: uniformValues as UniformValues,
              width: THUMB_SIZE,
              height: THUMB_SIZE,
              time: shaderTimeRef.current,
            });
            if (thumbUrlRef.current) URL.revokeObjectURL(thumbUrlRef.current);
            thumbUrlRef.current = url;
            force();
          }
    } catch {
          // ignore
        } finally {
          // Release pooled canvas/context unless we were evicted mid-flight
          stopRendering(!evictedRef.current ? true : false);
        }
      })();
    }
  }, [uniformValues, fragmentShader]);

  // Keep a ref of hover state for the render loop
  useEffect(() => {
    isHoveredRef.current = isHovered;
  }, [isHovered]);
  const stopRendering = (releaseToPool: boolean) => {
    const pooled = pooledRef.current;
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = undefined;
    }
    if (pooled && programRef.current) {
      const gl = pooled.gl;
      gl.deleteProgram(programRef.current);
      programRef.current = null;
    }
    if (pooled && vaoRef.current) {
      pooled.gl.deleteVertexArray(vaoRef.current);
      vaoRef.current = null;
    }
    if (pooled && bufferRef.current) {
      pooled.gl.deleteBuffer(bufferRef.current);
      bufferRef.current = null;
    }
    if (pooled) {
      if (releaseToPool) {
        release(pooled);
      }
      pooledRef.current = null;
    }
    lastFrameRef.current = 0;
    animationSpeedRef.current = 0;
  evictedRef.current = false;
  };

  // Start/stop on hover: do NOT cancel on hover-out; let render() ease to stop and then swap thumbnail
  useEffect(() => {
    if (isHovered) {
      const pooled = attachPooledCanvas();
      if (!pooled) return;
      compileShader();
      if (!animationFrameRef.current) {
        animationFrameRef.current = requestAnimationFrame(render);
      }
    } else {
      // Not hovered: ensure a RAF exists to drive the ease-out if we have a program
      if (!animationFrameRef.current && pooledRef.current && programRef.current) {
        animationFrameRef.current = requestAnimationFrame(render);
      }
    }
  }, [isHovered, fragmentShader, compileShader, render]);

  // Cleanup on unmount only
  useEffect(() => {
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = undefined;
      }
  stopRendering(true);
    };
  }, []);

  // Pre-render a static thumbnail once the tile mounts, and whenever shader/uniforms change
  useEffect(() => {
    let cancelled = false;
    renderThumbnail({ fragmentShader, uniforms: uniformValues as UniformValues, width: THUMB_SIZE, height: THUMB_SIZE, time: 0 })
      .then((url) => {
        if (cancelled) return;
        if (thumbUrlRef.current) URL.revokeObjectURL(thumbUrlRef.current);
        thumbUrlRef.current = url;
        force();
      })
      .catch(() => {
        // ignore, will keep placeholder
      });

    return () => {
      cancelled = true;
    };
  }, [fragmentShader, uniformValues]);

  // Handle mouse movement
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const parent = containerRef.current;
    const pooled = pooledRef.current;
    if (!parent || !pooled) return;
    const rect = parent.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * pooled.canvas.width;
    const y = pooled.canvas.height - ((e.clientY - rect.top) / rect.height) * pooled.canvas.height;
    mouseRef.current = { x, y };
  };

  return (
    <div ref={containerRef} className={`relative w-full h-full ${className}`} onMouseMove={handleMouseMove}>
      {/* Static thumbnail underlay */}
      <img
        className="absolute inset-0 w-full h-full object-cover"
        src={thumbUrlRef.current || ''}
        alt="shader thumbnail"
        style={{ display: thumbUrlRef.current ? 'block' : 'none' }}
        draggable={false}
      />
      {/* Fallback placeholder if no thumbnail yet */}
      {!thumbUrlRef.current && <div className="absolute inset-0 bg-gray-700" />}
    </div>
  );
}