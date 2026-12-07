"use strict";

// 解説依頼・書き出し
const ANALYSIS_MODES = {
  standard: { label: "標準解説", request: "" },
  detailed: { label: "じっくり歴史解説", request: "出来事の背景、人物・勢力の関係、因果関係を詳しく説明してください。" },
  review: { label: "復習重点", request: "誤認、曖昧な知識、メモの疑問を重点的に解説し、具体的な復習方法を提案してください。" },
  sources: { label: "史料重視", request: "史料名、正史本文と注・演義の違い、史料差や諸説を重点的に説明してください。" }
};

function responseText(q, response) {
  const state = inputState(q, response);
  const { value } = response;
  if (MAPPED_TYPES.has(q.type)) {
    return q.items.map((item) => {
      const entry = value[item.id];
      return item.label + " → " + (filled(entry) ? labelFor(optionsFor(q, item), entry) : "未回答");
    }).join("\n");
  }
  if (state === "unanswered") return "未回答";
  if (q.type === "order") return orderedOptions(q, value).join(" → ") + (response.confirmed ? "" : "（未確定）");
  if (q.type === "multi") return q.options.filter((entry) => value.includes(entry.id)).map((entry) => entry.label).join("、");
  return SELECT_TYPES.has(q.type) ? labelFor(q.options, value) : value;
}

function expectedText(q) {
  const expected = q.correctAnswer;
  if (!objective(q)) return "自由記述のため固定なし。参考解説を参照。";
  if (q.type === "order") return orderedOptions(q, expected).join(" → ");
  if (q.type === "multi") return expected.map((id) => labelFor(q.options, id)).join("、");
  if (q.type === "fill") return q.items.map((item) => item.label + " → " + expected[item.id].join("／")).join("\n");
  if (q.unordered) return Object.values(expected).map((id) => labelFor(q.options, id)).join("、") + "（順不同）";
  if (MAPPED_TYPES.has(q.type)) {
    return q.items.map((item) => item.label + " → " + labelFor(optionsFor(q, item), expected[item.id])).join("\n");
  }
  return labelFor(q.options, expected);
}

function questionMaterials(q) {
  const lines = [];
  if (q.passage) lines.push("史料（" + q.passage.attribution + "）:\n" + q.passage.text);
  if (q.items) lines.push((q.type === "order" ? "並べ替え元項目（初期表示順）" : "項目") + "：");
  if (q.items) {
    for (const item of q.items) {
      lines.push("・" + item.label);
      if (item.options) lines.push("  選択肢：" + item.options.map((entry) => entry.label).join("、"));
    }
  }
  if (q.options) {
    const heading = { bank: "語群", classify: "分類先", match: "対応候補" }[q.type] || "選択肢";
    lines.push(heading + "：" + q.options.map((entry) => entry.label).join("、"));
  }
  return lines;
}

function dateLabel(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
}

function exportText(chapter, setData, session, grades, instructions) {
  const isEx = chapter.id === EX_CHAPTER.id;
  const lines = [
    "【三国志・理解度確認問題集】",
    chapter.number + "：" + chapter.title,
    isEx ? "問題集：" + setData.title : "問題集" + setData.id + "：" + setData.title,
    ...(isEx && setData.author ? ["作者：" + setData.author] : []),
    "回答日：" + dateLabel(session.completedAt),
    "出題範囲：" + setData.scope,
    ...(isEx ? ["出題基準：作者による設定（正解・参考解説・史料は作者の記載）"] : [
      "学習範囲の上限：208年・赤壁の戦い",
      "出題基準：正史中心（演義・創作は区別）"
    ]),
    ""
  ];

  setData.questions.forEach((q, i) => {
    const response = session.responses.get(q.id);
    const verdict = grades[i];
    const state = answerState(q, response);
    lines.push(numberLabel(i) + "｜" + TYPE_LABELS[q.type], "設問：" + q.prompt, ...questionMaterials(q), "回答状態：" + STATE_LABELS[state]);
    if (response.override) {
      lines.push("正式回答：なし（「" + STATE_LABELS[state] + "」を指定）");
      if (inputState(q, response) !== "unanswered") {
        lines.push("保持した入力（正式回答の対象外）：\n" + responseText(q, response));
      }
    } else {
      lines.push("回答：\n" + responseText(q, response));
    }
    lines.push("想定正解：\n" + expectedText(q));
    if (objective(q)) {
      lines.push("自動判定：" + RESULT_LABELS[verdict.result] + (verdict.detail ? "（" + verdict.detail + "）" : ""));
    } else {
      lines.push("評価：AIによる記述評価" + (state === "answered" ? "" : "（正式回答なし）"));
    }
    lines.push("参考解説：" + q.reference, "史料の扱い：" + q.sourceBasis, "根拠史料：" + q.sourceRefs,
      "学習メモ：\n" + summaryOfMemo(response), "");
  });

  lines.push("【AIへの回答分析・解説依頼】", instructions);
  const modeRequest = ANALYSIS_MODES[session.mode].request;
  if (modeRequest || filled(session.request)) {
    lines.push("", "【追加依頼】");
    if (modeRequest) lines.push("解説方針：" + modeRequest);
    if (filled(session.request)) lines.push("今回特に聞きたいこと：\n" + session.request);
  }
  return lines.join("\n") + "\n";
}

function downloadText(text, chapter, setData, session) {
  const filename = "sangokushi_ch" + chapter.id + "_set" + setData.id + "_" + dateLabel(session.completedAt).replaceAll("-", "") + ".txt";
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}
