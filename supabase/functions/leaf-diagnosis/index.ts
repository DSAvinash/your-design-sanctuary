const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const jsonHeaders = { ...corsHeaders, "Content-Type": "application/json" };

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: jsonHeaders });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const lovableApiKey = Deno.env.get("LOVABLE_API_KEY");
  const geminiConnectionKey = Deno.env.get("UDC_GOOGLE_GEMINI_API_API_KEY");
  if (!lovableApiKey || !geminiConnectionKey) {
    console.error("leaf-diagnosis: Gemini connection is not configured");
    return jsonResponse({ error: "Diagnosis service is not configured." }, 503);
  }

  try {
    const body = await req.json();
    const imageDataUrl = body?.imageDataUrl;
    if (typeof imageDataUrl !== "string" || imageDataUrl.length > 6_000_000) {
      return jsonResponse({ error: "Please upload a smaller leaf photo." }, 413);
    }

    const match = imageDataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (!match) return jsonResponse({ error: "The uploaded image format is not supported." }, 400);

    const [, mimeType, base64Data] = match;
    const prompt = `You are an expert plant pathologist and agronomist. Analyze this leaf/crop photo carefully.
Provide a strict, validated diagnosis JSON matching this schema:
{
  "disease": "Crop Name - Disease/Condition (e.g. 'Tomato - Early Blight', 'Rice - Blast', or 'Healthy Leaf')",
  "confidence": 92,
  "severity": "low | moderate | high | healthy",
  "description": "2-3 sentences explaining visual symptoms, lesions, or leaf vigor.",
  "causes": ["Causative pathogen (fungus/bacteria/virus/pest)", "Environmental conditions"],
  "treatment": {
    "organic": ["Organic remedy / Bio-fungicide application"],
    "chemical": ["Standard active ingredient / dosage advisory"],
    "prevention": ["Cultural practice / crop sanitation"]
  },
  "alternatives": [{ "disease": "Other possible condition", "confidence": 15 }]
}
If no plant or leaf is detected, set disease to "No Plant Detected", severity to "healthy", confidence to 99.
Output pure JSON only.`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25000);

    try {
      const response = await fetch(
        "https://connector-gateway.lovable.dev/udc_google_gemini_api/v1beta/models/gemini-3.5-flash:generateContent",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${lovableApiKey}`,
            "X-Connection-Api-Key": geminiConnectionKey,
            "Content-Type": "application/json",
          },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: prompt },
                  { inline_data: { mime_type: mimeType, data: base64Data } },
                ],
              },
            ],
            generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
          }),
        },
      );

      const responseText = await response.text();
      if (!response.ok) {
        console.error(`leaf-diagnosis provider error [${response.status}]: ${responseText.slice(0, 1000)}`);
        return jsonResponse(
          { error: "Gemini could not analyze this photo.", status: response.status, details: responseText.slice(0, 1500) },
          response.status,
        );
      }

      let data: { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
      try {
        data = JSON.parse(responseText);
      } catch {
        console.error("leaf-diagnosis: Gemini returned invalid JSON");
        return jsonResponse({ error: "Gemini returned an unreadable diagnosis." }, 502);
      }

      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof rawText !== "string" || !rawText.trim()) {
        return jsonResponse({ error: "Gemini returned an empty diagnosis." }, 502);
      }

      return jsonResponse({ rawText });
    } catch (error) {
      if (controller.signal.aborted) {
        return jsonResponse({ error: "Diagnosis request timed out. Please retry." }, 504);
      }
      console.error("leaf-diagnosis request failed", error);
      return jsonResponse({ error: "Could not reach the diagnosis service. Please retry." }, 502);
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (error) {
    console.error("leaf-diagnosis request parsing failed", error);
    return jsonResponse({ error: "Invalid diagnosis request." }, 400);
  }
});