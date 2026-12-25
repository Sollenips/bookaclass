const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Older deployed pages get a response without sending their file to any provider.
Deno.serve((request) => request.method === "OPTIONS"
  ? new Response(null, { status: 204, headers })
  : Response.json({ error: "not_configured" }, { status: 410, headers }));
