# Explorer renewal (TC-2933) handoff
Branch tc2933-explorer-renewal off 73ded48. Lead: One Apps lead (6b460b51).
Milestone 1 (step A) done: web-sdk/sdk-core/node-sdk 3.13.0, @openkey/sdk 0.12.2, config.openkey iframe. tsc + vitest (98) green.
 - tinycloudFallbackHosts removed in 3.x -> newUserHost: null (realExplorerDataSource + embeddedSession).
 - default path hands the SDK a raw EIP-1193 wallet (ethers Web3Provider kept only for the test seam).
Next: step B on @openkey/sdk 0.13.0-beta.3, opt-in only (D7 ruling: default no ask, 7 d cap, warning copy is a Monica draft).
Not committed: this file.

Milestone 2 (step B) built, tsc + vitest + vite build green (new tests: src/auth/renewal.test.ts, src/data/realExplorerDataSource.renewal.test.ts).
 - opt-in checkbox on connect screen (DRAFT copy for Monica), 7 d lease cap, 1 day signed sessions when opted in.
 - receipt key xyz.tinycloud.explorer:renewal-receipt:<addr>; cleared on disconnect and on a default sign-in.
 - App.tsx calls dataSource.restore() on standalone load.
Open: push + draft PR + CI; PR body must carry Bobbie D7 line + applications put/del note; live checks for Clarissa.
