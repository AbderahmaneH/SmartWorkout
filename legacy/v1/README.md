# v1: the 2024 class project

This folder is the original second-year AI project from ENSIA, kept unchanged for reference. The
current version lives in [`/site`](../../site) and the main [README](../../README.md) explains what
changed and why.

| Path | What it was |
|---|---|
| `project.ipynb` | Notebook with the utility functions, DFS, DLS, A*, hill climbing and the CSP planner |
| `streamlit_app/` | Streamlit interface (`streamlit run main.py`) and the planners in `sonia.py` |
| `web_mockup/` | Static HTML/CSS/JS mock-up. Its results were generated in the browser, not by the planners |
| `dataset_scripts/` | Scripts that added `duration_seconds`, `intensity` and `cost` to the exercise JSON |
| `desc.txt` | Write-up of the A* strategy |

The v1 DFS planner is also ported to TypeScript in `site/src/engine/v1.ts`, so the benchmark can
score it with the same objective as the new algorithms.
