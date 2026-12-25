import assert from 'node:assert/strict';
import { AI_PROMPTS, buildPriceCardsPrompt, buildRecipesPrompt, parseSearchCardsJson } from './aiPrompts.ts';
import { parseRecipesJson } from './recipes.ts';

for (const prompt of Object.values(AI_PROMPTS)) {
  assert.equal(typeof prompt.id, 'string');
  assert.equal(typeof prompt.version, 'number');
  assert.ok(prompt.purpose.length > 8);
  assert.ok(prompt.inputs.length > 0);
  assert.ok(prompt.output.includes('{'));
}

const recipes = buildRecipesPrompt([{ name: 'papa' }], 'fitness');
assert.match(recipes, /papa/);
assert.match(recipes, /"recipes"/);

const cards = buildPriceCardsPrompt('leche', [
  { i: 0, title: 'Leche', store: 'D1', url: 'https://example.com', snippet: 'hay', approx: 4000 },
]);
assert.match(cards, /leche/);
assert.match(cards, /"cards"/);

assert.equal(parseSearchCardsJson('no json').length, 0);
assert.equal(parseSearchCardsJson('{"cards":[{"i":0,"title":"Leche"}]}').length, 1);
assert.equal(parseSearchCardsJson('{"cards":[null,{"title":"Sin índice"},{"i":1.5}]}').length, 0);
assert.equal(parseRecipesJson('{"recipes":[{"title":""}]}').length, 0);
assert.equal(parseRecipesJson('{"recipes":[{"title":"Sopa","steps":["hervir"]}]}')[0].title, 'Sopa');

console.log('aiPrompts.check ok');
