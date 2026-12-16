# PDF Extraction Project

Can an AI find 8 facts in a long, scanned PDF, and prove where it found them?

This project pulls the name, charity number, address, income, spending and year end out of UK charity annual reports.
It compares hand-written regex rules with an LLM (Claude Sonnet 5.5), using the public
[Kleister-Charity](https://github.com/applicaai/kleister-charity) dataset, which comes with the right answers.

**Try it: https://kangsterr.github.io/PDF_extraction_using_LLM/**

## Results

F1 score on the 440 reports of the dev-0 set, exact match:

| Method | F1 |
|---|---|
| Regex rules | 0.764 |
| **LLM, whole report in one call** | **0.897** |

The prompt was written using training reports only, and dev-0 was run once at the end. These are dev-set scores, measured
with this project's own scorer, so they are not an official leaderboard result.

## How it works

![Architecture: the report text and the rules go to Claude in one prompt; each answer is looked up in the report text and dropped if it isn't there](architecture.png)

## What is in here

| Folder | Contents |
|---|---|
| `docs/` | The website: plain files, no server needed |
| `notebooks/llm_pipeline.ipynb` | Prompt, evidence check, cleaning and scoring |
| `notebooks/regex_extraction.ipynb` | The regex baseline |

To open the website on your own computer:

```bash
python3 -m http.server 8000 --directory docs
```

Then go to http://localhost:8000.

## Data

The reports are public documents from the Charity Commission for England and Wales, taken from the Kleister-Charity dataset.
The website shows 50 of them, and only the pages that hold an answer. The dataset itself is not copied here.
