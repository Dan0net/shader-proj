/*
  # Fix foreign key relationship between shaders and auth.users

  1. Changes
    - Drop existing foreign key constraint that references non-existent users table
    - Add proper foreign key constraint referencing auth.users table
    - This enables Supabase to recognize the relationship for joins

  2. Security
    - Maintains existing RLS policies
    - No changes to data access patterns
*/

-- Drop the existing foreign key constraint that references the removed users table
ALTER TABLE public.shaders DROP CONSTRAINT IF EXISTS shaders_user_id_fkey;

-- Add the correct foreign key constraint referencing auth.users
ALTER TABLE public.shaders 
ADD CONSTRAINT shaders_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;