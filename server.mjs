import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL(".", import.meta.url)));
const rootPrefix = root.endsWith(sep) ? root : `${root}${sep}`;
const port = Number(process.env.PORT || 4173);
const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

async function readJson(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 16_384) throw new Error("Request too large");
  }
  return JSON.parse(body || "{}");
}

async function handleGoogleEstimate(request, response) {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    response.writeHead(503, { "Content-Type": "application/json; charset=utf-8" })
      .end(JSON.stringify({ error: "尚未設定 Google Maps API 金鑰。" }));
    return;
  }
  try {
    const input = await readJson(request);
    if (![input.origin, input.destination].every((value) => typeof value === "string" && value.trim() && value.length <= 200)) {
      response.writeHead(400, { "Content-Type": "application/json; charset=utf-8" }).end(JSON.stringify({ error: "請提供有效的起點與目的地。" }));
      return;
    }
    const routeRequest = {
      origin: { address: input.origin.trim() },
      destination: { address: input.destination.trim() },
      travelMode: "TRANSIT",
      languageCode: "zh-TW",
      regionCode: "TW",
    };
    if (input.departureTime && Number.isFinite(Date.parse(input.departureTime))) routeRequest.departureTime = new Date(input.departureTime).toISOString();
    const upstream = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": "routes.duration,routes.distanceMeters",
      },
      body: JSON.stringify(routeRequest),
      signal: AbortSignal.timeout(12_000),
    });
    const data = await upstream.json();
    if (!upstream.ok) {
      response.writeHead(502, { "Content-Type": "application/json; charset=utf-8" }).end(JSON.stringify({ error: "Google Maps 路線服務暫時無法估算。" }));
      return;
    }
    const route = data.routes?.[0];
    if (!route) {
      response.writeHead(200, { "Content-Type": "application/json; charset=utf-8" }).end(JSON.stringify({ available: false }));
      return;
    }
    response.writeHead(200, { "Content-Type": "application/json; charset=utf-8" }).end(JSON.stringify({
      available: true,
      durationMinutes: Math.round(Number.parseInt(route.duration, 10) / 60),
      distanceMeters: route.distanceMeters ?? null,
    }));
  } catch {
    response.writeHead(400, { "Content-Type": "application/json; charset=utf-8" }).end(JSON.stringify({ error: "無法讀取路線估算要求。" }));
  }
}

const server = createServer((request, response) => {
  const pathname = new URL(request.url || "/", "http://localhost").pathname;
  if (pathname === "/api/google-route-estimate" && request.method === "POST") {
    void handleGoogleEstimate(request, response);
    return;
  }
  const relativePath = pathname === "/" ? "index.html" : decodeURIComponent(pathname).replace(/^\/+/, "");
  const filePath = resolve(root, relativePath);
  if (filePath !== root && !filePath.startsWith(rootPrefix)) {
    response.writeHead(403).end("Forbidden");
    return;
  }
  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Not found");
    return;
  }
  response.writeHead(200, {
    "Content-Type": contentTypes[extname(filePath)] || "application/octet-stream",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  if (request.method === "HEAD") response.end();
  else createReadStream(filePath).pipe(response);
});

server.listen(port, "127.0.0.1", () => {
  console.log(`交通總管前端示範：http://127.0.0.1:${port}`);
});

