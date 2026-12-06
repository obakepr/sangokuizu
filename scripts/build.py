#!/usr/bin/env python3
"""公開用データの検証と、オフライン配布用HTMLの生成。Python標準ライブラリのみ。"""
import argparse
import json
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "dist" / "sangokushi_hyakumon_hyakukou.html"
BALANCE = {"basic": 4, "relations": 2, "written": 3, "deep": 1}
SELECT = {"single", "tf", "multi"}
MAPPED = {"bank", "fill", "match", "classify"}
WRITTEN = {"short", "essay", "causal", "compare", "correctText", "source"}
NUMBER = re.compile(r"(0[1-9]|[1-9][0-9])")
ID = re.compile(r"[a-z][a-z0-9-]*")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def nonempty(value):
    return isinstance(value, str) and bool(value.strip())


def read_json(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def check_text(data, names):
    require(isinstance(data, dict), "JSONオブジェクトが必要です。")
    for name in names:
        require(nonempty(data.get(name)), f"{name} に文字列を指定してください。")


def read_ids(rows, kind, minimum=1):
    require(isinstance(rows, list) and len(rows) >= minimum, f"{kind}を{minimum}件以上指定してください。")
    ids = []
    for row in rows:
        check_text(row, ("id", "label"))
        require(ID.fullmatch(row["id"]), f"{kind}の無効なID {row['id']}")
        ids.append(row["id"])
    require(len(set(ids)) == len(ids), f"{kind}のIDが重複しています。")
    return set(ids)


def check_question(question):
    check_text(question, ("id", "type", "category", "prompt", "reference", "sourceBasis", "sourceRefs"))
    qid, kind, category = (question[key] for key in ("id", "type", "category"))
    require(ID.fullmatch(qid), "問題IDには英小文字・数字・ハイフンを使ってください。")
    require(kind in SELECT | MAPPED | WRITTEN | {"order"}, f"未対応の出題形式 {kind}")
    require(category in BALANCE, f"未定義の出題区分 {category}")
    if category != "deep":
        require((kind in WRITTEN) == (category == "written"),
                "自由記述には written、客観問題には basic または relations を指定してください。")

    if "passage" in question or kind == "source":
        check_text(question.get("passage"), ("text", "attribution"))

    answer = question.get("correctAnswer")
    options = question.get("options")
    items = question.get("items")
    unique = question.get("unique", False)
    unordered = question.get("unordered", False)
    require(type(unique) is bool and type(unordered) is bool, "unique と unordered は真偽値で指定してください。")
    if unordered:
        require(kind in {"bank", "match", "classify"} and unique and isinstance(options, list),
                "順不同には共有の選択肢と unique: true が必要です。")
        require(isinstance(items, list) and all(isinstance(item, dict) and "options" not in item for item in items),
                "順不同には項目ごとの選択肢を指定できません。")

    if kind in WRITTEN:
        require("correctAnswer" not in question, "記述式には自動採点の正解を指定しません。")
    elif kind in SELECT:
        option_ids = read_ids(options, "選択肢", 2)
        if kind == "multi":
            require("すべて選んでください" in question["prompt"],
                    "複数選択の問題文に「すべて選んでください」と明記してください。")
            require(isinstance(answer, list) and bool(answer) and all(isinstance(value, str) and value in option_ids for value in answer)
                    and len(set(answer)) == len(answer), "複数選択の正解IDが無効か、重複しています。")
        else:
            require(isinstance(answer, str) and answer in option_ids, "正解は選択肢のIDを指定してください。")
            if kind == "tf":
                require(len(option_ids) == 2, "○×の選択肢は2件です。")
    elif kind == "order":
        item_ids = read_ids(items, "並べ替え項目", 2)
        require(isinstance(answer, list) and len(answer) == len(item_ids) and
                all(isinstance(value, str) for value in answer) and set(answer) == item_ids,
                "正解には全項目のIDを順番に並べてください。")
    else:
        item_ids = read_ids(items, "項目")
        require(isinstance(answer, dict) and set(answer) == item_ids, "各項目のIDに正解を対応させてください。")
        shared = read_ids(options, "共通選択肢", 2) if options is not None else set()
        for item in items:
            value = answer[item["id"]]
            if kind == "fill":
                require(isinstance(value, list) and bool(value) and all(nonempty(alias) for alias in value),
                        "入力穴埋めには正解と受け付ける表記を文字列配列で指定してください。")
            else:
                allowed = read_ids(item["options"], "項目別の選択肢", 2) if "options" in item else shared
                require(isinstance(value, str) and value in allowed, f"項目 {item['id']} の正解が選択肢にありません。")
        if unique and kind != "fill":
            require(len(set(answer.values())) == len(answer), "重複使用不可の問題に同じ正解IDがあります。")


def check_set(data, chapter_id, set_id):
    check_text(data, ("id", "chapterId", "title", "description", "scope"))
    require(data["id"] == set_id and data["chapterId"] == chapter_id, "ファイル名・章フォルダとIDが一致していません。")
    require(type(data.get("version")) is int and data["version"] > 0, "version は正の整数で指定してください。")
    kind = data.get("kind", "comprehensive")
    require(kind in ("comprehensive", "theme"), "kind は comprehensive または theme を指定してください。")
    questions = data.get("questions")
    require(isinstance(questions, list) and len(questions) == sum(BALANCE.values()), "問題集は10問です。")
    for index, question in enumerate(questions, start=1):
        try:
            check_question(question)
        except ValueError as error:
            raise ValueError(f"第{index}問：{error}") from error
    require(len({question["id"] for question in questions}) == len(questions), "問題IDがセット内で重複しています。")
    if kind == "comprehensive":
        counts = Counter(question["category"] for question in questions)
        require(counts == BALANCE, f"総合問題は基本4、時系列・人物関係2、記述3、掘り下げ1の構成にしてください。現在 {dict(counts)}")


def read_data():
    chapters = read_json("data/chapters.json")
    require(isinstance(chapters, list) and bool(chapters), "data/chapters.json に章の配列を指定してください。")
    instructions = (ROOT / "data/ai-instructions.txt").read_text(encoding="utf-8").rstrip()
    require(bool(instructions), "data/ai-instructions.txt に共通分析指示が必要です。")
    seen = set()
    sets = {}
    for chapter in chapters:
        check_text(chapter, ("id", "number", "title", "period", "description"))
        chapter_id = chapter["id"]
        require(NUMBER.fullmatch(chapter_id) and chapter_id not in seen, f"章ID {chapter_id} が無効か重複しています。")
        seen.add(chapter_id)
        registered = chapter.get("sets")
        require(isinstance(registered, list) and bool(registered) and
                all(isinstance(item, str) and NUMBER.fullmatch(item) for item in registered),
                f"章 {chapter_id} の sets に問題集IDの配列を指定してください。")
        require(len(set(registered)) == len(registered), f"章 {chapter_id} の問題集IDが重複しています。")
        for set_id in registered:
            path = f"data/chapter{chapter_id}/set{set_id}.json"
            try:
                data = read_json(path)
                check_set(data, chapter_id, set_id)
            except (OSError, ValueError) as error:
                raise ValueError(f"{path}：{error}") from error
            sets[path] = data
    return {"chapters": chapters, "instructions": instructions, "sets": sets}


def build_html(data):
    template = (ROOT / "index.html").read_text(encoding="utf-8")
    css_tag = '<link rel="stylesheet" href="./css/style.css">'
    css = (ROOT / "css/style.css").read_text(encoding="utf-8")
    require(template.count(css_tag) == 1, "index.html のスタイルシート参照を確認してください。")
    require(not re.search(r"</style", css, re.I), "CSSにHTMLの終了タグが含まれています。")
    template = template.replace(css_tag, f"<style>\n{css}</style>")

    script_pattern = re.compile(r'^<script defer src="\./(js/[a-z-]+\.js)"></script>\n', re.M)
    scripts = []
    for path in script_pattern.findall(template):
        code = (ROOT / path).read_text(encoding="utf-8")
        require(not re.search(r"</script", code, re.I), f"{path} にHTMLの終了タグが含まれています。")
        scripts.append(f"<script>\n{code}</script>")
    require(bool(scripts), "index.html のスクリプト参照を確認してください。")
    template = script_pattern.sub("", template)
    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    pack = "\n".join(['<script type="application/json" id="quiz-data">' + payload + "</script>", *scripts])
    require(template.count("</body>") == 1, "index.html の body タグを確認してください。")
    return template.replace("</body>", pack + "\n</body>")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="問題データの検証のみ実行します。")
    args = parser.parse_args()
    try:
        data = read_data()
        if not args.check:
            html = build_html(data)
            OUTPUT.parent.mkdir(exist_ok=True)
            OUTPUT.write_text(html, encoding="utf-8")
    except (OSError, ValueError) as error:
        print(f"エラー：{error}", file=sys.stderr)
        return 1
    count = sum(len(item["questions"]) for item in data["sets"].values())
    print(f"{len(data['chapters'])}章、{len(data['sets'])}セット、{count}問のデータを確認しました。")
    if not args.check:
        print(OUTPUT.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main())
