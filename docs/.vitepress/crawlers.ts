/**
 * The crawlers `docs/public/robots.txt` names one by one, each allowed every page, so that no rule
 * written for another crawler can ever reach them by mistake. Each token is the one its vendor's
 * own documentation gives (read on 2026-12-11, at the address beside it); a crawler whose vendor
 * documents none (xAI's, ByteDance's) is not named, and `User-agent: *` covers it.
 *
 * Adding a crawler is one token in its vendor's line, then `node docs/scripts/build-robots.mjs`
 * (`pnpm docs:check` fails while the file is out of date; `tests/docs.blogRobots.test.ts` reads both).
 */
export interface CrawlerVendor {
  vendor: string;
  /** What the group is, as the comment above it says. */
  purpose: string;
  tokens: string[];
  documentation: string;
}

// prettier-ignore
export const CRAWLERS: CrawlerVendor[] = [
  { vendor: 'OpenAI', purpose: 'ChatGPT search, model training, and the pages a ChatGPT user asks for', tokens: ['OAI-SearchBot', 'GPTBot', 'ChatGPT-User'], documentation: 'https://developers.openai.com/api/docs/bots' },
  { vendor: 'Anthropic', purpose: "Claude's search, model training, and the pages a Claude user asks for", tokens: ['Claude-SearchBot', 'ClaudeBot', 'Claude-User'], documentation: 'https://support.claude.com/en/articles/8896518-robots-txt-controls' },
  { vendor: 'Perplexity', purpose: "Perplexity's index, and the pages a Perplexity user asks for", tokens: ['PerplexityBot', 'Perplexity-User'], documentation: 'https://docs.perplexity.ai/guides/bots' },
  { vendor: 'Google', purpose: "Search and its AI Overviews, Gemini, and Google's other crawls", tokens: ['Googlebot', 'Google-Extended', 'GoogleOther', 'Google-CloudVertexBot'], documentation: 'https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers' },
  { vendor: 'Microsoft', purpose: 'Bing, which Copilot answers from', tokens: ['Bingbot'], documentation: 'https://www.bing.com/webmasters/help' },
  { vendor: 'Apple', purpose: "Spotlight, Siri and Safari, and Apple's model training", tokens: ['Applebot', 'Applebot-Extended'], documentation: 'https://support.apple.com/en-us/119829' },
  { vendor: 'Meta', purpose: "Meta AI's index and training, and the pages a Meta AI user asks for", tokens: ['Meta-WebIndexer', 'meta-externalagent', 'meta-externalfetcher'], documentation: 'https://developers.facebook.com/docs/sharing/webmasters/web-crawlers' },
  { vendor: 'Amazon', purpose: "Alexa's search, Amazon's models, and the pages an Alexa user asks for", tokens: ['Amzn-SearchBot', 'Amazonbot', 'Amzn-User'], documentation: 'https://developer.amazon.com/amazonbot' },
  { vendor: 'Common Crawl', purpose: 'the open web archive many models are trained on', tokens: ['CCBot'], documentation: 'https://commoncrawl.org/ccbot' },
  { vendor: 'DuckDuckGo', purpose: 'search, and the sources DuckAssist answers from', tokens: ['DuckDuckBot', 'DuckAssistBot'], documentation: 'https://duckduckgo.com/duckduckgo-help-pages/results/duckassistbot/' },
  { vendor: 'Mistral', purpose: "Mistral's search index, the pages its users ask for, and its training", tokens: ['MistralAI-Index', 'MistralAI-User', 'MistralAI-Training'], documentation: 'https://docs.mistral.ai/robots' },
  { vendor: 'You.com', purpose: 'the You.com search engine', tokens: ['YouBot'], documentation: 'https://you.com/docs/youbot' },
  { vendor: 'Diffbot', purpose: 'its Knowledge Graph, and the pages its users ask for', tokens: ['Diffbot', 'Diffbot-User'], documentation: 'https://www.diffbot.com/docs/crawl/faq/robots-txt' },
  { vendor: 'Ai2', purpose: 'the training of open language models', tokens: ['AI2Bot'], documentation: 'https://allenai.org/crawler' },
];

/** What every group states: the Content Signals Policy's signals, every use allowed. */
export const CONTENT_SIGNAL = 'search=yes, ai-input=yes, ai-train=yes';
