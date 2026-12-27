// Surface suffixes only. Keep offsets in the verified string, including punctuation.
const ending =
  /(?:찌어다|리로다|나이다|니이다|리이다|소이다|더라|느니라|니라|도다|로다|리라|으려고|려고|으며|으니|더니|노니|리니|느뇨|는데|은데|으라|이라|지라|노라|여서|하여|으매|하되|인즉|다가|사대|이요|기로|시는|고|며|니|매)$/u;
const particle =
  /(?:으로부터|에게서|께서|에게|에서|으로|까지|부터|처럼|보다|이|가|을|를|의|에|와|과|로|도|께|은|는)$/u;
// Avoid confusing noun endings and adnominal verb forms with particles.
const nonParticle =
  /(?:같이|없이|장로|서로|그대로|진실로|므로|기로|다가|올라가|날아가|들어가|나아가|삼가|내려와|올라와|려니와|도와|받을|닫을|있을|함께|여도)$/u;
const topic =
  /(?:째는|에는|에게는|까지는|희는|자들은|들은|하나는|다른이는|이것은|것은|이름은|음성은|다섯은|요한은|하나님은|소리는|바다는|여자는|예수는|^(?:이|너|그|나|자|수|화|표|죄)는)$/u;

export function focusParts(text: string, mode: 2 | 3) {
  const result: { text: string; blank: boolean }[] = [];
  let pos = 0;
  for (const match of text.matchAll(/[가-힣]+/gu)) {
    const word = match[0];
    if (mode === 3 && word === "거문고") continue;
    if (
      mode === 2 &&
      (nonParticle.test(word) || (/[은는]$/u.test(word) && !topic.test(word)))
    )
      continue;
    const suffix =
      mode === 2
        ? word.match(particle)?.[0]
        : (word.match(ending)?.[0] ??
          word
            .match(
              /(?:[하말우내]라|숨어|[했였졌었았없하됐]다|주사|내어)$/u,
            )?.[0]
            .slice(-1));
    if (!suffix || word.length < 2 || (mode === 2 && word === suffix)) continue;
    const end = match.index + word.length;
    const start = end - suffix.length;
    result.push(
      { text: text.slice(pos, start), blank: false },
      { text: text.slice(start, end), blank: true },
    );
    pos = end;
  }
  result.push({ text: text.slice(pos), blank: false });
  return result;
}
