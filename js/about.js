"use strict";

const APP_VERSION = "1.1.0";
const CREATOR_X = "https://x.com/obakepr";
const CREATOR_YOUTUBE = "https://www.youtube.com/@obakepr";
const STREAM_CREDIT = "題名：三国志 百問百考\n制作：おばP　" + CREATOR_X;

const ABOUT_INTRO = [
  "「三国志 百問百考」は、三国志の人物や出来事、歴史の流れについて、楽しみながら自分の理解を確認するための学習アプリです。",
  "自分自身が三国志を学ぶ中で、こういうものがあったらいいなと思ったことが、制作のきっかけです。",
  "さくさく解ける問題、ちょっと考える問題、自分が歴史をどう理解しているのかを言葉にする問題など、遊びながら復習できるように作っています。",
  "また、回答結果をAIに読み込ませることで、自分の回答に対する解説や、さらに詳しい知識を得られるようにしました。",
  "これまで学んだことを見直すきっかけに、そして、新しいことを知るきっかけになれば幸いです。",
  "これから三国志を知りたい方、今まさに勉強中の方、そして、すでにばっちり詳しい方にも、それぞれの形で楽しんでいただけたらうれしいです！"
];

const ABOUT_WELCOME = [
  "個人での学習はもちろん、配信や動画などでも、ぜひご自由にお楽しみください！",
  "クレジットやリンクの掲載は任意ですが、掲載していただけると個人的にめちゃくちゃうれしいです！",
  "また、配信や動画などでご利用いただいた際には、ご報告いただけると勝手に喜びます！ 見に行きます！",
  "三国志を勉強中の初心者が、自分のために作ったアプリでもありますので、どうぞお手柔らかにお願いいたします。",
  "問題や解説の不備、アプリの不具合などがありましたら、お気軽に教えてください！"
];

const ABOUT_TEAM = [
  ["👻", "おばP（おばけプロデューサー）", "企画・原案・学習設計・問題内容の確認", [["X（Twitter）", CREATOR_X, "x"], ["YouTube", CREATOR_YOUTUBE, "video"], ["おばけの開発室", "https://obakepr.github.io/", "ghost"]]],
  ["💬", "ChatGPT（ちゃっぴー）", "共同企画・問題作成・解説作成・史料調査支援"],
  ["</>", "OpenAI Codex（コーデックん）", "アプリ開発・機能実装・問題データ管理"]
];

const ABOUT_SOURCES = [
  ["主な参照・確認対象史料", [
    "陳寿『三国志』（魏書・蜀書・呉書）― 人物や出来事、勢力の動きをたどる中心史料。",
    "裴松之『三国志注』― 本文を補う逸話や、史料間で異なる記述を扱うための注釈。",
    "范曄『後漢書』― 後漢末期の政治や黄巾の乱を扱う史料。",
    "房玄齢ら『晋書』― 司馬懿の字（あざな）の出典。"
  ]],
  ["裴松之注に引用された史料", [
    "『江表伝』『呉書』― 孫堅や孫策に関する伝承・異伝。",
    "『英雄記』『典略』『魏略』『趙雲別伝』『世語』― 群雄の動きや人物の逸話に関する補足・異伝。"
  ]],
  ["比較資料", ["『三国志演義』― 正史の記録と創作上の描写を区別するための比較資料。"]]
];

function renderHomeCredits() {
  const panel = element("section", "home-credits");
  const credit = element("div");
  credit.append(element("h2", "", "三国志 百問百考"),
    element("p", "", "企画・制作：おばP × ChatGPT"), element("p", "", "開発協力：OpenAI Codex"));
  credit.append(element("p", "small", "バージョン " + APP_VERSION));
  panel.append(credit, button("このアプリについて・利用ガイド", renderAbout));
  return panel;
}

function aboutSection(title, paragraphs = []) {
  const section = element("section", "panel about-section");
  section.append(element("h2", "", title), ...paragraphs.map(text => element("p", "", text)));
  return section;
}

function aboutList(items) {
  const list = element("ul");
  list.append(...items.map(item => element("li", "", item)));
  return list;
}

function renderAbout() {
  document.title = "このアプリについて・利用ガイド｜三国志 百問百考";
  const page = element("div", "narrow page about-page");
  const intro = element("header", "about-intro");
  const heading = element("h1", "page-title", "このアプリについて");
  intro.append(element("p", "page-kicker", "三国志 百問百考"), heading,
    ...ABOUT_INTRO.map(text => element("p", "", text)));

  const team = aboutSection("制作クレジット / Credits");
  const cards = element("div", "about-team");
  for (const [symbol, name, role, profiles = []] of ABOUT_TEAM) {
    const card = element("article", "about-person");
    const icon = element("span", "about-icon", symbol);
    aria(icon, "hidden", "true");
    card.append(icon, element("h3", "", name), element("p", "", role));
    if (profiles.length) {
      const links = element("div", "actions");
      for (const [label, url, mark] of profiles) {
        const link = element("a", "about-profile-link");
        const icon = element("span", "about-profile-icon " + mark, mark === "x" ? "𝕏" : "");
        aria(icon, "hidden", "true");
        link.append(icon, label);
        link.href = url;
        links.append(link);
      }
      card.append(links);
    }
    cards.append(card);
  }
  team.append(cards, element("p", "about-ai", "本アプリは、生成AIの協力を得ながら制作した個人制作の非公式学習アプリです。"));

  const usage = aboutSection("配信・動画での利用ガイド");
  usage.append(aboutList([
    "個人での学習、ライブ配信、動画での利用は自由です。",
    "収益化されている配信や動画でもご利用いただけます。",
    "視聴者や友人と一緒に問題を解くことも自由です。",
    "事前の利用許可や申請は必要ありません。",
    "クレジットの掲載や利用報告は任意です。"
  ]), element("p", "", "ただし、アプリ本体や本編の収録問題集の無断販売・再配布、自作発言はご遠慮ください。"),
    element("p", "", "EXで自作した問題集は、JSONファイルとして共有できます。"));

  const credit = aboutSection("配信用クレジット");
  const copyText = element("textarea", "about-copy");
  copyText.rows = 2;
  copyText.readOnly = true;
  copyText.value = STREAM_CREDIT;
  aria(copyText, "label", "配信用クレジット");
  const notice = element("span", "small");
  notice.setAttribute("role", "status");
  const actions = element("div", "actions");
  actions.append(button("クレジットをコピー", async () => {
    try {
      await navigator.clipboard.writeText(STREAM_CREDIT);
      notice.textContent = "コピーしました";
    } catch {
      copyText.focus();
      copyText.select();
      copyText.setSelectionRange(0, STREAM_CREDIT.length);
      let copied = false;
      try { copied = document.execCommand("copy"); } catch { /* 選択範囲を保持する */ }
      notice.textContent = copied ? "コピーしました" : "選択したクレジットを端末の操作でコピーできます。";
    }
  }, "button primary"), notice);
  credit.append(copyText, actions);

  const sources = aboutSection("参考文献・史料について", [
    "本アプリは、正史『三国志』を中心として、後漢末期から赤壁の戦いまでの歴史を取り扱っています。",
    "以下は問題データの出典欄に記載した文献です。出典欄への記載は、原文を直接確認したことを示すものではありません。"
  ]);
  for (const [title, items] of ABOUT_SOURCES) sources.append(element("h3", "", title), aboutList(items));
  sources.append(element("p", "small", "史料によって記述が異なる場合があります。また、問題や解説の制作には生成AIを使用しているため、内容に誤りが含まれている可能性があります。"));

  page.append(button("← トップページへ戻る", () => renderHome(), "button guide-back"), intro, team,
    aboutSection("ご利用いただく皆さまへ", ABOUT_WELCOME), usage, credit, sources,
    button("トップページへ戻る", () => renderHome()));
  mount(page, heading);
}
