/**
 * Instagram Login の長期アクセストークンを refresh し、
 * 成功時のみ GitHub Repository Secret INSTAGRAM_ACCESS_TOKEN を更新する。
 *
 * GitHub Actions から実行する想定。
 * refresh 失敗時は既存 Secret を変更しない。
 * token / Secret / 完全URL / 生 response body はログに出さない。
 *
 * あしたの夜明け.com と同じ方式。テスト注入用に関数を export する。
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const REFRESH_ENDPOINT = "https://graph.instagram.com/refresh_access_token";
export const SECRET_NAME = "INSTAGRAM_ACCESS_TOKEN";
const EXIT_FAILURE = 1;

/**
 * ログ用に安全なエラー要約を作る（token / URL / 生bodyは出さない）。
 * @param {number | null} status
 * @param {string} bodyText
 * @returns {string}
 */
export function formatSafeApiError(status, bodyText) {
  const parts = [];

  if (typeof status === "number") {
    parts.push(`HTTP ${status}`);
  }

  try {
    const parsed = JSON.parse(bodyText);
    const error = parsed && typeof parsed === "object" ? parsed.error : null;

    if (error && typeof error === "object") {
      if (typeof error.type === "string" && error.type) {
        parts.push(`type=${error.type}`);
      }
      if (typeof error.code === "number" || typeof error.code === "string") {
        parts.push(`code=${error.code}`);
      }
      if (
        typeof error.error_subcode === "number" ||
        typeof error.error_subcode === "string"
      ) {
        parts.push(`subcode=${error.error_subcode}`);
      }
    }
  } catch {
    // 生bodyはログしない
  }

  if (parts.length === 0) {
    return "Instagram API error (details omitted)";
  }

  return `Instagram API error (${parts.join(", ")})`;
}

/**
 * Meta の refresh_access_token で長期トークンを更新する。
 * @param {string} accessToken
 * @param {{ fetchImpl?: typeof fetch }} [options]
 * @returns {Promise<{ accessToken: string, expiresIn: number }>}
 */
export async function refreshAccessToken(accessToken, options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const params = new URLSearchParams({
    grant_type: "ig_refresh_token",
    access_token: accessToken,
  });

  const response = await fetchImpl(`${REFRESH_ENDPOINT}?${params}`);
  const bodyText = await response.text();

  let data;

  try {
    data = bodyText ? JSON.parse(bodyText) : null;
  } catch {
    throw new Error(formatSafeApiError(response.status, ""));
  }

  if (!response.ok) {
    throw new Error(formatSafeApiError(response.status, bodyText));
  }

  if (data && typeof data === "object" && data.error) {
    throw new Error(formatSafeApiError(response.status, bodyText));
  }

  const newToken =
    data && typeof data === "object" && typeof data.access_token === "string"
      ? data.access_token
      : "";
  const expiresIn =
    data && typeof data === "object" && typeof data.expires_in === "number"
      ? data.expires_in
      : null;

  if (!newToken) {
    throw new Error("Instagram API error (missing access_token in response)");
  }

  if (expiresIn === null || !Number.isFinite(expiresIn) || expiresIn <= 0) {
    throw new Error("Instagram API error (invalid expires_in in response)");
  }

  return { accessToken: newToken, expiresIn };
}

/**
 * GitHub CLI で Repository Secret を更新する。
 * token は一時ファイル経由で渡し、終了時に必ず削除する。
 * @param {string} newToken
 * @param {{
 *   env?: NodeJS.ProcessEnv,
 *   spawnSyncImpl?: typeof spawnSync,
 * }} [options]
 */
export function updateRepositorySecret(newToken, options = {}) {
  const env = options.env || process.env;
  const spawn = options.spawnSyncImpl || spawnSync;

  if (!env.GH_TOKEN) {
    throw new Error("GH_TOKEN is not set (expected GH_SECRETS_WRITE_TOKEN).");
  }

  const repo = env.GITHUB_REPOSITORY;
  if (!repo) {
    throw new Error("GITHUB_REPOSITORY is not set; refusing to update secrets.");
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ig-refresh-"));
  const tmpFile = path.join(tmpDir, "token");

  try {
    // argv に token を載せず、一時ファイル→stdin で渡す（gh は値が未指定なら stdin を読む）
    fs.writeFileSync(tmpFile, newToken, { encoding: "utf8", mode: 0o600 });

    const args = ["secret", "set", SECRET_NAME, "--repo", repo];

    const result = spawn("gh", args, {
      encoding: "utf8",
      env,
      input: fs.readFileSync(tmpFile, "utf8"),
      stdio: ["pipe", "pipe", "pipe"],
    });

    if (result.error) {
      throw new Error(`gh secret set failed to start: ${result.error.message}`);
    }

    if (result.status === 0) {
      return;
    }

    if (result.status === null) {
      // プロセスがシグナル終了した場合など、Secret 更新の成否は不明
      throw new Error("gh secret set ended with unknown status");
    }

    // stderr に token が含まれる想定はないが、生出力は出さない
    throw new Error(`gh secret set failed (exit ${result.status})`);
  } finally {
    try {
      if (fs.existsSync(tmpFile)) {
        fs.unlinkSync(tmpFile);
      }
    } catch {
      // ignore cleanup errors
    }
    try {
      if (fs.existsSync(tmpDir)) {
        fs.rmdirSync(tmpDir);
      }
    } catch {
      // ignore cleanup errors
    }
  }
}

/**
 * @param {{
 *   env?: NodeJS.ProcessEnv,
 *   fetchImpl?: typeof fetch,
 *   spawnSyncImpl?: typeof spawnSync,
 *   log?: (message: string) => void,
 *   logError?: (message: string) => void,
 * }} [options]
 * @returns {Promise<{ ok: true, expiresIn: number } | { ok: false, stage: string }>}
 */
export async function runRefreshInstagramToken(options = {}) {
  const env = options.env || process.env;
  const log = options.log || ((message) => console.log(message));
  const logError = options.logError || ((message) => console.error(message));
  const accessToken = env.INSTAGRAM_ACCESS_TOKEN;

  if (!accessToken) {
    logError("INSTAGRAM_ACCESS_TOKEN が未設定です。");
    return { ok: false, stage: "missing_token" };
  }

  let refreshed;

  try {
    refreshed = await refreshAccessToken(accessToken, { fetchImpl: options.fetchImpl });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Instagram API error (unknown)";
    logError(`Instagram token の refresh に失敗しました: ${message}`);
    logError("既存の INSTAGRAM_ACCESS_TOKEN Secret は変更していません。");
    return { ok: false, stage: "refresh" };
  }

  // refresh 成功後のみ Secret 更新へ進む
  try {
    updateRepositorySecret(refreshed.accessToken, {
      env,
      spawnSyncImpl: options.spawnSyncImpl,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "GitHub secret update failed";
    logError(`Repository Secret の更新に失敗しました: ${message}`);
    if (message.includes("unknown status")) {
      logError("Secret の更新成否は確認できません。既存 Secret が変わっていないとは断定しません。");
    } else {
      logError("既存の INSTAGRAM_ACCESS_TOKEN Secret は変更していません。");
    }
    return { ok: false, stage: "secret" };
  }

  log(`Instagram token refresh に成功しました。expires_in=${refreshed.expiresIn}`);
  return { ok: true, expiresIn: refreshed.expiresIn };
}

async function main() {
  const result = await runRefreshInstagramToken();
  if (!result.ok) {
    process.exit(EXIT_FAILURE);
  }
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  main();
}
