uniform vec2 center;
uniform vec2 scale;
uniform float time;

void main() {
    vec2 uv = gl_FragCoord.xy / iResolution.xy;
    uv = uv * 2.0 - 1.0;
    uv.x *= iResolution.x / iResolution.y;
    
    // Apply scale and center transformations
    uv = (uv - center) * scale;
    
    // Simple circle
    float d = length(uv);
    float circle = smoothstep(0.3, 0.25, d);
    
    // Color based on time and position
    vec3 color = vec3(
        0.5 + 0.5 * sin(time + d * 3.0),
        0.5 + 0.5 * sin(time + d * 3.0 + 2.0),
        0.5 + 0.5 * sin(time + d * 3.0 + 4.0)
    ) * circle;
    
    fragColor = vec4(color, 1.0);
}
