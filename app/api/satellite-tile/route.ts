import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const EUMETSAT_WMS = "https://view.eumetsat.int/geoserver/ows";
const TILE_SIZE = 256;

const ALLOWED_LAYERS = new Set([
  "msg_iodc:clm",
  "msg_iodc:cth",
  "msg_fes:clm",
  "msg_fes:cth",
]);

// 1x1 transparent PNG Uint8Array
const TRANSPARENT_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89, 0x00, 0x00, 0x00,
  0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49,
  0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

function transparentTile() {
  return new NextResponse(TRANSPARENT_PNG, {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=300",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

// In-memory cache for tile buffers (up to 400 tiles)
const tileCache = new Map<string, { buf: Uint8Array; exp: number }>();

function tileToBbox(x: number, y: number, z: number): [number, number, number, number] {
  const n = Math.PI - (2 * Math.PI * y) / Math.pow(2, z);
  const west = (x / Math.pow(2, z)) * 360 - 180;
  const east = ((x + 1) / Math.pow(2, z)) * 360 - 180;
  const north = (180 / Math.PI) * Math.atan(Math.sinh(n));
  const south = (180 / Math.PI) * Math.atan(Math.sinh(Math.PI - (2 * Math.PI * (y + 1)) / Math.pow(2, z)));
  const R = 6378137;
  const toMerc = (lon: number, lat: number) => [
    lon * (Math.PI / 180) * R,
    Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * R,
  ];
  const [minX, minY] = toMerc(west, south);
  const [maxX, maxY] = toMerc(east, north);
  return [minX, minY, maxX, maxY];
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);

  const layer = searchParams.get("layer") || "";
  const style = searchParams.get("style") || "";
  const time = searchParams.get("time") || "";
  const z = parseInt(searchParams.get("z") || "4", 10);
  const x = parseInt(searchParams.get("x") || "0", 10);
  const y = parseInt(searchParams.get("y") || "0", 10);

  if (!ALLOWED_LAYERS.has(layer)) {
    return transparentTile();
  }

  const cacheKey = `${layer}:${style}:${time}:${z}:${x}:${y}`;
  const cached = tileCache.get(cacheKey);
  if (cached && cached.exp > Date.now()) {
    return new NextResponse(new Uint8Array(cached.buf).buffer, {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=1800",
        "Access-Control-Allow-Origin": "*",
      },
    });
  }

  const [minX, minY, maxX, maxY] = tileToBbox(x, y, z);
  const bbox = `${minX},${minY},${maxX},${maxY}`;

  const params = new URLSearchParams({
    service: "WMS",
    version: "1.3.0",
    request: "GetMap",
    layers: layer,
    styles: style,
    format: "image/png",
    transparent: "true",
    crs: "EPSG:3857",
    width: String(TILE_SIZE),
    height: String(TILE_SIZE),
    bbox,
    ...(time ? { time } : {}),
  });

  const upstreamUrl = `${EUMETSAT_WMS}?${params.toString()}`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);

    const resp = await fetch(upstreamUrl, {
      headers: { Accept: "image/png,image/*" },
      signal: controller.signal,
    }).finally(() => clearTimeout(timeout));

    if (!resp.ok) {
      return transparentTile();
    }

    const contentType = resp.headers.get("content-type") || "";
    if (!contentType.includes("image")) {
      return transparentTile();
    }

    const arrayBuffer = await resp.arrayBuffer();
    const uint8 = new Uint8Array(arrayBuffer);

    // Keep cache bounded
    if (tileCache.size > 400) {
      const first = tileCache.keys().next().value;
      if (first) tileCache.delete(first);
    }
    tileCache.set(cacheKey, { buf: uint8, exp: Date.now() + 1800 * 1000 });

    return new NextResponse(uint8, {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=1800",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch {
    return transparentTile();
  }
}
