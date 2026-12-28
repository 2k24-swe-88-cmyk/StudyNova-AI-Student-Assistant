const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  }
});

export async function onRequestPost({request, env}) {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY ||
      !env.OPENROUTER_API_KEY || !env.OPENROUTER_MODEL)
    return json({error:"AI service is not configured."}, 503);

  const authorization = request.headers.get("Authorization");

  if (!authorization?.startsWith("Bearer "))
    return json({error:"Sign in to use AI Tutor."}, 401);

  try {
    const auth = await fetch(
      env.SUPABASE_URL.replace(/\/$/, "") + "/auth/v1/user", {
        headers: {
          apikey: env.SUPABASE_ANON_KEY,
          Authorization: authorization
        },
        signal: AbortSignal.timeout(6000)
      }
    );

    if (auth.status === 401 || auth.status === 403)
      return json({error:"Invalid or expired session."}, 401);

    if (!auth.ok)
      return json({error:"Authentication service is temporarily unavailable."}, 503);

    const body = await request.text();

    if (body.length > 40000)
      return json({error:"Request is too large."}, 413);

    let parsed;

    try { parsed = JSON.parse(body); }
    catch { return json({error:"Invalid JSON."}, 400); }

    const messages = parsed?.messages;

    if (!Array.isArray(messages) || !messages.length ||
        messages.length > 16 ||
        messages.at(-1)?.role !== "user" ||
        messages.some(m =>
          !["user","assistant"].includes(m?.role) ||
          typeof m.content !== "string" ||
          !m.content.trim() || m.content.length > 4000))
      return json({error:"Please send valid study messages (max 4,000 characters each)."}, 400);

    const payload = {
      model: env.OPENROUTER_MODEL,
      messages: [{
        role: "system",
        content: "You are StudyNova, a helpful and accurate student tutor. Match the student's language. Answer directly and concisely using Markdown headings, bullet points, tables and fenced code when useful. Encourage independent learning."
      }, ...messages],
      max_tokens: 1600,
      temperature: 0.6
    };

    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const response = await fetch(
          "https://openrouter.ai/api/v1/chat/completions", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": "Bearer " + env.OPENROUTER_API_KEY,
              "X-Title": "StudyNova Student Assistant"
            },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(15000)
          }
        );

        if (response.status === 429)
          return json({error:"The AI usage limit has been reached. Please try again later."}, 429);

        if (!response.ok) {
          console.warn("StudyNova provider HTTP status:", response.status, "attempt:", attempt);

          if (response.status >= 500 || response.status === 408)
            continue;

          return json({error:"AI provider could not respond. Please try again later."}, 502);
        }

        const data = await response.json();

        if (Number(data.error?.code) === 429)
          return json({error:"The AI usage limit has been reached. Please try again later."}, 429);

        const reply = data.choices?.[0]?.message?.content;

        if (typeof reply === "string" && reply.trim())
          return json({reply});

        console.warn("StudyNova empty response, attempt:", attempt);

      } catch {
        console.warn("StudyNova provider timeout or network error, attempt:", attempt);
      }
    }

    return json({
      error:"AI Tutor is temporarily busy. Please try again in a moment."
    }, 502);

  } catch {
    return json({
      error:"AI service is temporarily unavailable. Please try again."
    }, 502);
  }
}

export function onRequestGet() {
  return json({error:"Use POST."}, 405);
}