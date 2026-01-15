const express = require("express");
const cors = require("cors");

const app = express();

app.use(cors());
app.use(express.json());

// ✅ Health check (Render test)
app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "sentriai-backend" });
});

// ---------------- SAFETY ROUTES ----------------
app.post("/api/safety/safe-routes", (req, res) => {
  const { latitude, longitude } = req.body || {};
  if (typeof latitude !== "number" || typeof longitude !== "number") {
    return res.status(400).json({
      success: false,
      error: "Missing latitude/longitude",
    });
  }

  res.json({
    success: true,
    routes: [
      {
        id: "route_1",
        title: "Recommended Route",
        safety_score: 0.82,
        reason: "Lower reported incidents and better lighting (beta)",
      },
    ],
  });
});

app.post("/api/safety/local-alerts", (req, res) => {
  res.json({
    success: true,
    threats: [
      {
        id: "alert_1",
        message: "Remain aware of surroundings (beta alert).",
      },
    ],
  });
});

app.post("/api/safety/risk-areas", (req, res) => {
  res.json({
    success: true,
    risk_areas: [
      {
        id: "risk_1",
        level: "medium",
        label: "Higher risk area (beta)",
      },
    ],
  });
});

// ---------------- AUTH ----------------
app.delete("/api/auth/delete-account", (_req, res) => {
  res.json({ ok: true });
});

// ✅ Render-required PORT
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`✅ SentriAI backend running on port ${PORT}`);
});
