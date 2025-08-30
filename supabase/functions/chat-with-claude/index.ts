import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // Create Supabase client
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      {
        global: {
          headers: { Authorization: req.headers.get('Authorization')! },
        },
      }
    )

    // Verify user is authenticated
    const {
      data: { user },
    } = await supabaseClient.auth.getUser()

    if (!user) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      )
    }

    const { message, currentShader } = await req.json()

    if (!message) {
      return new Response(
        JSON.stringify({ error: 'Message is required' }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      )
    }

    // Get Anthropic API key from environment
    const anthropicApiKey = Deno.env.get('ANTHROPIC_API_KEY')
    if (!anthropicApiKey) {
      return new Response(
        JSON.stringify({ error: 'Anthropic API key not configured' }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      )
    }

    // Prepare the system prompt for GLSL shader generation
    const systemPrompt = `You are an expert GLSL shader programmer. Your job is to help users create and modify fragment shaders for WebGL.

IMPORTANT RULES:
1. You can write shaders in two formats:
   - Traditional: void main() { ... fragColor = vec4(...); }
   - Shadertoy style: void mainImage(out vec4 O, vec2 C) { ... O = vec4(...); }
2. Use these standard uniforms: iTime (float), iResolution (vec2)
3. For mainImage format: parameter C is gl_FragCoord.xy, parameter O is fragColor output
4. For traditional format: use gl_FragCoord.xy for pixel coordinates and output to fragColor
5. Keep shaders compatible with WebGL 2.0
6. Make visually interesting, animated effects
7. Normalize coordinates: vec2 uv = gl_FragCoord.xy / iResolution.xy; (or vec2 uv = C / iResolution.xy; in mainImage)
8. Center coordinates when needed: uv = uv * 2.0 - 1.0;
9. Maintain aspect ratio: uv.x *= iResolution.x / iResolution.y;

When the user asks for modifications, analyze their current shader and make the requested changes.
Always provide complete, working shader code that can be directly used.
You can use either format - the system will automatically handle both.

Current shader code:
${currentShader || 'No current shader'}

Respond with a brief explanation followed by the complete shader code wrapped in \`\`\`glsl code blocks.`

    // Make request to Claude API
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': anthropicApiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 4000,
        messages: [
          {
            role: 'user',
            content: message
          }
        ],
        system: systemPrompt
      })
    })

    if (!response.ok) {
      const error = await response.text()
      console.error('Claude API error:', error)
      return new Response(
        JSON.stringify({ error: `Claude API error: ${error}` }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      )
    }

    const data = await response.json()
    const assistantMessage = data.content[0].text

    // Extract GLSL code from the response
    const glslMatch = assistantMessage.match(/```glsl\n([\s\S]*?)\n```/)
    const shaderCode = glslMatch ? glslMatch[1] : null

    return new Response(
      JSON.stringify({
        message: assistantMessage,
        shaderCode: shaderCode
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    )

  } catch (error) {
    console.error('Error:', error)
    return new Response(
      JSON.stringify({ error: 'Internal server error' }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    )
  }
})