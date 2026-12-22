# OnceWhile AI report

A small website that shows a local business how often AI assistants name it, and who they name instead. I built it in December 2026 as the first version of my own project, OnceWhile. [OnceWhile](https://oncewhile.com) now builds AI employees for founders in India.

> **Demo only.** This service isn't on offer now. The form sends nothing, and every business in the sample report is made up.

## The three pages

| Page | What it does |
|---|---|
| [`index.html`](index.html) | A landing page that plays like a short film |
| [`start.html`](start.html) | The form to ask for a report. It checks what you type but doesn't send it |
| [`report.html`](report.html) | The finished report: how often each business is named, a comparison table and five fixes |

## How the report works

Each report is one data file, like [`reports/sample.json`](reports/sample.json). It lists every answer an AI assistant gave and the businesses that answer named. The page counts its numbers from that list.

The sample covers five assistants: ChatGPT, Google AI Overviews, Google AI Mode, Gemini and Perplexity.

## Run it

It's plain HTML, CSS and JavaScript, with nothing to install:

```bash
python3 -m http.server 4175
```

Then open http://localhost:4175. Opening the files directly won't load the report.

## Sources

- 6% of Americans used AI to find a local business in 2025, and 45% in 2026: [BrightLocal, Local Consumer Review Survey](https://www.brightlocal.com/research/local-consumer-review-survey/)
- About half of U.S. adults use AI chatbots: [Pew Research Center, 2026](https://www.pewresearch.org/chart/about-half-of-u-s-adults-now-use-ai-chatbots-up-from-a-third-in-2024/)

## Related

- [AI Visibility Tracker](https://github.com/akarsh-roy/ai-visibility-tracker): collects AI answers in a Google Sheet
- [AEO playbook](https://github.com/akarsh-roy/aeo-playbook): how to get a business recommended by AI
