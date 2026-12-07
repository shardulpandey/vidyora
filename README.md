# Vidyora — AI school operating system (prototype)

Vidyora is a working, static prototype of a multi-campus school management system for an Indian K-12 group.

- **Scope:** 27 modules, AI in every one, and voice in English and Hindi.
- **Data:** all of it is dummy data for a fictional group, *Aranya Education Society*, which has 5 campuses.

## Open it
- **Live:** https://shardulpandey.github.io/vidyora/
- **One file:** open `dist/Vidyora.html` in Chrome or Edge. Nothing to install. An internet connection is only needed for the web font.
- **From the folder:** serve the folder with any static server, for example `python -m http.server 5173`, then open `http://localhost:5173`.
- **Voice:** live voice capture needs Chrome or Edge with microphone permission. Without it, type your question or tap an example; the flow is the same.
- **Shortcuts:** `V` opens voice, `/` or `Ctrl K` opens search and commands, and the sparkle button opens the AI copilot.
- **Persistence:** changes are saved in the browser. *Profile → Reset demo data* restores the original data.

## Try this
1. Use the school switcher at the top left to move between group view and each campus. Every page re-scopes.
2. Press **Speak** and say *"Mark roll 3 and 7 absent in 6A"*, or in Hindi, *"आज की उपस्थिति दिखाओ"*.
3. On any page, use the **Vidyora AI** strip at the top. Each suggestion has a button that does the work.
4. Open any form (New admission, Collect fee, Log visitor…) and use **Fill by voice**.
5. Under **Automations**, describe a rule in plain English and let the AI build it.

## Modules
| Group | Modules |
|---|---|
| Overview | Command Center, Reports & insights |
| Students | Admissions, Students, Class attendance, Wellbeing, Health |
| Academics | Timetable, Exams & results, Teaching & learning, Library |
| Residential | Hostel & boarding |
| People | People & HR, Payroll |
| Finance | Fee collections, Society accounts, Stores & purchase |
| Campus | Live transport, Security & gate, Facilities & estate |
| Engage | Parent communication, Feedback & voice, School calendar, Family app |
| Govern | Compliance radar, Automation studio, Settings |

On a Sunday the demo date rolls back to Saturday, so every page shows a working school day.

## Folder
```
index.html          app shell (loads the scripts below)
css/app.css         design system
js/core.js          framework: store, router, UI kit, charts, icons
js/data.js          deterministic dummy data (students, staff, buses, fees…)
js/ai.js            AI layer: intents, insights, voice, copilot
js/modules/*.js     one file per module
js/app.js           shell + boot
docs/RESEARCH.md    research, regulation map and sources
docs/MODULE_API.md  how modules are built
_dev/               smoke test and single-file bundler (not shipped)
```

Rebuild the single file with `python _dev/bundle.py`.
