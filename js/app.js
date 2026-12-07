"use strict";

// 画面表示・操作
const app = document.querySelector("#app");
const finishDialog = document.querySelector("#finish-dialog");
const sessions = new Map();
let pendingFinish = null;
let catalog;

function element(tag, className = "", text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label, action, style = "button") {
  const node = element("button", style, label);
  node.type = "button";
  node.addEventListener("click", action);
  return node;
}

function aria(node, name, value) {
  node.setAttribute("aria-" + name, value);
}

function mount(content, heading, moveFocus = true) {
  app.replaceChildren(content);
  if (moveFocus) {
    heading.tabIndex = -1;
    try { heading.focus({ preventScroll: true }); } catch { heading.focus(); }
    window.scrollTo(0, 0);
  }
}

function cardButton(title, topLabel, description, number, action, className) {
  const card = button("", action, className);
  const body = element("span");
  body.append(element("span", "period", topLabel), element("span", "card-title", title), element("span", "card-description", description));
  const arrow = element("span", "arrow", "→");
  aria(arrow, "hidden", "true");
  card.append(element("span", "chapter-number", number), body, arrow);
  return card;
}

function renderHome(moveFocus = true) {
  document.title = "三国志 百問百考";
  const hero = element("section", "hero");
  const inner = element("div", "wrap hero-inner");
  const title = element("h1");
  title.append(element("span", "hero-title-part", "三国志"), " ", element("span", "hero-title-part", "百問百考"));
  const guide = button("", () => renderGuide(), "button guide-link");
  const guideIcon = element("span", "guide-link-icon", "？");
  aria(guideIcon, "hidden", "true");
  guide.append(guideIcon, "使い方");
  inner.append(element("p", "eyebrow", "後漢末期から赤壁まで"), title,
    element("p", "", "人物と出来事を思い出し、時代の流れを自分の言葉でつなぐ。"), guide);
  hero.append(inner);

  const section = element("section", "wrap main-section");
  const head = element("div", "section-head");
  const { chapters } = catalog;
  const chapterCount = chapters.length;
  const questionCount = chapters.reduce((total, chapter) => total + chapter.sets.length * QUESTIONS_PER_SET, 0);
  head.append(element("h2", "", "章を選ぶ"), element("p", "", "全" + chapterCount + "章・" + questionCount + "問"));
  const cards = element("div", "chapters");
  for (const chapter of chapters) {
    cards.append(cardButton(chapter.title, chapter.period, chapter.description, chapter.number, () => renderChapter(chapter), "chapter-card"));
  }
  cards.append(cardButton(EX_CHAPTER.title, "", "問題集を作る・取り込む", EX_CHAPTER.number, () => renderEx(), "chapter-card ex-entry"));
  section.append(head, cards, renderHomeCredits());
  const view = document.createDocumentFragment();
  view.append(hero, section);
  mount(view, title, moveFocus);
}

function returnNavigation(chapter) {
  const bar = element("nav", "return-nav");
  aria(bar, "label", "戻る");
  const isEx = chapter?.id === EX_CHAPTER.id;
  const destination = isEx ? "EXの一覧へ戻る" : chapter ? chapter.number + "の問題集へ戻る" : "章一覧へ戻る";
  const goBack = isEx ? () => renderEx() : chapter ? () => renderChapter(chapter) : () => renderHome();
  const back = button("", goBack, "button return-button");
  const arrow = element("span", "", "←");
  aria(arrow, "hidden", "true");
  back.append(arrow, destination);
  bar.append(back);
  if (chapter) bar.append(button("章一覧へ", () => renderHome(), "link-button"));
  return bar;
}

function pageHeader(kicker, title, description) {
  const header = element("header", "page-header");
  const heading = element("h1", "page-title", title);
  header.append(element("p", "page-kicker", kicker), heading, element("p", "", description));
  return { header, heading };
}

function sessionKey(chapter, setData) {
  return chapter.id + "-" + setData.id + "-v" + setData.version;
}

async function renderChapter(chapter) {
  document.title = chapter.number + "｜三国志 百問百考";
  const page = element("div", "narrow page");
  const { header, heading } = pageHeader(chapter.number + "　" + chapter.period, chapter.title, chapter.description);
  const head = element("div", "section-head");
  head.append(element("h2", "", "問題集を選ぶ"));
  const list = element("div", "set-list");
  const loading = element("p", "small", "問題集を読み込んでいます。");
  loading.setAttribute("role", "status");
  list.append(loading);
  page.append(returnNavigation(), header, head, list);
  mount(page, heading);

  const loaded = await Promise.allSettled(chapter.sets.map((id) => catalog.loadSet(chapter, id)));
  list.replaceChildren();
  loaded.forEach((result, index) => {
    if (result.status === "rejected") {
      console.error(result.reason);
      const errorCard = element("div", "panel");
      errorCard.append(element("p", "", "問題集 " + chapter.sets[index] + " を読み込めませんでした。"),
        button("再読み込み", () => renderChapter(chapter)));
      list.append(errorCard);
      return;
    }
    const setData = result.value;
    const stored = sessions.get(sessionKey(chapter, setData));
    const status = stored ? (stored.completedAt ? "・結果を見る" : "・回答を続ける") : "";
    list.append(cardButton(setData.title, "全" + setData.questions.length + "問" + status, setData.description, setData.id, () => openSet(chapter, setData), "set-card"));
  });
}

function openSet(chapter, setData) {
  const key = sessionKey(chapter, setData);
  if (!sessions.has(key)) sessions.set(key, newSession(setData));
  const session = sessions.get(key);
  if (session.completedAt) renderResult(chapter, setData, session);
  else renderQuiz(chapter, setData, session);
}

function sourceExcerpt(q) {
  const figure = element("figure", "source-excerpt");
  figure.append(element("blockquote", "", q.passage.text), element("figcaption", "", q.passage.attribution));
  return figure;
}

function renderSelection(field, q, response, changed, prefix) {
  const isMulti = q.type === "multi";
  const list = element("div", "options");
  const inputs = [];
  for (const option of q.options) {
    const label = element("label", "option");
    const input = element("input");
    input.type = isMulti ? "checkbox" : "radio";
    input.name = prefix + "-choice";
    input.value = option.id;
    input.checked = isMulti ? response.value.includes(option.id) : response.value === option.id;
    input.addEventListener("change", () => {
      response.value = isMulti ? inputs.filter((control) => control.checked).map((control) => control.value) : option.id;
      changed();
    });
    inputs.push(input);
    label.append(input, element("span", "", option.label));
    list.append(label);
  }
  field.append(list);
  if (!isMulti) {
    const clear = button("選択を解除", () => {
      response.value = "";
      inputs.forEach((input) => { input.checked = false; });
      changed();
      inputs[0].focus();
    }, "link-button small");
    clear.disabled = !response.value;
    field.addEventListener("change", () => { clear.disabled = !response.value; });
    clear.addEventListener("click", () => { clear.disabled = true; });
    field.append(clear);
  }
}

function renderMapped(field, q, response, changed, prefix) {
  const rows = element("div", "rows");
  const selectors = [];
  function syncOptions() {
    if (!q.unique) return;
    for (const { itemId, select } of selectors) {
      const used = Object.entries(response.value).filter(([key, value]) => key !== itemId && value).map(([, value]) => value);
      for (const option of select.options) option.disabled = used.includes(option.value);
    }
  }

  for (const item of q.items) {
    const row = element("div", "value-row");
    const label = element("label", "", item.label);
    const fieldId = prefix + "-item-" + item.id;
    label.htmlFor = fieldId;
    const control = element(q.type === "fill" ? "input" : "select");
    control.id = fieldId;
    if (q.type === "fill") {
      control.type = "text";
      control.autocomplete = "off";
      control.addEventListener("input", () => {
        response.value[item.id] = control.value;
        changed();
      });
    } else {
      const blank = element("option", "", "未選択");
      blank.value = "";
      control.append(blank);
      for (const option of optionsFor(q, item)) {
        const entry = element("option", "", option.label);
        entry.value = option.id;
        control.append(entry);
      }
      selectors.push({ itemId: item.id, select: control });
      control.addEventListener("change", () => {
        response.value[item.id] = control.value;
        syncOptions();
        changed();
      });
    }
    control.value = response.value[item.id];
    row.append(label, control);
    rows.append(row);
  }
  syncOptions();
  field.append(rows);
}

function renderOrder(field, q, response, changed) {
  const list = element("ol", "sort-list");
  const actions = element("div", "actions sort-controls");
  const announcement = element("span", "small");
  aria(announcement, "live", "polite");
  const confirm = button("この順番で確定", () => {
    response.confirmed = true;
    updateControls();
    changed();
    reset.focus();
  });
  const reset = button("初期順に戻す", () => {
    response.value = q.items.map((item) => item.id);
    response.confirmed = false;
    response.touched = false;
    drawOrder();
    updateControls();
    changed();
    confirm.focus();
  });

  function updateControls() {
    confirm.disabled = response.confirmed;
    reset.disabled = !response.touched && !response.confirmed;
    announcement.textContent = response.confirmed ? "並び順を確定しました" : "並び順は未確定です";
  }

  function move(index, direction) {
    const destination = index + direction;
    [response.value[index], response.value[destination]] = [response.value[destination], response.value[index]];
    response.touched = true;
    response.confirmed = false;
    drawOrder(destination, direction);
    updateControls();
    changed();
  }

  function drawOrder(focusIndex, focusDirection) {
    list.replaceChildren();
    response.value.forEach((id, index) => {
      const name = labelFor(q.items, id);
      const row = element("li", "sort-row");
      const controls = element("span", "sort-actions");
      const up = button("↑", () => move(index, -1));
      const down = button("↓", () => move(index, 1));
      aria(up, "label", name + "を上へ移動");
      aria(down, "label", name + "を下へ移動");
      up.disabled = index === 0;
      down.disabled = index === response.value.length - 1;
      controls.append(up, down);
      const position = element("span", "small", String(index + 1) + ". ");
      aria(position, "hidden", "true");
      const label = element("span", "sort-label");
      label.append(position, name);
      row.append(label, controls);
      list.append(row);
      if (index === focusIndex) {
        const movedButton = focusDirection === -1 ? up : down;
        const enabledButton = movedButton.disabled ? (focusDirection === -1 ? down : up) : movedButton;
        enabledButton.focus({ preventScroll: true });
      }
    });
  }

  actions.append(confirm, reset, announcement);
  drawOrder();
  updateControls();
  field.append(list, actions);
}

function questionHeading(q, index) {
  const meta = element("div", "question-meta");
  meta.append(element("span", "question-number", numberLabel(index)), element("span", "tag", TYPE_LABELS[q.type]));
  return meta;
}

function renderQuestion(q, index, response, refreshCounts) {
  const prefix = "question-" + q.id;
  const card = element("article", "question");
  const prompt = element("h2", "question-title", q.prompt);
  prompt.id = prefix + "-prompt";
  aria(card, "labelledby", prompt.id);
  card.append(questionHeading(q, index), prompt);
  if (q.passage) card.append(sourceExcerpt(q));

  const field = element("fieldset", "question-input");
  const legend = element("legend", "visually-hidden", numberLabel(index) + "の回答");
  field.append(legend);

  const state = element("span", "status");
  aria(state, "live", "polite");
  const buttons = new Map();
  function changed() {
    field.disabled = Boolean(response.override);
    for (const [key, control] of buttons) aria(control, "pressed", String(response.override === key));
    const nextLabel = STATE_LABELS[answerState(q, response)];
    if (state.textContent !== nextLabel) state.textContent = nextLabel;
    refreshCounts();
  }

  if (SELECT_TYPES.has(q.type)) renderSelection(field, q, response, changed, prefix);
  else if (MAPPED_TYPES.has(q.type)) renderMapped(field, q, response, changed, prefix);
  else if (q.type === "order") renderOrder(field, q, response, changed);
  else {
    const textArea = element("textarea");
    aria(textArea, "label", numberLabel(index) + "の記述回答");
    textArea.rows = q.type === "short" ? 2 : 4;
    textArea.value = response.value;
    textArea.addEventListener("input", () => {
      response.value = textArea.value;
      changed();
    });
    field.append(textArea);
  }

  const stateRow = element("div", "state-row");
  for (const key of ["unknown", "unlearned"]) {
    const control = button(STATE_LABELS[key], () => {
      response.override = response.override === key ? "" : key;
      changed();
    }, "button subtle");
    buttons.set(key, control);
    stateRow.append(control);
  }
  stateRow.append(state);

  const memoDetails = element("details", "memo-details");
  const memoSummary = element("summary", "", "学習メモ");
  const indicator = element("span", "memo-indicator");
  memoSummary.append(indicator);
  const memo = element("textarea");
  memo.rows = 3;
  memo.placeholder = "例：消去法で選んだ。理由をもう少し知りたい。";
  aria(memo, "label", numberLabel(index) + "の学習メモ");
  memo.value = response.memo;
  function updateIndicator() { indicator.textContent = filled(response.memo) ? "入力済み" : ""; }
  memo.addEventListener("input", () => {
    response.memo = memo.value;
    updateIndicator();
    refreshCounts();
  });
  updateIndicator();
  memoDetails.append(memoSummary, memo);
  card.append(field, stateRow, memoDetails);
  changed();
  return card;
}

function renderQuiz(chapter, setData, session, returnToEditor) {
  document.title = setData.title + "｜三国志 百問百考";
  const page = element("div", "narrow page");
  const { header, heading } = pageHeader(returnToEditor ? "EX　プレビュー" : chapter.number + "　" + chapter.title, setData.title,
    returnToEditor ? "出題時の表示と操作を確認できます。作成画面に戻ると試した回答は消えます。" :
      "出題範囲　" + setData.scope + "。全" + setData.questions.length + "問を、好きな順に回答できます。");
  const questions = element("div", "questions");
  const count = element("p", "");
  aria(count, "live", "polite");
  function refreshCounts() {
    const answered = setData.questions.filter((q) => answerState(q, session.responses.get(q.id)) === "answered").length;
    const memos = [...session.responses.values()].filter((response) => filled(response.memo)).length;
    const message = "回答済み " + answered + "／" + setData.questions.length + "問　・　学習メモ " + memos + "件";
    if (count.textContent !== message) count.textContent = message;
  }

  setData.questions.forEach((q, i) => questions.append(renderQuestion(q, i, session.responses.get(q.id), refreshCounts)));
  const finish = element("section", "finish");
  const actions = element("div", "actions");
  let nav;
  if (returnToEditor) {
    nav = element("nav", "return-nav");
    nav.append(button("← 作成画面へ戻る", returnToEditor, "button return-button"));
    actions.append(button("作成画面へ戻る", returnToEditor, "button primary"));
    finish.append(count, actions);
  } else {
    nav = returnNavigation(chapter);
    actions.append(button("回答を終了する", () => finishQuiz(chapter, setData, session), "button primary"));
    finish.append(count, actions, element("p", "small", "回答と学習メモはタブ内に保持します。再読み込みやタブを閉じると消えます。"));
  }
  page.append(nav, header, questions, finish);
  mount(page, heading);
}

function finishQuiz(chapter, setData, session) {
  function complete() {
    session.completedAt = new Date();
    renderResult(chapter, setData, session);
  }

  const states = setData.questions.map((q) => answerState(q, session.responses.get(q.id)));
  const missing = states.filter((state) => state === "unanswered").length;
  const partial = states.filter((state) => state === "partial_answer").length;
  if (!missing && !partial) {
    complete();
    return;
  }

  const counts = [missing ? "未回答 " + missing + "問" : "", partial ? "部分回答 " + partial + "問" : ""].filter(Boolean);
  const message = counts.join("、") + "があります。現在の回答で結果を表示しますか？";
  if (typeof finishDialog.showModal !== "function") {
    if (window.confirm(message)) complete();
    return;
  }
  document.querySelector("#finish-message").textContent = message;
  finishDialog.returnValue = "cancel";
  pendingFinish = complete;
  finishDialog.showModal();
}

finishDialog.addEventListener("close", () => {
  const callback = pendingFinish;
  pendingFinish = null;
  if (finishDialog.returnValue === "finish" && callback) callback();
});

function answerSection(container, label, text) {
  container.append(element("p", "answer-label", label), element("p", "answer-text", text));
}

function renderVerdict(q, index, response, verdict) {
  const card = element("article", "result");
  const meta = questionHeading(q, index);
  meta.append(element("span", "tag result-" + verdict.result, RESULT_LABELS[verdict.result]));
  card.append(meta, element("h3", "question-title", q.prompt));
  if (verdict.detail) card.append(element("p", "small", verdict.detail));
  if (q.passage) card.append(sourceExcerpt(q));
  const state = answerState(q, response);
  const answer = response.override ? "正式回答なし（" + STATE_LABELS[state] + "）" : responseText(q, response);
  answerSection(card, "あなたの回答" + (state === "partial_answer" ? "（部分回答）" : ""), answer);
  if (response.override && inputState(q, response) !== "unanswered") {
    answerSection(card, "保持した入力（正式回答の対象外）", responseText(q, response));
  }
  if (filled(response.memo)) answerSection(card, "学習メモ", response.memo);
  const solution = element("details", "solution");
  solution.append(element("summary", "", objective(q) ? "正解と解説を表示" : "参考解説を表示"));
  if (objective(q)) answerSection(solution, "想定正解", expectedText(q));
  answerSection(solution, "解説", q.reference);
  answerSection(solution, "根拠史料　" + q.sourceBasis, q.sourceRefs);
  card.append(solution);
  return card;
}

function exportPanel(chapter, setData, session, grades) {
  const panel = element("section", "panel");
  const actions = element("div", "actions");
  const notice = element("p", "small notice");
  aria(notice, "live", "polite");
  const settings = element("details", "settings");
  settings.append(element("summary", "", "AIへの解説依頼設定（任意）"));
  const label = element("label", "", "解説方針");
  label.htmlFor = "analysis-mode";
  const select = element("select");
  select.id = "analysis-mode";
  for (const [id, mode] of Object.entries(ANALYSIS_MODES)) {
    const option = element("option", "", mode.label);
    option.value = id;
    select.append(option);
  }
  select.value = session.mode;
  const extraLabel = element("label", "", "今回特に聞きたいこと");
  extraLabel.htmlFor = "extra-request";
  const extra = element("textarea");
  extra.id = "extra-request";
  extra.rows = 3;
  extra.value = session.request;
  settings.append(label, select, extraLabel, extra);

  const preview = element("details", "preview");
  preview.append(element("summary", "", "提出用テキストを確認"));
  const output = element("textarea");
  output.readOnly = true;
  output.rows = 12;
  aria(output, "label", "AI提出用テキスト全文");
  preview.append(output);

  function refresh() {
    output.value = exportText(chapter, setData, session, grades, catalog.instructions);
    notice.textContent = "";
  }
  select.addEventListener("change", () => { session.mode = select.value; refresh(); });
  extra.addEventListener("input", () => { session.request = extra.value; refresh(); });
  refresh();

  const copy = button("一括コピー", async () => {
    const requested = output.value;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(requested);
        notice.textContent = "AI提出用テキストをコピーしました。";
        return;
      }
    } catch {
      // file:// や権限設定によって Clipboard API が使えないときは選択コピーを試す。
    }
    preview.open = true;
    output.focus();
    output.select();
    output.setSelectionRange(0, output.value.length);
    let copied = false;
    try { copied = document.execCommand("copy"); } catch { /* 手動コピーできるよう選択を保持する。 */ }
    notice.textContent = copied ? "AI提出用テキストをコピーしました。" : "自動コピーを利用できません。選択したテキストを端末のコピー操作でコピーしてください。";
  }, "button primary");

  const save = button("TXTを保存", () => {
    try {
      downloadText(output.value, chapter, setData, session);
      notice.textContent = "TXTのダウンロードを開始しました。";
    } catch {
      notice.textContent = "TXTを保存できませんでした。提出用テキストを開いてコピーできます。";
      preview.open = true;
    }
  });

  actions.append(copy, save);
  panel.append(element("h2", "", "AIに提出する"), element("p", "small", "回答・学習メモ・共通の分析指示をまとめます。内容を確認し、使いたいAIに貼り付けてください。"), actions, notice, settings, preview);
  return panel;
}

function renderResult(chapter, setData, session) {
  document.title = "回答結果｜三国志 百問百考";
  const grades = setData.questions.map((q) => grade(q, session.responses.get(q.id)));
  const counts = new Map();
  for (const { result } of grades) counts.set(result, (counts.get(result) || 0) + 1);
  const page = element("div", "narrow page");
  const { header, heading } = pageHeader(chapter.number + "　" + chapter.title, "回答結果", setData.title + "　・　" + setData.scope);
  const score = element("section", "panel");
  const gradeCounts = element("ul", "result-summary");
  const objectiveTotal = setData.questions.filter(objective).length;
  for (const [result, label] of Object.entries(RESULT_LABELS)) {
    if (result !== "correct" && counts.has(result)) gradeCounts.append(element("li", "", label + " " + counts.get(result) + "問"));
  }
  const actions = element("div", "actions");
  actions.append(button("回答編集に戻る", () => {
    session.completedAt = null;
    renderQuiz(chapter, setData, session);
  }), button("章一覧へ", () => renderHome()));
  score.append(element("h2", "small", "客観問題の完全正解"), element("p", "score", (counts.get("correct") || 0) + "／" + objectiveTotal + "問"),
    element("p", "small", "各問の判定（全" + setData.questions.length + "問）"), gradeCounts, actions);

  const results = element("section", "results");
  results.append(element("h2", "", "各問の回答と解説"));
  setData.questions.forEach((q, i) => results.append(renderVerdict(q, i, session.responses.get(q.id), grades[i])));
  const exportSection = exportPanel(chapter, setData, session, grades);
  exportSection.style.marginTop = "1rem";
  page.append(returnNavigation(chapter), header, score, exportSection, results);
  mount(page, heading);
}

async function startApp() {
  const loading = element("p", "narrow page", "問題集を読み込んでいます。");
  loading.setAttribute("role", "status");
  app.replaceChildren(loading);
  try {
    catalog = await loadCatalog();
    renderHome(false);
  } catch (error) {
    console.error(error);
    const page = element("div", "narrow page");
    const fromFile = new URL(document.baseURI).protocol === "file:";
    const heading = element("h1", "page-title", "問題集を読み込めませんでした");
    page.append(heading, element("p", "", fromFile
      ? "配布用の単一HTMLを開いてください。開発用の index.html は、GitHub Pages またはローカルサーバーから開けます。"
      : "通信状況を確認し、もう一度読み込んでください。"));
    if (!fromFile) page.append(button("再読み込み", startApp));
    mount(page, heading);
  }
}

document.querySelector("#home-button").addEventListener("click", () => { if (catalog) renderHome(); });
startApp();
