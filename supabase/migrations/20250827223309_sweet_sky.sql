/*
  # Add foreign key constraint for shaders table

  1. Changes
    - Add foreign key constraint linking `shaders.user_id` to `auth.users.id`
    - Enable cascade deletion so shaders are removed when users are deleted
  
  2. Security
    - Maintains existing RLS policies
    - No changes to existing permissions
*/

-- Add foreign key constraint linking shaders.user_id to auth.users.id
ALTER TABLE public.shaders
ADD CONSTRAINT fk_shaders_user_id
FOREIGN KEY (user_id)
REFERENCES auth.users (id)
ON DELETE CASCADE;