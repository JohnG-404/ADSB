// Conversão de filtros Adblock Plus em regras declarativeNetRequest.
//
// Usa o abp2dnr quando ele está instalado. Ele traz um módulo nativo (RE2)
// para checar expressões regulares exatamente como o Chrome, e por isso
// precisa de compilador C++; é uma dependência opcional. Sem ele, usamos o
// mesmo conversor do Adblock Plus em JavaScript puro e descartamos os filtros
// de expressão regular (cerca de 10 regras em mais de 100 mil filtros), já que
// não dá para garantir que o Chrome aceite cada um.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

function loadNative() {
  try {
    return require('@eyeo/abp2dnr').convertFilter;
  } catch {
    return undefined;
  }
}

function loadPure() {
  const base = '@eyeo/webext-ad-filtering-solution/adblockpluscore/lib';
  const { createConverter } = require(`${base}/dnr/index.js`);
  const { FilterParsingError } = require(`${base}/filters/index.js`);
  const { Filter } = require(`${base}/filterClasses.js`);
  const converter = createConverter({ isRegexSupported: () => false });
  return async (text) => {
    const result = await converter(Filter.normalize(text));
    if (result instanceof FilterParsingError) throw result;
    return result;
  };
}

const native = loadNative();

/** "abp2dnr" ou "js" (sem filtros de expressão regular). */
export const converterName = native ? 'abp2dnr' : 'js';

/** Converte um filtro de texto em zero ou mais regras DNR (sem id). */
export const convertFilter = native ?? loadPure();
