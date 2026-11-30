// Desligada em 29/11/2026 21h (Tiago: "pode voltar ao normal"). A entrada só com e-mail valeu só para a Super Live.
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
Deno.serve((req) => req.method === 'OPTIONS'
  ? new Response('ok', { headers: CORS })
  : new Response(JSON.stringify({ erro: 'A entrada só com e-mail valia para a Super Live. Entre com a sua conta.' }), { status: 403, headers: { ...CORS, 'Content-Type': 'application/json' } }))
