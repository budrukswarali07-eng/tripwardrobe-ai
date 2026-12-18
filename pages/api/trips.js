import { createClient } from "@supabase/supabase-js";

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}

export default async function handler(req, res) {
  const supabase = getSupabase();
  if (!supabase) {
    return res.status(200).json({ trips: [], note: "Supabase not configured" });
  }

  if (req.method === "GET") {
    const { data, error } = await supabase
      .from("trips")
      .select("*, trip_outfits(*)")
      .order("created_at", { ascending: false })
      .limit(10);

    if (error) {
      return res
        .status(500)
        .json({ error: "Could not load saved trips right now." });
    }
    return res.status(200).json({ trips: data || [] });
  }

  if (req.method === "POST") {
    const {
      destination,
      start_date,
      end_date,
      vibe,
      weather_summary,
      outfits,
    } = req.body || {};

    const { data: trip, error: tripErr } = await supabase
      .from("trips")
      .insert([{ destination, start_date, end_date, vibe, weather_summary }])
      .select()
      .single();

    if (tripErr) {
      return res
        .status(500)
        .json({ error: "Could not save this trip right now." });
    }

    let insertedOutfits = [];
    if (Array.isArray(outfits) && outfits.length > 0) {
      const rows = outfits.map((o) => ({
        trip_id: trip.id,
        day_number: o.day,
        date: o.date && /^\d{4}-\d{2}-\d{2}$/.test(o.date) ? o.date : null,
        activity: o.activity,
        outfit_items: o.items || [],
        styling_tip: o.stylingTip || "",
        missing_items: o.missingItems || [],
        is_packed: Boolean(o.isPacked),
      }));
      const { data: savedOutfits } = await supabase
        .from("trip_outfits")
        .insert(rows)
        .select();
      insertedOutfits = savedOutfits || [];
    }

    return res
      .status(201)
      .json({ trip: { ...trip, trip_outfits: insertedOutfits } });
  }

  // Persist day-level packed status
  if (req.method === "PATCH") {
    const { tripOutfitId, is_packed } = req.body || {};
    if (!tripOutfitId) {
      return res.status(400).json({ error: "tripOutfitId is required" });
    }

    const { data, error } = await supabase
      .from("trip_outfits")
      .update({ is_packed: Boolean(is_packed) })
      .eq("id", tripOutfitId)
      .select()
      .single();

    if (error) {
      return res
        .status(500)
        .json({ error: "Could not update packed status right now." });
    }
    return res.status(200).json({ outfit: data });
  }

  // Delete a saved trip (cascades to trip_outfits)
  if (req.method === "DELETE") {
    const id = req.body?.id || req.query?.id;
    if (!id) return res.status(400).json({ error: "Trip id is required" });

    const { error } = await supabase.from("trips").delete().eq("id", id);
    if (error) {
      return res
        .status(500)
        .json({ error: "Could not delete this trip right now." });
    }
    return res.status(200).json({ deleted: true, id });
  }

  res.setHeader("Allow", ["GET", "POST", "PATCH", "DELETE"]);
  return res.status(405).json({ error: "Method not allowed" });
}