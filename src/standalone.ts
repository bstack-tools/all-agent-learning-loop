#!/usr/bin/env node
// Node prints a warning about its built-in SQLite on every run. It says nothing
// about ALL and only alarms people, so drop that one and keep every other.
const emitWarning=process.emitWarning.bind(process) as (...args:unknown[])=>void;
process.emitWarning=((warning:unknown,...rest:unknown[])=>{
  if(!String(warning).startsWith('SQLite is an experimental feature'))emitWarning(warning,...rest);
}) as typeof process.emitWarning;
// A unique binary prevents npm from overwriting another bstack product's command.
process.argv.splice(2,0,'all');
await import('./cli.js');
