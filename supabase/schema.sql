-- TripWardrobe AI Database Schema (PostgreSQL / Supabase)

CREATE TABLE IF NOT EXISTS closet_items (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'top',
  warmth_level TEXT DEFAULT 'medium',
  color TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS trips (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  destination TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  vibe TEXT DEFAULT 'Minimalist',
  weather_summary JSONB,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS trip_outfits (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  trip_id UUID REFERENCES trips(id) ON DELETE CASCADE,
  day_number INT NOT NULL,
  date DATE,
  activity TEXT,
  outfit_items JSONB NOT NULL,
  styling_tip TEXT,
  missing_items JSONB DEFAULT '[]'::jsonb,
  is_packed BOOLEAN DEFAULT false
);

-- Indexes for fast lookups
CREATE INDEX IF NOT EXISTS idx_closet_user ON closet_items(user_id);
CREATE INDEX IF NOT EXISTS idx_trips_user ON trips(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_outfits_trip ON trip_outfits(trip_id, day_number);
