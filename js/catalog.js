"use strict";

const QUESTIONS_PER_SET = 10;

function setPath(chapterId, setId) {
  return "data/chapter" + chapterId + "/set" + setId + ".json";
}

async function fetchAsset(path, format) {
  const url = new URL(path, document.baseURI);
  const response = await fetch(url);
  if (!response.ok) throw new Error(path + " (HTTP " + response.status + ")");
  return format === "json" ? response.json() : response.text();
}

function createCatalog(chapters, instructions, readSet) {
  const twoDigits = /^(0[1-9]|[1-9][0-9])$/;
  if (!Array.isArray(chapters) || !chapters.length || !filled(instructions) ||
      chapters.some((chapter) => !twoDigits.test(chapter?.id) || !Array.isArray(chapter.sets) ||
        !chapter.sets.length || chapter.sets.some((id) => !twoDigits.test(id)))) {
    throw new Error("章情報または共通AI指示の形式が無効です。");
  }

  const sets = new Map();
  function loadSet(chapter, id) {
    const path = setPath(chapter.id, id);
    if (!sets.has(path)) {
      const request = Promise.resolve().then(() => readSet(path)).then((setData) => {
        if (setData?.id !== id || setData.chapterId !== chapter.id ||
            !Array.isArray(setData.questions) || setData.questions.length !== QUESTIONS_PER_SET) {
          throw new Error("問題集の形式が無効です：" + path);
        }
        return setData;
      }).catch((error) => {
        sets.delete(path);
        throw error;
      });
      sets.set(path, request);
    }
    return sets.get(path);
  }

  return { chapters, instructions: instructions.trimEnd(), loadSet };
}

async function loadCatalog() {
  // 単一HTML版は同じデータをページ内に持つ。公開版は選んだ章のデータを取得する。
  const embedded = document.getElementById("quiz-data");
  if (embedded) {
    const data = JSON.parse(embedded.textContent);
    return createCatalog(data.chapters, data.instructions, (path) => data.sets[path]);
  }

  const [chapters, instructions] = await Promise.all([
    fetchAsset("data/chapters.json", "json"),
    fetchAsset("data/ai-instructions.txt", "text")
  ]);
  return createCatalog(chapters, instructions, (path) => fetchAsset(path, "json"));
}
