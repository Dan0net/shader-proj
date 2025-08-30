/*
  # Create shaders table

  1. New Tables
    - `shaders`
      - `id` (uuid, primary key)
      - `name` (text, shader name)
      - `description` (text, optional description)
      - `fragment_shader` (text, GLSL code)
      - `user_id` (uuid, references auth.users)
      - `created_at` (timestamp)
      - `updated_at` (timestamp)

  2. Security
    - Enable RLS on `shaders` table
    - Add policy for users to read all public shaders
    - Add policy for users to manage their own shaders
*/

CREATE TABLE IF NOT EXISTS shaders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text DEFAULT '',
  fragment_shader text NOT NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE shaders ENABLE ROW LEVEL SECURITY;

-- Allow users to read all shaders (public gallery)
CREATE POLICY "Anyone can read shaders"
  ON shaders
  FOR SELECT
  TO authenticated, anon
  USING (true);

-- Allow authenticated users to insert their own shaders
CREATE POLICY "Users can create their own shaders"
  ON shaders
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- Allow users to update their own shaders
CREATE POLICY "Users can update their own shaders"
  ON shaders
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Allow users to delete their own shaders
CREATE POLICY "Users can delete their own shaders"
  ON shaders
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Create updated_at trigger
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_shaders_updated_at
  BEFORE UPDATE ON shaders
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();