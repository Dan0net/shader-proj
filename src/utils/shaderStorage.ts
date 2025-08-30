import { supabase } from '../lib/supabase';

export interface UserShader {
  id: string;
  name: string;
  description: string;
  fragmentShader: string;
  createdAt: string;
  userId?: string | null;
  userEmail?: string;
  userDisplayName?: string;
  isUserCreated?: boolean;
  uniformValues?: Record<string, 
    | number 
    | { 
        value: number | [number, number] | [number, number, number] | [number, number, number, number]; 
        min: number; 
        max: number; 
        step: number;
        type?: 'float' | 'int' | 'vec2' | 'vec3' | 'vec4';
      }
  >;
}

export async function saveShaderToSupabase(shader: Omit<UserShader, 'id' | 'createdAt' | 'userId' | 'isUserCreated'>): Promise<UserShader | null> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      throw new Error('User must be authenticated to save shaders');
    }

    const { data, error } = await supabase
      .from('shaders')
      .insert({
        name: shader.name,
        description: shader.description || '',
        fragment_shader: shader.fragmentShader,
        user_id: user.id,
        user_display_name: user.user_metadata?.display_name || user.email,
        uniform_values: shader.uniformValues || {}
      })
      .select()
      .single();

    if (error) throw error;

    return {
      id: data.id,
      name: data.name,
      description: data.description,
      fragmentShader: data.fragment_shader,
      createdAt: data.created_at,
      userId: data.user_id,
      userDisplayName: data.user_display_name,
      isUserCreated: true,
      uniformValues: data.uniform_values || {}
    };
  } catch (error) {
    console.error('Failed to save shader:', error);
    return null;
  }
}

export async function getAllShaders(): Promise<UserShader[]> {
  try {
    // Get all shaders
    const { data: shaders, error } = await supabase
      .from('shaders')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;

    // Get current user
    const { data: { user } } = await supabase.auth.getUser();

    return shaders.map(shader => ({
      id: shader.id,
      name: shader.name,
      description: shader.description,
      fragmentShader: shader.fragment_shader,
      createdAt: shader.created_at,
      userId: shader.user_id,
      userDisplayName: shader.user_display_name || 'Anonymous',
      userEmail: shader.user_id === user?.id ? 'You' : (shader.user_display_name || 'Anonymous'),
      isUserCreated: true,
      uniformValues: shader.uniform_values || {}
    }));
  } catch (error) {
    console.error('Failed to load shaders:', error);
    return [];
  }
}

export async function getUserShaders(): Promise<UserShader[]> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) return [];
    
    const { data, error } = await supabase
      .from('shaders')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) throw error;

    return data.map(shader => ({
      id: shader.id,
      name: shader.name,
      description: shader.description,
      fragmentShader: shader.fragment_shader,
      createdAt: shader.created_at,
      userId: shader.user_id,
      isUserCreated: true,
      uniformValues: data.uniform_values || {}
    }));
  } catch (error) {
    console.error('Failed to load user shaders:', error);
    return [];
  }
}

export async function deleteUserShader(id: string): Promise<boolean> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      throw new Error('User must be authenticated to delete shaders');
    }

    const { error } = await supabase
      .from('shaders')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id);

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Failed to delete shader:', error);
    return false;
  }
}

export async function updateUserShader(id: string, updates: Partial<Omit<UserShader, 'id' | 'createdAt' | 'userId' | 'isUserCreated'>>): Promise<boolean> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      throw new Error('User must be authenticated to update shaders');
    }

    const updateData: any = {};
    if (updates.name) updateData.name = updates.name;
    if (updates.description !== undefined) updateData.description = updates.description;
    if (updates.fragmentShader) updateData.fragment_shader = updates.fragmentShader;
    if (updates.uniformValues !== undefined) updateData.uniform_values = updates.uniformValues;

    const { error } = await supabase
      .from('shaders')
      .update(updateData)
      .eq('id', id)
      .eq('user_id', user.id);

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Failed to update shader:', error);
    return false;
  }
}

export async function getShaderById(id: string): Promise<UserShader | null> {
  try {
    const { data, error } = await supabase
      .from('shaders')
      .select('*')
      .eq('id', id)
      .single();

    if (error) throw error;

    return {
      id: data.id,
      name: data.name,
      description: data.description,
      fragmentShader: data.fragment_shader,
      createdAt: data.created_at,
      userId: data.user_id,
      isUserCreated: true,
      uniformValues: data.uniform_values || {}
    };
  } catch (error) {
    console.error('Failed to get shader:', error);
    return null;
  }
}