/**
 * Instagram トークン refresh のローカル検証。
 * 本番 API / 実 Secrets / 実 gh には接続しない。
 */
import {
  formatSafeApiError,
  REFRESH_ENDPOINT,
  refreshAccessToken,
  runRefreshInstagramToken,
  SECRET_NAME,
  updateRepositorySecret,
} from "./refresh-instagram-token.mjs";

const OLD_TOKEN = "old-token-value-DO-NOT-LEAK";
const NEW_TOKEN = "new-token-value-DO-NOT-LEAK";
const SECRET_TOKEN_IN_BODY = "secret-token-in-error-body";

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    passed += 1;
    return;
  }
  failed += 1;
  console.error(`FAIL: ${message}`);
}

function jsonResponse(status, body) {
  return {
    status,
    ok: status >= 200 && status < 300,
    async text() {
      return typeof body === "string" ? body : JSON.stringify(body);
    },
  };
}

function collectLogs() {
  /** @type {string[]} */
  const lines = [];
  return {
    lines,
    log: (message) => lines.push(String(message)),
    logError: (message) => lines.push(String(message)),
    joined() {
      return lines.join("\n");
    },
  };
}

function assertNoSecrets(text, label) {
  assert(!text.includes(OLD_TOKEN), `${label}: 旧tokenを出さない`);
  assert(!text.includes(NEW_TOKEN), `${label}: 新tokenを出さない`);
  assert(!text.includes(SECRET_TOKEN_IN_BODY), `${label}: エラーbodyのtokenを出さない`);
  assert(!text.includes("access_token="), `${label}: access_token= を出さない`);
  assert(!text.includes(REFRESH_ENDPOINT), `${label}: 完全URLを出さない`);
}

async function main() {
  const errorSummary = formatSafeApiError(
    400,
    JSON.stringify({
      error: {
        message: `token ${SECRET_TOKEN_IN_BODY} expired`,
        type: "OAuthException",
        code: 190,
        error_subcode: 463,
      },
    }),
  );
  assert(errorSummary.includes("HTTP 400"), "APIエラーにHTTPステータスを含める");
  assert(errorSummary.includes("type=OAuthException"), "APIエラーにtypeを含める");
  assert(errorSummary.includes("code=190"), "APIエラーにcodeを含める");
  assert(errorSummary.includes("subcode=463"), "APIエラーにsubcodeを含める");
  assert(!errorSummary.includes(SECRET_TOKEN_IN_BODY), "APIエラー要約にtokenを出さない");
  assert(!errorSummary.includes("expired"), "APIエラー要約にmessage本文を出さない");

  const invalidJson = formatSafeApiError(500, "<html>not json</html>");
  assert(invalidJson === "Instagram API error (HTTP 500)", "不正JSONはstatusのみ");

  const emptyBody = formatSafeApiError(null, "");
  assert(emptyBody === "Instagram API error (details omitted)", "空bodyは詳細省略");

  let seenRefreshUrl = "";
  const okFetch = async (url) => {
    seenRefreshUrl = String(url);
    const parsed = new URL(url);
    assert(parsed.origin + parsed.pathname === REFRESH_ENDPOINT, "refresh endpoint を使う");
    assert(parsed.searchParams.get("grant_type") === "ig_refresh_token", "grant_type=ig_refresh_token");
    assert(parsed.searchParams.get("access_token") === OLD_TOKEN, "既存tokenをqueryに載せる");
    return jsonResponse(200, { access_token: NEW_TOKEN, token_type: "bearer", expires_in: 5184000 });
  };

  const refreshed = await refreshAccessToken(OLD_TOKEN, { fetchImpl: okFetch });
  assert(refreshed.accessToken === NEW_TOKEN, "成功時は新しいtokenを返す");
  assert(refreshed.expiresIn === 5184000, "成功時は expires_in を返す");
  assert(seenRefreshUrl.includes("grant_type=ig_refresh_token"), "更新APIを呼ぶ");

  try {
    await refreshAccessToken(OLD_TOKEN, {
      fetchImpl: async () =>
        jsonResponse(400, {
          error: { message: `bad ${SECRET_TOKEN_IN_BODY}`, type: "OAuthException", code: 190 },
        }),
    });
    assert(false, "API失敗は throw する");
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    assert(message.includes("code=190"), "API失敗はcodeを残す");
    assert(!message.includes(SECRET_TOKEN_IN_BODY), "API失敗メッセージにtokenを出さない");
  }

  try {
    await refreshAccessToken(OLD_TOKEN, { fetchImpl: async () => jsonResponse(200, "not-json") });
    assert(false, "不正JSONは throw する");
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    assert(message.includes("HTTP 200"), "不正JSONでもstatusを残す");
    assert(!message.includes("not-json"), "不正JSON本文を出さない");
  }

  try {
    await refreshAccessToken(OLD_TOKEN, { fetchImpl: async () => jsonResponse(200, "") });
    assert(false, "空レスポンスは throw する");
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    assert(message.includes("missing access_token"), "空レスポンスは access_token 欠落");
  }

  try {
    await refreshAccessToken(OLD_TOKEN, {
      fetchImpl: async () => jsonResponse(200, { expires_in: 100 }),
    });
    assert(false, "access_token 欠落は throw する");
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    assert(message.includes("missing access_token"), "token欠落メッセージ");
  }

  try {
    await refreshAccessToken(OLD_TOKEN, {
      fetchImpl: async () => jsonResponse(200, { access_token: NEW_TOKEN }),
    });
    assert(false, "expires_in 欠落は throw する");
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    assert(message.includes("invalid expires_in"), "expires_in 欠落メッセージ");
  }

  for (const invalid of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
    try {
      await refreshAccessToken(OLD_TOKEN, {
        fetchImpl: async () => jsonResponse(200, { access_token: NEW_TOKEN, expires_in: invalid }),
      });
      assert(false, `expires_in=${String(invalid)} は throw する`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      assert(message.includes("invalid expires_in"), `expires_in=${String(invalid)} を拒否する`);
      assert(!message.includes(NEW_TOKEN), `expires_in=${String(invalid)} で token を出さない`);
    }
  }

  /** @type {{ args: string[], input: string, envGh?: string } | null} */
  let spawned = null;
  const okSpawn = (cmd, args, opts) => {
    spawned = { args: [...args], input: String(opts.input || ""), envGh: opts.env && opts.env.GH_TOKEN };
    assert(cmd === "gh", "gh を呼ぶ");
    return { status: 0, error: undefined, stdout: "", stderr: "" };
  };

  updateRepositorySecret(NEW_TOKEN, {
    env: { GH_TOKEN: "write-pat", GITHUB_REPOSITORY: "ashitanoyoake/otsumami-nikki" },
    spawnSyncImpl: okSpawn,
  });
  assert(spawned !== null, "Secret書き戻しで gh を呼ぶ");
  assert(spawned.args[0] === "secret" && spawned.args[1] === "set" && spawned.args[2] === SECRET_NAME, "gh secret set INSTAGRAM_ACCESS_TOKEN");
  assert(spawned.args.includes("--repo"), "--repo を付ける");
  assert(spawned.args.includes("ashitanoyoake/otsumami-nikki"), "対象リポジトリを指定する");
  assert(!spawned.args.includes(NEW_TOKEN), "argv に token を載せない");
  assert(spawned.input === NEW_TOKEN, "token は stdin で渡す");

  try {
    updateRepositorySecret(NEW_TOKEN, { env: {}, spawnSyncImpl: okSpawn });
    assert(false, "GH_TOKEN 未設定は throw する");
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    assert(message.includes("GH_TOKEN is not set"), "GH_TOKEN 未設定メッセージ");
  }

  try {
    updateRepositorySecret(NEW_TOKEN, {
      env: { GH_TOKEN: "write-pat" },
      spawnSyncImpl: () => ({ status: 1, error: undefined, stdout: "", stderr: NEW_TOKEN }),
    });
    assert(false, "GITHUB_REPOSITORY 未設定は throw する");
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    assert(message.includes("GITHUB_REPOSITORY is not set"), "対象リポジトリ未設定を拒否する");
  }

  try {
    updateRepositorySecret(NEW_TOKEN, {
      env: { GH_TOKEN: "write-pat", GITHUB_REPOSITORY: "ashitanoyoake/otsumami-nikki" },
      spawnSyncImpl: () => ({ status: 1, error: undefined, stdout: "", stderr: NEW_TOKEN }),
    });
    assert(false, "gh 失敗は throw する");
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    assert(message.includes("gh secret set failed (exit 1)"), "gh 失敗は exit code のみ");
    assert(!message.includes(NEW_TOKEN), "gh stderr の token を出さない");
  }

  const successLogs = collectLogs();
  let secretCalls = 0;
  const success = await runRefreshInstagramToken({
    env: {
      INSTAGRAM_ACCESS_TOKEN: OLD_TOKEN,
      GH_TOKEN: "write-pat",
      GITHUB_REPOSITORY: "ashitanoyoake/otsumami-nikki",
    },
    fetchImpl: okFetch,
    spawnSyncImpl: () => {
      secretCalls += 1;
      return { status: 0, error: undefined, stdout: "", stderr: "" };
    },
    log: successLogs.log,
    logError: successLogs.logError,
  });
  assert(success.ok === true, "更新APIとSecret書き戻し成功で ok");
  assert(success.ok && success.expiresIn === 5184000, "成功時に expires_in を返す");
  assert(secretCalls === 1, "成功時のみ Secret を1回更新する");
  assert(successLogs.joined().includes("expires_in=5184000"), "成功ログに expires_in を出す");
  assertNoSecrets(successLogs.joined(), "成功ログ");

  const apiFailLogs = collectLogs();
  let apiFailSecretCalls = 0;
  const apiFail = await runRefreshInstagramToken({
    env: { INSTAGRAM_ACCESS_TOKEN: OLD_TOKEN, GH_TOKEN: "write-pat" },
    fetchImpl: async () =>
      jsonResponse(400, {
        error: { message: `token ${SECRET_TOKEN_IN_BODY}`, type: "OAuthException", code: 190 },
      }),
    spawnSyncImpl: () => {
      apiFailSecretCalls += 1;
      return { status: 0, error: undefined, stdout: "", stderr: "" };
    },
    log: apiFailLogs.log,
    logError: apiFailLogs.logError,
  });
  assert(apiFail.ok === false && apiFail.stage === "refresh", "更新API失敗は ok=false");
  assert(apiFailSecretCalls === 0, "更新API失敗時は Secret を変えない");
  assert(apiFailLogs.joined().includes("既存の INSTAGRAM_ACCESS_TOKEN Secret は変更していません。"), "失敗時に既存Secret保持を明示");
  assertNoSecrets(apiFailLogs.joined(), "API失敗ログ");

  const emptyLogs = collectLogs();
  let emptySecretCalls = 0;
  const emptyFail = await runRefreshInstagramToken({
    env: { INSTAGRAM_ACCESS_TOKEN: OLD_TOKEN, GH_TOKEN: "write-pat" },
    fetchImpl: async () => jsonResponse(200, {}),
    spawnSyncImpl: () => {
      emptySecretCalls += 1;
      return { status: 0 };
    },
    log: emptyLogs.log,
    logError: emptyLogs.logError,
  });
  assert(emptyFail.ok === false && emptyFail.stage === "refresh", "空オブジェクトは refresh 失敗");
  assert(emptySecretCalls === 0, "不正レスポンスでは Secret を変えない");
  assertNoSecrets(emptyLogs.joined(), "空レスポンスログ");

  const secretFailLogs = collectLogs();
  const secretFail = await runRefreshInstagramToken({
    env: {
      INSTAGRAM_ACCESS_TOKEN: OLD_TOKEN,
      GH_TOKEN: "write-pat",
      GITHUB_REPOSITORY: "ashitanoyoake/otsumami-nikki",
    },
    fetchImpl: okFetch,
    spawnSyncImpl: () => ({ status: 2, error: undefined, stdout: "", stderr: `leaked ${NEW_TOKEN}` }),
    log: secretFailLogs.log,
    logError: secretFailLogs.logError,
  });
  assert(secretFail.ok === false && secretFail.stage === "secret", "Secret書き戻し失敗は ok=false");
  assert(secretFailLogs.joined().includes("既存の INSTAGRAM_ACCESS_TOKEN Secret は変更していません。"), "Secret失敗時も既存を保持と明示");
  assertNoSecrets(secretFailLogs.joined(), "Secret失敗ログ");

  const unknownLogs = collectLogs();
  const unknownFail = await runRefreshInstagramToken({
    env: {
      INSTAGRAM_ACCESS_TOKEN: OLD_TOKEN,
      GH_TOKEN: "write-pat",
      GITHUB_REPOSITORY: "ashitanoyoake/otsumami-nikki",
    },
    fetchImpl: okFetch,
    spawnSyncImpl: () => ({ status: null, error: undefined, stdout: "", stderr: "" }),
    log: unknownLogs.log,
    logError: unknownLogs.logError,
  });
  assert(unknownFail.ok === false && unknownFail.stage === "secret", "不明な終了は成功扱いにしない");
  assert(
    unknownLogs.joined().includes("既存 Secret が変わっていないとは断定しません"),
    "通信結果が不明な場合は既存Secret未変更と断定しない",
  );
  assert(!unknownLogs.joined().includes("既存の INSTAGRAM_ACCESS_TOKEN Secret は変更していません。"), "不明時に未変更断定ログを出さない");
  assertNoSecrets(unknownLogs.joined(), "不明終了ログ");

  const missingLogs = collectLogs();
  let missingSecretCalls = 0;
  const missing = await runRefreshInstagramToken({
    env: { GH_TOKEN: "write-pat" },
    fetchImpl: okFetch,
    spawnSyncImpl: () => {
      missingSecretCalls += 1;
      return { status: 0 };
    },
    log: missingLogs.log,
    logError: missingLogs.logError,
  });
  assert(missing.ok === false && missing.stage === "missing_token", "INSTAGRAM_ACCESS_TOKEN 未設定は失敗");
  assert(missingSecretCalls === 0, "token未設定では Secret を変えない");
  assert(missingLogs.joined().includes("INSTAGRAM_ACCESS_TOKEN が未設定です。"), "未設定メッセージ");
  assertNoSecrets(missingLogs.joined(), "未設定ログ");

  const missingGhLogs = collectLogs();
  const missingGh = await runRefreshInstagramToken({
    env: { INSTAGRAM_ACCESS_TOKEN: OLD_TOKEN },
    fetchImpl: okFetch,
    spawnSyncImpl: () => ({ status: 0 }),
    log: missingGhLogs.log,
    logError: missingGhLogs.logError,
  });
  assert(missingGh.ok === false && missingGh.stage === "secret", "GH_TOKEN 未設定は Secret 段階で失敗");
  assert(missingGhLogs.joined().includes("GH_TOKEN is not set"), "GH_TOKEN 未設定を報告");
  assertNoSecrets(missingGhLogs.joined(), "GH_TOKEN未設定ログ");

  console.log(`Instagram token refresh tests: ${passed} passed, ${failed} failed`);
  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
