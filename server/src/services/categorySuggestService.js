// Keyword fallback for categorisation when the optional LLM is unavailable.
// Uses only accessible metadata and text explicitly entered by the user.
// Never claims to understand restricted images, reels or video content.
const TOPICS = [
  { words: ['react','node','javascript','typescript','mongodb','express','coding','programming','backend','frontend','api','algorithm','python','java'], names: ['technology','coding','programming','development','software','computer science','tech'] },
  { words: ['interview','resume','job','career','internship','placement','workplace','office','productivity'], names: ['career','work','jobs','professional','office'] },
  { words: ['food','recipe','pasta','baking','cook','cooking','dinner','lunch','breakfast','ingredients'], names: ['food','recipes','cooking','kitchen'] },
  { words: ['mind','behaviour','behavior','emotions','psychology','anxiety','habits','mental','motivation'], names: ['psychology','mental health','mindset','self improvement','wellness'] },
  { words: ['design','ui','ux','figma','typography','creative','inspiration'], names: ['design','ui ux','creativity','art'] },
  { words: ['learn','course','tutorial','education','study','lesson'], names: ['education','learning','study','courses'] },
  { words: ['travel','destination','holiday','trip','vacation','itinerary'], names: ['travel','trips','places'] },
  { words: ['fitness','health','workout','exercise','nutrition'], names: ['health','fitness','wellness'] },
  { words: ['budget','finance','invest','saving','bank','money'], names: ['finance','budget','money'] },
  { words: ['music','movie','film','gaming','entertainment'], names: ['entertainment','movies','music','games'] },
];
const clean = (value) => String(value || '').toLowerCase().trim();

export function suggestCategories({ title = '', notes = '', tags = [], available = [] }) {
  const source = [title, notes, ...(Array.isArray(tags) ? tags : [])].join(' ').toLowerCase();
  const words = new Set(source.match(/[a-z][a-z0-9-]*/g) || []);
  const availableNames = available.map((category) => typeof category === 'string' ? category : category.name).filter(Boolean);
  if (!words.size || !availableNames.length) return [{ name: 'Uncategorised', confidence: 'low' }];

  const candidates = availableNames.map((name) => {
    const label = clean(name);
    // Direct category-name matches support custom labels beyond defaults.
    let score = label.split(/\W+/).filter(Boolean).every((token) => words.has(token)) ? 3 : 0;
    for (const topic of TOPICS) {
      if (topic.names.includes(label)) {
        score += topic.words.filter((term) => words.has(term)).length * 2;
      }
    }
    return { name, score };
  }).filter((item) => item.score > 0).sort((a, b) => b.score - a.score).slice(0, 3);
  return candidates.length ? candidates.map(({ name, score }) => ({ name, confidence: score >= 4 ? 'high' : 'medium' })) :
    [{ name: 'Uncategorised', confidence: 'low' }];
}
