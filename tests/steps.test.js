import assert from "node:assert/strict";
import { test } from "node:test";
import { onRequest } from "../functions/api/steps.js";

const url = "https://steps.example/api/steps";

test("POST reports that submission is unavailable without reading the body", async () => {
  const request = new Request(url, { method: "POST", body: "placeholder" });
  const response = onRequest({ request });

  assert.equal(request.bodyUsed, false);
  assert.equal(response.status, 503);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal((await response.json()).status, "unavailable");
});

test("GET advertises POST and returns 405", () => {
  const response = onRequest({ request: new Request(url) });

  assert.equal(response.status, 405);
  assert.equal(response.headers.get("Allow"), "POST");
});
