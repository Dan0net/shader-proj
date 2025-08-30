// Shared single WebGL2 context to render static thumbnails offscreen

export type UniformValues = Record<
  string,
  | number
  | [number, number]
  | [number, number, number]
  | [number, number, number, number]
  | {
      value:
        | number
        | [number, number]
        | [number, number, number]
        | [number, number, number, number];
      min?: number;
      max?: number;
      step?: number;
    }
>;

let canvas: HTMLCanvasElement | null = null;
let gl: WebGL2RenderingContext | null = null;

let chain: Promise<void> = Promise.resolve();

function ensureGL() {
  if (gl && canvas) return;
  canvas = document.createElement('canvas');
  canvas.style.position = 'fixed';
  canvas.style.left = '-10000px';
  canvas.style.top = '0';
  canvas.width = 1;
  canvas.height = 1;
  document.body.appendChild(canvas);
  gl = canvas.getContext('webgl2', {
    antialias: false,
    alpha: false,
    preserveDrawingBuffer: true, // allow reliable snapshot
  });
  if (!gl) throw new Error('WebGL2 not available for thumbnail rendering');
}

function createShader(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl: WebGL2RenderingContext, vs: WebGLShader, fs: WebGLShader) {
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function buildFragment(fragmentShader: string) {
  const hasMainImage = fragmentShader.includes('mainImage');
  const hasMainFunction = fragmentShader.includes('void main()');
  let finalShader = '';
  const prefix = `#version 300 es
precision mediump float;

uniform float iTime;
uniform vec2 iResolution;
uniform vec2 iMouse;
out vec4 fragColor;

`;
  if (hasMainImage) {
    const hasVersion = fragmentShader.includes('#version');
    const hasUniforms = fragmentShader.includes('uniform float iTime') && fragmentShader.includes('uniform vec2 iResolution');
    const hasOutput = fragmentShader.includes('out vec4 fragColor');
    const mainWrapper = `
void main() {
    mainImage(fragColor, gl_FragCoord.xy);
}`;
    if (hasVersion && hasUniforms && hasOutput && !hasMainFunction) {
      finalShader = fragmentShader + mainWrapper;
    } else if (hasVersion && hasUniforms && hasOutput && hasMainFunction) {
      finalShader = fragmentShader;
    } else {
      finalShader = prefix + fragmentShader + (hasMainFunction ? '' : mainWrapper);
    }
  } else {
    const hasVersion = fragmentShader.includes('#version');
    const hasUniforms = fragmentShader.includes('uniform float iTime') && fragmentShader.includes('uniform vec2 iResolution');
    const hasOutput = fragmentShader.includes('out vec4 fragColor');
    finalShader = hasVersion && hasUniforms && hasOutput && hasMainFunction ? fragmentShader : prefix + fragmentShader;
  }
  return finalShader;
}

async function doRender(
  fragmentShader: string,
  uniforms: UniformValues | undefined,
  width: number,
  height: number,
  time: number
): Promise<string> {
  ensureGL();
  if (!gl || !canvas) throw new Error('GL not initialized');

  // Resize canvas
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  // Build shaders
  const vsSrc = `#version 300 es
    in vec4 a_position;
    void main() { gl_Position = a_position; }
  `;
  const fsSrc = buildFragment(fragmentShader);
  const vs = createShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = createShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) throw new Error('Thumbnail shader compile failed');
  const program = createProgram(gl, vs, fs);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!program) throw new Error('Thumbnail program link failed');

  // Setup geometry
  const vao = gl.createVertexArray();
  if (!vao) throw new Error('VAO allocation failed');
  gl.bindVertexArray(vao);
  const buffer = gl.createBuffer();
  if (!buffer) throw new Error('Buffer allocation failed');
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW
  );

  gl.useProgram(program);
  const loc = gl.getAttribLocation(program, 'a_position');
  if (loc >= 0) {
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  }

  gl.viewport(0, 0, width, height);
  gl.clearColor(0, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);

  // Standard uniforms
  const tLoc = gl.getUniformLocation(program, 'iTime');
  const rLoc = gl.getUniformLocation(program, 'iResolution');
  const mLoc = gl.getUniformLocation(program, 'iMouse');
  if (tLoc) gl.uniform1f(tLoc, time);
  if (rLoc) gl.uniform2f(rLoc, width, height);
  if (mLoc) gl.uniform2f(mLoc, 0, 0);

  // Custom uniforms
  if (uniforms) {
    Object.entries(uniforms).forEach(([name, data]) => {
      const u = gl!.getUniformLocation(program!, name);
      if (u === null) return;
      if (Array.isArray(data)) {
        switch (data.length) {
          case 2:
            gl!.uniform2f(u, data[0], data[1]);
            break;
          case 3:
            gl!.uniform3f(u, data[0], data[1], data[2]);
            break;
          case 4:
            gl!.uniform4f(u, data[0], data[1], data[2], data[3]);
            break;
          default:
            gl!.uniform1f(u, data[0]);
        }
      } else if (typeof data === 'object' && data !== null) {
        const v = (data as { value: number | number[] }).value;
        if (Array.isArray(v)) {
          switch (v.length) {
            case 2:
              gl!.uniform2f(u, v[0], v[1]);
              break;
            case 3:
              gl!.uniform3f(u, v[0], v[1], v[2]);
              break;
            case 4:
              gl!.uniform4f(u, v[0], v[1], v[2], v[3]);
              break;
            default:
              gl!.uniform1f(u, v[0]);
          }
        } else {
          gl!.uniform1f(u, v);
        }
      } else {
        gl!.uniform1f(u, data as number);
      }
    });
  }

  gl.drawArrays(gl.TRIANGLES, 0, 6);
  gl.finish();

  const blob: Blob | null = await new Promise((resolve) => canvas!.toBlob(resolve as BlobCallback, 'image/webp', 0.92));
  let url: string;
  if (blob) {
    url = URL.createObjectURL(blob);
  } else {
    url = canvas!.toDataURL('image/png');
  }

  // Cleanup per-render resources but keep GL context
  gl.deleteBuffer(buffer);
  gl.deleteVertexArray(vao);
  gl.deleteProgram(program);

  return url;
}

export function renderThumbnail(params: {
  fragmentShader: string;
  uniforms?: UniformValues;
  width: number;
  height: number;
  time?: number; // default 0
}): Promise<string> {
  const { fragmentShader, uniforms, width, height, time = 0 } = params;
  return new Promise<string>((resolve, reject) => {
    chain = chain
      .then(() => doRender(fragmentShader, uniforms, width, height, time))
      .then(resolve)
      .catch(reject);
  });
}
