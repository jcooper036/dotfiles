---
name: report-writing
description: Write and revise technical reports, research notes, design proposals, and empirical write-ups in PDF, HTML, or Markdown. Covers researcher prose (cutting LLM clichés and slide-deck formatting), reader-first document structure, inline SVG diagrams, typography, and mandatory visual inspection.
when_to_use: Writing, editing, or laying out a technical report, research note, benchmark summary, postmortem, or proposal as PDF, HTML, or Markdown — especially when revising agent-drafted prose to sound like a human researcher or adding explanatory figures and diagrams.
---

# Report writing

A technical report earns attention by orienting the reader in the real problem, presenting primary evidence cleanly, and staying out of its own way. Write like an empirical researcher addressing peers, not like a slide deck or a language model performing clarity.

## Structure the document for an unbriefed reader

### Start with a short summary, then ground the domain before showing results
Open with a compact summary (two short paragraphs, no bulleted "key takeaways" theater) stating the question, the main empirical result with its denominator, and the decision or recommendation. Immediately follow with the context a reader needs to interpret everything that comes after: how the underlying artifact or system is structured, what hard constraints govern it (legal, physical, or architectural bounds), what variance exists in real inputs, and where the primary data comes from.

### Lead with constraints to explain why real data looks messy
Do not drop a reader straight into a benchmark table without explaining the rules of the system being measured. State what is permitted, what is forbidden, and which trade-offs force real-world inputs to vary (for example, showing how an HTTP cache's invalidation rules force engineers to version asset URLs before showing a benchmark of cache hit rates across 50 sites). Constraints turn seemingly arbitrary variance into a causal story.

### Bring data sources and provenance to the front
If the work joins multiple datasets or relies on incomplete records, put the data-source table and join diagram near the top rather than burying them in an appendix. Name every source, what it provides, how records link, and what it leaves out. Readers evaluate your conclusions against your sampling frame; hiding sampling blind spots until page ten wastes their time.

### Use continuous numbered sections, never one-topic-per-page slides
Let prose, tables, and figures flow naturally across numbered sections (`1`, `2`, `3`…) instead of forcing every subsection onto its own page. Reserve manual page breaks for genuine standalone appendices such as a final archive or reproducibility sheet.

## Write like a researcher, not a language model

### Name topics plainly in headings
Headings should tell a skimming reader what is in the section, not perform rhetoric. Cut clickbait, punchline, and "mystery" headings on sight.

| Cut on sight | Write instead |
| --- | --- |
| Why the distinction matters | Scope and experimental design |
| What changed our decision | Benchmark overview |
| Three questions need different evidence | Query classes and required indices |
| What real logs taught us | Observed variance across production traces |
| More data did not fix the model | Context ablation (stages 1–5) |

### Cut AI prose tics ruthlessly
Delete throat-clearing ("It is worth noting that…", "Crucially,…", "This highlights the importance of…"), rhetorical question openers ("Can a cache anticipate eviction?"), empty signposting ("In the next section, we will examine…"), and consultant wrap-ups ("Taken together, these findings underscore…"). Watch especially for repeated "X is not Y" antitheses ("A log line is not a trace. Silence is not confirmation. Latency is not throughput.") — one sharp contrast can clarify a boundary, but stacking them makes the whole page sound machine-generated.

### State distributions and denominators, never vague adjectives
Replace "highly variable", "often slow", or "mostly accurate" with the measured range, median, and denominator (`14–480 ms, median 62 ms across 50 endpoints`; `18/50 pairs`; `29/50 controls falsely flagged`). Pull every figure directly from primary artifacts or scripts; **never** interpolate, estimate, or copy numbers from an earlier draft without re-checking the source.

### One paragraph is one line in source files
Never hard-wrap prose in Markdown or HTML source files. Soft-wrapping keeps diffs readable during multi-pass edits. Ration bold to words that invert or anchor meaning (**never**, **not**, verdict badges, lead-in list labels), not the subject of every sentence.

## Choose one visual form per idea

### Match the visual to the question
Never chart the exact same table twice unless the second view exposes a different pattern (such as an ablation trajectory across stages).

- **Exact numeric comparisons:** Clean table with units and denominators in column headers, right-aligned numeric columns, sorted by the decision metric. Put caveats in the caption or prose, keeping table cells pure values.
- **Constraints, architectures, lifecycles, and multi-panel empirical views:** Inline vector SVG. Prefer crisp multi-panel figures (`A.`, `B.`) that pair a mechanism or schema on the left with measured distributions or outcomes on the right.
- **Flows and dependencies inside Markdown-only notes:** Mermaid is acceptable when inline SVG is impractical, provided the structure is genuinely non-trivial.

### Make every figure self-contained
Every figure gets a numbered caption (`Figure 1. …`) stating what each panel shows and how to read the marks. Label bars and line endpoints directly with their exact values (`23/50`, `67/68`) so readers never have to trace back to an axis gridline. Include a compact muted legend once per figure when color encodes series identity, and keep text inside diagrams short enough to sit comfortably inside its container with visible padding.

### Keep one consistent color grammar across the entire report
Assign one distinct, high-contrast hue per model, system, or experimental arm and hold it fixed across every table highlight and figure in the document (for example, deep navy `#1b3f7d` for System A and warm ochre `#b17d0c` for System B). Use muted semantic fills only for status badges or decision matrices (forest green `#2d6a4f`, amber `#b17d0c`, muted crimson `#9b2c2c`), warm off-white paper (`#faf9f6`) with hairline borders (`#dedbd2`) for figure frames and callout boxes, neutral charcoal ink (`#18181b`) for body text, and slate grey (`#6b7280`) for secondary labels. Never paint heavy dark backgrounds behind print reports or rotate palettes between figures.

## Typography and layout for PDF, HTML, and Markdown

### Pair serif body with sans-serif structure and monospace identifiers
For PDF and HTML reports, set body copy in a readable serif (`Charter`, `Georgia`, `Iowan Old Style`) at `9.5–10.5pt` with `1.45–1.55` line-height and comfortable margins (`0.65–0.75 in` for US Letter PDF; `65–72ch` max-width for HTML). Use a clean sans-serif (`Helvetica Neue`, `Inter`, system sans) for headings, tables, captions, and SVG labels, and monospace (`Menlo`, `JetBrains Mono`) strictly for file paths, CLI commands, SQL identifiers, and record IDs. Use real typographic characters (`–` en-dashes for numeric ranges, `×`, `≤`, `≥`) rather than ASCII fallbacks or broken middle dots.

### Build PDFs from self-contained HTML and inline SVG
Generate PDF reports by writing a single self-contained HTML file (inline CSS, inline SVG, system fonts, zero network dependencies) and printing it via headless Chrome (`--headless=new --disable-gpu --no-pdf-header-footer --print-to-pdf=...`) with CSS `@page` rules for margins and running headers/footers. Post-process the raw PDF with `pymupdf` (`fitz`) to attach a navigable PDF outline (`set_toc`), document metadata (`set_metadata`), and deflate compression (`garbage=4, deflate=True`), and verify clickable hyperlink count (`get_links`).

Apply print pagination guards in CSS:
- `break-inside: avoid` on `<figure>`, `<table>`, callout boxes, and worked-example cards.
- `break-after: avoid` on `h2` and `h3` so no heading strands at the bottom of a page.
- `orphans: 3; widows: 3` on paragraphs.

### Ship standalone HTML and synced Markdown cleanly
When the deliverable is HTML, keep it a single self-contained file with inline CSS and inline SVG so it opens offline and survives copying across machines. When a PDF sits beside a Markdown summary (`README.md` or `sources.md`), keep headings, numbers, and section order aligned between them rather than letting the Markdown drift into an outdated draft.

## Render and visually inspect before handing off

### Look at every rendered page as an image
Never treat a PDF or HTML report as finished after checking only the HTML or SVG source. Render every PDF page to PNG at `150 dpi` (or screenshot the full HTML page in a headless browser) and inspect every image directly.

Check every page for these recurring failure modes:
- **Clipped SVG text:** Labels touching or crossing the right edge of a panel or inner card.
- **Data-label collisions:** Numeric annotations overlapping trend lines, adjacent markers, or axis ticks.
- **Awkward pagination:** 1–3 word widow lines stranded at the top of a page right above a table or figure, or an orphaned heading with whitespace beneath it.
- **Broken cross-references:** Text citing `Figure 2B` after inserting a new `Figure 1`, or table numbers out of sequence.

Fix layout and label issues in the source script, re-render, and re-inspect the affected pages before committing or sending the draft. Keep scratch build scripts and preview PNGs inside a gitignored `tmp/` folder so only finished deliverables land in version control.
