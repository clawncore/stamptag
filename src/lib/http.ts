export function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export function badRequest(message: string) {
  return json({ error: message }, 400);
}
