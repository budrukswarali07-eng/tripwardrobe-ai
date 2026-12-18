import Stripe from "stripe";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"]);
    return res.status(405).json({ error: "Method not allowed" });
  }

  const secretKey = process.env.STRIPE_SECRET_KEY;
  const origin = req.headers.origin || "http://localhost:3000";

  // Graceful fallback for demo environments without Stripe keys set
  if (!secretKey) {
    return res.status(200).json({
      url: `${origin}/?checkout=demo_success`,
      mode: "demo",
      note: "STRIPE_SECRET_KEY not set — simulated checkout success.",
    });
  }

  try {
    const stripe = new Stripe(secretKey);
    const { planName = "TripWardrobe AI Pro Pass", priceCents = 900 } = req.body || {};

    const session = await stripe.checkout.sessions.create({
      mode: "payment", // One-time purchase (e.g., $9)
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: planName,
              description:
                "Unlimited saved trips, weather-aware AI styling & capsule packing exports.",
            },
            unit_amount: priceCents, // 900 = $9.00
          },
          quantity: 1,
        },
      ],
      success_url: `${origin}/?checkout=success`,
      cancel_url: `${origin}/?checkout=cancelled`,
    });

    return res.status(200).json({ url: session.url, mode: "live-test" });
  } catch (err) {
    console.error("Stripe checkout error:", err);
    return res.status(500).json({
      error: err.message || "Could not start checkout right now.",
    });
  
  }
}