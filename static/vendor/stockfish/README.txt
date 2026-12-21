Stockfish 19 Lite, single-threaded WebAssembly

Stockfish.js © 2026 Chess.com, LLC, by Nathan Rugg
Stockfish © Tord Romstad, Marco Costalba, Joona Kiiski, Gary Linscott
and the Stockfish developers listed in AUTHORS
Lite neural network by Chris Bao (sscg13)

The engine is free software distributed under GNU GPL v3, without warranty.
This directory includes the license in Copying.txt.

Corresponding source and build scripts for stockfish.js v19.0.2
https://github.com/nmrugg/stockfish.js/archive/refs/tags/v19.0.2.tar.gz
https://github.com/nmrugg/stockfish.js/tree/6ab3d63f7fe06d609b113f1caff2eac039542843

With Emscripten 6.0.9 on the path, run npm install and npm run build-single-lite
in that source tree. The build fetches and embeds the following network.
https://tests.stockfishchess.org/api/nn/nn-61e7af4bb97d.nnue

The unmodified worker and WASM binary here come from bin/ in
https://registry.npmjs.org/stockfish/-/stockfish-19.0.2.tgz

SHA-256
2ecba87750dc4dbd47085c1975610980f0cedba87ebab2e47a91f43ba5c3404c  stockfish-19-lite-single.js
ee4f115bdb2d32cadf96cada104a05b5ec257d7ad6f57582190b49bc71f096de  stockfish-19-lite-single.wasm
