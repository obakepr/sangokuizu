const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { webcrypto } = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");

// DOM、クリップボード、ファイル保存の境界をテストで置き換える。
function harness({ baseURI, data, read, storage = new Map() }) {
  const errors = [];
  let clipboard = "";
  let copyFails = false;
  let active = null;
  let savedDownload = null;
  let blob = null;
  class Node {
    constructor(tag, own = "") {
      this.tagName = tag;
      this.ownText = own;
      this.value = "";
      this.children = [];
      this.parentElement = null;
      this.dataset = {};
      this.events = new Map();
      this.attributes = new Map();
      this.style = {};
      this.disabled = false;
      this.open = false;
      this.checked = false;
      this.id = "";
    }
    append(...nodes) {
      for (const raw of nodes) {
        const node = typeof raw === "string" ? new Node("#text", raw) : raw;
        if (node.tagName === "#fragment") {
          this.append(...node.children);
        } else {
          node.parentElement = this;
          this.children.push(node);
        }
      }
    }
    get textContent() {
      return this.ownText + this.children.map((node) => node.textContent).join("");
    }
    set textContent(value) { this.replaceChildren(); this.ownText = value; }
    get options() { return this.children.filter((node) => node.tagName === "option"); }
    replaceChildren(...nodes) { this.children.forEach((node) => { node.parentElement = null; }); this.children = []; this.ownText = ""; this.append(...nodes); }
    addEventListener(type, handler) {
      if (!this.events.has(type)) this.events.set(type, []);
      this.events.get(type).push(handler);
    }
    async fire(type) {
      const handlers = this.events.get(type) || [];
      for (const handler of handlers) await handler({ target: this });
      if (["click", "input", "change"].includes(type) && this.parentElement) await this.parentElement.fire(type);
    }
    setAttribute(name, value) { this.attributes.set(name, value); }
    remove() {
      this.parentElement.children = this.parentElement.children.filter((node) => node !== this);
      this.parentElement = null;
    }
    isDisabled() { return this.disabled || Boolean(this.parentElement?.isDisabled()); }
    click() {
      if (this.isDisabled()) return;
      if (this.tagName === "a") savedDownload = { file: this.download, blob };
      if (this.tagName === "summary") this.parentElement.open = !this.parentElement.open;
      return this.fire("click");
    }
    focus() { active = this; }
    select() { this.selectionStart = 0; this.selectionEnd = this.value.length; }
    setSelectionRange(start, end) { this.selectionStart = start; this.selectionEnd = end; }
    showModal() { this.open = true; }
    async closeAs(value) { this.open = false; this.returnValue = value; await this.fire("close"); }
    query(test) { return this.all(test)[0]; }
    all(test) { return this.children.flatMap((node) => [...(test(node) ? [node] : []), ...node.all(test)]); }
  }
  const body = new Node("body");
  const app = new Node("main");
  app.id = "app";
  const home = new Node("button");
  home.id = "home-button";
  const dialog = new Node("dialog");
  dialog.id = "finish-dialog";
  const message = new Node("p");
  message.id = "finish-message";
  dialog.append(message);
  body.append(home, app, dialog);
  const doc = {
    body, baseURI,
    getElementById(id) {
      if (id === "quiz-data" && data !== undefined) return { textContent: data };
      return body.query((node) => node.id === id);
    },
    querySelector(selector) { return body.query((node) => "#" + node.id === selector); },
    createElement(tag) { return new Node(tag); },
    createDocumentFragment() { return new Node("#fragment"); },
    execCommand(command) {
      assert.equal(command, "copy");
      if (copyFails) return false;
      clipboard = active.value;
      return true;
    }
  };
  const sandbox = vm.createContext({
    document: doc,
    navigator: { clipboard: { async writeText(text) { if (copyFails) throw Error("blocked"); clipboard = text; } } },
    window: { scrollTo() {}, confirm: () => true },
    crypto: webcrypto,
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => { storage.set(key, value); }
    },
    Blob,
    fetch: read,
    URL: class extends URL {
      static createObjectURL(created) { blob = created; return "blob:test"; }
      static revokeObjectURL() {}
    },
    setTimeout: () => {},
    console: { error: (error) => errors.push(error) }
  });

  return {
    app, dialog, errors,
    readClipboard: () => clipboard,
    failCopy: (fails = true) => { copyFails = fails; },
    active: () => active,
    download: () => savedDownload,
    async run(scripts) {
      for (const script of scripts) await vm.runInContext(script, sandbox);
    }
  };
}

const byClass = (root, klass) => root.all((node) => node.className?.split(" ").includes(klass));
const button = (root, label) => root.query((node) => node.tagName === "button" && node.textContent === label);
const field = (root, tag) => root.query((node) => node.tagName === tag);
async function write(control, value, event = "input") { control.value = value; await control.fire(event); }
async function check(control) { control.checked = true; await control.fire("change"); }

function chapterFile(id, set = "01") {
  return "data/chapter" + id + "/set" + set + ".json";
}

test("配布版はオフラインで全5章を開けて、回答・採点・提出ができる", async () => {
  execFileSync("python3", ["scripts/build.py"], { cwd: root });
  const html = fs.readFileSync(path.join(root, "dist/sangokushi_hyakumon_hyakukou.html"), "utf8");
  const [, data] = html.match(/<script type="application\/json" id="quiz-data">([\s\S]*?)<\/script>/);
  const scripts = [...html.matchAll(/<script>\n([\s\S]*?)<\/script>/g)].map((match) => match[1]);
  assert.doesNotMatch(html, /<(?:script[^>]+src=|link\b)|@import/);
  const embedded = JSON.parse(data);
  assert.equal(embedded.instructions, fs.readFileSync(path.join(root, "data/ai-instructions.txt"), "utf8").trimEnd());
  const h = harness({
    baseURI: "file:///sangokushi_hyakumon_hyakukou.html", data,
    read() { assert.fail("配布版が追加のファイルを取得しました。"); }
  });
  const { app, dialog } = h;
  await h.run(scripts);
  assert.equal(byClass(app, "chapter-card").length, 6);
  assert(byClass(app, "chapter-card")[5].textContent.includes("EX"));
  await byClass(app, "guide-link")[0].click();
  assert.equal(field(app, "h1").textContent, "使い方ガイド");
  assert.equal(byClass(app, "guide-step").length, 7);
  assert.equal(byClass(app, "guide-diagram").length, 7);
  assert.equal(byClass(app, "guide-value").length, 4);
  assert(app.textContent.includes("標準解説・じっくり歴史解説・復習重点・史料重視"));
  await button(app, "ホームに戻る").click();
  for (let index = 4; index >= 0; index--) {
    await byClass(app, "chapter-card")[index].click();
    await byClass(app, "set-card")[0].click();
    const quiz = byClass(app, "question");
    const set = embedded.sets[chapterFile(String(index + 1).padStart(2, "0"))];
    assert.equal(quiz.length, 10);
    assert.equal(byClass(app, "solution").length, 0);
    assert.deepEqual(quiz.map((node) => byClass(node, "question-title")[0].textContent), set.questions.map((q) => q.prompt));
    if (index) await button(app, "章一覧へ").click();
  }
  let quiz = byClass(app, "question");
  await check(quiz[0].query((node) => node.tagName === "input" && node.value === "a"));
  await write(field(quiz[1], "textarea"), "疫病や生活の不安。");
  await check(quiz[6].query((node) => node.tagName === "input" && node.value === "a"));
  const nameAnswer = "　答えは チョウ カクです。 ";
  await write(field(quiz[2], "input"), nameAnswer);
  await button(quiz[2], "未学習").click();
  assert(field(quiz[2], "fieldset").disabled);
  const notePanel = byClass(quiz[9], "memo-details")[0];
  assert.equal(notePanel.open, false);
  await field(notePanel, "summary").click();
  const memo = "疑問をあとで確認する。\n補足。";
  await write(field(notePanel, "textarea"), memo);
  await field(notePanel, "summary").click();
  assert(notePanel.textContent.includes("入力済み"));
  const sorting = quiz[5];
  assert.equal(byClass(sorting, "status")[0].textContent, "未回答");
  await sorting.all((node) => node.tagName === "button" && node.textContent === "↑")[1].click();
  assert.equal(byClass(sorting, "status")[0].textContent, "部分回答");
  await sorting.all((node) => node.tagName === "button" && node.textContent === "↑")[2].click();
  await button(sorting, "この順番で確定").click();

  await button(app, "回答を終了する").click();
  assert(dialog.open);
  await dialog.closeAs("finish");
  assert.equal(byClass(app, "result-correct").length, 2);
  assert.equal(byClass(app, "result-partial").length, 1);
  assert.equal(byClass(app, "result-ai_written").length, 1);
  assert.equal(byClass(app, "result-unlearned").length, 1);
  const solution = byClass(app, "solution")[0];
  assert(!solution.open);
  await field(solution, "summary").click();
  assert(solution.open && solution.textContent.includes("皇帝の母方や后妃"));
  const output = field(byClass(app, "preview")[0], "textarea");
  assert.match(output.value, /保持した入力（正式回答の対象外）/);
  assert.equal([...output.value.matchAll(/^第\d+問｜/gm)].length, 10);
  assert(output.value.includes(memo));
  assert(output.value.includes(embedded.instructions));

  await button(app, "一括コピー").click();
  assert.equal(h.readClipboard(), output.value);
  await button(app, "TXTを保存").click();
  const download = h.download();
  assert.match(download.file, /^sangokushi_ch01_set01_\d{8}\.txt$/);
  assert.equal(await download.blob.text(), output.value);
  h.failCopy();
  await button(app, "一括コピー").click();
  assert.equal(h.active(), output);
  assert.equal(output.selectionEnd, output.value.length);
  h.failCopy(false);

  await button(app, "回答編集に戻る").click();
  quiz = byClass(app, "question");
  await button(quiz[2], "未学習").click();
  assert.equal(field(quiz[2], "input").value, nameAnswer);
  await button(app, "回答を終了する").click();
  await dialog.closeAs("finish");
  assert.equal(byClass(app, "result-correct").length, 3);

  await button(app, "章一覧へ").click();
  await byClass(app, "chapter-card")[2].click();
  await byClass(app, "set-card")[0].click();
  await write(field(byClass(app, "question")[2], "input"), "劉玄徳です");
  await button(app, "回答を終了する").click();
  await dialog.closeAs("finish");
  assert.equal(byClass(app, "result-correct").length, 1);

  await button(app, "章一覧へ").click();
  await byClass(app, "chapter-card")[4].click();
  await byClass(app, "set-card")[0].click();
  for (const [answer, result] of [
    ["答えは火計です。", "correct"],
    ["ひぜめ", "correct"],
    ["船に火をつけて攻撃した", "correct"],
    ["火攻め", "correct"],
    ["火をつけた船を突っ込ませた", "correct"],
    ["燃やした船を曹操の船団に向かわせた", "ai_review"],
    ["火計ではなく水攻め", "ai_review"]
  ]) {
    await write(field(byClass(app, "question")[8], "input"), answer);
    await button(app, "回答を終了する").click();
    await dialog.closeAs("finish");
    assert.equal(byClass(app, "result-" + result).length, 1);
    const text = field(byClass(app, "preview")[0], "textarea").value;
    assert(text.includes("攻撃方法 → " + answer));
    if (result === "ai_review") assert(text.includes("自動判定：要AI確認"));
    await button(app, "回答編集に戻る").click();
  }

  await button(app, "章一覧へ").click();
  await byClass(app, "chapter-card")[0].click();
  const themeSets = ["02", "03", "04"].map((id) => embedded.sets[chapterFile("01", id)]);
  assert.equal(Object.keys(embedded.sets).length, 26);
  assert.equal(byClass(app, "set-card").length, 4);
  for (const [index, set] of themeSets.entries()) {
    const card = byClass(app, "set-card")[index + 1];
    assert(card.textContent.includes(set.title));
    await card.click();
    const questions = byClass(app, "question");
    assert.equal(questions.length, 10);
    assert.deepEqual(questions.map((node) => byClass(node, "question-title")[0].textContent), set.questions.map((q) => q.prompt));
    const answer = questions[0].query((node) => node.tagName === "input" && node.value === "a");
    assert.equal(answer.checked, false);
    await check(answer);
    if (set.id === "02") {
      const roles = questions[3].all((node) => node.tagName === "select");
      for (const [i, value] of [..."abcabc"].entries()) await write(roles[i], value, "change");
      const timeline = questions[6];
      await timeline.all((node) => node.tagName === "button" && node.textContent === "↑")[1].click();
      await button(timeline, "この順番で確定").click();
    }
    if (set.id === "04") {
      const responses = questions[1].all((node) => node.tagName === "input");
      for (const checkbox of responses.filter((input) => ["a", "b", "c"].includes(input.value))) await check(checkbox);
      const generals = questions[3].all((node) => node.tagName === "select");
      for (const [i, value] of [..."bac"].entries()) await write(generals[i], value, "change");
    }
    if (set.id !== "03") {
      await button(app, "回答を終了する").click();
      await dialog.closeAs("finish");
      assert.equal(byClass(app, "result-correct").length, 3);
    }
    await byClass(app, "return-button")[0].click();
  }

  await byClass(app, "set-card")[2].click();
  quiz = byClass(app, "question");
  assert(quiz[0].query((node) => node.tagName === "input" && node.value === "a").checked);
  const sourceQuestion = themeSets[1].questions[7];
  assert.equal(field(quiz[7], "blockquote").textContent, sourceQuestion.passage.text);
  assert.equal(field(quiz[7], "figcaption").textContent, sourceQuestion.passage.attribution);
  const correctSourceChoice = (question) => question.query((node) => node.tagName === "input" && node.value === "a");
  await check(correctSourceChoice(quiz[7]));
  await write(field(quiz[4], "textarea"), "各地で信者を組織した。");
  const sourceMemo = "史料の意味を復習する。";
  await write(field(byClass(quiz[7], "memo-details")[0], "textarea"), sourceMemo);
  await button(app, "章一覧へ").click();
  await byClass(app, "guide-link")[0].click();
  await button(app, "ホームに戻る").click();
  await byClass(app, "chapter-card")[0].click();
  await byClass(app, "set-card")[2].click();
  quiz = byClass(app, "question");
  assert.equal(correctSourceChoice(quiz[7]).checked, true);
  assert.equal(field(byClass(quiz[7], "memo-details")[0], "textarea").value, sourceMemo);
  await button(app, "回答を終了する").click();
  await dialog.closeAs("finish");
  assert.equal(byClass(app, "result-correct").length, 2);
  assert.equal(byClass(app, "result-ai_written").length, 1);
  const sourceExport = field(byClass(app, "preview")[0], "textarea").value;
  const eighth = sourceExport.split("第8問｜単一選択")[1].split("第9問｜")[0];
  for (const item of [sourceQuestion.prompt, sourceQuestion.passage.text, sourceQuestion.passage.attribution,
    ...sourceQuestion.options.map((option) => option.label), sourceMemo, "自動判定：正解"]) {
    assert(eighth.includes(item));
  }
  await button(app, "一括コピー").click();
  assert.equal(h.readClipboard(), sourceExport);
  await button(app, "TXTを保存").click();
  assert.match(h.download().file, /^sangokushi_ch01_set03_\d{8}\.txt$/);
  assert.equal(await h.download().blob.text(), sourceExport);

  await button(app, "章一覧へ").click();
  await byClass(app, "chapter-card")[1].click();
  const chapterBack = byClass(app, "return-button")[0];
  assert(chapterBack.textContent.includes("章一覧へ戻る"));
  assert.equal(button(app, "章一覧へ"), undefined);
  await chapterBack.click();
  await byClass(app, "chapter-card")[1].click();
  assert.equal(byClass(app, "set-card").length, 4);
  for (const [index, title] of ["何進と十常侍", "董卓と反董卓連合", "遷都と董卓の最期"].entries()) {
    const card = byClass(app, "set-card")[index + 1];
    const set = embedded.sets[chapterFile("02", "0" + (index + 2))];
    assert(card.textContent.includes(title));
    await card.click();
    const questions = byClass(app, "question");
    assert.equal(questions.length, 10);
    assert.deepEqual(questions.map((node) => byClass(node, "question-title")[0].textContent), set.questions.map((q) => q.prompt));
    assert.deepEqual(questions.flatMap((node, i) => field(node, "textarea").parentElement.tagName === "fieldset" ? [i + 1] : []), [4, 10]);
    assert(byClass(app, "return-button")[0].textContent.includes("第二章の問題集へ戻る"));
    await byClass(app, "return-button")[0].click();
  }

  await byClass(app, "set-card")[1].click();
  quiz = byClass(app, "question");
  for (const option of quiz[2].all((node) => node.tagName === "input" && ["a", "c", "e"].includes(node.value))) {
    await check(option);
  }
  await write(field(quiz[7], "select"), "a", "change");
  for (const index of [1, 2, 3]) {
    await quiz[8].all((node) => node.tagName === "button" && node.textContent === "↑")[index].click();
  }
  await button(quiz[8], "この順番で確定").click();
  const memoForChapterTwo = "宮廷に呼び出した経緯を確認したい。";
  await write(field(byClass(quiz[7], "memo-details")[0], "textarea"), memoForChapterTwo);
  await write(quiz[3].query((node) => node.tagName === "textarea" && node.parentElement.tagName === "fieldset"), "蹇碩が何進の殺害を図った。");
  await button(app, "回答を終了する").click();
  await dialog.closeAs("finish");
  assert.equal(byClass(app, "result-correct").length, 3);
  assert.equal(byClass(app, "result-ai_written").length, 1);
  const chapterTwoExport = field(byClass(app, "preview")[0], "textarea").value;
  for (const expected of ["問題集02：何進と十常侍", "張譲", memoForChapterTwo, "蹇碩が何進の殺害を図った。", "参考解説：", embedded.instructions]) {
    assert(chapterTwoExport.includes(expected));
  }
  assert(byClass(app, "return-button")[0].textContent.includes("第二章の問題集へ戻る"));
  await byClass(app, "return-button")[0].click();
  assert.equal(byClass(app, "set-card").length, 4);
  assert.deepEqual(h.errors, []);
});

test("公開版はサブパスからデータを読み込み、新規セットをビルドなしで表示する", async (t) => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "data/chapters.json"), "utf8"));
  manifest[0].sets.push("05");
  const added = JSON.parse(fs.readFileSync(path.join(root, chapterFile("01")), "utf8"));
  added.id = "05";
  added.title = "追加セットの動作確認";
  added.questions[0].prompt = "編集済みの設問。一つ選んでください。";
  const served = [];
  let registeredFile = false;
  const prefix = "/project-name/";
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, "http://localhost").pathname;
    const asset = pathname.slice(prefix.length) || "index.html";
    served.push(asset);
    if (!pathname.startsWith(prefix) || !/^(index\.html|(?:css|js|data)\/[a-z0-9/.-]+)$/.test(asset)) {
      res.writeHead(404).end();
    } else if (asset === "data/chapters.json") {
      res.end(JSON.stringify(manifest));
    } else if (asset === chapterFile("01", "05")) {
      if (registeredFile) res.end(JSON.stringify(added));
      else res.writeHead(404).end();
    } else {
      try { res.end(fs.readFileSync(path.join(root, asset))); }
      catch { res.writeHead(404).end(); }
    }
  });
  t.after(() => server.close());
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseURI = "http://127.0.0.1:" + server.address().port + prefix;
  const index = await (await fetch(baseURI)).text();
  const scripts = await Promise.all([...index.matchAll(/<script defer src="([^"]+)"/g)].map(async ([, src]) => {
    const response = await fetch(new URL(src, baseURI));
    assert(response.ok);
    return response.text();
  }));
  const cssUrl = index.match(/<link rel="stylesheet" href="([^"]+)"/)[1];
  assert((await fetch(new URL(cssUrl, baseURI))).ok);

  const h = harness({ baseURI, read: fetch });
  await h.run(scripts);
  const { app } = h;
  assert(!served.some((asset) => asset.includes("/set")));
  await byClass(app, "guide-link")[0].click();
  assert.equal(byClass(app, "guide-step").length, 7);
  assert(!served.some((asset) => asset.includes("/set")));
  await button(app, "ホームに戻る").click();
  await byClass(app, "chapter-card")[0].click();
  assert.equal(byClass(app, "set-card").length, 4);
  assert.equal(h.errors.length, 1);
  registeredFile = true;
  await button(app, "再読み込み").click();
  assert.equal(byClass(app, "set-card").length, 5);
  assert(!served.includes(chapterFile("02")));
  await byClass(app, "set-card")[4].click();
  assert.equal(byClass(app, "question-title")[0].textContent, added.questions[0].prompt);
  await check(field(byClass(app, "question")[0], "input"));
  await byClass(app, "return-button")[0].click();
  await byClass(app, "set-card")[0].click();
  assert.equal(field(byClass(app, "question")[0], "input").checked, false);
  await byClass(app, "return-button")[0].click();
  await byClass(app, "set-card")[4].click();
  assert.equal(field(byClass(app, "question")[0], "input").checked, true);
});

test("EXのプレビューから作成画面に戻れ、出題順と正解を保ったまま共有できる", async () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const scripts = [...html.matchAll(/<script defer src="\.\/([^"]+)"/g)]
    .map(([, src]) => fs.readFileSync(path.join(root, src), "utf8"));
  const data = execFileSync("python3", ["-c", "from scripts.build import read_data; import json; print(json.dumps(read_data()))"],
    { cwd: root, encoding: "utf8" });
  const storage = new Map();
  const load = async () => {
    const h = harness({ baseURI: "file:///sangokuizu.html", data, storage });
    await h.run(scripts);
    await byClass(h.app, "ex-entry")[0].click();
    return h;
  };

  const h = await load();
  const { app } = h;
  await button(app, "問題集を作る").click();
  await button(app, "入力例を入れる").click();
  assert.equal(byClass(app, "ex-progress")[0].textContent, "入力完了 5／5問");
  const order = byClass(app, "ex-editor-question")[3];
  const firstRow = byClass(order, "sort-row")[0];
  await button(firstRow, "↓").click();
  const shown = byClass(order, "sort-label").map(node => node.textContent.slice(2));
  await button(app, "プレビュー").click();
  const preview = byClass(app, "question");
  assert.equal(preview.length, 5);
  assert.deepEqual(byClass(preview[3], "sort-label").map(node => node.textContent.slice(3)), shown);
  await check(field(preview[0], "input"));
  await button(app, "作成画面へ戻る").click();

  await button(app, "問題集ファイルを保存").click();
  const json = await h.download().blob.text();
  const emitted = JSON.parse(json);
  const timeline = emitted.questions[3];
  assert.deepEqual(timeline.options, shown);
  assert.deepEqual(timeline.answer.map(n => timeline.options[n - 1]), ["黄巾の乱", "官渡の戦い", "赤壁の戦い"]);
  await button(app, "EXに追加").click();
  await button(app, "問題を解く").click();
  assert.equal(field(byClass(app, "question")[0], "input").checked, false);

  await check(field(byClass(app, "question")[0], "input"));
  await byClass(app, "return-button")[0].click();
  await button(app, "編集").click();
  assert.equal(byClass(app, "ex-progress")[0].textContent, "入力完了 5／5問");
  const title = field(byClass(app, "ex-editor-fields")[0], "input");
  assert.equal(title.value, emitted.title);
  await write(title, "修正版");
  const firstQuestion = byClass(app, "ex-editor-question")[0];
  await write(field(firstQuestion, "textarea"), "修正した問題文");
  await button(app, "プレビュー").click();
  assert.equal(byClass(app, "question-title")[0].textContent, "修正した問題文");
  await button(app, "作成画面へ戻る").click();
  await button(app, "変更を保存").click();
  assert.equal(byClass(app, "ex-card").length, 1);
  await button(app, "問題を解く").click();
  assert.equal(field(byClass(app, "question")[0], "input").checked, false);

  const reloaded = await load();
  assert.equal(byClass(reloaded.app, "ex-card").length, 1);
  assert.match(byClass(reloaded.app, "ex-card")[0].textContent, /修正版/);
  const upload = reloaded.app.query(node => node.type === "file");
  upload.files = [{ size: json.length, text: async () => json }];
  await upload.fire("change");
  const cards = byClass(reloaded.app, "ex-card");
  assert.equal(cards.length, 2);
  assert.match(cards[0].textContent, /取り込み/);
  assert.match(cards[1].textContent, /自作/);
  assert.equal(button(cards[0], "編集"), undefined);
  assert(button(cards[1], "編集"));
});
