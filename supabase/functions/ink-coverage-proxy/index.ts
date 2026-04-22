// Edge function: proxies a PDF to the remote Ghostscript inkcov microservice
// (FastAPI on Render) and returns per-page CMYK coverage. Keeps the bearer
// token + service URL server-side; the browser only ever talks to this
// function.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MAX_BYTES = 50 * 1024 * 1024; // 50 MB

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405);
  }

  const INK_SERVICE_URL = Deno.env.get('INK_SERVICE_URL');
  const INK_SERVICE_TOKEN = Deno.env.get('INK_SERVICE_TOKEN');
  if (!INK_SERVICE_URL) return json({ error: 'INK_SERVICE_URL not configured' }, 500);
  if (!INK_SERVICE_TOKEN) return json({ error: 'INK_SERVICE_TOKEN not configured' }, 500);

  let form: FormData;
  try {
    form = await req.formData();
  } catch (err) {
    return json({ error: 'Invalid multipart body: ' + String(err) }, 400);
  }

  const file = form.get('file');
  if (!(file instanceof File)) {
    return json({ error: 'Missing "file" field (must be a PDF upload)' }, 400);
  }
  if (file.size > MAX_BYTES) {
    return json({ error: `File exceeds ${MAX_BYTES} bytes` }, 413);
  }
  if (file.type && file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    return json({ error: 'File must be a PDF' }, 415);
  }

  const upstreamForm = new FormData();
  upstreamForm.append('file', file, file.name || 'doc.pdf');

  const base = INK_SERVICE_URL.replace(/\/+$/, '');
  const upstreamUrl = `${base}/ink-coverage`;

  let upstream: Response;
  try {
    upstream = await fetch(upstreamUrl, {
      method: 'POST',
      headers: { Authorization: `Bearer ${INK_SERVICE_TOKEN}` },
      body: upstreamForm,
    });
  } catch (err) {
    return json({ error: 'Upstream request failed: ' + String(err) }, 503);
  }

  const text = await upstream.text();
  if (!upstream.ok) {
    return json(
      { error: `Upstream ${upstream.status}: ${text.slice(0, 500)}` },
      upstream.status === 401 || upstream.status === 403 ? 502 : upstream.status,
    );
  }

  return new Response(text, {
    status: 200,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}