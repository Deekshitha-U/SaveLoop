import { getPermittedMetadata } from './metadataService.js';
import { suggestCategories } from './categorySuggestService.js';
import { suggestMetadataWithLLM } from './aiProviderService.js';
import { parseTags } from '../utils/hashtagUtils.js';

const STOPWORDS = new Set([
  'about', 'after', 'again', 'also', 'and', 'are', 'best', 'can', 'com', 'for',
  'from', 'get', 'guide', 'have', 'how', 'https', 'into', 'its', 'more', 'new',
  'not', 'now', 'official', 'our', 'out', 'post', 'posts', 'read', 'reel', 'short',
  'shorts', 'that', 'the', 'their', 'these', 'this', 'through', 'tips', 'today',
  'using', 'via', 'video', 'watch', 'website', 'what', 'when', 'where', 'with',
  'www', 'you', 'your', 'latest', 'instagram', 'facebook', 'pinterest', 'youtube',
]);

function hashtagsFrom(text) {
  return parseTags(String(text || '').match(/#[a-z0-9_-]+/gi) || []);
}

// A caption containing only hashtags is not a proper post title. Likewise,
// generic social-platform labels are not titles. Keep the hashtags in Tags.
function realTitle(input, platform = '') {
  const value = String(input || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!value) return '';
  if (/^(?:#[a-z0-9_-]+[\s,;]*)+$/i.test(value)) return '';
  if (/^(?:instagram|facebook|pinterest|youtube)(?:\s+post|\s+reel|\s+pin)?$/i.test(value)) return '';
  const withoutBoilerplate = value.replace(/^.{1,80}?\s+on\s+(?:Instagram|Facebook|Pinterest)\s*:\s*/i, '');
  if (withoutBoilerplate !== value && /^(?:#[a-z0-9_-]+[\s,;]*)+$/i.test(withoutBoilerplate)) return '';
  if (value.toLowerCase() === String(platform).toLowerCase()) return '';
  return value;
}

// Extract meaningful words that are *present in permitted metadata or user
// text*. These are suggestions, NOT claims about unseen video/image content.
function textKeywordTags(text) {
  const normalized = String(text || '')
    .replace(/#[a-z0-9_-]+/gi, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .toLowerCase();
  const words = normalized.match(/[a-z][a-z0-9_-]{2,29}/g) || [];
  const candidates = words.filter((word) => !STOPWORDS.has(word) && !/^\d+$/.test(word));
  const counts = new Map();
  for (const word of candidates) counts.set(word, (counts.get(word) || 0) + 1);
  // Stable tie-breaking keeps words in the order they first appear.
  return [...counts.keys()]
    .sort((a, b) => counts.get(b) - counts.get(a))
    .slice(0, 6);
}

export async function analyzeBookmark(
  { url, title = '', description = '', notes = '', tags = [] },
  available = [],
  { useLLM = true } = {},
) {
  const metadata = await getPermittedMetadata(url);
  const suppliedTags = parseTags(tags);
  const sourceTags = parseTags([
    ...(Array.isArray(metadata.tags) ? metadata.tags : []),
    ...hashtagsFrom(metadata.title),
    ...hashtagsFrom(metadata.description),
  ]);

  // Never derive the post title from its tags or its opaque URL identifier.
  const extractedTitle = realTitle(metadata.title, metadata.platform);
  const actualTitle = realTitle(title, metadata.platform) || extractedTitle;
  const caption = [metadata.description, description].filter(Boolean).join(' ').trim();
  const sourceText = [actualTitle, caption, notes, ...sourceTags, ...suppliedTags].filter(Boolean).join(' ').trim();
  const hasSourceText = sourceText.length > 2;

  const rules = hasSourceText
    ? suggestCategories({ title: actualTitle, notes: [caption, notes].join(' '), tags: [...sourceTags, ...suppliedTags], available })
    : [{ name: 'Uncategorised', confidence: 'low' }];
  let suggestions = rules;
  // Tags can be derived from readable text even when OpenAI is unavailable.
  let suggestedTags = parseTags(textKeywordTags([actualTitle, caption, notes].join(' ')))
    .filter((tag) => !sourceTags.includes(tag) && !suppliedTags.includes(tag));
  let aiUsed = false;

  // Classify only permitted source metadata and fields supplied by the user.
  if (useLLM && hasSourceText && process.env.OPENAI_API_KEY) {
    try {
      const result = await suggestMetadataWithLLM({
        title: actualTitle, description: caption, notes,
        tags: [...sourceTags, ...suppliedTags], available,
      });
      if (result) {
        const matchedCategory = available.find((item) =>
          String(item.name || item).toLowerCase() === String(result.category || '').toLowerCase(),
        );
        if (matchedCategory) {
          const name = matchedCategory.name || matchedCategory;
          suggestions = [
            { name, confidence: 'medium' },
            ...rules.filter((item) => item.name.toLowerCase() !== String(name).toLowerCase()),
          ].slice(0, 3);
        }
        suggestedTags = parseTags([...result.tags, ...suggestedTags])
          .filter((tag) => !sourceTags.includes(tag) && !suppliedTags.includes(tag)).slice(0, 8);
        aiUsed = true;
      }
    } catch (error) {
      console.warn('SaveLoop AI category suggestions unavailable; using visible metadata:', error.message);
    }
  }

  return {
    ...metadata,
    title: extractedTitle, // the public post/page title, never inferred from tags
    description: metadata.description || '',
    extractedTags: sourceTags,
    suggestedTags,
    suggestions,
    aiUsed,
    suggestedCategory: suggestions[0]?.name || 'Uncategorised',
    message: !extractedTitle && sourceTags.length
      ? `${metadata.message} Hashtags were identified, but no separate post title was available.`
      : metadata.message,
  };
}
