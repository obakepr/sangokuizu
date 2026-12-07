"use strict";

const EX_AI_INSTRUCTIONS = `三国志 百問百考｜復習問題を作るためのAI用テンプレート

「三国志 百問百考」のEXに取り込める問題集を作ってください。利用者の希望に合わせて、次のどちらかで作ります。

- 復習の場合は、このチャットにある回答結果やフィードバックを使う。見当たらなければ、先にどちらかを貼ってもらう。
- テーマ指定の場合は、指定された人物・出来事などに沿って出題する。回答結果やフィードバックは不要。
- 問題数の指定がなければ5問にする。難しさの指定がなければ、背景が分かる基本問題を中心にする。

【復習問題の作り方】
- 間違えたこと、迷ったこと、学習メモに残した疑問を優先する。未回答を知識不足と決めつけない。
- 元の問題集の範囲と難易度を目安に、基本を振り返れる問題にする。細かな人名や地名を新しく覚えさせる問題に置き換えない。
- 必要な人物名や背景は問題文に入れる。別の設問を読むだけで、聞かれた事実がそのまま分かる構成は避ける。
- 短い参考解説を各問につける。史料が分かる場合は source に記入し、不明なら空文字にする。正史と演義を区別し、曖昧な説を正解として断定しない。
- 個人の回答や学習メモは出題内容の参考にし、共有する問題集にそのまま転載しない。

【EXの形式】
- format は "sangokuizu-ex-1" に固定。title は必須、author と description は任意。questions の件数は 3・5・10・15・20 のいずれか。
- 各問は type と prompt が必須。reference は参考解説、source は出典。下の5形式から必要なものを選ぶ。全形式を使う必要はない。
- single（単一選択）と multi（複数選択）の options は2～12件の異なる文字列。answer は選択肢の上から数えた1始まりの整数の配列。single は1件、multi は該当する番号をすべて入れる。multi の問題文には「すべて選んでください」と書く。
- tf（○×）の options は ["○ 正しい", "× 誤り"] に固定。answer は [1] または [2]。
- order（並べ替え）の options は初期表示順で、2～12件の異なる項目。answer は正しい並びになるよう、options の番号を全件並べる。たとえば options が「赤壁、黄巾、官渡」なら answer は [2, 3, 1]。
- essay（自由記述）は options と answer を省略する。reference には、短い回答でも評価できる観点を書く。
- 出力前に、選択肢を並べた後の番号と正解が一致することを確認する。UTF-8の .json ファイルを1つ出力する。ファイルを添付できない場合は、コピーして保存できる完成JSONをコードブロックに1つだけ出す。

【正しい入力例】下の設問は形式見本です。利用者が頼んだ内容に合わせて作り直してください。

{
  "format": "sangokuizu-ex-1",
  "title": "復習サンプル｜後漢末期から赤壁まで",
  "author": "",
  "description": "EXの5つの出題形式を試せる例題です。",
  "questions": [
    {
      "type": "single",
      "prompt": "189年、董卓によって皇帝に立てられた劉協は、一般に何と呼ばれていますか？",
      "options": ["霊帝", "献帝", "桓帝"],
      "answer": [2],
      "reference": "劉協は献帝です。董卓が少帝を廃した後に即位しました。",
      "source": "『後漢書』献帝紀"
    },
    {
      "type": "multi",
      "prompt": "官渡の戦いで、互いに対立した二つの陣営を率いた人物をすべて選んでください。",
      "options": ["曹操", "孫策", "袁紹", "董卓"],
      "answer": [1, 3],
      "reference": "官渡の戦いでは、曹操と袁紹の勢力が戦いました。",
      "source": "『三国志』魏書・武帝紀"
    },
    {
      "type": "tf",
      "prompt": "孫権は、兄の孫策が築いた勢力を引き継いだ。",
      "options": ["○ 正しい", "× 誤り"],
      "answer": [1],
      "reference": "200年に孫策が亡くなり、孫権が後を継ぎました。",
      "source": "『三国志』呉書・呉主伝"
    },
    {
      "type": "order",
      "prompt": "次の出来事を、古いものから順番に並べてください。",
      "options": ["赤壁の戦い", "黄巾の乱", "官渡の戦い"],
      "answer": [2, 3, 1],
      "reference": "黄巾の乱（184年）、官渡の戦い（200年）、赤壁の戦い（208年）の順です。",
      "source": "『後漢書』霊帝紀、『三国志』魏書・武帝紀"
    },
    {
      "type": "essay",
      "prompt": "曹操が献帝を迎え入れたことには、どんな政治的な意味があったでしょうか。思い当たることを一つ書いてください。",
      "reference": "後漢の朝廷を支える立場を得て、朝廷の権威を背景にほかの諸侯への働きかけを進められました。このような意味を一つ説明できていれば評価してください。",
      "source": "『三国志』魏書・武帝紀・荀彧伝"
    }
  ]
}
`;

function exAiStep(number, title, ...content) {
  const step = element("li");
  const marker = element("span", "ex-ai-step-number", String(number));
  aria(marker, "hidden", "true");
  const body = element("div");
  body.append(element("h2", "", title), ...content);
  step.append(marker, body);
  return step;
}

function renderExAiGuide(openFilePicker) {
  const guide = element("details", "ex-ai-guide");
  const steps = element("ol");
  const actions = element("div", "actions");
  const notice = element("p", "small");
  notice.setAttribute("role", "status");

  const manual = element("details", "ex-ai-manual");
  manual.append(element("summary", "", "指示書の中身を見る"));
  const instructions = element("textarea");
  instructions.rows = 7;
  instructions.readOnly = true;
  instructions.value = EX_AI_INSTRUCTIONS;
  aria(instructions, "label", "AIに渡す指示書");
  manual.append(instructions);

  const download = element("a", "button", "指示書をダウンロード（TXT）");
  download.href = "data:text/plain;charset=utf-8," + encodeURIComponent(EX_AI_INSTRUCTIONS);
  download.download = "sangokushi-ex-ai-instructions.txt";
  actions.append(button("指示をコピー", async () => {
    try {
      await navigator.clipboard.writeText(EX_AI_INSTRUCTIONS);
      notice.textContent = "指示書をコピーしました。";
    } catch {
      manual.open = true;
      instructions.focus();
      instructions.select();
      let copied = false;
      try { copied = document.execCommand("copy"); } catch { /* 手動でコピーできるよう選択を保持 */ }
      notice.textContent = copied ? "指示書をコピーしました。" : "選択した指示書を端末の操作でコピーしてください。";
    }
  }, "button primary"), download);

  steps.append(
    exAiStep(1, "AIに渡す指示書を用意する", actions, notice, manual),
    exAiStep(2, "ChatGPTなどに、ほしい問題を伝える",
      element("p", "", "コピーした指示書をAIのチャットに貼り付けるか、保存したTXTを添付してください。そのあと、テーマ・難しさ・問題数を伝えます。"),
      element("p", "ex-ai-example", "復習するなら、フィードバックをもらったチャットで「間違えたところから、やさしめの問題を5問作って」と頼みます。"),
      element("p", "ex-ai-example", "好きなテーマなら、新しいチャットで「赤壁の戦いについて、選択式で3問作って」と頼めます。"),
      element("p", "small", "問題数は" + EX_LENGTHS.join("・") + "問から選べます。")),
    exAiStep(3, "受け取ったJSONをEXに取り込む",
      element("p", "", "AIが作ったファイル（.json）を保存し、「問題集を取り込む」から選んでください。"),
      element("p", "small", "AIがJSONを文章で返したときは、JSON部分をコピーし、テキストエディターで末尾が .json のファイルとして保存してください。"),
      button("問題集を取り込む", openFilePicker))
  );
  guide.append(element("summary", "", "AIに問題を作ってもらう"), steps);
  return guide;
}
