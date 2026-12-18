# TripWardrobe AI

Weather-aware capsule wardrobe and packing planner that turns a destination forecast and a user's existing closet into a cohesive, day-by-day outfit lookbook with an interactive packing checklist.

## Live Demo & Repository
- **Live App:** https://tripwardrobe-ai.vercel.app *(update after deploy)*
- **GitHub:** https://github.com/budrukswarali07-eng/tripwardrobe-ai

## The Problem
Travelers routinely overpack or bring weather-inappropriate clothes because pairing mix-and-match outfits across changing temperatures, daily activities, and personal aesthetics is tedious. Static checklists can't adapt to real forecasts or what a user already owns.

## Key Features
- **Live Weather Integration:** Automatically geocodes any destination and pulls daily temperature highs/lows and rain probability via **Open-Meteo** (no API key required).
- **AI Capsule Styling Engine:** Uses **Groq (`openai/gpt-oss-120b`)** with strict JSON schema prompting to generate weather-matched daily outfits, styling notes, and missing-essential alerts from the user's own closet.
- **Interactive Packing Checklist:** Check off packed items per day with a live completion progress bar.
- **Graceful Fallback Engine:** Automatically switches to a deterministic local capsule engine if the LLM API key is missing or rate-limited—ensuring zero broken demo states.
- **PostgreSQL Persistence (Supabase):** Relational schema for reusable virtual closets (`closet_items`), saved trips (`trips`), and generated daily outfits (`trip_outfits`) with indexed lookups.

## Architecture & Tech Stack
- **Frontend:** Next.js 14 (Pages Router), React 18, Tailwind CSS
- **Backend API:** Next.js Serverless API Routes (`/api/generate-wardrobe`, `/api/trips`)
- **AI Engine:** Groq API (`openai/gpt-oss-120b`)
- **Weather Data:** Open-Meteo Geocoding & Forecast API
- **Database:** Supabase (PostgreSQL)
- **Deployment:** Vercel

### Interesting Technical Decision
To guarantee demo stability and fast responses, `/api/generate-wardrobe` fetches live Open-Meteo weather data first, injects the structured daily forecast JSON into the Groq system prompt, strips any accidental markdown code fences before `JSON.parse()`, and falls back to a deterministic capsule pairing engine on failure.

## Database Schema
Defined in `supabase/schema.sql`:
- `closet_items` — user's reusable wardrobe pieces (category, warmth level, color)
- `trips` — destination, dates, aesthetic vibe, cached weather summary
- `trip_outfits` — day-by-day outfit items, styling notes, missing essentials, packed state

## Local Setup
1. Clone the repo and install dependencies:
   ```bash
   git clone [https://github.com/budrukswarali07-eng/tripwardrobe-ai.git](https://github.com/budrukswarali07-eng/tripwardrobe-ai.git)
   cd tripwardrobe-ai
   npm install