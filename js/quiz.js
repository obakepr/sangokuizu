"use strict";

// 問題形式・回答状態・セッション
const TYPE_LABELS = {
  single: "単一選択", multi: "複数選択", tf: "○×", bank: "語群穴埋め", fill: "入力穴埋め",
  order: "並べ替え", match: "組み合わせ", classify: "分類", correctText: "誤り訂正",
  short: "短文記述", essay: "自由記述", causal: "因果関係記述", compare: "比較記述", source: "史料読解"
};
const STATE_LABELS = {
  unanswered: "未回答", partial_answer: "部分回答", answered: "回答済み",
  unknown: "分からない", unlearned: "未学習"
};
const RESULT_LABELS = {
  correct: "正解", partial: "部分正解", incorrect: "不正解", unanswered: "未回答",
  unknown: "分からない", unlearned: "未学習", ai_written: "AIによる記述評価", ai_review: "要AI確認"
};
const SELECT_TYPES = new Set(["single", "multi", "tf"]);
const MAPPED_TYPES = new Set(["bank", "fill", "match", "classify"]);
const objective = (q) => q.correctAnswer !== undefined;
const filled = (value) => typeof value === "string" && value.trim().length > 0;
const numberLabel = (i) => "第" + (i + 1) + "問";
const optionsFor = (q, item) => item?.options || q.options || [];
const labelFor = (options, id) => options.find((entry) => entry.id === id)?.label || id;
const orderedOptions = (q, ids) => ids.map((id) => labelFor(q.items, id));
const summaryOfMemo = (answer) => filled(answer.memo) ? answer.memo : "なし";

function newResponse(q) {
  let value = "";
  if (q.type === "multi") value = [];
  if (q.type === "order") value = q.items.map((item) => item.id);
  if (MAPPED_TYPES.has(q.type)) value = Object.fromEntries(q.items.map((item) => [item.id, ""]));
  return { value, memo: "", override: "", confirmed: false, touched: false };
}

function newSession(setData) {
  const responses = new Map(setData.questions.map((q) => [q.id, newResponse(q)]));
  return { responses, completedAt: null, mode: "standard", request: "" };
}

function inputState(q, response) {
  if (q.type === "order") {
    if (response.confirmed) return "answered";
    return response.touched ? "partial_answer" : "unanswered";
  }
  if (MAPPED_TYPES.has(q.type)) {
    const count = q.items.filter((item) => filled(response.value[item.id])).length;
    if (count === 0) return "unanswered";
    return count === q.items.length ? "answered" : "partial_answer";
  }
  const hasAnswer = q.type === "multi" ? response.value.length > 0 : filled(response.value);
  return hasAnswer ? "answered" : "unanswered";
}

function answerState(q, response) {
  return response.override || inputState(q, response);
}
