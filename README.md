# 三国志 百問百考

後漢末期から208年の赤壁の戦いまでを扱う学習用Webアプリです。本編は5章・26セット・260問です。章、問題集の順に選ぶと、10問を一覧で回答できます。章一覧の「EX」では、追加問題集を作成したり、共有されたJSONを取り込んで解いたりできます。

## 開発・管理

| パス | 役割 |
| --- | --- |
| `index.html`、`css/style.css` | 画面の土台とスタイル |
| `js/app.js` | 章選択、問題集一覧、回答画面、結果画面 |
| `js/catalog.js` | 章一覧と問題集の取得 |
| `js/ex.js`、`js/ex-editor.js` | EXの一覧・取り込み・保存・問題集エディター |
| `js/quiz.js`、`js/grading.js`、`js/export.js` | 回答管理、客観問題の採点、提出用テキスト |
| `data/chapters.json` | 章の表示情報と、公開する問題集ID |
| `data/chapterXX/setYY.json` | 問題集1セット分の題名・出題範囲・10問 |
| `data/ai-instructions.txt` | 共通AI分析指示文 |
| `scripts/build.py` | データの検証と配布用HTMLの生成 |
| [仕様書](docs/SPEC.md) ・ [問題作成ルール](docs/QUESTION_GUIDELINES.md) | アプリ仕様、追加テーマ候補、データ形式と出題ルール |

### 手元で確認する

このフォルダで下記を実行し、ブラウザで `http://localhost:8000/` を開きます。開発用の `index.html` は、同じサイト内にあるJSONとTXTを読み込みます。

```sh
python3 -m http.server 8000
```

### 問題集を追加する

たとえば第一章の問題集02を追加するときは、次の2ファイルを扱います。

1. `data/chapter01/set02.json` を作ります。同じ章の `set01.json` を参考に、`id` を `"02"`、`chapterId` を `"01"`、`version` を `1` とし、題名・出題範囲・10問を入力します。
2. `data/chapters.json` の第一章の `sets` を `["01", "02"]` にします。この配列が章内での表示順です。
3. `python3 scripts/build.py --check` でデータを確認します。開発サーバーやGitHub Pagesは、更新したファイルをそのまま読み込みます。

既存問題の文面、選択肢、正解、解説、史料を直すときは、対象の `setYY.json` を編集します。出題順は、そのファイルの `questions` 配列内で問題オブジェクトを動かして決めます。問題や選択肢のIDは、表示順を変えても維持します。問題内容や並びを変更したときは、対象セットの `version` を更新します。

**AIに渡すファイル**  
既存セットの修正は、対象の `setYY.json` と [問題作成ルール](docs/QUESTION_GUIDELINES.md) で進められます。新規セットの登録も頼む場合は、対象章の情報が入った `data/chapters.json` を添えます。

## GitHub Pagesで公開する

ZIPを展開し、`index.html` が新規または既存リポジトリの公開ブランチのルートになるよう、中身を登録します。`.nojekyll` も含めます。GitHubの **Settings → Pages** で **Deploy from a branch** を選択し、登録したブランチ（通常は `main`）の **/(root)** を指定します。公開URLはPagesの設定画面に表示されます。[GitHub Docs](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

各章・問題集のJSONと共通AI指示は、公開した静的ファイルから取得します。リポジトリ名を含むURLでも相対パスで動作します。

## 単一HTMLを配布する

配布版を作るときは、Python 3で次を実行します。

```sh
python3 scripts/build.py
```

生成先は `dist/sangokushi_hyakumon_hyakukou.html` です。ファイルをブラウザで開くだけで使えます。変更は分離したソースとデータに加え、配布ファイルを更新するときに生成します。

## 動作確認

```sh
python3 scripts/build.py --check
node --test tests/app.test.cjs
```

テストはNode.js 22以降とPython 3の標準機能を使います。公開版のHTTP読み込み、単一HTML版のオフライン読み込み、章内のセット追加、回答・採点・書き出しを確認できます。
