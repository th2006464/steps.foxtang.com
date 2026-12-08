export function onRequest({ request }) {
  const headers = { "Cache-Control": "no-store" };

  if (request.method !== "POST") {
    return Response.json(
      { status: "method_not_allowed", message: "请使用 POST。" },
      { status: 405, headers: { ...headers, Allow: "POST" } },
    );
  }

  return Response.json(
    { status: "unavailable", message: "Zepp Life 步数提交暂不可用。" },
    { status: 503, headers },
  );
}
