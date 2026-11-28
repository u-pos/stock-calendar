
import axios from "axios";
import fs from "fs";
import path from "path";

/* JSTの年月日時分を取得 */
function getJSTParts() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(new Date());

  const result = {};

  for (const part of parts) {
    if (part.type !== "literal") {
      result[part.type] = Number(part.value);
    }
  }

  return result;
}

/* 日付文字列 */
function getDateString(jst) {
  return `${jst.year}-${String(jst.month).padStart(2, "0")}-${String(jst.day).padStart(2, "0")}`;
}

/* 平日判定 */
function isWeekday(jst) {
  const day = new Date(
    Date.UTC(jst.year, jst.month - 1, jst.day)
  ).getUTCDay();

  return day >= 1 && day <= 5;
}

/* 15:40以降判定 */
function isAfter1540(jst) {
  return (
    jst.hour > 15 ||
    (jst.hour === 15 && jst.minute >= 40)
  );
}

/* 日経平均取得 */
async function getNikkei() {
  const url =
    "https://query1.finance.yahoo.com/v8/finance/chart/%5EN225";

  const res = await axios.get(url, {
    timeout: 20000,
    headers: {
      "User-Agent": "Mozilla/5.0"
    },
    params: {
      range: "5d",
      interval: "1d"
    }
  });

  const result = res.data?.chart?.result?.[0];

  if (res.data?.chart?.error || !result) {
    throw new Error(
      "Yahoo Financeから有効なデータを取得できませんでした: " +
      JSON.stringify(res.data?.chart?.error)
    );
  }

  const meta = result.meta;

  const close = meta.regularMarketPrice;
  const prev = meta.chartPreviousClose ?? meta.previousClose;

  if (
    !Number.isFinite(close) ||
    !Number.isFinite(prev) ||
    prev <= 0
  ) {
    throw new Error("日経平均の株価データが不正です");
  }

  const pct = ((close - prev) / prev) * 100;

  return {
    close: Math.round(close),
    change_pct: Number(pct.toFixed(2))
  };
}

/* メイン処理 */
async function main() {
  const jst = getJSTParts();
  const date = getDateString(jst);

  console.log("================================");
  console.log("日経平均自動取得");
  console.log("JST:", date, `${jst.hour}:${String(jst.minute).padStart(2, "0")}`);
  console.log("================================");

  /* 平日判定 */
  if (!isWeekday(jst)) {
    console.log("土日祝日以外の平日判定ではありません。終了します。");
    return;
  }

  /* 15:40判定 */
  if (!isAfter1540(jst)) {
    throw new Error("15:40前に実行されました。取得を中止します。");
  }

  console.log("15:40以降を確認。取得開始");

  /* 株価取得 */
  const nikkei = await getNikkei();

  console.log("取得結果:", nikkei);

  /* JSON作成 */
  const data = {
    date,
    nikkei
  };

  const dir = "./data";
  const filePath = path.join(dir, `${date}.json`);

  fs.mkdirSync(dir, { recursive: true });

  fs.writeFileSync(
    filePath,
    JSON.stringify(data, null, 2),
    "utf8"
  );

  /* 保存確認 */
  if (!fs.existsSync(filePath)) {
    throw new Error("JSONファイルの保存確認に失敗しました");
  }

  console.log("JSON保存成功:", filePath);
  console.log("保存内容:", JSON.stringify(data, null, 2));
  console.log("日経平均取得完了");
}

main().catch(error => {
  console.error("================================");
  console.error("日経平均取得エラー");
  console.error(error.message);
  console.error("================================");

  process.exit(1);
});
