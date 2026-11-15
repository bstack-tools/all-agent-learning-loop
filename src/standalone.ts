#!/usr/bin/env node
// A unique binary prevents npm from overwriting another bstack product's command.
process.argv.splice(2,0,'all');
await import('./cli.js');
