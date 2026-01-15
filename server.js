const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));

// -------------------- CONFIG --------------------
const API_TOKEN = process.env.SENTRIAI_API_TOKEN || ""; // auth token
const CACHE_TTL_MS = Number(process.env.CACHE_TTL_MS || 5 * 60 * 1000); // 5 min

// -------------------- AUTH MIDDLEWARE --------------------
function requireToken(req, res, next) {
  // Allow all requests if token is not configured (dev / local)
  if (!API_TOKEN) return next();

  const auth = req.headers.authorization || "";
  const ok = auth === `Bearer ${API_TOKEN}`;

  if (!ok) {
    return res.status(401).json({
      success: false,
      error: "Unauthorized",
    });
  }

  next();
}

// -------------------- SIMPLE IN-MEM CACHE --------------------
const cache = new Map();

function cacheGet(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    cache.delete(key);
    return null;
  }
  return hit.value;
}

function cacheSet(key, value, ttlMs = CACHE_TTL_MS) {
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

// -------------------- HELPERS --------------------
app.get("/health", (_req, res) =>
  res.json({ ok: true, service: "sentriai-backend" })
);

function requireLatLng(req, res) {
  const { latitude, longitude } = req.body || {};
  if (typeof latitude !== "number" || typeof longitude !== "number") {
    res.status(400).json({
      success: false,
      error: "Missing latitude/longitude",
    });
    return null;
  }
  return { latitude, longitude };
}

// -------------------- DATA PROVIDER (STUB) --------------------
async function fetchRecentIncidentsNear({ latitude, longitude, radiusMiles }) {
  return {
    incidentsCount: 0,
    topCategories: [],
    provider: "stub",
    windowDays: 30,
  };
}

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function scoreFromIncidents(incidentsCount) {
  const score = 0.9 - Math.log10(incidentsCount + 1) * 0.35;
  return clamp(score, 0.15, 0.95);
}

function buildRouteResult(score, meta) {
  const pct = Math.round(score * 100);
  const reasonParts = [];

  if (meta.provider !== "stub")
    reasonParts.push(
      `Based on recent incidents within ~${meta.radiusMiles} mi.`
    );

  if (meta.incidentsCount === 0)
    reasonParts.push("No recent incidents found nearby.");
  else
    reasonParts.push(
      `${meta.incidentsCount} incidents reported recently.`
    );

  const reason = `Safety score ${pct}/100. ${reasonParts.join(" ")}`.trim();

  return {
    id: `route_${Math.random().toString(16).slice(2)}`,
    title: "Recommended Route",
    safety_score: Number(score.toFixed(2)),
    reason,
  };
}

// -------------------- SAFETY ENDPOINTS (PROTECTED) --------------------
app.post("/api/safety/safe-routes", requireToken, async (req, res) => {
  const coords = requireLatLng(req, res);
  if (!coords) return;

  const radiusMiles = Number(req.body?.radius ?? 2);
  const cacheKey = `safeRoutes:${coords.latitude.toFixed(
    4
  )}:${coords.longitude.toFixed(4)}:${radiusMiles}`;

  const cached = cacheGet(cacheKey);
  if (cached) return res.json(cached);

  try {
    const meta = await fetchRecentIncidentsNear({
      latitude: coords.latitude,
      longitude: coords.longitude,
      radiusMiles,
    });

    const score = scoreFromIncidents(meta.incidentsCount);

    const payload = {
      success: true,
      routes: [
        buildRouteResult(score, { ...meta, radiusMiles }),
        buildRouteResult(
          clamp(score - 0.08, 0.15, 0.95),
          { ...meta, radiusMiles }
        ),
      ],
      meta: {
        provider: meta.provider,
        windowDays: meta.windowDays,
        radiusMiles,
      },
    };

    cacheSet(cacheKey, payload);
    res.json(payload);
  } catch {
    res.status(502).json({
      success: false,
      error: "Safety provider error",
    });
  }
});

app.post("/api/safety/local-alerts", requireToken, async (req, res) => {
  const coords = requireLatLng(req, res);
  if (!coords) return;

  const payload = {
    success: true,
    threats: [],
  };

  res.json(payload);
});

app.post("/api/safety/risk-areas", requireToken, async (req, res) => {
  const coords = requireLatLng(req, res);
  if (!coords) return;

  const payload = {
    success: true,
    risk_areas: [],
  };

  res.json(payload);
});

// -------------------- AUTH (PROTECTED) --------------------
app.delete("/api/auth/delete-account", requireToken, (_req, res) => {
  res.json({
    ok: true,
    message: "Stub delete-account (no DB yet).",
  });
});

// -------------------- START SERVER --------------------
const PORT = process.env.PORT || 3000;
app.listen(PORT, () =>
  console.log(`✅ SentriAI backend running on port ${PORT}`)
);
