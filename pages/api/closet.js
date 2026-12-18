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
    return res.status(200).json({ items: [], note: "Supabase not configured" });
  }

  if (req.method === "GET") {
    const { data, error } = await supabase
      .from("closet_items")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      return res
        .status(500)
        .json({ error: "Could not load your closet right now." });
    }
    return res.status(200).json({ items: data || [] });
  }

  if (req.method === "POST") {
    const {
      name,
      category = "top",
      warmth_level = "medium",
      color = "",
    } = req.body || {};
    if (!name?.trim()) {
      return res.status(400).json({ error: "Item name is required" });
    }

    const { data, error } = await supabase
      .from("closet_items")
      .insert([{ name: name.trim(), category, warmth_level, color }])
      .select()
      .single();

    if (error) {
      return res
        .status(500)
        .json({ error: "Could not add this item right now." });
    }
    return res.status(201).json({ item: data });
  }

  if (req.method === "DELETE") {
    const id = req.body?.id || req.query?.id;
    if (!id) return res.status(400).json({ error: "Item id is required" });

    const { error } = await supabase.from("closet_items").delete().eq("id", id);
    if (error) {
      return res
        .status(500)
        .json({ error: "Could not delete this item right now." });
    }
    return res.status(200).json({ deleted: true, id });
  }

  res.setHeader("Allow", ["GET", "POST", "DELETE"]);
  return res.status(405).json({ error: "Method not allowed" });
}