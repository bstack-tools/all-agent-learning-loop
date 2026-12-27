// Decides whether a prompt touches the same thing as a kept lesson. A reminder on
// every prompt is worse than none, so common words never count.
const common=new Set(`a about after again all also always an and any are as at back be because been before being better but by can cannot check checks code commit could did do does done each else every file files first fix fixed fixes for from function get gets give go goes good had has have help here how i if in into is issue it its just keep kept know let like line look made make makes many may me missing more most much must my need needs never new next no not now of off ok old on once one only or other our out over please problem project properly put really remove right run runs same see set should show shows since so some something still sure take than thank thanks that the their them then there these they thing things this those through to too try two under until up update updated us use used uses using very want was way we well were what when where which while who why will with without work working works would write wrong yes yet you your
add added adding broke broken bug build built change changed changes create delete dropped edit ensure error forgot instead lost rebuilt rename test tests tested`.split(/\s+/));
const splitter=new Intl.Segmenter('en',{granularity:'word'});
// Each step only applies if at least three letters stay, so "user" and "red" survive.
const cut=(word:string,ending:RegExp):string=>{const base=word.replace(ending,'');return base.length>=3?base:word;};
const singular=(word:string):string=>cut(word,/(?<!s)s$/);
const inflected=(word:string):string=>cut(singular(word),/(?:ing|ed)$/).replace(/([bdfgklmnprtz])\1$/,'$1');
// Both forms of a word must end up the same: page and pages, save and saved, copy and copies.
const stem=(word:string):string=>singular(cut(cut(inflected(word),/er$/),/e$/)).replace(/y$/,'i');
// "Settings" are a thing in a product, unlike the verb "set".
const isCommon=(word:string):boolean=>singular(word)!=='setting'&&[word,singular(word),inflected(word),`${inflected(word)}e`].some(w=>common.has(w));
/** Meaningful words, reduced so that "clicks", "clicked" and "clicking" are the same. */
export function words(text:string,also:ReadonlySet<string>=new Set()):Set<string> {
  const found=[...splitter.segment(text.slice(0,4096).toLowerCase())].filter(s=>s.isWordLike).flatMap(s=>s.segment.split(/[^\p{L}\p{N}]+/u));
  // Two letters say little in English, but are a whole word in Chinese or Japanese.
  return new Set(found.filter(w=>w.length>=(/^[\x00-\x7f]*$/.test(w)?3:2)&&(!isCommon(w)||also.has(inflected(w)))).map(stem));
}
/**
 * How strongly a prompt relates to a lesson; 0 means stay quiet. One shared word is
 * enough when it names what went wrong. Otherwise two are needed.
 */
export function relevance(prompt:string,subject:string,rest:string):number {
  const asked=words(prompt),named=words(subject),other=words(rest);
  let strong=0,weak=0;
  for(const word of asked)if(named.has(word))strong++;else if(other.has(word))weak++;
  return strong?strong*2+weak:weak>=2?weak:0;
}
// Steps of the work itself. Too common to point at one mistake, but exactly what a wish such
// as "write commit messages in lower case" is about. A session hears each lesson once.
const steps=new Set(['commit','push','test','build','file','function','error','rename']);
export const wishWords=(text:string):Set<string>=>words(text,steps);
export const everywhere=(applies:string):boolean=>/^(?:always|everything|everywhere|(?:in )?(?:every|any|all) (?:sessions?|prompts?|tasks?|repl(?:y|ies)|answers?|work))[.!]?$/i.test(applies.trim());
/** A wish says itself when it applies, so one shared word is enough. "Always" fits every prompt, last. */
export function wishRelevance(prompt:string,wish:string,applies:string):number {
  const asked=wishWords(prompt),named=wishWords(`${wish} ${applies}`);
  let shared=0;for(const word of asked)if(named.has(word))shared++;
  return shared?shared*2:everywhere(applies)?1:0;
}
