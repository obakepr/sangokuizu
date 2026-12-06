"use strict";

// 客観問題の判定
function normalize(value) {
  return value.normalize("NFKC").replace(/\s+/gu, "");
}

function matchesFill(entry, aliases) {
  const normalized = normalize(entry);
  const answer = normalized
    .replace(/^[、。,.]+|[、。,.]+$/gu, "")
    .replace(/^(?:答え|回答)(?:は|:)[、,:]?/u, "")
    .replace(/(?:です|でした)$/u, "");
  return aliases.some((alias) => {
    const expected = normalize(alias);
    return expected === normalized || expected === answer;
  });
}

function gradeMapped(q, value) {
  let correct = 0;
  let wrong = 0;
  let unregistered = 0;
  let missing = 0;
  const expected = Object.values(q.correctAnswer);

  for (const item of q.items) {
    const entry = value[item.id];
    if (!filled(entry)) {
      missing++;
      continue;
    }
    if (q.type === "fill") {
      if (matchesFill(entry, q.correctAnswer[item.id])) correct++;
      else unregistered++;
    } else if (q.unordered ? expected.includes(entry) : entry === q.correctAnswer[item.id]) {
      correct++;
    } else {
      wrong++;
    }
  }

  const detail = [
    correct + "／" + q.items.length + "項目一致",
    wrong ? "不一致 " + wrong : "",
    missing ? "未入力 " + missing : "",
    unregistered ? "登録表記と一致しない入力 " + unregistered : ""
  ].filter(Boolean).join("・");
  if (unregistered) return { result: "ai_review", detail };
  if (correct === q.items.length) return { result: "correct", detail };
  return { result: correct ? "partial" : "incorrect", detail };
}

function grade(q, response) {
  const state = answerState(q, response);
  if (state === "unanswered" || response.override) return { result: state };
  if (!objective(q)) return { result: "ai_written" };

  const { value } = response;
  const correct = q.correctAnswer;
  if (q.type === "order") {
    if (!response.confirmed) return { result: "unanswered", detail: "並び順が未確定" };
    return { result: correct.every((id, i) => id === value[i]) ? "correct" : "incorrect" };
  }
  if (q.type === "multi") {
    const extra = value.filter((id) => !correct.includes(id));
    const missed = correct.filter((id) => !value.includes(id));
    const detail = [
      extra.length ? "誤選択 " + extra.map((id) => labelFor(q.options, id)).join("、") : "",
      missed.length ? "選択漏れ " + missed.map((id) => labelFor(q.options, id)).join("、") : ""
    ].filter(Boolean).join("／");
    const result = extra.length ? "incorrect" : missed.length ? "partial" : "correct";
    return { result, detail };
  }
  if (MAPPED_TYPES.has(q.type)) return gradeMapped(q, value);
  return { result: value === correct ? "correct" : "incorrect" };
}
