import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Play, Code, Trash2, User, Zap, Edit3 } from 'lucide-react';
import { getAllShaders, deleteUserShader } from '../utils/shaderStorage';
import { supabase } from '../lib/supabase';
import ShaderPreview from './ShaderPreview';
import AuthDropdown from './AuthDropdown';

export default function Gallery() {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [userShaders, setUserShaders] = useState<any[]>([]);
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [visibleShaders, setVisibleShaders] = useState<Set<string>>(new Set());
  const [compiledShaders, setCompiledShaders] = useState<Set<string>>(new Set());
  const observerRef = useRef<IntersectionObserver | null>(null);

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

  // Set up intersection observer to track visible shaders
  useEffect(() => {
    // Clean up existing observer
    if (observerRef.current) {
      observerRef.current.disconnect();
    }

    // Create new observer
    observerRef.current = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const shaderId = entry.target.getAttribute('data-shader-id');
          if (!shaderId) return;

          if (entry.isIntersecting) {
            // Shader is visible, add to visible set
            setVisibleShaders(prev => new Set([...prev, shaderId]));
          } else {
            // Shader is not visible, remove from both sets
            setVisibleShaders(prev => {
              const newSet = new Set(prev);
              newSet.delete(shaderId);
              return newSet;
            });
            setCompiledShaders(prev => {
              const newSet = new Set(prev);
              newSet.delete(shaderId);
              return newSet;
            });
          }
        });
      },
      {
        root: null,
        rootMargin: '50px',
        threshold: 0.1
      }
    );

    // Observe all shader elements
    const shaderElements = document.querySelectorAll('[data-shader-id]');
    shaderElements.forEach(element => {
      observerRef.current?.observe(element);
    });

    return () => {
      if (observerRef.current) {
        observerRef.current.disconnect();
      }
    };
  }, [userShaders]);

  // Incremental compilation for visible shaders
  useEffect(() => {
    const visibleArray = Array.from(visibleShaders);
    const compiledArray = Array.from(compiledShaders);
    const toCompile = visibleArray.filter(id => !compiledArray.includes(id));
    
    if (toCompile.length === 0) return;

    let currentIndex = 0;
    const compileNext = () => {
      if (currentIndex < toCompile.length) {
        const shaderId = toCompile[currentIndex];
        setCompiledShaders(prev => new Set([...prev, shaderId]));
        currentIndex++;
        
        // Small delay between compilations
        setTimeout(compileNext, 50);
      }
    };

    // Start compilation with a small delay
    setTimeout(compileNext, 25);
  }, [visibleShaders]);

  const loadShaders = async () => {
    setLoading(true);
    const shaders = await getAllShaders();
    setUserShaders(shaders);
    setLoading(false);
  };

  const handleDeleteShader = async (id: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    if (confirm('Are you sure you want to delete this shader?')) {
      const success = await deleteUserShader(id);
      if (success) {
        await loadShaders();
      }
    }
  };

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
                {/* Preview Canvas */}
                <div className="aspect-square relative overflow-hidden group">
                  {visibleShaders.has(shader.id) && compiledShaders.has(shader.id) ? (
                    <ShaderPreview
                      fragmentShader={shader.fragmentShader}
                      isHovered={hoveredId === shader.id}
                      className="w-full h-full"
                     uniformValues={shader.uniformValues}
                    />
                  ) : visibleShaders.has(shader.id) ? (
                    <div className="w-full h-full bg-gray-700 flex items-center justify-center">
                      <div className="text-gray-400 text-sm">Compiling...</div>
                    </div>
                  ) : (
                    <div className="w-full h-full bg-gray-700 flex items-center justify-center">
                      <div className="text-gray-400 text-sm">Loading...</div>
                    </div>
                  )}

                 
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