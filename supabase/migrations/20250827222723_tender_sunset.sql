/*
  # Remove users table and update shaders table

  1. Changes
    - Drop the users table since we'll use auth.users display_name instead
    - Remove foreign key constraint from shaders table that references users table
    - Keep user_id in shaders table as it references auth.users directly

  2. Security
    - Maintain existing RLS policies on shaders table
*/

-- Remove foreign key constraint that references the users table
ALTER TABLE shaders DROP CONSTRAINT IF EXISTS shaders_user_id_fkey;

-- Add foreign key constraint that references auth.users directly
ALTER TABLE shaders ADD CONSTRAINT shaders_user_id_fkey 
  FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Drop the users table
DROP TABLE IF EXISTS users;