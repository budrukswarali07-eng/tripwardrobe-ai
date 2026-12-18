import { supabase } from "../lib/supabaseClient";
import { useState, useEffect, useRef } from "react";
import Head from "next/head";

const STARTER_CLOSET = [
  { id: "starter-1", name: "Dark Blue Wide-Leg Jeans", category: "Bottom" },
  { id: "starter-2", name: "Beige Wide-Leg Trousers", category: "Bottom" },
  { id: "starter-3", name: "White Button-Down Shirt", category: "Top" },
  { id: "starter-4", name: "Black Ribbed Turtleneck", category: "Top" },
  { id: "starter-5", name: "Mid-Thigh Camel Coat", category: "Outerwear" },
  { id: "starter-6", name: "Black Ankle Boots", category: "Shoes" },
  { id: "starter-7", name: "Warm Fleece Stockings", category: "Accessory" },
  { id: "starter-8", name: "Mini Pleated Skirt", category: "Bottom" },
];

const QUICK_DESTINATIONS = ["Manali", "Goa", "Jaipur", "Ooty", "Munnar"];

const VIBE_OPTIONS = [
  "Minimalist",
  "Casual Chic",
  "Streetwear",
  "Cozy Winter",
  "Resort / Coastal",
  "Dinner / Evening",
];

const DEFAULT_ACTIVITIES = [
  "Arrival & Cafe Hopping",
  "Local Sightseeing & Market Walk",
  "Scenic Viewpoints & Evening Stroll",
  "Brunch & Departure",
  "Museum Visit & Dinner Out",
  "Adventure / Outdoor Trail",
  "Relaxed Shopping & Leisure",
];

const getFriendlyError = (err, fallback = "Something went wrong. Please try again.") => {
  const msg = String(err?.message || err || "");
  if (/network|fetch|timeout/i.test(msg)) {
    return "Couldn't reach the server. Check your internet connection and try again.";
  }
  if (/supabase|postgres|pgrst/i.test(msg)) {
    return "Couldn't sync with the database right now. Your changes are still visible here.";
  }
  if (/weather|meteo/i.test(msg)) {
    return "Couldn't load live weather right now—showing estimated temperatures.";
  }
  return fallback;
};

export default function Home() {
  const closetInputRef = useRef(null);

  const [destination, setDestination] = useState("Manali");
  const [days, setDays] = useState(3);
  const [startDate, setStartDate] = useState(
    new Date().toISOString().split("T")[0]
  );

  // Auth & Stripe Checkout State
  const [user, setUser] = useState(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState("signin"); // "signin" | "signup"
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authMsg, setAuthMsg] = useState("");
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutStatus, setCheckoutStatus] = useState("");

  const getFormattedTripDate = (dayNumber) => {
    if (!startDate) return `Day ${dayNumber}`;
    const d = new Date(`${startDate}T00:00:00`);
    d.setDate(d.getDate() + (dayNumber - 1));
    return d.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }); // e.g., "20 Dec 2026"
  };

  const [dayPlans, setDayPlans] = useState([
    { day: 1, vibe: "Minimalist", activity: "Arrival & Cafe Hopping" },
    { day: 2, vibe: "Cozy Winter", activity: "Local Sightseeing & Market Walk" },
    { day: 3, vibe: "Casual Chic", activity: "Brunch & Departure" },
  ]);

  // My Closet Modal & Selected Trip Wardrobe
  const [showClosetModal, setShowClosetModal] = useState(false);
  const [dbCloset, setDbCloset] = useState(STARTER_CLOSET);
  const [selectedForTrip, setSelectedForTrip] = useState(
    STARTER_CLOSET.map((i) => i.name)
  );
  const [newClosetName, setNewClosetName] = useState("");
  const [newClosetCategory, setNewClosetCategory] = useState("Top");
  const [closetStatus, setClosetStatus] = useState("");

  // Generation & Results
  const [loading, setLoading] = useState(false);
  const [swappingDay, setSwappingDay] = useState(null);
  const [result, setResult] = useState(null);
  const [packed, setPacked] = useState({});
  const [error, setError] = useState("");

  // Saved Trips & Actions
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [savedTrips, setSavedTrips] = useState([]);
  const [viewingTrip, setViewingTrip] = useState(null);
  const [deletingTripId, setDeletingTripId] = useState(null);
  const [copied, setCopied] = useState(false);
  const [whatsappCopied, setWhatsappCopied] = useState(false);

  // Extra Essentials
  const [customItemInput, setCustomItemInput] = useState("");
  const [customItems, setCustomItems] = useState([]);

  useEffect(() => {
    fetchSavedTrips();
    fetchDbCloset();
  }, []);

  // Supabase Auth session listener
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getUser().then(({ data }) => setUser(data?.user ?? null));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => listener?.subscription?.unsubscribe();
  }, []);

  // Handle Stripe Checkout redirect status
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get("checkout");
    if (status === "success" || status === "demo_success") {
      setCheckoutStatus("Pro Pass unlocked! Thank you for supporting TripWardrobe AI.");
    } else if (status === "cancelled") {
      setCheckoutStatus("Checkout cancelled—you can continue using the planner anytime.");
    }
  }, []);

  // Close modals with Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setShowClosetModal(false);
        setViewingTrip(null);
        setShowAuthModal(false);
      }
    };
    if (showClosetModal || viewingTrip || showAuthModal) {
      window.addEventListener("keydown", handleKeyDown);
      if (showClosetModal) {
        setTimeout(() => closetInputRef.current?.focus(), 80);
      }
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showClosetModal, viewingTrip, showAuthModal]);

  const openClosetModal = () => {
    setClosetStatus("");
    setShowClosetModal(true);
  };

  // Auth & Checkout Handlers
  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthMsg("");
    if (!supabase) {
      setAuthMsg("Supabase Auth is not configured in this environment.");
      return;
    }

    try {
      const { error } =
        authMode === "signup"
          ? await supabase.auth.signUp({ email: authEmail, password: authPassword })
          : await supabase.auth.signInWithPassword({ email: authEmail, password: authPassword });

      if (error) {
        setAuthMsg(error.message);
        return;
      }
      setAuthMsg(
        authMode === "signup"
          ? "Account created! Check your email to confirm."
          : "Signed in!"
      );
      setAuthEmail("");
      setAuthPassword("");
      if (authMode === "signin") setShowAuthModal(false);
    } catch {
      setAuthMsg("Something went wrong. Please try again.");
    }
  };

  const handleSignOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setUser(null);
  };

  const handleUpgradeCheckout = async () => {
    setCheckoutLoading(true);
    setCheckoutStatus("");
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planName: "TripWardrobe AI Pro Pass",
          priceCents: 900,
        }),
      });
      const data = await res.json();
      if (data?.url) {
        window.location.href = data.url;
      } else {
        setCheckoutStatus(data?.error || "Could not start checkout right now.");
      }
    } catch {
      setCheckoutStatus("Could not reach the checkout server.");
    } finally {
      setCheckoutLoading(false);
    }
  };

  // Keep dayPlans synced when Days count changes
  const handleDaysChange = (val) => {
    const n = Math.min(Math.max(Number(val) || 1, 1), 7);
    setDays(n);
    setDayPlans((prev) =>
      Array.from({ length: n }, (_, i) => {
        if (prev[i]) return { ...prev[i], day: i + 1 };
        return {
          day: i + 1,
          vibe: "Minimalist",
          activity: DEFAULT_ACTIVITIES[i % DEFAULT_ACTIVITIES.length],
        };
      })
    );
  };

  const updateDayPlan = (dayIdx, field, value) => {
    setDayPlans((prev) =>
      prev.map((p, idx) => (idx === dayIdx ? { ...p, [field]: value } : p))
    );
  };

  const fetchSavedTrips = async () => {
    try {
      const res = await fetch("/api/trips");
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data?.trips)) setSavedTrips(data.trips);
    } catch {}
  };

  const fetchDbCloset = async () => {
    try {
      const res = await fetch("/api/closet");
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data?.items) && data.items.length > 0) {
        setDbCloset(data.items);
        setSelectedForTrip(data.items.map((i) => i.name));
      }
    } catch {}
  };

  const handleAddClosetItem = async (e) => {
    e.preventDefault();
    const trimmed = newClosetName.trim();
    if (!trimmed) return;
    setClosetStatus("");

    try {
      const res = await fetch("/api/closet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmed,
          category: newClosetCategory,
        }),
      });
      const data = await res.json();
      if (res.ok && data.item) {
        setDbCloset((prev) => [data.item, ...prev]);
        setSelectedForTrip((prev) =>
          prev.includes(data.item.name) ? prev : [...prev, data.item.name]
        );
        setNewClosetName("");
        setClosetStatus("Added to My Closet ✓");
        return;
      }
    } catch {}

    // Local fallback if Supabase isn't connected
    const localItem = {
      id: `local-${Date.now()}`,
      name: trimmed,
      category: newClosetCategory,
    };
    setDbCloset((prev) => [localItem, ...prev]);
    setSelectedForTrip((prev) =>
      prev.includes(localItem.name) ? prev : [...prev, localItem.name]
    );
    setNewClosetName("");
    setClosetStatus("Added locally ✓");
  };

  const handleDeleteClosetItem = async (item) => {
    setDbCloset((prev) => prev.filter((i) => i.id !== item.id));
    setSelectedForTrip((prev) => prev.filter((name) => name !== item.name));

    if (
      !String(item.id).startsWith("starter-") &&
      !String(item.id).startsWith("local-")
    ) {
      try {
        await fetch("/api/closet", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: item.id }),
        });
      } catch {}
    }
  };

  const toggleTripWardrobeItem = (name) => {
    setSelectedForTrip((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
    );
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSaveMessage("");
    setPacked({});
    setCustomItems([]);
    try {
      const res = await fetch("/api/generate-wardrobe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          destination,
          days,
          startDate,
          dayPlans,
          closetItems: selectedForTrip,
        }),
      });
      if (!res.ok) throw new Error("Failed to generate plan");
      const data = await res.json();
      setResult({
        ...data,
        outfits: (data.outfits || []).map((o, idx) => ({
          ...o,
          date: getFormattedTripDate(o.day || idx + 1),
        })),
      });
    } catch (err) {
      setError(
        getFriendlyError(
          err,
          "Could not generate your wardrobe plan. Please try again."
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSaveTrip = async () => {
    if (!result) return;
    setSaving(true);
    setSaveMessage("");
    setError("");
    try {
      const start = startDate ? new Date(`${startDate}T00:00:00`) : new Date();
      const end = new Date(start);
      end.setDate(
        start.getDate() + Math.max((result.outfits?.length || 1) - 1, 0)
      );

      const res = await fetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          destination: result.destination,
          start_date: start.toISOString().split("T")[0],
          end_date: end.toISOString().split("T")[0],
          vibe: dayPlans[0]?.vibe || "Minimalist",
          weather_summary: result.weatherSummary || null,
          outfits: result.outfits || [],
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");

      setSaveMessage("Saved to Supabase ✓");
      fetchSavedTrips();
    } catch (err) {
      setError(
        getFriendlyError(err, "Couldn't save your trip. Please try again.")
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTrip = async (e, id) => {
    e.stopPropagation();
    const confirmed = window.confirm("Delete this saved trip permanently?");
    if (!confirmed) return;

    setDeletingTripId(id);
    setError("");
    try {
      const res = await fetch("/api/trips", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) throw new Error("Delete failed");

      setSavedTrips((prev) => prev.filter((t) => t.id !== id));
      if (viewingTrip?.id === id) setViewingTrip(null);
    } catch (err) {
      setError(
        getFriendlyError(err, "Couldn't delete that trip. Please try again.")
      );
    } finally {
      setDeletingTripId(null);
    }
  };

  const handleLoadSavedTrip = (trip) => {
    const restoredPacked = {};
    const outfits = (trip.trip_outfits || [])
      .sort((a, b) => a.day_number - b.day_number)
      .map((o, idx) => {
        if (o.is_packed) {
          (o.outfit_items || []).forEach((_, i) => {
            restoredPacked[`${o.day_number}-${i}`] = true;
          });
        }
        const w = trip.weather_summary?.[idx];
        const tempNote = w ? `${w.minC}°C–${w.maxC}°C` : "Saved Forecast";

        return {
          id: o.id,
          day: o.day_number,
          date: o.date || `Day ${o.day_number}`,
          temperature: tempNote,
          rainProb: w?.rainProb ?? 0,
          vibe: trip.vibe || "Minimalist",
          activity: o.activity || "Planned Day",
          items: o.outfit_items || [],
          stylingTip: o.styling_tip || "",
          missingItems: o.missing_items || [],
          recommendedAddOnUsed: "",
        };
      });

    setPacked(restoredPacked);
    setSaveMessage("");
    setError("");
    setDestination(trip.destination);
    setResult({
      engine: "supabase-saved",
      destination: trip.destination,
      weatherSummary: trip.weather_summary,
      colorPalette: ["#1c1917", "#b48a64", "#e7e5e4", "#334155"],
      recommendedAddOns: [],
      outfits,
    });
  };

  const togglePacked = async (outfit, idx) => {
    const key = `${outfit.day}-${idx}`;
    const nextPacked = { ...packed, [key]: !packed[key] };
    setPacked(nextPacked);

    if (outfit.id) {
      const allDayItemsPacked = (outfit.items || []).every(
        (_, i) => !!nextPacked[`${outfit.day}-${i}`]
      );
      try {
        await fetch("/api/trips", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tripOutfitId: outfit.id,
            is_packed: allDayItemsPacked,
          }),
        });
      } catch {}
    }
  };

  const handleAddCustomItem = (e) => {
    e.preventDefault();
    if (!customItemInput.trim()) return;
    setCustomItems((prev) => [
      ...prev,
      { id: Date.now(), label: customItemInput.trim(), done: false },
    ]);
    setCustomItemInput("");
  };

  const handleCopyChecklist = async () => {
    if (!result) return;
    const lines = [
      `🧳 TripWardrobe AI — ${result.destination} (${result.outfits.length}-Day Plan)`,
      "",
    ];

    result.outfits.forEach((o) => {
      lines.push(
        `Day ${o.day} (${o.date}) — ${o.activity} [${o.vibe || "Styled"}] · ${o.temperature}`
      );
      (o.items || []).forEach((item, idx) => {
        const done = packed[`${o.day}-${idx}`] ? "✅" : "⬜";
        lines.push(`  ${done} ${item}`);
      });
      if (o.recommendedAddOnUsed) {
        lines.push(`  ✨ Recommended Add-On: ${o.recommendedAddOnUsed}`);
      }
      if (o.missingItems?.length > 0) {
        lines.push(`  🛍 Add to Bag: ${o.missingItems.join(", ")}`);
      }
      lines.push("");
    });

    if (result.recommendedAddOns?.length > 0) {
      lines.push("✨ AI Recommended Add-Ons & Accessories:");
      result.recommendedAddOns.forEach((addOn) => {
        lines.push(`  • ${addOn.item} (${addOn.category}) — ${addOn.reason}`);
      });
      lines.push("");
    }

    if (customItems.length > 0) {
      lines.push("🎒 Extra Essentials:");
      customItems.forEach((c) => {
        lines.push(`  ${c.done ? "✅" : "⬜"} ${c.label}`);
      });
    }

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy checklist to clipboard.");
    }
  };

  const handleCopyWhatsApp = async () => {
    if (!result?.outfits?.length) return;
    const header = [
      `✈️ *TripWardrobe AI Plan — ${result.destination}*`,
      `📦 ${totalDays} Days · ${totalItems} Items (${progressPct}% Packed) · ${reusedCount} Capsule Reuses`,
      "",
    ];

    const body = result.outfits.map((o) => {
      const itemsList = (o.items || []).map((item) => `  • ${item}`).join("\n");
      const temp = o.temperature ? ` | ${o.temperature}` : "";
      return `*Day ${o.day}* (${o.date}${temp})\n_${o.activity || o.vibe || "Planned Day"}_\n${itemsList}`;
    });

    try {
      await navigator.clipboard.writeText([...header, ...body].join("\n\n"));
      setWhatsappCopied(true);
      setTimeout(() => setWhatsappCopied(false), 2000);
    } catch {
      setError("Couldn't copy for WhatsApp automatically—please try again.");
    }
  };

  const handleSwapDay = async (dayNumber) => {
    if (!result) return;
    setSwappingDay(dayNumber);
    setError("");
    const currentOutfit = result.outfits.find((o) => o.day === dayNumber);
    const avoidItems = currentOutfit?.items || [];

    try {
      const res = await fetch("/api/generate-wardrobe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          destination: result.destination,
          days: result.outfits.length,
          startDate,
          dayPlans,
          closetItems: selectedForTrip,
          avoidItems,
          swapSeed: Math.floor(Math.random() * 10) + 1,
        }),
      });
      if (!res.ok) throw new Error("Swap failed");
      const data = await res.json();
      const replacement = data.outfits?.[dayNumber - 1] || data.outfits?.[0];
      if (!replacement) return;

      setResult((prev) => ({
        ...prev,
        outfits: prev.outfits.map((o) =>
          o.day === dayNumber
            ? {
                ...replacement,
                day: dayNumber,
                date: getFormattedTripDate(dayNumber),
              }
            : o
        ),
      }));
    } catch (err) {
      setError(
        getFriendlyError(err, "Could not swap that day's outfit. Try again.")
      );
    } finally {
      setSwappingDay(null);
    }
  };

  // Live Derived Stats Calculation
  const totalDays = result?.outfits?.length || 0;
  const allOutfitItemLabels = result
    ? result.outfits.flatMap((o) =>
        (o.items || []).map((item) => String(item).trim().toLowerCase())
      )
    : [];
  const totalOutfitSlots = allOutfitItemLabels.length;
  const uniqueOutfitItems = new Set(allOutfitItemLabels).size;
  const reusedCount = Math.max(0, totalOutfitSlots - uniqueOutfitItems);

  const packedOutfitCount = Object.values(packed).filter(Boolean).length;
  const packedCustomCount = customItems.filter((c) => c.done).length;
  const totalItems = totalOutfitSlots + customItems.length;
  const packedCount = packedOutfitCount + packedCustomCount;
  const progressPct =
    totalItems > 0 ? Math.round((packedCount / totalItems) * 100) : 0;

  return (
    <>
      <Head>
        <title>TripWardrobe AI — Smart Travel Outfit Planner</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <div className="min-h-screen bg-gradient-to-b from-[#faf6f0] via-[#f7f3ec] to-[#f2eee6] text-stone-900 print:bg-white">
        {/* Header / Navbar */}
        <header className="border-b border-amber-900/10 bg-[#faf6f0]/85 backdrop-blur-md sticky top-0 z-20 print:hidden">
          <div className="max-w-5xl mx-auto px-5 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-amber-700 to-stone-900 text-[#faf6f0] flex items-center justify-center text-xs font-bold tracking-wider shadow-sm">
                TW
              </div>
              <div>
                <h1 className="text-base font-bold tracking-tight leading-none text-stone-900">
                  TripWardrobe AI
                </h1>
                <p className="text-[11px] text-amber-900/70 font-medium mt-0.5">
                  Weather-Aware Travel Styling
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openClosetModal}
                className="text-xs px-3.5 py-1.5 rounded-full font-semibold border transition shadow-sm bg-white text-stone-800 border-amber-900/20 hover:bg-amber-800 hover:text-white hover:border-amber-800"
              >
                My Closet ({dbCloset.length})
              </button>
              <button
                type="button"
                onClick={handleUpgradeCheckout}
                disabled={checkoutLoading}
                className="text-xs px-3 py-1.5 rounded-full font-semibold bg-amber-800 text-white hover:bg-amber-900 transition disabled:opacity-50"
              >
                {checkoutLoading ? "..." : "Pro Pass · $9"}
              </button>
              {user ? (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="text-xs px-3 py-1.5 rounded-full font-semibold border border-stone-300 bg-white text-stone-700 hover:bg-stone-100 transition"
                >
                  Sign Out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAuthMsg("");
                    setShowAuthModal(true);
                  }}
                  className="text-xs px-3 py-1.5 rounded-full font-semibold border border-stone-300 bg-white text-stone-800 hover:bg-stone-900 hover:text-white transition"
                >
                  Sign In
                </button>
              )}
              {result?.engine && (
                <span className="hidden sm:inline-block text-[11px] px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200/80">
                  {result.engine === "groq-llama-3.3-70b"
                    ? "LIVE AI · GROQ"
                    : result.engine === "supabase-saved"
                    ? "SAVED · SUPABASE"
                    : "SMART FALLBACK"}
                </span>
              )}
            </div>
          </div>
        </header>

        {/* Checkout Status Banner */}
        {checkoutStatus && (
          <div className="max-w-5xl mx-auto px-5 pt-4 print:hidden">
            <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">
              <span>{checkoutStatus}</span>
              <button
                type="button"
                onClick={() => setCheckoutStatus("")}
                className="text-xs font-semibold underline ml-3"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* SUPABASE AUTH MODAL */}
        {showAuthModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/50 backdrop-blur-xs p-4 print:hidden"
            onClick={() => setShowAuthModal(false)}
          >
            <div
              className="w-full max-w-sm bg-white border border-amber-900/15 rounded-3xl p-6 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-stone-900">
                  {authMode === "signin" ? "Sign In" : "Create Account"}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAuthModal(false)}
                  className="h-7 w-7 rounded-full bg-stone-100 text-stone-600 flex items-center justify-center hover:bg-stone-200 transition"
                >
                  ×
                </button>
              </div>

              <form onSubmit={handleAuthSubmit} className="space-y-3">
                <input
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="Email address"
                  className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-sm focus:bg-white focus:outline-none"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="Password (min 6 chars)"
                  className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-sm focus:bg-white focus:outline-none"
                />
                {authMsg && (
                  <p className="text-xs text-amber-900 font-medium">{authMsg}</p>
                )}
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 transition"
                >
                  {authMode === "signin" ? "Sign In" : "Create Account"}
                </button>
              </form>

              <p className="text-xs text-center text-stone-500">
                {authMode === "signin"
                  ? "New here?"
                  : "Already have an account?"}{" "}
                <button
                  type="button"
                  onClick={() =>
                    setAuthMode(authMode === "signin" ? "signup" : "signin")
                  }
                  className="font-semibold text-amber-800 underline"
                >
                  {authMode === "signin" ? "Create Account" : "Sign In"}
                </button>
              </p>
            </div>
          </div>
        )}

        {/* MY CLOSET POP-UP MODAL */}
        {showClosetModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/50 backdrop-blur-xs p-4 print:hidden"
            onClick={() => setShowClosetModal(false)}
          >
            <div
              className="w-full max-w-2xl max-h-[85vh] overflow-y-auto bg-white border border-amber-900/15 rounded-3xl p-6 sm:p-7 shadow-2xl space-y-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-stone-100 pb-4">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.16em] text-amber-800 font-bold">
                    MY CLOSET
                  </p>
                  <h3 className="text-xl font-bold text-stone-900 mt-0.5">
                    Manage Your Saved Wardrobe
                  </h3>
                  <p className="text-xs text-stone-500 mt-1">
                    Add, view, or delete clothes anytime. Everything saved here
                    appears under{" "}
                    <span className="font-semibold text-stone-700">
                      My Wardrobe for the Trip
                    </span>
                    .
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowClosetModal(false)}
                  className="h-8 w-8 rounded-full bg-stone-100 text-stone-600 hover:bg-stone-200 hover:text-stone-900 flex items-center justify-center text-lg font-medium transition"
                  aria-label="Close My Closet"
                >
                  ×
                </button>
              </div>

              <form
                onSubmit={handleAddClosetItem}
                className="flex flex-wrap gap-2"
              >
                <input
                  ref={closetInputRef}
                  type="text"
                  value={newClosetName}
                  onChange={(e) => setNewClosetName(e.target.value)}
                  placeholder="Add a clothing item (e.g., Cream Oversized Sweater)"
                  className="flex-1 min-w-[200px] rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-600 transition"
                />
                <select
                  value={newClosetCategory}
                  onChange={(e) => setNewClosetCategory(e.target.value)}
                  className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 text-sm font-medium text-stone-700"
                >
                  <option value="Top">Top</option>
                  <option value="Bottom">Bottom</option>
                  <option value="Outerwear">Outerwear</option>
                  <option value="Dress">Dress</option>
                  <option value="Shoes">Shoes</option>
                  <option value="Accessory">Accessory</option>
                </select>
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-amber-800 text-white text-xs font-semibold uppercase tracking-wide hover:bg-amber-900 transition"
                >
                  + Add Item
                </button>
              </form>

              {closetStatus && (
                <p className="text-xs font-semibold text-emerald-700">
                  {closetStatus}
                </p>
              )}

              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-stone-400 mb-3">
                  Previously Added Clothes ({dbCloset.length})
                </p>
                {dbCloset.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {dbCloset.map((item) => (
                      <span
                        key={item.id}
                        className="inline-flex items-center gap-2 text-xs px-3 py-1.5 rounded-full bg-amber-50/80 border border-amber-200/80 text-stone-800 font-medium"
                      >
                        <span>{item.name}</span>
                        <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-white text-amber-800 border border-amber-200/60">
                          {item.category}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteClosetItem(item)}
                          className="text-stone-400 hover:text-rose-600 font-bold pl-0.5"
                          aria-label={`Delete ${item.name}`}
                          title="Delete item"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-stone-400 py-4 text-center bg-stone-50 rounded-xl border border-dashed border-stone-200">
                    Your closet is empty. Add your first clothing item above!
                  </p>
                )}
              </div>

              <div className="pt-2 border-t border-stone-100 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowClosetModal(false)}
                  className="px-5 py-2 rounded-xl bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 transition"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}

        {/* SAVED TRIP POP-UP MODAL */}
        {viewingTrip && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/50 backdrop-blur-xs p-4 print:hidden"
            onClick={() => setViewingTrip(null)}
          >
            <div
              className="w-full max-w-2xl max-h-[85vh] overflow-y-auto bg-white border border-amber-900/15 rounded-3xl p-6 sm:p-7 shadow-2xl space-y-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-stone-100 pb-4">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.16em] text-amber-800 font-bold">
                    Saved Trip Lookbook
                  </p>
                  <h3 className="text-xl font-bold text-stone-900 mt-0.5">
                    {viewingTrip.destination} ·{" "}
                    {viewingTrip.trip_outfits?.length || 0} Days
                  </h3>
                  {viewingTrip.vibe && (
                    <p className="text-xs text-stone-500 mt-0.5">
                      Vibe: {viewingTrip.vibe}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setViewingTrip(null)}
                  className="h-8 w-8 rounded-full bg-stone-100 text-stone-600 hover:bg-stone-200 hover:text-stone-900 flex items-center justify-center text-lg font-medium transition"
                  aria-label="Close Saved Trip"
                >
                  ×
                </button>
              </div>

              <div className="space-y-3">
                {(viewingTrip.trip_outfits || [])
                  .slice()
                  .sort((a, b) => a.day_number - b.day_number)
                  .map((outfit) => (
                    <div
                      key={outfit.id || outfit.day_number}
                      className="rounded-2xl bg-[#faf7f2] border border-amber-900/10 p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] uppercase tracking-[0.14em] text-amber-800 font-bold">
                          Day {outfit.day_number}
                          {outfit.date ? ` · ${outfit.date}` : ""}
                        </p>
                        {outfit.is_packed && (
                          <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                            Packed
                          </span>
                        )}
                      </div>

                      {outfit.activity && (
                        <h4 className="text-sm font-bold text-stone-900">
                          {outfit.activity}
                        </h4>
                      )}

                      <ul className="space-y-1 pt-0.5">
                        {(outfit.outfit_items || []).map((item, idx) => (
                          <li
                            key={idx}
                            className="text-sm text-stone-800 flex items-center gap-2"
                          >
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-700" />
                            {item}
                          </li>
                        ))}
                      </ul>

                      {outfit.styling_tip && (
                        <p className="text-xs text-stone-600 pt-1 leading-relaxed">
                          <span className="font-semibold text-stone-800">
                            Styling Note:
                          </span>{" "}
                          {outfit.styling_tip}
                        </p>
                      )}
                    </div>
                  ))}
              </div>

              <div className="pt-2 border-t border-stone-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    handleLoadSavedTrip(viewingTrip);
                    setViewingTrip(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-amber-50 text-amber-900 text-xs font-semibold border border-amber-200 hover:bg-amber-100 transition"
                >
                  Load into Planner
                </button>
                <button
                  type="button"
                  onClick={(e) => handleDeleteTrip(e, viewingTrip.id)}
                  disabled={deletingTripId === viewingTrip.id}
                  className="px-4 py-2 rounded-xl bg-rose-50 text-rose-700 text-xs font-semibold border border-rose-200 hover:bg-rose-100 transition disabled:opacity-50"
                >
                  {deletingTripId === viewingTrip.id ? "Deleting..." : "Delete"}
                </button>
                <button
                  type="button"
                  onClick={() => setViewingTrip(null)}
                  className="px-5 py-2 rounded-xl bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Hero Strip + Full-Width My Closet Card Button */}
        <section className="max-w-5xl mx-auto px-5 pt-8 pb-6 space-y-5 print:pt-2 print:pb-3">
          <div className="max-w-2xl">
            <p className="text-[11px] uppercase tracking-[0.2em] text-amber-800 font-bold mb-2">
              Plan Smart · Pack With Intention
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-stone-900 leading-tight">
              Your trip wardrobe, styled for every single day.
            </h2>
            <p className="text-sm text-stone-600 mt-2.5 leading-relaxed print:hidden">
              Pick the clothes you want to bring, set a vibe and activity for
              each day, and get a weather-matched outfit lookbook with AI add-on
              picks.
            </p>
          </div>

          <div className="bg-white border border-amber-900/15 rounded-2xl p-6 shadow-[0_6px_24px_-10px_rgba(28,25,23,0.08)] space-y-4 print:hidden">
            <div className="space-y-1">
              <p className="text-[11px] uppercase tracking-[0.18em] text-amber-800 font-bold">
                Your Digital Wardrobe
              </p>
              <h3 className="text-xl sm:text-2xl font-bold text-stone-900">
                Good outfits start before the suitcase opens.
              </h3>
              <p className="text-sm text-stone-600 italic">
                “I’d tell you to pack light, but I already know you’re the best
                thing in every destination.”
              </p>
            </div>

            <button
              type="button"
              onClick={openClosetModal}
              className="w-full py-3.5 px-5 rounded-xl bg-gradient-to-r from-stone-900 via-amber-900 to-stone-900 text-white text-sm font-bold uppercase tracking-[0.16em] hover:opacity-95 active:scale-[0.995] transition shadow-sm flex items-center justify-center gap-2.5"
            >
              <span>My Closet</span>
              <span className="text-xs font-semibold tracking-normal px-2 py-0.5 rounded-full bg-white/15 text-amber-100">
                {dbCloset.length} Saved Items
              </span>
            </button>
          </div>
        </section>

        {/* Main Workspace */}
        <main className="max-w-5xl mx-auto px-5 pb-16 grid grid-cols-1 lg:grid-cols-12 gap-7 items-start print:block">
          {/* Left Form Panel */}
          <section className="lg:col-span-5 space-y-5 print:hidden">
            <form
              onSubmit={handleGenerate}
              className="bg-white border border-amber-900/10 rounded-2xl p-6 shadow-[0_6px_24px_-10px_rgba(28,25,23,0.09)] space-y-5"
            >
              {/* Trip Details & Destination */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-stone-800">
                    Trip Details
                  </h3>
                  <span className="text-[11px] text-amber-800 font-medium">
                    Up to 7 Days
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500 mb-1">
                      Destination
                    </label>
                    <input
                      type="text"
                      required
                      value={destination}
                      onChange={(e) => setDestination(e.target.value)}
                      placeholder="e.g., Manali, Goa"
                      className="w-full rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-600 transition"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500 mb-1">
                      Days
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="7"
                      required
                      value={days}
                      onChange={(e) => handleDaysChange(e.target.value)}
                      className="w-full rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-600 transition"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {QUICK_DESTINATIONS.map((city) => (
                    <button
                      key={city}
                      type="button"
                      onClick={() => setDestination(city)}
                      className={`text-[11px] px-2.5 py-1 rounded-full font-medium border transition ${
                        destination.toLowerCase() === city.toLowerCase()
                          ? "bg-stone-900 text-white border-stone-900"
                          : "bg-amber-50/60 text-stone-700 border-amber-200/80 hover:border-amber-500"
                      }`}
                    >
                      {city}
                    </button>
                  ))}
                </div>
              </div>

              {/* Trip Start Date */}
              <div className="space-y-2.5 pt-3 border-t border-stone-100">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-stone-800">
                    Trip Dates
                  </h3>
                  {startDate && (
                    <span className="text-[11px] text-amber-800 font-medium">
                      {days} {days === 1 ? "Day" : "Days"}
                    </span>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500 mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    onClick={(e) => e.currentTarget.showPicker?.()}
                    onKeyDown={(e) => e.preventDefault()}
                    className="w-full cursor-pointer rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2 text-sm text-stone-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-700/20 focus:border-amber-600 transition"
                  />
                </div>
              </div>

              {/* My Wardrobe for the Trip */}
              <div className="space-y-2.5 pt-3 border-t border-stone-100">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-stone-800">
                    My Wardrobe for the Trip
                  </h3>
                  <span className="text-[11px] text-emerald-700 font-semibold">
                    {selectedForTrip.length} Selected
                  </span>
                </div>
                <p className="text-[11px] text-stone-500 leading-snug">
                  Tap the clothes from your closet that you want to include on
                  this trip.
                </p>

                <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto pr-1">
                  {dbCloset.map((item) => {
                    const isSelected = selectedForTrip.includes(item.name);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleTripWardrobeItem(item.name)}
                        className={`text-[11px] px-2.5 py-1 rounded-full border font-medium transition ${
                          isSelected
                            ? "bg-amber-800 text-white border-amber-800 shadow-xs"
                            : "bg-stone-50 text-stone-600 border-stone-200 hover:border-amber-500"
                        }`}
                      >
                        {isSelected ? "✓ " : "+ "}
                        {item.name}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={openClosetModal}
                    className="w-full py-2 px-3 rounded-xl bg-amber-50 text-amber-900 text-xs font-semibold border border-amber-200 hover:bg-amber-100/80 transition flex items-center justify-center gap-1.5"
                  >
                    <span>+ Add a New Item to My Closet</span>
                  </button>
                </div>
              </div>

              {/* Per-Day Vibe & Planned Activities */}
              <div className="space-y-3 pt-3 border-t border-stone-100">
                <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-stone-800">
                  Daily Vibe & Planned Activities
                </h3>

                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {dayPlans.map((plan, idx) => (
                    <div
                      key={plan.day}
                      className="rounded-xl bg-[#faf7f2] border border-amber-900/10 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                          Day {plan.day}
                        </span>
                        <select
                          value={plan.vibe}
                          onChange={(e) =>
                            updateDayPlan(idx, "vibe", e.target.value)
                          }
                          className="rounded-lg border border-amber-200 bg-white px-2 py-1 text-[11px] font-semibold text-stone-700 focus:outline-none focus:ring-2 focus:ring-amber-700/20"
                        >
                          {VIBE_OPTIONS.map((v) => (
                            <option key={v} value={v}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </div>
                      <input
                        type="text"
                        value={plan.activity}
                        onChange={(e) =>
                          updateDayPlan(idx, "activity", e.target.value)
                        }
                        placeholder="Planned activity for this day..."
                        className="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-amber-700/20"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {error && (
                <div className="flex items-center justify-between gap-2 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  <span>{error}</span>
                  <button
                    type="button"
                    onClick={() => setError("")}
                    className="font-semibold underline shrink-0 hover:opacity-75"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-stone-900 to-amber-900 text-white text-sm font-semibold tracking-wide hover:opacity-95 active:scale-[0.99] transition disabled:opacity-60 shadow-sm"
              >
                {loading
                  ? "Styling Your Lookbook..."
                  : "Generate Outfit Lookbook"}
              </button>
            </form>

            {/* Saved Trips List */}
            {savedTrips.length > 0 && (
              <div className="bg-white border border-amber-900/10 rounded-2xl p-5 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500">
                    Saved Trips
                  </h3>
                  <span className="text-[11px] text-amber-800 font-semibold">
                    {savedTrips.length} Saved
                  </span>
                </div>
                <div className="space-y-2">
                  {savedTrips.map((trip) => (
                    <div
                      key={trip.id}
                      className="w-full text-left px-3 py-2.5 rounded-xl border border-stone-200/80 hover:border-amber-600/50 hover:bg-amber-50/40 transition flex items-center justify-between"
                    >
                      <div
                        className="cursor-pointer flex-1"
                        onClick={() => handleLoadSavedTrip(trip)}
                      >
                        <p className="text-sm font-semibold text-stone-900">
                          {trip.destination}
                        </p>
                        <p className="text-[11px] text-stone-500">
                          {trip.trip_outfits?.length || 0} Days
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setViewingTrip(trip);
                          }}
                          className="text-[11px] font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200/80 px-2.5 py-1 rounded-lg transition"
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteTrip(e, trip.id)}
                          disabled={deletingTripId === trip.id}
                          className="text-[11px] font-medium text-rose-600 hover:bg-rose-50 border border-rose-200/80 px-2 py-1 rounded-lg transition disabled:opacity-50"
                          aria-label="Delete saved trip"
                        >
                          {deletingTripId === trip.id ? "..." : "Delete"}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Right Lookbook Panel */}
          <section className="lg:col-span-7 space-y-4">
            {!result && !loading && (
              <div className="bg-white/80 border border-dashed border-amber-800/30 rounded-2xl p-12 text-center">
                <div className="mx-auto mb-3 h-11 w-11 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-800 text-base">
                  ✦
                </div>
                <p className="text-sm font-bold text-stone-800">
                  Ready to Style Your Trip
                </p>
                <p className="text-xs text-stone-500 mt-1 max-w-xs mx-auto leading-relaxed">
                  Select clothes under{" "}
                  <span className="font-semibold">
                    My Wardrobe for the Trip
                  </span>
                  , set each day&apos;s vibe and activity, then generate your
                  lookbook.
                </p>
              </div>
            )}

            {loading && (
              <div className="space-y-4">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-36 rounded-2xl bg-white border border-stone-200/70 p-5 space-y-3 animate-pulse"
                  >
                    <div className="h-3 w-24 bg-amber-100 rounded" />
                    <div className="h-4 w-48 bg-stone-200 rounded" />
                    <div className="space-y-2 pt-2">
                      <div className="h-3 w-40 bg-stone-100 rounded" />
                      <div className="h-3 w-36 bg-stone-100 rounded" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {result && !loading && (
              <>
                {/* Friendly Error Banner (Lookbook Area) */}
                {error && (
                  <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 print:hidden">
                    <span>{error}</span>
                    <button
                      type="button"
                      onClick={() => setError("")}
                      className="ml-3 text-xs font-medium underline hover:opacity-75"
                    >
                      Dismiss
                    </button>
                  </div>
                )}

                {/* Live Weather Forecast Strip */}
                {result.weatherSummary?.length > 0 && (
                  <div className="bg-sky-50/70 border border-sky-200/80 rounded-2xl p-4 space-y-2">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-sky-900">
                      Live Forecast · {result.destination}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {result.weatherSummary.map((w, idx) => (
                        <span
                          key={idx}
                          className="text-xs px-2.5 py-1 rounded-lg bg-white border border-sky-200/80 text-sky-950 font-medium"
                        >
                          Day {idx + 1}: {w.minC}°C–{w.maxC}°C
                          {w.rainProb > 20 ? ` · ${w.rainProb}% rain` : ""}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* #1: Live Packing Stats Card */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white border border-amber-900/10 rounded-2xl p-4 shadow-[0_4px_20px_-8px_rgba(28,25,23,0.06)]">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                      Days
                    </p>
                    <p className="mt-0.5 text-xl font-bold text-stone-900">
                      {totalDays}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                      Total Items
                    </p>
                    <p className="mt-0.5 text-xl font-bold text-stone-900">
                      {totalItems}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                      Packed
                    </p>
                    <p className="mt-0.5 text-xl font-bold text-stone-900">
                      {packedCount} / {totalItems}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-stone-500">
                      Capsule Reuses
                    </p>
                    <p className="mt-0.5 text-xl font-bold text-amber-800">
                      {reusedCount}
                    </p>
                  </div>
                </div>

                {/* Lookbook Summary & Actions */}
                <div className="bg-white border border-amber-900/10 rounded-2xl p-5 shadow-[0_4px_20px_-8px_rgba(28,25,23,0.07)] space-y-3.5">
                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <p className="text-[11px] uppercase tracking-[0.14em] text-amber-800 font-bold">
                        Lookbook Summary
                      </p>
                      <h3 className="text-lg font-bold text-stone-900 mt-0.5">
                        {result.destination} · {result.outfits.length} Days
                      </h3>
                      {result.colorPalette?.length > 0 && (
                        <div className="flex items-center gap-1.5 mt-2">
                          <span className="text-[10px] uppercase tracking-wider text-stone-400 font-semibold mr-1">
                            Palette
                          </span>
                          {result.colorPalette.map((hex, idx) => (
                            <span
                              key={idx}
                              title={hex}
                              className="h-3.5 w-3.5 rounded-full border border-stone-300 shadow-xs"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="text-right">
                      <span className="text-2xl font-bold text-amber-900">
                        {progressPct}%
                      </span>
                      <p className="text-[11px] text-stone-500 font-medium">
                        {packedCount}/{totalItems} Packed
                      </p>
                    </div>
                  </div>

                  <div className="w-full h-2 bg-stone-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-amber-700 to-emerald-700 rounded-full transition-all duration-300"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1 print:hidden">
                    <button
                      type="button"
                      onClick={handleSaveTrip}
                      disabled={saving}
                      className="text-xs px-3.5 py-1.5 rounded-lg bg-stone-900 text-white font-semibold hover:bg-stone-800 transition disabled:opacity-50"
                    >
                      {saving ? "Saving..." : "Save Trip"}
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyChecklist}
                      className="text-xs px-3.5 py-1.5 rounded-lg bg-amber-50 text-amber-900 font-semibold border border-amber-200 hover:bg-amber-100/70 transition"
                    >
                      {copied ? "Copied ✓" : "Copy Checklist"}
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyWhatsApp}
                      className="text-xs px-3.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200 hover:bg-emerald-100/80 transition"
                    >
                      {whatsappCopied ? "Copied for WhatsApp ✓" : "Copy for WhatsApp"}
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="text-xs px-3.5 py-1.5 rounded-lg bg-white text-stone-700 font-semibold border border-stone-200 hover:border-stone-400 transition"
                    >
                      Print / Save PDF
                    </button>
                    {saveMessage && (
                      <span className="text-[11px] font-medium text-emerald-700 ml-1">
                        {saveMessage}
                      </span>
                    )}
                  </div>
                </div>

                {/* AI Recommended Add-Ons & Accessories */}
                {result.recommendedAddOns?.length > 0 && (
                  <div className="bg-white border border-amber-900/10 rounded-2xl p-5 shadow-sm space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-[11px] uppercase tracking-[0.14em] text-amber-800 font-bold">
                          AI Styling Picks
                        </p>
                        <h3 className="text-sm font-bold text-stone-900 mt-0.5">
                          Recommended Add-Ons & Accessories
                        </h3>
                      </div>
                      <span className="text-[11px] px-2.5 py-1 rounded-full bg-amber-50 text-amber-900 font-semibold border border-amber-200/80">
                        {result.recommendedAddOns.length} Picks
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {result.recommendedAddOns.map((addOn, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl bg-[#faf7f2] border border-amber-900/10 p-3 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-stone-900">
                              {addOn.item}
                            </p>
                            <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-white text-amber-800 font-semibold border border-amber-200/70 whitespace-nowrap">
                              {addOn.category}
                            </span>
                          </div>
                          <p className="text-[11px] text-stone-600 leading-relaxed">
                            {addOn.reason}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Day Cards */}
                <div className="space-y-3.5">
                  {result.outfits.map((outfit) => (
                    <article
                      key={outfit.day}
                      className="bg-white border border-amber-900/10 rounded-2xl p-5 shadow-sm hover:border-amber-600/40 transition space-y-3.5 break-inside-avoid"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-[11px] uppercase tracking-[0.14em] text-amber-800 font-bold">
                              Day {outfit.day} · {outfit.date}
                            </p>
                            {outfit.vibe && (
                              <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                                {outfit.vibe}
                              </span>
                            )}
                          </div>
                          <h4 className="text-base font-bold text-stone-900 mt-1">
                            {outfit.activity}
                          </h4>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] px-2.5 py-1 rounded-full bg-sky-50 text-sky-900 border border-sky-200/80 font-semibold whitespace-nowrap">
                            {outfit.temperature}
                            {outfit.rainProb > 25
                              ? ` · ${outfit.rainProb}% Rain`
                              : ""}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleSwapDay(outfit.day)}
                            disabled={swappingDay === outfit.day}
                            className="text-[11px] px-2.5 py-1 rounded-full bg-stone-50 text-stone-700 font-medium border border-stone-200 hover:border-amber-500 transition disabled:opacity-50 print:hidden"
                          >
                            {swappingDay === outfit.day ? "..." : "Swap"}
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2 pt-0.5">
                        {(outfit.items || []).map((item, idx) => {
                          const key = `${outfit.day}-${idx}`;
                          const isChecked = !!packed[key];
                          return (
                            <label
                              key={key}
                              className="flex items-center gap-3 text-sm cursor-pointer select-none group"
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => togglePacked(outfit, idx)}
                                className="h-4 w-4 rounded border-stone-300 accent-amber-800 cursor-pointer"
                              />
                              <span
                                className={
                                  isChecked
                                    ? "line-through text-stone-400 transition"
                                    : "text-stone-800 group-hover:text-stone-950 font-medium transition"
                                }
                              >
                                {item}
                              </span>
                            </label>
                          );
                        })}
                      </div>

                      {outfit.stylingTip && (
                        <p className="text-xs text-stone-700 bg-[#faf7f2] rounded-xl px-3.5 py-2.5 border border-amber-900/10 leading-relaxed">
                          <span className="font-bold uppercase tracking-wider text-[10px] text-amber-800 mr-1.5">
                            Styling Note:
                          </span>
                          {outfit.stylingTip}
                        </p>
                      )}

                      {(outfit.recommendedAddOnUsed ||
                        outfit.missingItems?.length > 0) && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {outfit.recommendedAddOnUsed && (
                            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/80 font-medium">
                              ✦ Pair With: {outfit.recommendedAddOnUsed}
                            </span>
                          )}
                          {outfit.missingItems?.map((extra, i) => (
                            <span
                              key={i}
                              className="text-[11px] px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200/80 font-medium"
                            >
                              Add to Bag: {extra}
                            </span>
                          ))}
                        </div>
                      )}
                    </article>
                  ))}
                </div>

                {/* Extra Essentials Packing List */}
                <div className="bg-white border border-amber-900/10 rounded-2xl p-5 shadow-sm space-y-3 break-inside-avoid">
                  <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-stone-800">
                    Extra Essentials
                  </h3>
                  <form
                    onSubmit={handleAddCustomItem}
                    className="flex gap-2 print:hidden"
                  >
                    <input
                      type="text"
                      value={customItemInput}
                      onChange={(e) => setCustomItemInput(e.target.value)}
                      placeholder="Add charger, skincare, meds..."
                      className="flex-1 rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-700/20"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 rounded-xl bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 transition"
                    >
                      Add
                    </button>
                  </form>
                  {customItems.length > 0 ? (
                    <div className="space-y-2">
                      {customItems.map((c) => (
                        <label
                          key={c.id}
                          className="flex items-center justify-between text-sm cursor-pointer"
                        >
                          <span className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              checked={c.done}
                              onChange={() =>
                                setCustomItems((prev) =>
                                  prev.map((item) =>
                                    item.id === c.id
                                      ? { ...item, done: !item.done }
                                      : item
                                  )
                                )
                              }
                              className="h-4 w-4 rounded border-stone-300 accent-amber-800"
                            />
                            <span
                              className={
                                c.done
                                  ? "line-through text-stone-400"
                                  : "text-stone-800"
                              }
                            >
                              {c.label}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setCustomItems((prev) =>
                                prev.filter((item) => item.id !== c.id)
                              )
                            }
                            className="text-xs text-stone-400 hover:text-rose-600 print:hidden"
                          >
                            ×
                          </button>
                        </label>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-stone-400">
                      Add any personal non-clothing essentials to track them
                      with your packing progress.
                    </p>
                  )}
                </div>
              </>
            )}
          </section>
        </main>
      </div>
    </>
  );
}