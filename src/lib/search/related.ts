/** Shared match semantics used in Browse and cross-page typeahead. */
function editDistance(a:string,b:string):number {
  if (Math.abs(a.length-b.length)>2) return 3;
  let previous=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){
    const next=[i];
    for(let j=1;j<=b.length;j++){
      next[j]=Math.min(next[j-1]+1,previous[j]+1,
        previous[j-1]+(a[i-1]===b[j-1]?0:1));
    }
    previous=next;
  }
  return previous[b.length];
}
export function related(phrase:string,query:string):boolean {
  const text=phrase.toLocaleLowerCase();
  if(text.includes(query)) return true;
  const words=text.split(/[^a-z0-9]+/).filter(Boolean);
  return query.split(/\s+/).every(term=>words.some(word=>
    word.startsWith(term) || (term.length>=4 &&
      editDistance(word,term)<= (term.length>=7?2:1))
  ));
}
