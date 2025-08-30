export interface ShaderData {
  id: string;
  name: string;
  description: string;
  fragmentShader: string;
  isUserCreated?: boolean;
}

export const shaderGallery: ShaderData[] = [
  {
    id: 'animated-rings',
    name: 'Animated Rings',
    description: 'Pulsing concentric rings with wave effects',
    fragmentShader: `void main() {
    vec2 uv = gl_FragCoord.xy / iResolution.xy;
    
    // Center coordinates and maintain aspect ratio
    uv = uv * 2.0 - 1.0;
    uv.x *= iResolution.x / iResolution.y;

    vec3 color = vec3(0.0);
    
    // Create animated rings
    float d = length(uv);
    d = sin(d * 8.0 - iTime * 2.0) / 8.0;
    d = abs(d);
    d = 0.02 / d;
    
    color += d * vec3(0.8, 0.3, 0.9);
    
    // Add some moving waves
    float wave = sin(uv.x * 5.0 + iTime) * sin(uv.y * 5.0 + iTime * 0.5);
    color += wave * 0.1 * vec3(0.2, 0.8, 0.9);
    
    fragColor = vec4(color, 1.0);
}`
  },
  {
    id: 'plasma-field',
    name: 'Plasma Field',
    description: 'Colorful plasma-like energy field',
    fragmentShader: `void main() {
    vec2 uv = gl_FragCoord.xy / iResolution.xy;
    uv = uv * 2.0 - 1.0;
    uv.x *= iResolution.x / iResolution.y;
    
    float time = iTime * 0.5;
    
    vec3 color = vec3(0.0);
    
    for(int i = 0; i < 3; i++) {
        float fi = float(i);
        vec2 p = uv + vec2(sin(time + fi), cos(time + fi * 0.5)) * 0.3;
        float d = length(p);
        d = sin(d * 10.0 + time * 2.0) / 10.0;
        d = abs(d);
        d = 0.01 / d;
        
        vec3 col = vec3(0.5 + 0.5 * sin(fi + vec3(0.0, 2.0, 4.0)));
        color += d * col;
    }
    
    fragColor = vec4(color, 1.0);
}`
  },
  {
    id: 'fractal-spiral',
    name: 'Fractal Spiral',
    description: 'Hypnotic spiral with fractal patterns',
    fragmentShader: `void main() {
    vec2 uv = gl_FragCoord.xy / iResolution.xy;
    uv = uv * 2.0 - 1.0;
    uv.x *= iResolution.x / iResolution.y;
    
    float angle = atan(uv.y, uv.x);
    float radius = length(uv);
    
    float spiral = sin(radius * 20.0 - angle * 5.0 - iTime * 3.0);
    float fractal = sin(radius * 40.0 - iTime * 2.0) * 0.5;
    
    vec3 color = vec3(0.0);
    color.r = 0.5 + 0.5 * sin(spiral + fractal);
    color.g = 0.5 + 0.5 * sin(spiral + fractal + 2.0);
    color.b = 0.5 + 0.5 * sin(spiral + fractal + 4.0);
    
    color *= 1.0 - smoothstep(0.0, 1.5, radius);
    
    fragColor = vec4(color, 1.0);
}`
  },
  {
    id: 'water-ripples',
    name: 'Water Ripples',
    description: 'Realistic water ripple simulation',
    fragmentShader: `void main() {
    vec2 uv = gl_FragCoord.xy / iResolution.xy;
    uv = uv * 2.0 - 1.0;
    uv.x *= iResolution.x / iResolution.y;
    
    vec3 color = vec3(0.1, 0.3, 0.6);
    
    // Multiple ripple sources
    vec2 centers[3];
    centers[0] = vec2(sin(iTime * 0.7) * 0.5, cos(iTime * 0.5) * 0.3);
    centers[1] = vec2(cos(iTime * 0.3) * 0.7, sin(iTime * 0.8) * 0.4);
    centers[2] = vec2(sin(iTime * 0.9) * 0.3, cos(iTime * 0.6) * 0.6);
    
    float ripples = 0.0;
    for(int i = 0; i < 3; i++) {
        float d = distance(uv, centers[i]);
        ripples += sin(d * 15.0 - iTime * 4.0) * exp(-d * 2.0);
    }
    
    color += ripples * 0.3 * vec3(0.5, 0.8, 1.0);
    
    fragColor = vec4(color, 1.0);
}`
  },
  {
    id: 'neon-grid',
    name: 'Neon Grid',
    description: 'Cyberpunk-style neon grid pattern',
    fragmentShader: `void main() {
    vec2 uv = gl_FragCoord.xy / iResolution.xy;
    uv = uv * 10.0;
    
    vec2 grid = abs(fract(uv) - 0.5);
    float line = min(grid.x, grid.y);
    
    float glow = 1.0 - smoothstep(0.0, 0.1, line);
    glow += (1.0 - smoothstep(0.0, 0.05, line)) * 2.0;
    
    vec3 color = vec3(0.0);
    color += glow * vec3(0.0, 1.0, 0.8);
    
    // Add some animation
    float pulse = sin(iTime * 2.0) * 0.5 + 0.5;
    color *= 0.5 + pulse * 0.5;
    
    fragColor = vec4(color, 1.0);
}`
  },
  {
    id: 'galaxy-swirl',
    name: 'Galaxy Swirl',
    description: 'Rotating galaxy with star field',
    fragmentShader: `void main() {
    vec2 uv = gl_FragCoord.xy / iResolution.xy;
    uv = uv * 2.0 - 1.0;
    uv.x *= iResolution.x / iResolution.y;
    
    float angle = atan(uv.y, uv.x);
    float radius = length(uv);
    
    // Galaxy spiral arms
    float spiral = sin(angle * 3.0 + radius * 5.0 - iTime);
    float arms = smoothstep(-0.5, 0.5, spiral) * exp(-radius * 2.0);
    
    // Star field
    vec2 starUv = uv * 20.0;
    float stars = 0.0;
    for(int i = 0; i < 5; i++) {
        vec2 offset = vec2(float(i) * 123.45, float(i) * 67.89);
        vec2 starPos = fract(starUv + offset);
        float star = 1.0 - smoothstep(0.0, 0.02, distance(starPos, vec2(0.5)));
        stars += star;
    }
    
    vec3 color = vec3(0.0);
    color += arms * vec3(0.8, 0.4, 1.0);
    color += stars * vec3(1.0, 1.0, 0.8) * 0.5;
    
    fragColor = vec4(color, 1.0);
}`
  }
];