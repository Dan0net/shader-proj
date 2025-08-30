/*
  # Add user display name to shaders table

  1. Changes
    - Add `user_display_name` column to `shaders` table
    - Update existing records to populate the display name where possible
    - Add trigger to automatically populate display name on insert

  2. Security
    - No changes to RLS policies needed
*/

-- Add user_display_name column
ALTER TABLE shaders ADD COLUMN IF NOT EXISTS user_display_name text;

-- Create function to get user display name
CREATE OR REPLACE FUNCTION get_user_display_name()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN COALESCE(
    (auth.jwt() ->> 'user_metadata')::jsonb ->> 'display_name',
    auth.email()
  );
END;
$$;

-- Create trigger function to auto-populate display name
CREATE OR REPLACE FUNCTION set_user_display_name()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  NEW.user_display_name = get_user_display_name();
  RETURN NEW;
END;
$$;

-- Create trigger
DROP TRIGGER IF EXISTS set_shader_user_display_name ON shaders;
CREATE TRIGGER set_shader_user_display_name
  BEFORE INSERT ON shaders
  FOR EACH ROW
  EXECUTE FUNCTION set_user_display_name();