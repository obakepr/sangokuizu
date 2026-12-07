"use strict";

const EX_CHAPTER = { id: "ex", number: "EX", title: "追加問題集" };
const EX_LENGTHS = [3, 5, 10, 15, 20];
const EX_TYPES = ["single", "multi", "tf", "order", "essay"];
const EX_KEY = "sangokuizu-ex-v1";
const EX_BOOLEAN_OPTIONS = ["○ 正しい", "× 誤り"];
let exEntries;
let exStorageAvailable = true;

function exText(value, limit, required = false) {
  if (typeof value !== "string" || value.length > limit || (required && !value.trim())) {
    throw new Error("入力欄の内容を確認してください。");
  }
  return value.trim();
}

function exNormalize(data) {
  if (data?.format !== "sangokuizu-ex-1" || !Array.isArray(data.questions) ||
      !EX_LENGTHS.includes(data.questions.length)) throw new Error("EX形式の問題集を選んでください。");
  const normalized = {
    format: data.format,
    title: exText(data.title, 120, true),
    author: exText(data.author ?? "", 80),
    description: exText(data.description ?? "", 1000),
    questions: []
  };
  data.questions.forEach((question, index) => {
    try {
      normalized.questions.push(exNormalizeQuestion(question));
    } catch (error) {
      throw new Error("第" + (index + 1) + "問：" + error.message);
    }
  });
  return normalized;
}

function exNormalizeQuestion(question) {
  if (!EX_TYPES.includes(question?.type)) throw new Error("この形式には対応していません。");
  const record = {
    type: question.type,
    prompt: exText(question.prompt, 3000, true),
    reference: exText(question.reference ?? "", 3000),
    source: exText(question.source ?? "", 1000)
  };
  if (record.type !== "essay") {
    const { options: rawOptions, answer } = question;
    if (!Array.isArray(rawOptions) || rawOptions.length < 2 || rawOptions.length > 12 ||
        rawOptions.some(label => typeof label !== "string" || !label.trim() || label.length > 500)) {
      throw new Error("空欄を除いて2～12項目を入力してください。各項目は500文字までです。");
    }
    const options = rawOptions.map(label => label.trim());
    if (new Set(options).size !== options.length) throw new Error("同じ項目が複数あります。");
    if (record.type === "tf" && (options.length !== 2 || !EX_BOOLEAN_OPTIONS.every((label, index) => options[index] === label))) {
      throw new Error("○×の形式を確認してください。");
    }
    if (!Array.isArray(answer) || !answer.length ||
        answer.some(n => !Number.isInteger(n) || n < 1 || n > options.length) ||
        new Set(answer).size !== answer.length ||
        (["single", "tf"].includes(record.type) && answer.length !== 1) ||
        (record.type === "order" && answer.length !== options.length)) {
      throw new Error("正解を指定してください。");
    }
    Object.assign(record, { options, answer });
  }
  return record;
}

function getExEntries() {
  if (exEntries) return exEntries;
  try {
    const saved = localStorage.getItem(EX_KEY);
    exEntries = saved === null ? [] : JSON.parse(saved).flatMap((entry) => {
      try {
        const { id, origin, data } = entry;
        if (!/^[0-9a-f]{32}$/u.test(id) || !["自作", "取り込み"].includes(origin)) return [];
        return [{ id, origin, data: exNormalize(data) }];
      } catch {
        return [];
      }
    });
  } catch {
    exStorageAvailable = false;
    exEntries = [];
  }
  return exEntries;
}

function saveExEntries(entries) {
  exEntries = entries;
  try {
    localStorage.setItem(EX_KEY, JSON.stringify(entries));
    exStorageAvailable = true;
  } catch {
    exStorageAvailable = false;
  }
}

function addEx(data, origin) {
  const id = Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, "0")).join("");
  saveExEntries([{ id, origin, data }, ...getExEntries()]);
}

function updateEx(entry, data) {
  const entries = getExEntries();
  if (!entries.includes(entry) || entry.origin !== "自作") throw new Error("編集する問題集が見つかりません。");
  const key = sessionKey(EX_CHAPTER, { id: entry.id, version: 1 });
  const questionsChanged = JSON.stringify(entry.data.questions) !== JSON.stringify(data.questions);
  if (questionsChanged && sessions.has(key) &&
      !window.confirm("この問題集の回答・学習メモ・結果をリセットして、変更を保存しますか？")) return;
  saveExEntries(entries.map(item => item === entry ? { ...entry, data } : item));
  if (questionsChanged) sessions.delete(key);
  renderEx("「" + data.title + "」の変更を保存しました。");
}

function exSetData(data, id) {
  const questions = data.questions.map((item, i) => {
    const question = {
      id: "q" + (i + 1), type: item.type, prompt: item.prompt,
      reference: item.reference || "参考解説なし", sourceBasis: "EX問題集", sourceRefs: item.source || "出典の記載なし"
    };
    if (item.type !== "essay") {
      const rows = item.options.map((label, index) => ({ id: String(index + 1), label }));
      if (item.type === "order") question.items = rows;
      else question.options = rows;
      question.correctAnswer = ["multi", "order"].includes(item.type) ? item.answer.map(String) : String(item.answer[0]);
    }
    return question;
  });
  return { id, version: 1, title: data.title, author: data.author, scope: data.description || "EX追加問題集", questions };
}

function saveExFile(data) {
  const anchor = element("a");
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  anchor.href = url;
  anchor.download = (data.title.replace(/[\\/:*?"<>|]/g, "-") || "EX") + ".json";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function renderEx(message = "", query = "") {
  document.title = "EX｜三国志 百問百考";
  const page = element("div", "narrow page");
  const { header, heading } = pageHeader("EX", "追加問題集", "自分で作ったり、受け取った問題集で遊んだりできます。");
  const actions = element("div", "actions");
  const upload = element("input", "visually-hidden");
  upload.type = "file";
  upload.accept = ".json,application/json";
  upload.tabIndex = -1;
  aria(upload, "label", "問題集ファイル");
  upload.addEventListener("change", async () => {
    const file = upload.files[0];
    if (!file) return;
    try {
      if (file.size > 4_000_000) throw new Error("ファイルが大きすぎます。");
      const data = exNormalize(JSON.parse(await file.text()));
      addEx(data, "取り込み");
      if (page.parentElement === app) renderEx("「" + data.title + "」を追加しました。");
    } catch (error) {
      status.textContent = "取り込めませんでした。" + (error instanceof SyntaxError ? "JSONファイルを確認してください。" : error.message);
      upload.value = "";
    }
  });
  actions.append(button("問題集を作る", () => renderExEditor(), "button primary"), button("問題集を取り込む", () => upload.click()), upload);
  const status = element("p", "small ex-status", message);
  status.setAttribute("role", "status");
  const search = element("input");
  search.type = "text";
  search.inputMode = "search";
  search.value = query;
  search.id = "ex-search";
  search.placeholder = "例：赤壁、こはく";
  const searchLabel = element("label", "ex-label", "タイトル・作者名で検索");
  searchLabel.htmlFor = search.id;
  const list = element("div", "set-list ex-list");
  const draw = () => {
    list.replaceChildren();
    const term = search.value.normalize("NFKC").trim().toLowerCase();
    const entries = getExEntries().filter(({ data }) => [data.title, data.author]
      .some(value => value.normalize("NFKC").toLowerCase().includes(term)));
    if (!entries.length) list.append(element("p", "panel", term ? "一致する問題集はありません。" : "まだ問題集がありません。"));
    for (const entry of entries) {
      const { data } = entry;
      const card = element("article", "panel ex-card");
      const footer = element("div", "actions ex-card-actions");
      const remove = button("削除", () => {
        if (!window.confirm("「" + data.title + "」をEXから削除しますか？")) return;
        saveExEntries(getExEntries().filter(item => item.id !== entry.id));
        sessions.delete(sessionKey(EX_CHAPTER, { id: entry.id, version: 1 }));
        renderEx("「" + data.title + "」を削除しました。", search.value);
      }, "button subtle");
      aria(remove, "label", data.title + "を削除");
      footer.append(button("問題を解く", () => openSet(EX_CHAPTER, exSetData(data, entry.id)), "button primary"), button("JSONを保存", () => saveExFile(data), "button subtle"));
      if (entry.origin === "自作") footer.append(button("編集", () => renderExEditor(entry), "button subtle"));
      footer.append(remove);
      card.append(element("p", "period", "全" + data.questions.length + "問・" + entry.origin), element("h2", "card-title", data.title));
      if (data.author) card.append(element("p", "small", "作者：" + data.author));
      if (data.description) card.append(element("p", "card-description", data.description));
      card.append(footer);
      list.append(card);
    }
  };
  search.addEventListener("input", draw);
  draw();
  page.append(returnNavigation(), header, actions, renderExAiGuide(() => upload.click()), status);
  if (!exStorageAvailable) page.append(element("p", "small", "このブラウザでは次回に保存できません。残したい問題集はJSONを保存してください。"));
  else page.append(element("p", "small", "問題集はこのブラウザに保存されます。別の端末でも使うには「JSONを保存」でファイルを持ち運べます。"));
  page.append(searchLabel, search, list);
  mount(page, heading);
}
