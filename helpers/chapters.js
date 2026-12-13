// Only the first line of each chapter is predicted. The source owns every time
// and range, so even long gaps and the end of the last chapter stay covered.
function outline(payload, cues, duration) {
  const raw = payload?.chapters;
  if (!Array.isArray(raw) || !raw.length || raw.length > 64) throw Error("模型未返回有效的章节列表。");
  let previous = -1;
  const chapters = raw.map((item, index) => {
    const first = Number(item?.line) - 1;
    const title = typeof item?.title === "string" ? item.title.trim() : "";
    const summary = typeof item?.summary === "string" ? item.summary.trim() : "";
    if (!Number.isInteger(first) || first <= previous || !cues[first] || (!index && first !== 0) ||
        (index && cues[first].start <= cues[previous].start) || !title || !summary) {
      throw Error("章节标题、简介或起始行无效，请重试。");
    }
    previous = first;
    return {line:first + 1, title, summary, start:cues[first].start};
  });
  for (const [index, chapter] of chapters.entries()) {
    chapter.end = chapters[index+1]?.start ?? Math.max(duration, cues[cues.length-1].end);
  }
  return chapters;
}

function overview(cues, limit) {
  const rows = cues.map((cue,i) => [i+1, Math.round(cue.start), cue.text]);
  if (JSON.stringify(rows).length <= limit) return rows;
  // Spread excerpts across the whole timeline, keeping original line numbers.
  const count = Math.min(rows.length, Math.floor(limit / 100));
  return Array.from({length:count}, (_,i) => {
    const [line,time,text] = rows[Math.round(i*(rows.length-1)/(count-1))];
    return [line,time,text.slice(0,72)];
  });
}

function batches(chapters, cues, limit) {
  const result = [];
  for (const [index, chapter] of chapters.entries()) {
    const end = (chapters[index+1]?.line ?? cues.length+1) - 1;
    let lines = [], size = 0;
    for (let i = chapter.line-1; i < end; i++) {
      const line = [i+1, cues[i].start, cues[i].text];
      const cost = JSON.stringify(line).length + 1;
      if (lines.length && size + cost > limit) {
        result.push({chapter, lines});
        lines = [];
        size = 0;
      }
      lines.push(line);
      size += cost;
    }
    result.push({chapter, lines});
  }
  return result;
}

function paragraphs(result, lines, budget) {
  const rows = result?.paragraphs;
  if (!Array.isArray(rows) || !rows.length) throw Error("没有收到连续正文。");
  const first = lines[0][0], last = lines[lines.length-1][0];
  let start = first, previousTime = -Infinity;
  const sections = rows.map(row => {
    const end = Number(row?.end);
    if (!Number.isInteger(end) || end < start || end > last ||
        typeof row?.text !== "string" || !row.text.trim()) {
      throw Error("正文为空或段落行号不连续。");
    }
    const moments = [];
    for (const id of Array.isArray(row.shots) ? row.shots : []) {
      const line = Number(id);
      if (!Number.isInteger(line) || line < start || line > end) continue;
      const time = lines[line-first][1];
      if (time - previousTime < 4) continue;
      moments.push({time});
      previousTime = time;
    }
    const section = {summary:row.text.trim(), start:lines[start-first][1], moments};
    start = end + 1;
    return section;
  });
  if (start !== last+1) throw Error("正文未覆盖本批末尾。");
  // A missing image recommendation never removes a paragraph.
  if (budget && sections.every(section => !section.moments.length)) {
    sections[0].moments.push({time:sections[0].start});
  }
  return sections;
}

module.exports = {outline, overview, batches, paragraphs};
