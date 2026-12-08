// Prints the plugins the Claude marketplace lists, one per line, for CI and npm scripts.
// With --codex, prints the plugins the Codex marketplace lists instead.
import { codexPluginNames, pluginNames } from './release-version.mjs'

console.log((process.argv[2] === '--codex' ? codexPluginNames() : pluginNames()).join('\n'))
