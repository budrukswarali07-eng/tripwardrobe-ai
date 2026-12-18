async function fetchWeatherSummary(destination, days, startDate) {
  try {
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        destination
      )}&count=1&language=en&format=json`
    );
    const geoData = await geoRes.json();
    const place = geoData?.results?.[0];
    if (!place) return null;

    const numDays = Math.min(Math.max(Number(days) || 3, 1), 10);
    let dateParams = `forecast_days=${numDays}`;

    if (startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      const end = new Date(`${startDate}T00:00:00`);
      end.setDate(end.getDate() + (numDays - 1));
      const yyyy = end.getFullYear();
      const mm = String(end.getMonth() + 1).padStart(2, "0");
      const dd = String(end.getDate()).padStart(2, "0");
      dateParams = `start_date=${startDate}&end_date=${yyyy}-${mm}-${dd}`;
    }

    const weatherRes = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&${dateParams}&timezone=auto`
    );
    const weatherData = await weatherRes.json();
    if (!weatherData?.daily?.time) return null;

    return weatherData.daily.time.map((date, idx) => ({
      date,
      maxC: Math.round(weatherData.daily.temperature_2m_max[idx]),
      minC: Math.round(weatherData.daily.temperature_2m_min[idx]),
      rainProb: weatherData.daily.precipitation_probability_max?.[idx] ?? 0,
    }));
  } catch {
    return null;
  }
}

function buildFallbackPlan(destination, dayPlans, closetList, weather, swapSeed = 0) {
  const safeCloset =
    closetList.length > 0
      ? closetList
      : [
          "Dark blue wide-leg jeans",
          "Beige wide-leg trousers",
          "White button-down shirt",
          "Black ribbed turtleneck",
          "Mid-thigh camel coat",
          "Black ankle boots",
        ];

  const isCold = weather?.[0]?.minC !== undefined && weather[0].minC < 15;

  const recommendedAddOns = isCold
    ? [
        {
          item: "Neutral Knit Scarf",
          category: "Layering",
          reason: "Adds warmth and frames coats nicely on chilly days.",
        },
        {
          item: "Minimal Gold Hoop Earrings",
          category: "Jewelry",
          reason: "Polishes simple turtlenecks and cafe-ready outfits.",
        },
        {
          item: "Structured Crossbody Bag",
          category: "Bag",
          reason: "Hands-free convenience for sightseeing and markets.",
        },
        {
          item: "Leather Belt",
          category: "Accessory",
          reason: "Defines wide-leg trousers and elevates casual layers.",
        },
      ]
    : [
        {
          item: "Tortoiseshell Sunglasses",
          category: "Eyewear",
          reason: "Keeps sunny sightseeing comfortable and effortless.",
        },
        {
          item: "Dainty Layered Necklace",
          category: "Jewelry",
          reason: "Adds subtle polish to button-downs and neutral tops.",
        },
        {
          item: "Woven Tote Bag",
          category: "Bag",
          reason: "Spacious enough for daytime exploring and cafe stops.",
        },
        {
          item: "Lightweight Silk Scarf",
          category: "Accessory",
          reason: "Easy neck, hair, or bag accent for quick outfit variety.",
        },
      ];

  // Track how many times each clothing item is recommended (max 2)
  const usageCount = {};
  const canUse = (item) => (usageCount[item] || 0) < 2;
  const pickUniqueDayItems = (dayIndex, count = 3) => {
    const chosen = [];
    const start = (dayIndex * 2 + swapSeed) % safeCloset.length;

    // Pass 1: only pick items used fewer than 2 times
    for (let step = 0; step < safeCloset.length && chosen.length < count; step++) {
      const candidate = safeCloset[(start + step) % safeCloset.length];
      if (!chosen.includes(candidate) && canUse(candidate)) {
        chosen.push(candidate);
      }
    }

    // Safety fallback: prevent empty day cards if very few items are selected
    for (let step = 0; step < safeCloset.length && chosen.length < count; step++) {
      const candidate = safeCloset[(start + step) % safeCloset.length];
      if (!chosen.includes(candidate)) {
        chosen.push(candidate);
      }
    }

    chosen.forEach((item) => {
      usageCount[item] = (usageCount[item] || 0) + 1;
    });
    return chosen;
  };

  return {
    engine: "fallback-capsule-engine",
    destination,
    weatherSummary: weather,
    colorPalette: isCold
      ? ["#1c1917", "#b48a64", "#e7e5e4", "#334155"]
      : ["#1c1917", "#f5f0e6", "#64748b", "#b45309"],
    recommendedAddOns,
    outfits: dayPlans.map((plan, i) => {
      const w = weather?.[i];
      const tempNote = w ? `${w.minC}°C–${w.maxC}°C` : "Mild weather";
      const items = pickUniqueDayItems(i, 3);
      const dayVibe = plan.vibe || "Minimalist";
      const dayActivity = plan.activity || "Exploring & cafe hopping";

      const isRainy = (w?.rainProb ?? 0) > 30;
      const isEvening = /dinner|evening|night|party|walk/i.test(dayActivity);
      const suggestedAddOn =
        recommendedAddOns[i % recommendedAddOns.length]?.item || "";

      const stylingTip = isEvening
        ? `For ${dayActivity.toLowerCase()}, lean into a ${dayVibe.toLowerCase()} silhouette—pair your pieces with the ${suggestedAddOn} to dress it up effortlessly.`
        : `Keep Day ${i + 1} comfortably ${dayVibe.toLowerCase()} for ${dayActivity.toLowerCase()}; layer smartly so you can adjust as temperatures shift in ${destination}.`;

      const missingItems = isRainy
        ? ["Compact Umbrella"]
        : isCold && i === 0
        ? ["Thermal Base Layer"]
        : [];

      return {
        day: i + 1,
        date: w?.date || `Day ${i + 1}`,
        temperature: tempNote,
        rainProb: w?.rainProb ?? 0,
        vibe: dayVibe,
        activity: dayActivity,
        items,
        stylingTip,
        missingItems,
        recommendedAddOnUsed: isEvening || i === 1 ? suggestedAddOn : "",
      };
    }),
  };
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"]);
    return res.status(405).json({ error: "Method not allowed" });
  }

  const {
    destination = "Manali",
    days = 3,
    startDate = "",
    dayPlans = [],
    closetItems = [],
    swapSeed = 0,
    avoidItems = [],
  } = req.body || {};

  const numDays = Math.min(Math.max(Number(days) || dayPlans.length || 3, 1), 7);
  const normalizedPlans = Array.from({ length: numDays }, (_, i) => ({
    day: i + 1,
    vibe: dayPlans[i]?.vibe || "Minimalist",
    activity: dayPlans[i]?.activity || "Sightseeing & cafe hopping",
  }));

  const closetList = Array.isArray(closetItems)
    ? closetItems.map((s) => String(s).trim()).filter(Boolean)
    : String(closetItems || "")
        .split(/\n|,/)
        .map((s) => s.trim())
        .filter(Boolean);

  const weather = await fetchWeatherSummary(destination, numDays, startDate);
  const apiKey = process.env.GROQ_API_KEY;

  if (!apiKey) {
    return res.status(200).json({
      ...buildFallbackPlan(destination, normalizedPlans, closetList, weather, swapSeed),
      fallbackReason: "GROQ_API_KEY is missing in this Vercel deployment",
    });
  }

  const prompt = `You are a travel fashion stylist. Create a ${numDays}-day outfit plan for a trip to ${destination}.
Selected wardrobe items available for this trip: ${
    closetList.join(", ") || "Basic neutral wardrobe"
  }
Day-by-day vibe & planned activities: ${JSON.stringify(normalizedPlans)}
Weather forecast JSON: ${JSON.stringify(weather || "Unknown")}
${avoidItems.length > 0 ? `IMPORTANT: For the swapped outfit, AVOID repeating this exact combination: ${avoidItems.join(", ")}. Pick a fresh pairing from the selected wardrobe.` : ""}

Rules:
1. Suggest 4 versatile add-ons or accessories in "recommendedAddOns" that are NOT already in the user's wardrobe.
2. Each day MUST follow that day's specific vibe and planned activity.
3. Each day's "stylingTip" MUST be unique and written specifically for that day's vibe, activity, and weather.
4. ONLY mention an item from "recommendedAddOns" in "recommendedAddOnUsed" if it genuinely elevates that day's outfit (leave it empty "" otherwise—do not force it on every day).
5. ONLY include "missingItems" (Add to Bag suggestions) when that day truly needs an extra practical item due to weather or activity (leave it [] otherwise—do not force it on every day).
6. Provide 4 cohesive hex color swatches in "colorPalette".
7. CRITICAL: No single clothing item from the selected wardrobe may be recommended more than TWICE (max 2 days) across the entire trip. Distribute items evenly.

Return STRICT valid JSON only (no markdown fences) with this exact shape:
{
  "colorPalette": ["#1c1917", "#b48a64", "#e7e5e4", "#334155"],
  "recommendedAddOns": [
    {
      "item": "Short accessory name",
      "category": "Jewelry | Bag | Layering | Eyewear | Accessory",
      "reason": "1 concise sentence explaining why it pairs well with the selected wardrobe"
    }
  ],
  "outfits": [
    {
      "day": 1,
      "date": "YYYY-MM-DD or Day 1",
      "temperature": "e.g. 12°C–22°C",
      "rainProb": 20,
      "vibe": "Day's vibe",
      "activity": "Day's planned activity",
      "items": ["item 1", "item 2", "item 3"],
      "stylingTip": "1 concise, day-specific styling note",
      "recommendedAddOnUsed": "Exact item name from recommendedAddOns or empty string",
      "missingItems": ["optional essential only if genuinely needed"]
    }
  ]
}`;

  try {
    const groqRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "openai/gpt-oss-120b",
        temperature: 0.6,
        max_completion_tokens: 4096,
        reasoning_effort: "low",
        messages: [
          {
            role: "system",
            content:
              "You are a JSON API. Return ONLY a raw valid JSON object with no markdown fences, no commentary, and no extra text.",
          },
          { role: "user", content: prompt },
        ],
      }),
    });

    const data = await groqRes.json();

    if (!groqRes.ok) {
      throw new Error(
        `Groq API ${groqRes.status}: ${data?.error?.message || "Unknown error"}`
      );
    }

    const raw = data?.choices?.[0]?.message?.content?.trim() || "";
    const jsonStart = raw.indexOf("{");
    const jsonEnd = raw.lastIndexOf("}");
    const cleaned =
      jsonStart !== -1 && jsonEnd !== -1 ? raw.slice(jsonStart, jsonEnd + 1) : raw;
    const parsed = JSON.parse(cleaned);

    if (!Array.isArray(parsed?.outfits)) {
      throw new Error("Invalid AI JSON format");
    }

    return res.status(200).json({
      engine: "groq-gpt-oss-120b",
      destination,
      weatherSummary: weather,
      colorPalette: Array.isArray(parsed.colorPalette)
        ? parsed.colorPalette.slice(0, 4)
        : [],
      recommendedAddOns: Array.isArray(parsed.recommendedAddOns)
        ? parsed.recommendedAddOns
        : [],
      outfits: parsed.outfits,
    });
  } catch (err) {
    console.error("Groq generation fallback:", err?.message || err);
    return res.status(200).json({
      ...buildFallbackPlan(destination, normalizedPlans, closetList, weather, swapSeed),
      fallbackReason: String(err?.message || err),
    });
  }
}