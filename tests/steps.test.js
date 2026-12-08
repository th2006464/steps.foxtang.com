import assert from "node:assert/strict";
import { test } from "node:test";
import { onRequest } from "../functions/api/steps.js";

const url = "https://steps.example/api/steps";

function jsonResponse(status, obj, headers = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

function post(body) {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

/**
 * 按端点响应 Zepp 流程的 mock fetch，并记录所有出站请求。
 * overrides 以 URL 片段为键，可覆盖某一步的行为（用于错误分支）。
 */
function createMockFetch(overrides = {}) {
  const calls = [];
  const fetchImpl = async (target, options = {}) => {
    const reqUrl = String(target);
    calls.push({ url: reqUrl, options });

    for (const [needle, fn] of Object.entries(overrides)) {
      if (reqUrl.includes(needle)) return fn(reqUrl, options, calls);
    }
    if (reqUrl.startsWith("https://api-user.zepp.com/v2/registrations/tokens")) {
      const location =
        "https://s3-us-west-2.amazonaws.com/hm-registration/successsignin.html" +
        "?region=us-west-2&access=TEST_ACCESS_TOKEN&country_code=CN&error=0";
      return new Response(null, { status: 303, headers: { Location: location } });
    }
    if (reqUrl.startsWith("https://account.huami.com/v2/client/login")) {
      return jsonResponse(200, {
        token_info: { login_token: "TEST_LOGIN_TOKEN", user_id: "42" },
      });
    }
    if (reqUrl.startsWith("https://account.huami.com/v1/client/app_tokens")) {
      return jsonResponse(200, { token_info: { app_token: "TEST_APP_TOKEN" } });
    }
    if (reqUrl.startsWith("https://api-mifit-us.huami.com/v1/data/band_data.json")) {
      return jsonResponse(200, { code: 1, message: "success" });
    }
    throw new Error(`unexpected outbound request: ${reqUrl}`);
  };
  return { fetchImpl, calls };
}

test("GET advertises POST and returns 405", async () => {
  const response = await onRequest({ request: new Request(url) });

  assert.equal(response.status, 405);
  assert.equal(response.headers.get("Allow"), "POST");
  assert.equal(response.headers.get("Cache-Control"), "no-store");
});

test("POST with non-JSON body returns 400", async () => {
  const response = await onRequest({ request: post("not-json") });

  assert.equal(response.status, 400);
  assert.equal((await response.json()).success, false);
});

test("POST without account or password returns 400 and stays offline", async () => {
  const { fetchImpl, calls } = createMockFetch();
  const response = await onRequest({
    request: post({ user: "", password: "", steps: 100 }),
    fetchImpl,
  });

  assert.equal(response.status, 400);
  assert.equal((await response.json()).message, "账号和密码不能为空");
  assert.equal(calls.length, 0);
});

test("POST with out-of-range steps returns 400 and stays offline", async () => {
  const { fetchImpl, calls } = createMockFetch();

  for (const steps of [0, -5, 98801, "abc"]) {
    const response = await onRequest({
      request: post({ user: "13800000000", password: "pw", steps }),
      fetchImpl,
    });
    assert.equal(response.status, 400, `steps=${steps}`);
  }

  assert.equal(calls.length, 0);
});

test("POST runs the full Zepp flow and reports success", async () => {
  const { fetchImpl, calls } = createMockFetch();
  const response = await onRequest({
    request: post({ user: "13800000000", password: "secret", steps: 25000 }),
    fetchImpl,
  });

  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.success, true);
  assert.match(body.message, /25000/);
  assert.ok(body.log.length > 0);

  // 四步流程依次命中：加密登录 → login_token → app_token → 提交步数
  assert.equal(calls.length, 4);
  assert.match(calls[0].url, /api-user\.zepp\.com\/v2\/registrations\/tokens/);
  assert.equal(calls[0].options.method, "POST");
  assert.ok(calls[0].options.body instanceof Uint8Array, "登录请求体应为加密字节");
  assert.match(calls[1].url, /account\.huami\.com\/v2\/client\/login/);
  assert.match(calls[1].options.body, /code=TEST_ACCESS_TOKEN/);
  assert.match(
    calls[2].url,
    /account\.huami\.com\/v1\/client\/app_tokens.*login_token=TEST_LOGIN_TOKEN/,
  );
  assert.match(calls[3].url, /api-mifit-us\.huami\.com\/v1\/data\/band_data\.json/);
  assert.equal(calls[3].options.headers.apptoken, "TEST_APP_TOKEN");

  // 提交体包含 userid、当天日期与替换后的步数
  const submitted = calls[3].options.body;
  assert.match(submitted, /userid=42/);
  assert.match(submitted, /ttl%5C%22%3A25000/);
  assert.ok(submitted.includes(todayStr()), "提交数据应包含当天日期");
});

test("login redirect with error=401 reports wrong credentials", async () => {
  const { fetchImpl, calls } = createMockFetch({
    "registrations/tokens": () =>
      new Response(null, {
        status: 303,
        headers: {
          Location:
            "https://s3-us-west-2.amazonaws.com/hm-registration/successsignin.html?error=401",
        },
      }),
  });
  const response = await onRequest({
    request: post({ user: "foo@bar.com", password: "bad", steps: 100 }),
    fetchImpl,
  });

  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.success, false);
  assert.match(body.message, /账号或密码错误/);
  assert.equal(calls.length, 1, "登录失败后不应继续后续请求");
});

test("app_token failure on every host aborts the flow", async () => {
  const { fetchImpl, calls } = createMockFetch({
    "/v1/client/app_tokens": () => jsonResponse(500, {}),
  });
  const response = await onRequest({
    request: post({ user: "13800000000", password: "pw", steps: 8000 }),
    fetchImpl,
  });

  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.success, false);
  assert.match(body.message, /app_token 获取失败/);
  // 登录两步 + 三个 app_token 备用域名
  assert.equal(calls.length, 5);
});
