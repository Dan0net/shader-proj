import React, { useState, useCallback, useEffect, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Play, Pause, Save, MessageSquare, Edit3, Check, X, Trash2, Maximize, ChevronDown, ChevronUp } from 'lucide-react';
import CodeEditor from './CodeEditor';
import WebGLCanvas from './WebGLCanvas';
import ShaderControls, { ShaderControl } from './ShaderControls';
import { shaderGallery } from '../data/shaders';
import { saveShaderToSupabase, updateUserShader, getShaderById, getUserShaders } from '../utils/shaderStorage';
import { supabase } from '../lib/supabase';
import SaveShaderModal from './SaveShaderModal';
import AuthDropdown from './AuthDropdown';
import DeleteConfirmModal from './DeleteConfirmModal';

const defaultFragmentShader = `void main() {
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
}`;

export default function Editor() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [fragmentShader, setFragmentShader] = useState('');
  const [isPlaying, setIsPlaying] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [shaderName, setShaderName] = useState('New Shader');
  const [shaderDescription, setShaderDescription] = useState('');
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [isUserShader, setIsUserShader] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [currentShaderUserId, setCurrentShaderUserId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<any[]>([
    {
      id: '1',
      type: 'assistant',
      content: "Hi! I'm Claude, your AI shader assistant. I can help you create and modify GLSL shaders. You can ask me to:\n\n• Generate new shader effects\n• Modify existing shaders\n• Add specific visual elements\n• Explain shader concepts\n• Fix shader errors\n\nWhat would you like to create?",
      timestamp: new Date()
    }
  ]);
  const [chatInput, setChatInput] = useState('');
  const [isLoadingChat, setIsLoadingChat] = useState(false);
  const chatMessagesRef = useRef<HTMLDivElement>(null);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [tempTitle, setTempTitle] = useState('');
  const titleInputRef = useRef<HTMLInputElement>(null);
  const [showSaveAsModal, setShowSaveAsModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [renderScale, setRenderScale] = useState(2);
  const [fps, setFps] = useState<number | null>(null);
  const [uniformValues, setUniformValues] = useState<Record<string, number | [number, number] | [number, number, number] | [number, number, number, number]>>({});
  const [controls, setControls] = useState<ShaderControl[]>([]);
  const [panelStates, setPanelStates] = useState({
    controls: true,
    editor: true,
    assistant: true
  });

  // Get user auth state
  useEffect(() => {
    const initializeAuth = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        if (error) {
          console.error('Auth session error:', error);
          setUser(null);
        } else {
          setUser(session?.user ?? null);
        }
      } catch (error) {
        console.error('Failed to get session:', error);
        setUser(null);
      }
    };
    
    initializeAuth();
    
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
    });
    
    return () => subscription.unsubscribe();
  }, []);

  // Load shader data based on ID
  useEffect(() => {
    const loadShader = async () => {
      if (id && id !== 'new') {
        // Check built-in shaders first
        let shader = shaderGallery.find(s => s.id === id);
        let isUser = false;
        let userId = null;
        
        // If not found, check user shaders
        if (!shader) {
          const userShader = await getShaderById(id);
          if (userShader) {
            shader = userShader;
            isUser = true;
            userId = userShader.userId;
          }
        }
        
        if (shader) {
          setFragmentShader(shader.fragmentShader);
          setShaderName(shader.name);
          setShaderDescription(shader.description || '');
          setIsUserShader(isUser);
          setCurrentShaderUserId(userId);
          
          // Load uniform values if they exist
          const savedUniformValues = shader.uniformValues || {};
          
          // Create controls from saved uniform values (with ranges if available)
          const savedControls = Object.entries(savedUniformValues).map(([name, uniformData]) => {
            // Handle both old format (just numbers) and new format (objects with ranges)
            if (typeof uniformData === 'number') {
              return {
                id: `saved-${Date.now()}-${name}`,
                name,
                min: 0,
                max: 1,
                value: uniformData,
                step: 0.01,
                type: 'float'
              } as ShaderControl;
            } else {
              // Cast uniformData to proper type to avoid TypeScript errors
              const ud = uniformData as {
                value: number | [number, number] | [number, number, number] | [number, number, number, number];
                min?: number;
                max?: number;
                step?: number;
                type?: 'float' | 'int' | 'vec2' | 'vec3' | 'vec4';
              };
              
              // Get the type from saved data or infer from value structure
              let type: 'float' | 'int' | 'vec2' | 'vec3' | 'vec4' = 'float';
              let defaultValue: number | [number, number] | [number, number, number] | [number, number, number, number] = 0.5;
              
              // First check if type is explicitly saved
              if (ud.type) {
                type = ud.type;
              } else if (Array.isArray(ud.value)) {
                // Otherwise infer from array length
                switch (ud.value.length) {
                  case 2:
                    type = 'vec2';
                    defaultValue = [0.5, 0.5] as [number, number];
                    break;
                  case 3:
                    type = 'vec3';
                    defaultValue = [0.5, 0.5, 0.5] as [number, number, number];
                    break;
                  case 4:
                    type = 'vec4';
                    defaultValue = [0.5, 0.5, 0.5, 0.5] as [number, number, number, number];
                    break;
                }
              }
              
              return {
                id: `saved-${Date.now()}-${name}`,
                name,
                min: ud.min || 0,
                max: ud.max || 1,
                value: ud.value || defaultValue,
                step: (type === 'int') ? 1 : (ud.step || 0.01),
                type
              } as ShaderControl;
            }
          });
          setControls(savedControls);
          
          // Extract just the values for the WebGL canvas
          const justValues = Object.entries(savedUniformValues).reduce((acc, [name, uniformData]) => {
            if (typeof uniformData === 'number') {
              acc[name] = uniformData;
            } else {
              // Cast to any to avoid TypeScript errors with complex types
              const ud = uniformData as any;
              acc[name] = ud.value;
            }
            return acc;
          }, {} as Record<string, number | [number, number] | [number, number, number] | [number, number, number, number]>);
          
          setTimeout(() => {
            setUniformValues(justValues);
          }, 500); // Give more time for shader to compile and render loop to initialize
        } else {
          // Shader not found, redirect to new shader
          navigate('/editor/new');
        }
      } else if (id === 'new') {
        // Only load default shader for new shaders
        setFragmentShader(defaultFragmentShader);
        setShaderName('New Shader');
        setShaderDescription('');
        setIsUserShader(false);
        setCurrentShaderUserId(null);
        setUniformValues({});
        setControls([]);
      }
    };

    loadShader();
  }, [id, navigate]);

  // Focus input when editing starts
  useEffect(() => {
    if (isEditingTitle && titleInputRef.current) {
      titleInputRef.current.focus();
      titleInputRef.current.select();
    }
  }, [isEditingTitle]);

  const handleShaderChange = useCallback((newShader: string) => {
    setFragmentShader(newShader);
  }, []);

  const handleError = useCallback((errorMessage: string | null) => {
    setError(errorMessage);
  }, []);

  const handleReset = useCallback(() => {
    const resetShader = async () => {
      if (id && id !== 'new') {
        let shader = shaderGallery.find(s => s.id === id);
        
        if (!shader) {
          const userShaders = await getUserShaders();
          shader = userShaders.find(s => s.id === id);
        }
        
        if (shader) {
          setFragmentShader(shader.fragmentShader);
        }
      } else {
        setFragmentShader(defaultFragmentShader);
      }
      setError(null);
    };
    
    resetShader();
  }, [id]);

  const togglePlayback = useCallback(() => {
    setIsPlaying(!isPlaying);
  }, [isPlaying]);

  const toggleRenderScale = useCallback(() => {
    setRenderScale(current => {
      if (current === 2) return 0.5;
      if (current === 0.5) return 1;
      return 2;
    });
  }, []);

  const handleSave = useCallback((name: string, description: string) => {
    const saveShader = async () => {
      if (!user) {
        alert('Please sign in to save shaders');
        return;
      }

      // Create uniform data with ranges and type information
      const uniformData = controls.reduce((acc, control) => {
        acc[control.name] = {
          value: control.value,
          min: control.min,
          max: control.max,
          step: control.step,
          type: control.type // Save the type information
        };
        return acc;
      }, {} as Record<string, any>);
      if (isUserShader && id && id !== 'new' && currentShaderUserId === user.id) {
        // Update existing user shader
        const success = await updateUserShader(id, {
          name,
          description,
          fragmentShader,
          uniformValues: uniformData
        });
        
        if (success) {
          setShaderName(name);
          setShaderDescription(description);
        }
      } else {
        // Save as new shader
        const savedShader = await saveShaderToSupabase({
          name,
          description,
          fragmentShader,
          uniformValues: uniformData
        });
        
        if (savedShader) {
          // Navigate to the new shader
          navigate(`/editor/${savedShader.id}`);
        }
      }
    };

    saveShader();
  }, [fragmentShader, isUserShader, id, user, currentShaderUserId, controls, navigate]);

  const handleSaveAs = useCallback((name: string, description: string) => {
    const saveAsNewShader = async () => {
      if (!user) {
        alert('Please sign in to save shaders');
        return;
      }

      // Create uniform data with ranges and type information
      const uniformData = controls.reduce((acc, control) => {
        acc[control.name] = {
          value: control.value,
          min: control.min,
          max: control.max,
          step: control.step,
          type: control.type // Save the type information
        };
        return acc;
      }, {} as Record<string, any>);
      // Always save as new shader
      const savedShader = await saveShaderToSupabase({
        name,
        description,
        fragmentShader,
        uniformValues: uniformData
      });
      
      if (savedShader) {
        // Navigate to the new shader
        navigate(`/editor/${savedShader.id}`);
      }
    };

    saveAsNewShader();
  }, [fragmentShader, user, controls, navigate]);

  const handleDelete = useCallback(async () => {
    const { deleteUserShader } = await import('../utils/shaderStorage');
    const success = await deleteUserShader(id!);
    
    if (success) {
      // Navigate back to gallery
      navigate('/');
    } else {
      alert('Failed to delete shader. Please try again.');
    }
    
    setShowDeleteModal(false);
  }, [id, navigate]);
  const canUpdate = user && isUserShader && currentShaderUserId === user?.id;
  const canSaveAs = user;

  const handleTitleEdit = () => {
    if (!canUpdate) return;
    setTempTitle(shaderName);
    setIsEditingTitle(true);
  };

  const handleTitleSave = async () => {
    if (!tempTitle.trim()) {
      setIsEditingTitle(false);
      return;
    }

    if (isUserShader && id && id !== 'new' && currentShaderUserId === user?.id) {
      const success = await updateUserShader(id, {
        name: tempTitle.trim(),
        description: shaderDescription,
        fragmentShader,
        uniformValues
      });
      
      if (success) {
        setShaderName(tempTitle.trim());
      }
    } else {
      setShaderName(tempTitle.trim());
    }
    
    setIsEditingTitle(false);
  };

  const handleTitleCancel = () => {
    setTempTitle('');
    setIsEditingTitle(false);
  };

  const handleTitleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleTitleSave();
    } else if (e.key === 'Escape') {
      handleTitleCancel();
    }
  };

  const handleChatShaderUpdate = useCallback((newShader: string) => {
    setFragmentShader(newShader);
    setError(null);
  }, []);

  const handleControlsChange = useCallback((newControls: ShaderControl[]) => {
    setControls(newControls);
  }, []);

  const handleUniformValueChange = useCallback((name: string, value: number | [number, number] | [number, number, number] | [number, number, number, number]) => {
    setUniformValues(prev => ({
      ...prev,
      [name]: value
    }));
  }, []);

  const togglePanel = useCallback((panel: 'controls' | 'editor' | 'assistant') => {
    setPanelStates(prev => ({
      ...prev,
      [panel]: !prev[panel]
    }));
  }, []);
  const handleSendMessage = async () => {
    if (!chatInput.trim() || isLoadingChat || !user) return;

    const userMessage = {
      id: Date.now().toString(),
      type: 'user',
      content: chatInput.trim(),
      timestamp: new Date()
    };

    setChatMessages(prev => [...prev, userMessage]);
    setChatInput('');
    setIsLoadingChat(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session) {
        throw new Error('No active session');
      }

      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat-with-claude`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          message: chatInput.trim(),
          currentShader: fragmentShader
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to get response from AI');
      }

      const data = await response.json();
      
      const assistantMessage = {
        id: (Date.now() + 1).toString(),
        type: 'assistant',
        content: data.message,
        timestamp: new Date()
      };

      setChatMessages(prev => [...prev, assistantMessage]);
      
      if (data.shaderCode) {
        handleChatShaderUpdate(data.shaderCode);
      }
      
    } catch (error) {
      console.error('Chat error:', error);
      
      const errorMessage = {
        id: (Date.now() + 1).toString(),
        type: 'assistant',
        content: `Sorry, I encountered an error: ${error instanceof Error ? error.message : 'Unknown error'}. Please try again.`,
        timestamp: new Date()
      };
      
      setChatMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoadingChat(false);
    }
  };

  const handleChatKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  // Auto-scroll chat to bottom when new messages are added
  useEffect(() => {
    if (chatMessagesRef.current) {
      chatMessagesRef.current.scrollTop = chatMessagesRef.current.scrollHeight;
    }
  }, [chatMessages, isLoadingChat]);

  return (
    <div className="h-screen flex flex-col bg-gray-900">
      {/* Header */}
      <div className="bg-gray-800 border-b border-gray-700 px-4 py-2 flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <Link
            to="/"
            className="flex items-center space-x-2 text-gray-300 hover:text-white transition-colors"
          >
            <ArrowLeft size={20} />
            <span>Gallery</span>
          </Link>
          <div className="h-6 w-px bg-gray-600" />
          <div className="flex items-center space-x-2">
            {isEditingTitle ? (
              <div className="flex items-center space-x-2">
                <input
                  ref={titleInputRef}
                  type="text"
                  value={tempTitle}
                  onChange={(e) => setTempTitle(e.target.value)}
                  onKeyDown={handleTitleKeyPress}
                  className="bg-gray-700 text-white px-2 py-1 rounded text-lg font-semibold border border-gray-600 focus:outline-none focus:border-blue-500"
                  placeholder="Shader name..."
                />
                <button
                  onClick={handleTitleSave}
                  className="text-green-400 hover:text-green-300 transition-colors"
                  title="Save name"
                >
                  <Check size={16} />
                </button>
                <button
                  onClick={handleTitleCancel}
                  className="text-red-400 hover:text-red-300 transition-colors"
                  title="Cancel"
                >
                  <X size={16} />
                </button>
              </div>
            ) : (
              <div className="flex items-center space-x-2 group">
                <h1 className="text-white font-semibold text-lg">{shaderName}</h1>
                {canUpdate && (
                  <button
                    onClick={handleTitleEdit}
                    className="text-gray-400 hover:text-white transition-colors opacity-0 group-hover:opacity-100"
                    title="Rename shader"
                  >
                    <Edit3 size={16} />
                  </button>
                )}
              </div>
            )}
            {error && (
              <div className="text-red-400 text-sm bg-red-900/20 px-2 py-1 rounded">
                Compilation Error
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center space-x-2">
          <div className="flex items-center space-x-2">
            {canUpdate && (
              <button
                onClick={() => {
                  setShowSaveModal(true);
                }}
                className="flex items-center space-x-1 bg-green-600 hover:bg-green-700 text-white px-3 py-1 rounded transition-colors"
              >
                <Save size={16} />
                <span className="text-sm">Save</span>
              </button>
            )}
            
            {canSaveAs ? (
              <button
                onClick={() => {
                  setShowSaveAsModal(true);
                }}
                className="flex items-center space-x-1 bg-blue-600 hover:bg-blue-700 text-white px-3 py-1 rounded transition-colors"
              >
                <Save size={16} />
                <span className="text-sm">Duplicate</span>
              </button>
            ) : (
              <div title="Sign in to save shaders">
                <AuthDropdown />
              </div>
            )}
            
            {canUpdate && (
              <button
                onClick={() => setShowDeleteModal(true)}
                className="flex items-center space-x-1 bg-red-600 hover:bg-red-700 text-white px-3 py-1 rounded transition-colors"
                title="Delete shader"
              >
                <Trash2 size={16} />
                <span className="text-sm">Delete</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Left Panel - Code Editor and AI Assistant */}
        <div className="w-full lg:w-1/2 h-1/2 lg:h-full border-b lg:border-b-0 lg:border-r border-gray-700 flex flex-col">
          {/* Shader Controls */}
          <div className={`border-b border-gray-700 ${panelStates.controls ? 'flex-none' : 'flex-none'}`}>
            <div className="bg-gray-800 px-4 py-2 flex items-center justify-between cursor-pointer" onClick={() => togglePanel('controls')}>
              <div className="flex items-center space-x-2">
                <h3 className="text-white text-sm font-medium">Shader Controls</h3>
                {controls.length > 0 && (
                  <span className="text-xs text-gray-400 bg-gray-700 px-2 py-1 rounded">
                    {controls.length}
                  </span>
                )}
              </div>
              <button className="text-gray-400 hover:text-white transition-colors">
                {panelStates.controls ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
            </div>
            <div className={`transition-all duration-300 ease-in-out overflow-hidden ${
              panelStates.controls ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'
            }`}>
              <ShaderControls
                controls={controls}
                onControlsChange={handleControlsChange}
                onValueChange={handleUniformValueChange}
                fragmentShader={fragmentShader}
              />
            </div>
          </div>
          
          {/* Code Editor */}
          <div className={`border-b border-gray-700 flex flex-col min-h-0 transition-all duration-300 ease-in-out ${
            panelStates.editor ? 'flex-1' : 'flex-none'
          }`}>
            <div className="bg-gray-800 px-4 py-2 border-b border-gray-700 flex items-center justify-between cursor-pointer" onClick={() => togglePanel('editor')}>
              <h2 className="text-white text-sm font-medium">Fragment Shader</h2>
              <button className="text-gray-400 hover:text-white transition-colors">
                {panelStates.editor ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
            </div>
            <div className={`transition-all duration-300 ease-in-out overflow-hidden ${
              panelStates.editor ? 'flex-1 opacity-100' : 'h-0 opacity-0'
            }`}>
              <CodeEditor
                value={fragmentShader}
                onChange={handleShaderChange}
                error={error}
                uniformValues={uniformValues}
              />
            </div>
          </div>

          {/* AI Assistant */}
          <div className={`flex flex-col bg-gray-900 transition-all duration-300 ease-in-out flex-none`}>
            <div className="bg-gray-800 px-4 py-2 border-t border-b border-gray-700 flex items-center justify-between cursor-pointer" onClick={() => togglePanel('assistant')}>
              <h2 className="text-white text-sm font-medium">AI Assistant</h2>
              <div className="flex items-center space-x-2">
                {chatMessages.length > 1 && (
                  <span className="text-xs text-gray-400 bg-gray-700 px-2 py-1 rounded">
                    {chatMessages.length - 1} messages
                  </span>
                )}
                <button className="text-gray-400 hover:text-white transition-colors">
                  {panelStates.assistant ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </button>
              </div>
            </div>
            
            <div className={`transition-all duration-300 ease-in-out overflow-hidden ${
              panelStates.assistant ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'
            }`}>
              <div className="flex flex-col max-h-96">
              {/* Messages */}
              <div 
                ref={chatMessagesRef}
                className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0"
              >
                {chatMessages.map((message) => (
                  <div
                    key={message.id}
                    className={`flex ${message.type === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[80%] rounded-lg px-3 py-2 ${
                        message.type === 'user'
                          ? 'bg-blue-600 text-white'
                          : 'bg-gray-700 text-gray-100'
                      }`}
                    >
                      <div className="text-sm whitespace-pre-wrap">{message.content}</div>
                      <div className={`text-xs mt-1 ${
                        message.type === 'user' ? 'text-blue-200' : 'text-gray-400'
                      }`}>
                        {message.timestamp.toLocaleTimeString()}
                      </div>
                    </div>
                  </div>
                ))}
                
                {isLoadingChat && (
                  <div className="flex justify-start">
                    <div className="bg-gray-700 text-gray-100 rounded-lg px-3 py-2">
                      <div className="flex items-center space-x-2">
                        <div className="w-2 h-2 bg-purple-400 rounded-full animate-bounce" />
                        <div className="w-2 h-2 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: '0.1s' }} />
                        <div className="w-2 h-2 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }} />
                        <span className="text-sm">Generating shader...</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Input */}
              <div className="border-t border-gray-700 p-4">
                <div className="flex space-x-2">
                  <textarea
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyPress={handleChatKeyPress}
                    placeholder={user ? "Describe the shader effect you want..." : "Please sign in to use AI chat"}
                    className="flex-1 bg-gray-700 text-white rounded-lg px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-purple-500"
                    rows={1}
                  />
                </div>
                
                {user ? (
                  <></>
                ) : (
                  <div className="mt-2 text-xs text-red-400">
                    Sign in to chat with Claude AI about shader creation
                  </div>
                )}
              </div>
              </div>
            </div>
          </div>
        </div>

        {/* Canvas Panel */}
        <div className="w-full lg:w-1/2 h-1/2 lg:h-full flex flex-col bg-black overflow-hidden">
          <div className="bg-gray-800 px-4 py-2 border-b border-gray-700 flex items-center justify-between">
            <h2 className="text-white text-sm font-medium">Live Preview</h2>
            <div className="flex items-center space-x-2">
              {fps !== null && (
                <span className="text-xs font-mono text-gray-300" title="Frames per second">
                  {fps} fps
                </span>
              )}
              <button
                onClick={togglePlayback}
                className="p-1 bg-blue-600 hover:bg-blue-700 text-white rounded transition-colors"
                title={isPlaying ? 'Pause animation' : 'Play animation'}
              >
                {isPlaying ? <Pause size={14} /> : <Play size={14} />}
              </button>
              <button
                onClick={toggleRenderScale}
                className="p-1 bg-purple-600 hover:bg-purple-700 text-white rounded transition-colors text-xs font-mono"
                title={`Render scale: ${renderScale}X`}
              >
                {renderScale}X
              </button>
              <button
                onClick={() => {
                  const canvas = document.querySelector('canvas');
                  if (canvas) {
                    canvas.requestFullscreen();
                  }
                }}
                className="p-1 bg-gray-600 hover:bg-gray-700 text-white rounded transition-colors"
                title="Enter fullscreen"
              >
                <Maximize size={14} />
              </button>
            </div>
          </div>
          <div className="flex-1 flex items-center justify-center overflow-hidden">
            <WebGLCanvas
              fragmentShader={fragmentShader}
              isPlaying={isPlaying}
              renderScale={renderScale}
              uniformValues={uniformValues}
              onError={handleError}
              onFpsUpdate={setFps}
            />
          </div>
        </div>
      </div>

      <SaveShaderModal
        isOpen={showSaveModal}
        onClose={() => setShowSaveModal(false)}
        onSave={handleSave}
        initialName={shaderName}
        initialDescription={isUserShader && currentShaderUserId === user?.id ? shaderDescription : ''}
      />
      
      <SaveShaderModal
        isOpen={showSaveAsModal}
        onClose={() => setShowSaveAsModal(false)}
        onSave={handleSaveAs}
        initialName={`${shaderName} (Copy)`}
        initialDescription=""
      />
      
      <DeleteConfirmModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={handleDelete}
        shaderName={shaderName}
      />
    </div>
  );
}