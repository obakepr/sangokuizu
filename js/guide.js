"use strict";

// 使い方ガイドの文章と、操作画面を簡略化した図解。
const GUIDE_STEPS = [
  {
    title: "学びたい章を選ぶ",
    paragraphs: ["後漢末期から赤壁の戦いまで、好きな時代を選びましょう。章を順番に進める必要はありません。"],
    screen: "章を選ぶ",
    rows: [
      ["selected", "第一章　後漢の衰退と黄巾の乱", "→"],
      ["row", "第二章　董卓の台頭と滅亡", "→"],
      ["note", "学びたい章のカードを選ぶ"]
    ]
  },
  {
    title: "問題集を選ぶ",
    paragraphs: ["幅広く復習したいときは総合問題。特定の人物や出来事について学びたいときは、テーマ別問題集を選びましょう。"],
    screen: "問題集を選ぶ",
    rows: [
      ["row", "後漢末期・総合問題", "→"],
      ["selected", "宦官・外戚・党錮の禁", "→"],
      ["row", "張角と黄巾の乱", "→"]
    ]
  },
  {
    title: "10問に回答する",
    paragraphs: [
      "一つの問題集には10問が収録されています。選択式、組み合わせ、並べ替え、記述式などで歴史の知識を確認できます。",
      "好きな順番で回答できます。記述式は短くても大丈夫です。「分からない」「未学習」も選べます。"
    ],
    screen: "回答画面",
    rows: [
      ["label", "第1問　単一選択"],
      ["selected", "◉ 朝廷側"],
      ["row", "○ 黄巾側"],
      ["label", "第2問　自由記述"],
      ["input", "外戚と宦官の間で権力争いがあった。"]
    ]
  },
  {
    title: "気になることを学習メモに書く",
    paragraphs: [
      "問題ごとの「学習メモ」を開き、疑問や回答に迷った理由、もっと知りたいことを書いておきましょう。",
      "メモは正式な回答と別に記録され、外部AIに渡すデータにも含まれます。例えば、こんなメモを残せます。"
    ],
    examples: [
      "この人物は、なぜこのような行動を取ったのだろう？",
      "二つの選択肢で迷った。",
      "ゲームでは違う描かれ方をしていた気がする。",
      "この出来事について、もっと詳しく知りたい。"
    ],
    screen: "各問題の下にあるメモ欄",
    rows: [
      ["selected", "▾ 学習メモ", "入力済み"],
      ["input", "呂強は宦官なのに、なぜ党人の赦免を勧めたのだろう？"]
    ]
  },
  {
    title: "回答結果を確認する",
    paragraphs: [
      "「回答を終了する」を押すと結果を確認できます。選択式などの客観問題は、アプリ内で正誤や解説を確認できます。",
      "記述式は、外部AIに回答を渡して評価や解説を受けられます。結果を見ながら、自分が理解していたことと、これから学びたいことを振り返りましょう。"
    ],
    screen: "回答結果",
    rows: [
      ["row", "第1問　単一選択", "正解"],
      ["note", "▸ 正解と解説を表示"],
      ["review", "第2問　自由記述", "AIによる記述評価"],
      ["note", "▸ 参考解説を表示"]
    ]
  },
  {
    title: "回答を書き出す",
    paragraphs: [
      "回答結果の「AIに提出する」欄で、「一括コピー」か「TXTを保存」を選びます。",
      "書き出されるデータには、問題文、回答、学習メモ、AIへの解説依頼文などが含まれます。「提出用テキストを確認」で内容を読めます。"
    ],
    screen: "AIに提出する",
    rows: [
      ["buttons", "一括コピー", "TXTを保存"],
      ["label", "▾ 提出用テキストを確認"],
      ["input", "第1問｜単一選択\n設問・回答・学習メモ\n【AIへの回答分析・解説依頼】"]
    ]
  },
  {
    title: "AIと一緒に復習する",
    paragraphs: [
      "ChatGPTなど、普段利用している生成AIを開きましょう。コピーした回答データを貼り付けるか、保存したTXTファイルを添付して送信します。",
      "解説依頼文も含まれているので、基本的には追加の指示を書かずに送れます。"
    ],
    examples: [
      "各問題の正解や間違いについての解説",
      "記述式の回答内容についての評価",
      "人物や出来事の歴史的な背景",
      "学習メモに書いた疑問への回答",
      "自分が理解できていることの確認",
      "次に学ぶとよい人物や出来事の提案"
    ],
    notes: [
      "AIの回答には誤りが含まれる場合もあります。気になった内容は、史料や書籍などでも確認しましょう。",
      "外部AIの利用条件や利用制限は、各サービスによって異なります。"
    ],
    screen: "外部AIで答え合わせ",
    rows: [
      ["input", "回答データを貼り付ける\nまたはTXTを添付する"],
      ["flow", "↓ 送信"],
      ["selected", "解説を受け取る"],
      ["note", "回答の評価・背景の説明・メモへの回答"]
    ]
  }
];

const GUIDE_VALUES = [
  ["◎", "暗記だけではない", "出来事の背景や人物同士の関係も学びます。"],
  ["✎", "短い回答でも大丈夫", "知っていることを、自分の言葉で書きましょう。"],
  ["？", "疑問も大切な学び", "分からなかったことや気になったことは、学習メモに残しましょう。"],
  ["↺", "何度でも学べる", "好きな問題集を繰り返し復習しましょう。"]
];

function guideDiagram(step) {
  const figure = element("figure", "guide-diagram");
  figure.append(element("figcaption", "", step.screen));
  for (const [kind, text, detail] of step.rows) {
    const row = element("div", "guide-demo-" + kind);
    row.append(element("span", "", text));
    if (detail) row.append(element("span", "", detail));
    figure.append(row);
  }
  return figure;
}

function renderGuide() {
  document.title = "使い方ガイド｜三国志 百問百考";
  const page = element("div", "wrap page guide-page");
  const header = element("header", "guide-header");
  const heading = element("h1", "page-title", "使い方ガイド");
  const lead = element("p", "guide-lead");
  lead.append(element("span", "", "思い出す。"), " ", element("span", "", "つなげる。"), " ",
    element("span", "", "説明する。"), " ", element("span", "", "掘り下げる。"));
  const back = () => renderHome();
  page.append(button("ホームに戻る", back, "button guide-back"));
  header.append(
    element("p", "page-kicker", "三国志 百問百考"),
    heading,
    lead,
    element("p", "", "知っていることから、三国志の歴史をもっと深く学ぼう。")
  );
  page.append(header);

  const steps = element("div", "guide-steps");
  for (const [index, step] of GUIDE_STEPS.entries()) {
    const card = element("section", "guide-step");
    const body = element("div", "guide-step-body");
    const h2 = element("h2");
    h2.append(element("span", "guide-step-number", "STEP " + String(index + 1).padStart(2, "0")), element("span", "", step.title));
    body.append(h2);
    for (const paragraph of step.paragraphs) body.append(element("p", "", paragraph));
    if (step.examples) {
      const examples = element("ul");
      for (const example of step.examples) examples.append(element("li", "", example));
      body.append(examples);
    }
    for (const note of step.notes || []) body.append(element("p", "small", note));
    card.append(body, guideDiagram(step));
    steps.append(card);
  }
  page.append(steps);

  const settings = element("section", "panel guide-settings");
  const modes = Object.values(ANALYSIS_MODES).map((mode) => mode.label).join("・");
  settings.append(
    element("h2", "", "AIへの解説依頼設定（任意）"),
    element("p", "", "回答結果の「AIへの解説依頼設定（任意）」を開くと、「解説方針」から " + modes + " を選べます。"),
    element("p", "", "「今回特に聞きたいこと」に質問を書くと、選んだ解説方針と一緒に提出用テキストに反映されます。")
  );

  const values = element("section", "guide-values");
  const valueCards = element("div", "guide-value-grid");
  for (const [symbol, title, text] of GUIDE_VALUES) {
    const card = element("div", "panel guide-value");
    const icon = element("span", "guide-value-icon", symbol);
    aria(icon, "hidden", "true");
    card.append(icon, element("h3", "", title), element("p", "", text));
    valueCards.append(card);
  }
  values.append(element("h2", "", "このアプリで大切にしていること"), valueCards);

  const closing = element("footer", "guide-closing");
  closing.append(
    element("p", "", "すべてを知っている必要はありません。"),
    element("p", "", "知っていることを確認し、知らなかったことを学ぶ。"),
    element("p", "", "その繰り返しを楽しむためのアプリです。"),
    button("ホームに戻る", back, "button primary")
  );
  page.append(settings, values, closing);
  mount(page, heading);
}
