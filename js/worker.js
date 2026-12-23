importScripts('engine-wasm.js', 'team.js');
const up = Team.start(...ENGINE).then(() => postMessage({ ready: true }), (e) => postMessage({ failed: String(e) }));
onmessage = (e) => up.then(() => runSearch(e.data, (res, done) => postMessage({ id: e.data.id, res, done })));
