import type { FeedItem } from "./feed.ts";

/** Too common in headlines to show that two articles are about the same story. */
const COMMON = new Set(
  `the and for from with after over against into not man men woman women case news video photos day days new two one
  kerala india indian world state government minister ministers chief police court high supreme party leader leaders
  congress bjp cpm cpim ldf udf league election elections assembly parliament political politics
  death dead dies died killed killing accident attack arrest arrested wedding marriage family son daughter student
  criticism criticizes criticized controversy row reaction response probe missile attacks report reports security border protest protests
  sabarimala thiruvananthapuram kochi kozhikode kollam thrissur wayanad kannur palakkad delhi mumbai
  israel iran iraq china pakistan bangladesh russia ukraine usa america trump modi rahul gandhi novel book books 2025 2026 2027
  കേരളത്തിൽ ഇന്ത്യ ഇന്ത്യൻ സർക്കാർ സർക്കാരിന്റെ മുഖ്യമന്ത്രി മന്ത്രി കോൺഗ്രസ് പോലീസ് പൊലീസ് ബിജെപി വിവാഹം
  മരിച്ചു അന്തരിച്ചു അറസ്റ്റിൽ രൂക്ഷവിമർശനവുമായി സർക്കാരിനെതിരേ ശബരിമല ശബരിമലയിൽ ഇസ്രയേൽ പാകിസ്താൻ ബംഗ്ലാദേശ്
  ചൈന അമേരിക്ക യുവാവ് എതിരേ എന്ന് ആരാണ് കഴിഞ്ഞ ഇന്ന് നടപടി ആക്രമണം നടത്തിയ രാഹുൽ ഗാന്ധി സുരക്ഷ വീണ്ടും`.split(/\s+/),
);

// Malayalam words take many endings, so only the start is compared.
const stem = (word: string) => (/[a-z]/.test(word) ? word : word.slice(0, 5));
const COMMON_STEMS = new Set([...COMMON].map(stem));

/** The telling words of an article: English ones from its address, Malayalam ones from its title. */
export function storyWords({ url, title }: Pick<FeedItem, "url" | "title">): Set<string> {
  const slug = new URL(url).pathname.split("/").pop() ?? "";
  // Addresses end with a random code.
  const english = slug.replace(/-[a-z0-9]{8}$/, "").split("-").filter((word) => word.length > 2);
  const malayalam = title.split(/[^\p{L}\p{M}\u200c\u200d]+/u).filter((word) => /^[\u0d00-\u0d7f]/.test(word) && word.length > 3);
  return new Set([...english, ...malayalam].map(stem).filter((word) => !COMMON_STEMS.has(word)));
}

/** How many telling words two articles share on average, for them to be one story. */
const ENOUGH_SHARED = 1.5;

/**
 * Puts articles about the same story together. The closest ones are joined first, and
 * an article must be close to the whole story, so that one shared topic does not chain
 * unrelated news together. In each story the most typical article comes first.
 */
export function groupStories<T extends FeedItem>(items: T[]): T[][] {
  const words = items.map(storyWords);
  const shared = words.map((a) => words.map((b) => [...a].filter((word) => b.has(word)).length));
  const total = (a: number, others: number[]) => others.reduce((sum, b) => sum + (a === b ? 0 : shared[a][b]), 0);

  const stories = items.map((_, index) => [index]);
  for (;;) {
    let best = { score: 0, a: 0, b: 0 };
    for (let a = 0; a < stories.length; a++) {
      for (let b = a + 1; b < stories.length; b++) {
        const score =
          stories[a].reduce((sum, member) => sum + total(member, stories[b]), 0) / (stories[a].length * stories[b].length);
        if (score > best.score) best = { score, a, b };
      }
    }
    if (best.score < ENOUGH_SHARED) break;
    stories[best.a].push(...stories.splice(best.b, 1)[0]);
  }

  // An article on its own may still have the word that defines a big story, such as a name.
  const isDefining = (word: string, story: number[]) =>
    /^[a-z]{6,}$/.test(word) && story.filter((member) => words[member].has(word)).length >= story.length * 0.8;
  const big = stories.filter((story) => story.length >= 3);
  const rest = stories.filter((story) => {
    if (story.length > 1) return true;
    const match = big.find((other) => [...words[story[0]]].some((word) => isDefining(word, other)));
    match?.push(story[0]);
    return !match;
  });
  return rest.map((story) =>
    [...story]
      .sort((a, b) => total(b, story) - total(a, story) || items[b].publishedAt.getTime() - items[a].publishedAt.getTime())
      .map((index) => items[index]),
  );
}
