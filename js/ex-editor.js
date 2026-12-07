"use strict";

const EX_EDITOR_SAMPLE = {
  title: "三国志の流れ・おさらい",
  author: "",
  description: "後漢末期から赤壁まで、5つの形式で振り返る。",
  questions: [
    { type: "single", prompt: "太平道を広め、黄巾の乱を主導した人物は誰ですか？", options: ["張飛", "張角", "張遼"], answer: [2] },
    { type: "multi", prompt: "赤壁の戦いで、協力して曹操に対抗した人物をすべて選んでください。", options: ["孫権", "袁紹", "劉備", "董卓"], answer: [1, 3] },
    { type: "tf", prompt: "献帝は董卓の時代に皇帝になった。", options: EX_BOOLEAN_OPTIONS, answer: [1] },
    { type: "order", prompt: "次の出来事を古い順に並べてください。", options: ["官渡の戦い", "赤壁の戦い", "黄巾の乱"], answer: [3, 1, 2] },
    { type: "essay", prompt: "劉備と孫権が協力した理由を一つ書いてください。", reference: "両者は共通の脅威である曹操に対抗するために協力しました。", source: "『三国志』呉書・魯粛伝" }
  ]
};

function exField(group, title, tag, value = "", limit) {
  const label = element("label", "ex-label", title);
  const control = element(tag);
  if (tag === "textarea") control.rows = 2;
  if (tag === "input") control.type = "text";
  if (limit) control.maxLength = limit;
  control.value = value;
  label.append(control);
  group.append(label);
  return control;
}

function exSelect(values, selected = values[0][0]) {
  const select = element("select");
  for (const [value, text] of values) {
    const option = element("option", "", text);
    option.value = String(value);
    select.append(option);
  }
  select.value = String(selected);
  return select;
}

function exChoiceEditor(index, changed, sample) {
  const panel = element("div");
  const hint = element("p", "small");
  const list = element("div", "ex-choice-list");
  const labels = ["single", "multi"].includes(sample?.type) ? sample.options : ["", "", "", ""];
  const rows = labels.map((label, i) => ({ label, checked: sample?.type === "multi" && sample.answer.includes(i + 1) }));
  let singleAnswer = sample?.type === "single" ? rows[sample.answer[0] - 1] : null;
  let multi = false;
  let controls;
  const add = button("選択肢を追加", () => {
    rows.push({ label: "", checked: false });
    draw();
    controls.at(-1).focus();
    changed();
  }, "button subtle");

  function draw() {
    hint.textContent = multi ? "選択肢を入力し、横のチェック欄で正解をすべて選びます。" : "選択肢を入力し、横の丸印で正解を1つ選びます。";
    list.replaceChildren();
    controls = rows.map((row, i) => {
      const item = element("div", "ex-choice-row");
      const input = element("input");
      input.type = "text";
      input.value = row.label;
      input.maxLength = 500;
      input.placeholder = "選択肢 " + (i + 1);
      aria(input, "label", "選択肢 " + (i + 1));
      input.addEventListener("input", () => { row.label = input.value; });
      const label = element("label", "ex-correct");
      const check = element("input");
      check.type = multi ? "checkbox" : "radio";
      check.name = "ex-answer-" + index;
      check.checked = multi ? row.checked : singleAnswer === row;
      aria(check, "label", "選択肢 " + (i + 1) + " を正解にする");
      check.addEventListener("change", () => {
        if (multi) row.checked = check.checked;
        else singleAnswer = row;
      });
      label.append(check, "正解");
      const remove = button("削除", () => {
        rows.splice(i, 1);
        if (singleAnswer === row) singleAnswer = null;
        draw();
        controls[Math.min(i, rows.length - 1)].focus();
        changed();
      }, "button subtle");
      remove.disabled = rows.length <= 2;
      aria(remove, "label", "選択肢 " + (i + 1) + " を削除");
      item.append(input, label, remove);
      list.append(item);
      return input;
    });
    add.disabled = rows.length >= 12;
  }

  panel.append(hint, list, add);
  return {
    panel,
    show(type) {
      panel.hidden = !["single", "multi"].includes(type);
      if (!panel.hidden) {
        multi = type === "multi";
        draw();
      }
    },
    read() {
      const chosen = rows.flatMap((row, i) => {
        if (!row.label.trim() && !(multi ? row.checked : row === singleAnswer)) return [];
        return [{ label: row.label, correct: multi ? row.checked : row === singleAnswer }];
      });
      return {
        options: chosen.map(row => row.label),
        answer: chosen.flatMap((row, i) => row.correct ? [i + 1] : [])
      };
    }
  };
}

function exOrderEditor(parent, sample, changed) {
  const panel = element("div");
  const correctOrder = sample?.type === "order" ? sample.answer.map(n => sample.options[n - 1]) : [];
  const source = exField(panel, "正しい順番（1行に1項目）", "textarea", correctOrder.join("\n"));
  source.rows = 4;
  source.placeholder = "黄巾の乱\n官渡の戦い\n赤壁の戦い";
  const rows = element("ol", "sort-list");
  const initial = element("div", "ex-initial-order");
  const message = element("p", "small");
  aria(message, "live", "polite");
  let shown = sample?.type === "order" ? [...sample.options] : [];
  const readLines = () => source.value.split(/\r?\n/u).map(line => line.trim()).filter(Boolean);

  function draw() {
    initial.hidden = !shown.length;
    rows.replaceChildren();
    const moves = shown.map((label, i) => {
      const row = element("li", "sort-row");
      const controls = element("div", "sort-actions");
      const arrows = [-1, 1].map((offset, direction) => {
        const arrow = button(offset < 0 ? "↑" : "↓", () => {
          const target = i + offset;
          [shown[i], shown[target]] = [shown[target], shown[i]];
          const next = draw()[target];
          (next[direction].disabled ? next[1 - direction] : next[direction]).focus();
          changed();
        }, "button subtle");
        arrow.disabled = i + offset < 0 || i + offset >= shown.length;
        aria(arrow, "label", label + (offset < 0 ? "を上へ" : "を下へ"));
        return arrow;
      });
      controls.append(...arrows);
      row.append(element("span", "sort-label", (i + 1) + "．" + label), controls);
      rows.append(row);
      return arrows;
    });
    return moves;
  }

  const mix = button("出題時の順番を混ぜる", () => {
    const lines = readLines();
    if (lines.length < 2 || lines.length > 12 || new Set(lines).size !== lines.length) {
      message.textContent = "異なる項目を2～12個、1行に1つずつ入力してください。";
      return;
    }
    shown = [...lines];
    for (let i = shown.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shown[i], shown[j]] = [shown[j], shown[i]];
    }
    if (shown.every((label, i) => label === lines[i])) shown.push(shown.shift());
    message.textContent = "";
    draw();
    changed();
  }, "button subtle");
  source.addEventListener("input", () => {
    const lines = readLines();
    if (shown.length && (lines.length !== shown.length || shown.some(label => !lines.includes(label)))) {
      shown = [];
      message.textContent = "項目を変更しました。出題時の順番をもう一度混ぜてください。";
      draw();
    }
  });
  initial.append(element("p", "ex-label", "出題時に表示する順番"), element("p", "small", "↑↓で調整できます。この順番で出題します。"), rows);
  panel.append(element("p", "small", "正解の順に入力してから、出題時の順番を混ぜます。"), mix, message, initial);
  parent.append(panel);
  draw();
  return {
    panel,
    read() {
      if (!shown.length) throw new Error("「出題時の順番を混ぜる」を押してください。");
      return { options: shown, answer: readLines().map(label => shown.indexOf(label) + 1) };
    }
  };
}

function exQuestionEditor(index, changed, sample) {
  const card = element("fieldset", "panel ex-editor-question");
  card.append(element("legend", "", numberLabel(index)));
  const typeLabel = element("label", "ex-label", "問題形式");
  const type = exSelect(EX_TYPES.map(value => [value, TYPE_LABELS[value]]), sample?.type);
  typeLabel.append(type);
  card.append(typeLabel);
  const prompt = exField(card, "問題文", "textarea", sample?.prompt, 3000);
  const choices = exChoiceEditor(index, changed, sample);
  card.append(choices.panel);

  const binary = element("fieldset", "ex-binary");
  binary.append(element("legend", "", "正解を選ぶ"));
  const binaryOptions = element("div", "actions");
  const correctBoolean = EX_BOOLEAN_OPTIONS.map((text, i) => {
    const label = element("label", "option");
    const input = element("input");
    input.type = "radio";
    input.name = "ex-boolean-" + index;
    input.checked = sample?.type === "tf" && sample.answer[0] === i + 1;
    label.append(input, text);
    binaryOptions.append(label);
    return input;
  });
  binary.append(binaryOptions);
  card.append(binary);

  const order = exOrderEditor(card, sample, changed);
  const essay = element("p", "small", "自由記述は、書いた回答をAIと復習できます。参考解説は任意です。");
  card.append(essay);
  const details = element("details");
  details.append(element("summary", "", "参考解説・出典（任意）"));
  const reference = exField(details, "参考解説", "textarea", sample?.reference, 3000);
  const source = exField(details, "出典", "input", sample?.source, 1000);
  card.append(details);
  function showType() {
    choices.show(type.value);
    binary.hidden = type.value !== "tf";
    order.panel.hidden = type.value !== "order";
    essay.hidden = type.value !== "essay";
  }
  type.addEventListener("change", showType);
  card.addEventListener("input", changed);
  card.addEventListener("change", changed);
  showType();

  return {
    card,
    read() {
      const record = { type: type.value, prompt: prompt.value, reference: reference.value, source: source.value };
      if (!prompt.value.trim()) throw new Error("問題文を入力してください。");
      if (type.value === "tf") return { ...record, options: EX_BOOLEAN_OPTIONS, answer: correctBoolean.flatMap((input, i) => input.checked ? [i + 1] : []) };
      if (type.value === "order") return { ...record, ...order.read() };
      if (type.value === "essay") return record;
      return { ...record, ...choices.read() };
    }
  };
}

function renderExEditor(entry) {
  const saved = entry?.data;
  const editorHeading = saved ? "問題集を編集する" : "問題集を作る";
  const editorTitle = editorHeading + "｜三国志 百問百考";
  const saveLabel = saved ? "変更を保存" : "EXに追加";
  document.title = editorTitle;
  const page = element("div", "narrow page");
  const { header, heading } = pageHeader("EX", editorHeading, saved ? "保存済みの問題集を修正できます。" : "題名と問題を入力すると、EXで遊んだり、JSONで共有したりできます。");
  const nav = element("nav", "return-nav");
  const fields = element("section", "panel ex-editor-fields");
  const title = exField(fields, "題名", "input", saved?.title, 120);
  const author = exField(fields, "作者名（任意）", "input", saved?.author, 80);
  const description = exField(fields, "紹介・出題範囲（任意）", "input", saved?.description, 1000);
  const count = exSelect(EX_LENGTHS.map(n => [n, n + "問"]), saved?.questions.length);
  const countLabel = element("label", "ex-label", "問題数");
  countLabel.append(count);
  fields.append(countLabel);
  const list = element("div", "set-list ex-list");
  const progress = element("p", "ex-progress");
  aria(progress, "live", "polite");
  const message = element("p", "small ex-status");
  message.setAttribute("role", "status");
  let editors = saved?.questions.map((question, index) => exQuestionEditor(index, changed, question)) ?? [];
  let edited = false;
  const current = () => editors.slice(0, Number(count.value));

  function updateProgress() {
    const ready = current().filter(editor => {
      try { exNormalizeQuestion(editor.read()); return true; } catch { return false; }
    }).length;
    const label = "入力完了 " + ready + "／" + count.value + "問";
    if (progress.textContent !== label) progress.textContent = label;
    message.textContent = "";
  }

  function changed() {
    edited = true;
    updateProgress();
  }

  function draw() {
    while (editors.length < Number(count.value)) editors.push(exQuestionEditor(editors.length, changed));
    list.replaceChildren(...current().map(editor => editor.card));
    updateProgress();
  }

  nav.append(button("← EXへ戻る", () => {
    if (!edited || window.confirm("作成中の内容を閉じてEXへ戻りますか？")) renderEx();
  }, "button return-button"));

  const help = element("details", "ex-help");
  help.append(element("summary", "", "作り方を見る"),
    element("p", "", "題名と問題数を決め、各問題の形式、問題文、正解を入力します。選択式や○×では正解に印を付けます。並べ替えは正しい順に入力し、下に表示される出題順を調整します。"),
    element("p", "", "「プレビュー」で回答画面を試せます。「" + saveLabel + "」でこのブラウザに保存し、「問題集ファイルを保存」で共有できます。"));
  fields.append(help);
  if (!saved) fields.append(button("入力例を入れる", () => {
    if (edited && !window.confirm("入力した内容を例題で置き換えますか？")) return;
    title.value = EX_EDITOR_SAMPLE.title;
    author.value = EX_EDITOR_SAMPLE.author;
    description.value = EX_EDITOR_SAMPLE.description;
    count.value = String(EX_EDITOR_SAMPLE.questions.length);
    editors = EX_EDITOR_SAMPLE.questions.map((question, index) => exQuestionEditor(index, changed, question));
    edited = true;
    draw();
  }, "button subtle"));
  fields.append(progress);
  fields.addEventListener("input", () => { edited = true; });
  count.addEventListener("change", () => { edited = true; draw(); });
  draw();

  function collect(action) {
    try {
      if (!title.value.trim()) throw new Error("題名を入力してください。");
      const questions = current().map((editor, i) => {
        try { return editor.read(); } catch (error) { throw new Error(numberLabel(i) + "：" + error.message); }
      });
      action(exNormalize({ format: "sangokuizu-ex-1", title: title.value, author: author.value, description: description.value, questions }));
    } catch (error) {
      message.textContent = error.message;
      message.tabIndex = -1;
      message.focus();
    }
  }

  const actions = element("div", "actions ex-list");
  const preview = button("プレビュー", () => collect(data => {
    const scroll = window.scrollY;
    const setData = exSetData(data, "preview");
    const session = newSession(setData);
    renderQuiz(EX_CHAPTER, setData, session, () => {
      document.title = editorTitle;
      mount(page, heading, false);
      preview.focus({ preventScroll: true });
      window.scrollTo(0, scroll);
    });
  }));
  actions.append(preview, button(saveLabel, () => collect(data => {
    if (entry) return updateEx(entry, data);
    addEx(data, "自作");
    renderEx("「" + data.title + "」を追加しました。");
  }), "button primary"), button("問題集ファイルを保存", () => collect(saveExFile)));
  page.append(nav, header, fields, list, actions, message);
  mount(page, heading);
}
