// Loads the app's own scripts (no copies) into Node so that tests check the code people really run.
import fs from 'node:fs'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const js = fileURLToPath(new URL('../js/', import.meta.url));
const code = ['engine-wasm.js', 'team.js', 'sample.js', 'logic.js'].map((f) => fs.readFileSync(js + f, 'utf8')).join('\n');
vm.runInThisContext(code + '\nglobalThis.App = { Team, Pos, ENGINE, mvn, runSearch, SAMPLE, START, replay, parseRecord, checkRecord, winProb, turn, lead, words, judge, reviewList, find };');
export const App = globalThis.App; await App.Team.start(...App.ENGINE);
export const data = (f) => fs.readFileSync(new URL('./data/' + f, import.meta.url), 'utf8');
