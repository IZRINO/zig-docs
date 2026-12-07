const chineseProseCharacters = String.raw`\p{Script=Han}\u3000-\u303f\uff00-\uffef“”‘’…—`;

export const chineseProseBoundary = new RegExp(
  `[${chineseProseCharacters}]`,
  'u',
);
export const bareUrlPattern = String.raw`https?:\/\/[^\s<>"\x60${chineseProseCharacters}]+`;
export const bareUrlAfterChinese = new RegExp(
  `(?<=${chineseProseBoundary.source})${bareUrlPattern}`,
  'gu',
);

export function trimBareUrl(url) {
  url = url.replace(/[.,;:!?]+$/u, '');
  for (const [open, close] of [
    ['(', ')'],
    ['[', ']'],
  ]) {
    const count = (character) => url.split(character).length - 1;
    while (url.endsWith(close) && count(close) > count(open))
      url = url.slice(0, -1);
  }
  return url;
}
