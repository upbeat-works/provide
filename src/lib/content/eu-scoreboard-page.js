import defaults from '../../../cms/src/api/eu-scoreboard-page/lib/defaults.json' with { type: 'json' };

function text(value, fallback) {
  if (typeof value !== 'string') return fallback;
  return value.trim() || fallback;
}

function section(value, fallback) {
  return {
    eyebrow: text(value?.Eyebrow, fallback.Eyebrow),
    title: text(value?.Heading, fallback.Heading),
    description: text(value?.Description, fallback.Description),
  };
}

export function toEuScoreboardPage(entry) {
  const method = entry?.Method;
  const scenarios = entry?.Scenarios;
  const moreData = entry?.MoreData;
  return {
    overview: section(entry?.Overview, defaults.Overview),
    method: {
      ...section(method, defaults.Method),
      noteTitle: text(method?.NoteTitle, defaults.Method.NoteTitle),
      noteText: text(method?.NoteText, defaults.Method.NoteText),
    },
    scenarios: {
      ...section(scenarios, defaults.Scenarios),
      cards: ['Reference', 'Low', 'Mid', 'High'].map((key) => {
        const card = scenarios?.[key];
        const fallback = defaults.Scenarios[key];
        return {
          key,
          tag: text(card?.Tag, fallback.Tag),
          title: text(card?.Title, fallback.Title),
          description: text(card?.Description, fallback.Description),
        };
      }),
    },
    moreData: {
      ...section(moreData, defaults.MoreData),
      indexLabel: text(moreData?.IndexLabel, defaults.MoreData.IndexLabel),
      linkLabel: text(moreData?.LinkLabel, defaults.MoreData.LinkLabel),
      hint: text(moreData?.Hint, defaults.MoreData.Hint),
    },
  };
}
