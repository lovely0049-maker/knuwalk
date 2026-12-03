export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST" && req.method !== "GET") {
    return res.status(405).json({ error: "Method Not Allowed. POST 또는 GET 요청만 지원합니다." });
  }

  const apiKey = String(process.env.TMAP_APP_KEY || "").trim().replace(/^['"]|['"]$/g, "");
  if (!apiKey) {
    return res.status(500).json({
      error: "Vercel 환경변수에 TMAP_APP_KEY가 설정되지 않았습니다."
    });
  }

  try {
    const rawBody =
      req.method === "POST"
        ? typeof req.body === "string"
          ? JSON.parse(req.body || "{}")
          : req.body || {}
        : req.query || {};

    // 1. 출발지·도착지 장소 검색 (TMAP POI 통합검색)
    if (rawBody.mode === "search" || rawBody.keyword) {
      const keyword = String(rawBody.keyword || "").trim();
      if (!keyword) {
        return res.status(400).json({ error: "검색어(keyword)가 비어 있습니다." });
      }

      const searchUrl = `https://apis.openapi.sk.com/tmap/pois?version=1&searchKeyword=${encodeURIComponent(
        keyword
      )}&resCoordType=WGS84GEO&reqCoordType=WGS84GEO&count=8`;

      const poiRes = await fetch(searchUrl, {
        method: "GET",
        headers: {
          Accept: "application/json",
          appKey: apiKey
        }
      });

      if (!poiRes.ok) {
        const detail = await poiRes.text();
        return res.status(poiRes.status).json({
          error: "TMAP 장소 검색 API 호출 실패",
          detail
        });
      }

      const poiJson = await poiRes.json();
      const pois = poiJson?.searchPoiInfo?.pois?.poi || [];
      const items = pois.map((p) => ({
        name: p.name || "",
        address: [p.upperAddrName, p.middleAddrName, p.lowerAddrName, p.roadName, p.buildingNo1]
          .filter(Boolean)
          .join(" "),
        lng: Number(p.frontLon || p.noorLon || 0),
        lat: Number(p.frontLat || p.noorLat || 0)
      }));

      return res.status(200).json({ items });
    }

    // 2. 보행자 경로 및 거리·시간 계산
    const startX = String(rawBody.startX ?? "127.92145");
    const startY = String(rawBody.startY ?? "37.30562");
    const endX = String(rawBody.endX ?? "127.92512");
    const endY = String(rawBody.endY ?? "37.30515");
    const startName = encodeURIComponent(String(rawBody.startName || "생활관(기숙사)"));
    const endName = encodeURIComponent(String(rawBody.endName || "강원대 원주캠퍼스 w6"));

    const tmapPayload = {
      startX,
      startY,
      endX,
      endY,
      reqCoordType: "WGS84GEO",
      resCoordType: "WGS84GEO",
      startName,
      endName,
      searchOption: String(rawBody.searchOption ?? "0")
    };

    if (Array.isArray(rawBody.passList) && rawBody.passList.length > 0) {
      tmapPayload.passList = rawBody.passList
        .slice(0, 5)
        .map((wp) => `${wp.lng ?? wp.x},${wp.lat ?? wp.y}`)
        .join("_");
    } else if (typeof rawBody.passList === "string" && rawBody.passList.trim()) {
      tmapPayload.passList = rawBody.passList.trim();
    }

    const tmapResponse = await fetch(
      "https://apis.openapi.sk.com/tmap/routes/pedestrian?version=1",
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          appKey: apiKey
        },
        body: JSON.stringify(tmapPayload)
      }
    );

    if (!tmapResponse.ok) {
      const errorDetail = await tmapResponse.text();
      return res.status(tmapResponse.status).json({
        error: "TMAP 보행자 경로 API 호출 실패",
        status: tmapResponse.status,
        detail: errorDetail
      });
    }

    const geoJsonData = await tmapResponse.json();
    return res.status(200).json(geoJsonData);
  } catch (err) {
    return res.status(500).json({
      error: "요청을 처리하는 중 서버 오류가 발생했습니다.",
      message: err.message
    });
  }
}
