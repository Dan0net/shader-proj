/*
  # Add uniform values storage to shaders table

  1. Schema Changes
    - Add `uniform_values` column to `shaders` table
    - Column stores JSON object with uniform name/value pairs
    - Defaults to empty JSON object

  2. Notes
    - Existing shaders will have empty uniform values by default
    - New shaders can store custom uniform configurations
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'shaders' AND column_name = 'uniform_values'
  ) THEN
    ALTER TABLE shaders ADD COLUMN uniform_values jsonb DEFAULT '{}'::jsonb;
  END IF;
END $$;