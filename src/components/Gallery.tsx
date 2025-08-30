import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Zap, Edit3 } from 'lucide-react';
import { getAllShaders } from '../utils/shaderStorage';
import { supabase } from '../lib/supabase';
import ShaderPreview from './ShaderPreview';
import AuthDropdown from './AuthDropdown';

export default function Gallery() {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  type UniformValue = number | [number, number] | [number, number, number] | [number, number, number, number] | {
    value: number | [number, number] | [number, number, number] | [number, number, number, number];
    min?: number; max?: number; step?: number;
  };
  type ShaderItem = {
    id: string;
    name: string;
    description?: string;
    fragmentShader: string;
    uniformValues?: Record<string, UniformValue>;
    userDisplayName?: string;
  };
  const [userShaders, setUserShaders] = useState<ShaderItem[]>([]);
  const [user, setUser] = useState<{ user_metadata?: { display_name?: string }; email?: string } | null>(null);
  const [loading, setLoading] = useState(true);
  // We now render static thumbnails for all previews; no visibility gating

  useEffect(() => {
    // Get initial user
    supabase.auth.getUser().then(({ data: { user } }) => {
      setUser(user);
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      if (event === 'SIGNED_IN') {
        loadShaders();
      }
    });

    loadShaders();

    return () => subscription.unsubscribe();
  }, []);

  // No intersection observer or gated compilation; thumbnails render offscreen per tile

  const loadShaders = async () => {
    setLoading(true);
    const shaders = await getAllShaders();
    setUserShaders(shaders);
    setLoading(false);
  };

  // Delete handler removed in this simplified gallery; edit page handles deletion

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    await loadShaders(); // Reload to show all shaders without user context
  };

  return (
    <div className="min-h-screen bg-gray-900">
      {/* Header */}
      <div className="bg-gray-800 px-4 py-3">
        <div className="w-full">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center space-x-3 mb-2">
                <div className="relative">
                  <Zap className="w-10 h-10 text-yellow-400 animate-pulse" />
                  <div className="absolute inset-0 w-10 h-10 bg-gradient-to-r from-yellow-400 via-white to-yellow-400 opacity-30 animate-shine rounded-full blur-sm"></div>
                </div>
                <h1 className="text-2xl font-bold text-white">Shader Gallery</h1>
              </div>
              <p className="text-gray-300">
                Explore interactive shader effects. Hover to preview, click to edit.
                {userShaders.length > 0 && (
                  <span className="ml-2 text-blue-400">
                    ({userShaders.length} saved shader{userShaders.length !== 1 ? 's' : ''})
                  </span>
                )}
              </p>
            </div>
            <div className="flex items-center space-x-4">
              {user ? (
                <div className="flex items-center space-x-3">
                  <span className="text-gray-300">
                    Welcome, {user.user_metadata?.display_name || user.email}
                  </span>
                  <button
                    onClick={handleSignOut}
                    className="text-gray-400 hover:text-white transition-colors"
                  >
                    Sign Out
                  </button>
                </div>
              ) : (
                <AuthDropdown onAuthSuccess={loadShaders} />
              )}
              <Link
                to="/editor/new"
                className="flex items-center space-x-2 bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg transition-colors"
                title="Create New Shader"
              >
                <Edit3 size={16} />
                <span className="text-sm font-medium">New Shader</span>
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Gallery Grid */}
      <div>
        {loading && (
          <div className="text-center py-4">
            <div className="text-gray-400">Loading shaders...</div>
          </div>
        )}
        
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {userShaders.map((shader) => (
            <Link
              key={shader.id}
              to={`/editor/${shader.id}`}
              className="group block"
              data-shader-id={shader.id}
              onMouseEnter={() => setHoveredId(shader.id)}
              onMouseLeave={() => setHoveredId(null)}
            >
              <div className="bg-gray-800 overflow-hidden transition-all duration-300">
                {/* Preview */}
                <div className="aspect-square relative overflow-hidden group">
                  <ShaderPreview
                    fragmentShader={shader.fragmentShader}
                    isHovered={hoveredId === shader.id}
                    className="w-full h-full"
                    uniformValues={shader.uniformValues}
                  />

                 
                  {/* Bottom overlay text - shows on hover */}
                  <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-4 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                    <h3 className="text-lg font-bold text-white mb-1">{shader.name}</h3>
                    <p className="text-gray-300 text-sm mb-2">
                      {shader.description || 'Custom shader'}
                    </p>
                    <div className="text-xs text-blue-400 bg-blue-400/20 px-2 py-1 rounded-full inline-block">
                      {shader.userDisplayName}
                    </div>
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}