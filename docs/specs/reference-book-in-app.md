# U14: the dictionary book in the phone app

Stage: 1 spec, approved by Paras on 27 Dec ("All 2,860 entries").

## Why
The two dictionary PDFs (pages 102–190) were typed into 2,860 entries in U10, but kept in a private server file. The live app runs on GitHub Pages with no server, so phone users never got them.

## What changes
1. The book moves to `data/reference/reference_book.json`, in the public repo, as Paras decided on 27 Dec. A private copy in `data/private/` still wins on a server that has one.
2. The phone app loads it in the background (`src/lib/referenceBookLoader.ts`, its own 45 kB gzip chunk) and uses it as stage 1A1: after a person's or agreed correction, before any cache, and never over a teacher's answer.
3. Its words also feed the offline rule engines, as on the server.
4. Answers from it are labelled "📖 शब्दकोश से" and keep the confidence "भरोसेमंद" (book), as in U10.

## Done when
The book loads in tests, lookups work in both directions, the build shows it as a separate chunk, and the eval does not drop.
