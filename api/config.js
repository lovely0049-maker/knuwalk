export default function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  const kakaoMapKey = String(process.env.KAKAO_MAP_KEY || "").trim().replace(/^['"]|['"]$/g, "");
  if (!kakaoMapKey) {
    return res.status(500).json({
      error: "Vercel 환경변수에 KAKAO_MAP_KEY가 설정되지 않았습니다."
    });
  }

  return res.status(200).json({ kakaoMapKey });
}
