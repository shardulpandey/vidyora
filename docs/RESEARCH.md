# Vidyora: research behind the prototype

*An AI-first operating system for a multi-campus Indian K-12 school group. Research notes, December 2026.*

## 1. The brief, restated

Build a management system good enough for the best Indian school chains, the scale and rigour of the largest CBSE groups. It should:

- run several campuses from one place;
- cover every function a school has (students, academics, hostel, staff, premises, finance, security, feedback and more);
- record every field those functions need;
- automate the routine work;
- put AI at every step, including voice-driven information gathering.

The deliverable here is a working static prototype with dummy data and live actions. It exists to make the product tangible before anyone commits to a build.

## 2. What the market already does, and where it stops

**Mature Indian school ERPs cover the operational base well.**

- Entab's CampusCare positions itself as a cloud ERP and student information system. It covers:
  - admissions
  - fees and accounting
  - examinations
  - attendance, transport and safety
  - parent communication

  It is used by a large number of premium schools ([Entab ERP](https://entab.in/school-erp-software.html), [Entab modules](https://www.entab.in/school-management-software.html)).
- Comparison sites list similar module sets across Fedena, NLET, Schoolites and others. Typical counts are 45–50+ modules ([Schoolites comparison](https://schoolites.com/compare/best-school-management-software-india), [Codingclave roundup](https://codingclave.com/blog/best-school-management-software-india-2026), [NLET comparison](https://nletschool.com/best-school-erp-in-2025-comparison-of-top-systems-for-indian-institutions)).

**Large groups still stitch together custom apps.**

- Zoho's published case study on a DAV school group describes about 100 custom low-code applications built alongside its core ERP, including:
  - IT ticketing and room booking
  - vendor bill submission
  - fixed-asset tracking and internal audit
  - entrance exams
  - van scheduling
  - cross-school student counts

  ([Zoho Creator case study](https://zoho.com/creator/case-studies/education-school-erp-software-dav-group.html)).
- The takeaway is that "all the modules" for a top group goes well beyond fees and attendance. It includes the back-office long tail.

**AI and voice in this space are new and mostly marketing-level.**

- Vendors now advertise AI assistants, Hinglish support and voice attendance. Independent evaluations of Hindi voice accuracy are scarce ([Schoolites AI ERP](https://schoolites.com/services/ai-school-management), [SERA voice assistant](https://dev.to/academiaerp/sera-empowering-academia-erp-with-a-powerful-ai-based-voice-assistant-f13), [voice AI in Indian education](https://caller.digital/blog/voice-ai-education-edtech-india-counselling-fees-attendance-2026)).
- Where AI exists, it is usually a chat box bolted onto an ERP. Nobody is designing each workflow around it.

**The gap Vidyora targets:**

1. One system for the whole group, with a campus switcher and group-level comparison.
2. The long-tail modules built in, not bolted on.
3. AI that acts in every module: it notices, drafts, predicts, fills forms and executes, with a human approving.
4. Voice in Hindi and English everywhere a form or question exists.

## 3. Regulation that shapes the data model (India, 2025–26)

| Requirement | What it means for the system | Where it lives in Vidyora |
|---|---|---|
| **APAAR ID** (One Nation One Student ID), created through UDISE+ with parental consent. CBSE asked schools to create it for all students, prioritising classes 9–12, and later made it a precondition for board registration. This has been partly relaxed and litigated, so check the current status ([CBSE circular, Jan 2025](https://www.cbse.gov.in/cbsenew/documents/Circular_Implementation_APAAR_ID_24012025_HINDI.pdf), [Careers360](https://news.careers360.com/cbse-asks-schools-include-school-id-nta-says-neet-not-mandatory-board-exam-2025-class-9-10-12-latest-news), [CBSE relaxation, Sep 2025](https://www.cbse.gov.in/cbsenew/documents/Apaar_Id_Relaxation_2025_11092025_HINDI.pdf)) | APAAR and PEN fields on every student; coverage tracking; an AI fix-list before board registration | Students → IDs & consent; Exams → Boards; Compliance → UDISE+ |
| **Holistic Progress Card** (NEP 2020 / NCERT PARAKH; CBSE prototype): a 360° report covering cognitive, socio-emotional and physical growth, with self, peer and parent input ([CBSE HPC teacher guide](https://cbseacademic.nic.in/web_material/Manuals/HPC_TeacherGuide.pdf), [PARAKH HPC](https://parakh.ncert.gov.in/blog/more-report-card-idea-behind-holistic-progress-cards)) | Report cards are narrative and multi-dimensional, not just marks; AI drafts the remarks | Students → Academics (HPC radar); Exams → Report cards |
| **CBSE CCTV mandate**, July 2025 amendment to the Affiliation Bye-Laws: audio-visual CCTV at entries, exits, corridors, classrooms, labs and playgrounds, excluding toilets and washrooms; footage kept at least 15 days ([Careers360](https://news.careers360.com/cbse-mandates-cctv-in-all-affiliated-schools-directs-installation-at-key-points-15-day-footage-backup), [SCC Online](https://www.scconline.com/blog/?p=354152)) | Camera registry, coverage %, retention, offline alerts, AI event detection | Security → CCTV; Compliance → Safety |
| **DPDP Act 2023 and DPDP Rules 2025**, notified 14 Nov 2025 with a phased rollout (most obligations after about 18 months): verifiable parental consent for anyone under 18, with narrow, purpose-limited exemptions for educational institutions and school transport ([LiveLaw](https://www.livelaw.in/amp/top-stories/digital-personal-data-protection-rules-2025-notified-309928), [Chambers](https://chambers.com/articles/schools-coaching-centres-platforms-processing-children-s-data-are-you-compliant), [DSCI](https://www.dsci.in/article/content/indias-framework-processing-childrens-data-and-disability-related-information)) | Consent records per child, purpose register, retention, erasure requests, PII redaction before AI processing, role-based masking | Students → IDs & consent; Compliance → DPDP; Settings → Privacy and AI |
| **50 hours of teacher CPD a year**: at least 25 hours through CBSE or government institutes, structured by the 2025 framework ([CBSE press release, Apr 2025](https://cbse.gov.in/cbsenew/documents/PRESS_RELEASE_STEM_17042025.pdf)) | Per-teacher CPD ledger against the 50-hour target, with AI course recommendations | HR → CPD |
| **Mandatory Public Disclosure** (Appendix IX, Affiliation Bye-Laws 2018): affiliation, documents, results, staff and infrastructure published on the school website ([CBSE bye-laws](https://www.cbse.gov.in/cbsenew/aff-bye-laws.html), [SARAS FAQ](https://saras.cbse.gov.in/saras/attach/CHAPTER_11_FREQUENTLY_ASKED_QUESTIONS_GENERAL.pdf)) | A document vault with expiry tracking and a disclosure checklist | Compliance → CBSE and Documents |
| **RTE Act s.12(1)(c)**: 25% of entry-level seats for EWS and disadvantaged groups | Quota tracking and a transparent, seeded lottery | Admissions → RTE; Fees → Concessions |
| **Child safety**: POCSO committee, police verification of support staff (drivers, attendants, guards), GPS, CCTV, speed governors and female attendants on buses | Verification status per staff member, bus compliance, restricted safeguarding cases | HR → Compliance; Transport; Wellbeing → Safeguarding |

## 4. Module map: what a top school group needs

There are 27 modules across nine areas. Each one has dummy data, working actions, an AI insight strip, voice-enabled forms and copilot intents.

| Area | Modules | Highlights |
|---|---|---|
| Overview | Command Center, Reports | Spoken daily brief (EN/HI), live campus status, one approvals queue, natural-language report builder, chairman's monthly pack |
| Students | Admissions, Student records, Attendance, Wellbeing, Health | Admissions funnel and RTE lottery; 360° student profile; photo and voice roll-call; early-warning risk model; infirmary and outbreak detection |
| Academics | Timetable, Exams, Learning, Library | AI timetable generator and substitution planner; marks entry by voice; AI report-card remarks; question-paper generator; lesson plans; circulation desk |
| Residential | Hostel | Rooms, roll-call, outpasses with parent OTP, mess planning, wallets |
| People | HR, Payroll | Staff 360, leave, recruitment kanban, CPD, police verification; payroll with PF, ESI, PT and TDS |
| Finance | Fees, Accounts, Inventory | Defaulter ageing with likelihood-to-pay scores and reminders; Income & Expenditure, bank reconciliation, anomalies; stock, POs, quotes, assets |
| Campus | Transport, Security, Facilities | Live bus map with ETAs; visitor gate, CCTV wall with AI detections, drills; helpdesk, AMC, utilities |
| Engage | Communication, Feedback, Calendar, Family app | Multi-channel messaging with AI drafting and Hindi translation; NPS and grievances; houses and PTM slots; a working parent-app mockup |
| Govern | Compliance, Automations, Settings | Readiness scores; a no-code rule builder written in plain English; roles, integrations, AI autonomy and privacy |

## 5. AI at every step: the design pattern

The prototype uses the same pattern in every module, so the AI feels like a colleague rather than a chatbot:

1. **Notice.** An insight strip at the top of each page reads the live data and raises two to four specific findings. For example: "3 maths teachers are off on Friday, leaving 11 periods uncovered."
2. **Propose.** Each finding carries a one-click action, such as drafting the substitution plan, the reminder or the purchase order.
3. **Approve.** Anything consequential (money, messages to parents, staff decisions) goes through a human approval. Settings lets each area be set to *suggest*, *act with approval* or *automatic*.
4. **Do.** Actions change real state, log to the audit trail and notify the right people.
5. **Explain.** Scores (risk, likelihood to pay, lead score, CV score) always show their reasons.

**Voice.** Every form has a "Fill by voice" bar: speak a sentence and fields are extracted and highlighted for review. The global mic and copilot answer and act in English, Hindi or Hinglish. Examples:

- "8B mein roll 3 aur 7 absent"
- "fee defaulters over 60 days"
- "bus 4 kahan hai"

Spoken answers use Indian English and Hindi voices. In browsers without speech recognition, typing or tapping an example gives the same flow.

**Privacy by design.** The DPDP Rules make children's data a high-care category, so the design:

- redacts PII before AI processing;
- masks counselling, safeguarding and health detail by role;
- records consent;
- logs every AI action in the audit trail.

## 6. What the prototype is, and isn't

| | Prototype (this build) | Production build |
|---|---|---|
| Data | About 4,450 students, 540 staff and 37 buses across 5 fictional campuses, generated deterministically and saved in the browser | Multi-tenant database, row-level security per campus, migration from the current ERP |
| AI | Rules and templates over live data that show the intended behaviour | LLM with tool use over the same actions, grounded only in school data, with evaluation sets for Hindi/Hinglish accuracy and human approval gates |
| Voice | Browser speech recognition and synthesis (Chrome/Edge) | Streaming speech-to-text tuned for Indian accents and code-mixing; on-premise or Indian-region processing |
| Integrations | Simulated status toggles | Payment gateway, SMS (DLT), WhatsApp Business, biometric and RFID devices, GPS, CCTV NVR, UDISE+/APAAR, accounting export |
| Compliance | Checklists and trackers | Legal review of DPDP consent flows and retention; security audit; data-processing agreements with every processor |

## 7. Recommended next steps

1. **Walk through it with stakeholders.** Show the chairman, principals, the accountant and a transport in-charge their own day in the prototype, and note which modules they open first.
2. **Pick a pilot slice.** Fees + attendance + communication is the highest-ROI loop: daily use, measurable collection lift, and parent-visible.
3. **Measure the AI honestly.** Build a Hindi/Hinglish test set of 300–500 real staff and parent utterances before choosing a speech or LLM provider.
4. **Gate on privacy first.** Finalise the consent capture and data inventory before any real student data enters the system.

---

### Sources
- Entab CampusCare — [School ERP](https://entab.in/school-erp-software.html) · [Modules](https://www.entab.in/school-management-software.html)
- [Schoolites — best school management software India](https://schoolites.com/compare/best-school-management-software-india) · [Schoolites AI ERP](https://schoolites.com/services/ai-school-management)
- [Codingclave — school management software India 2026](https://codingclave.com/blog/best-school-management-software-india-2026) · [NLET — school ERP comparison 2025](https://nletschool.com/best-school-erp-in-2025-comparison-of-top-systems-for-indian-institutions)
- [Zoho Creator — DAV Group of Schools case study](https://zoho.com/creator/case-studies/education-school-erp-software-dav-group.html)
- [CBSE — APAAR ID implementation circular (24 Jan 2025)](https://www.cbse.gov.in/cbsenew/documents/Circular_Implementation_APAAR_ID_24012025_HINDI.pdf) · [CBSE — APAAR relaxation (11 Sep 2025)](https://www.cbse.gov.in/cbsenew/documents/Apaar_Id_Relaxation_2025_11092025_HINDI.pdf) · [Careers360 — APAAR coverage](https://news.careers360.com/cbse-asks-schools-include-school-id-nta-says-neet-not-mandatory-board-exam-2025-class-9-10-12-latest-news)
- [CBSE — HPC teacher guide](https://cbseacademic.nic.in/web_material/Manuals/HPC_TeacherGuide.pdf) · [NCERT PARAKH — Holistic Progress Cards](https://parakh.ncert.gov.in/blog/more-report-card-idea-behind-holistic-progress-cards)
- [Careers360 — CBSE CCTV mandate](https://news.careers360.com/cbse-mandates-cctv-in-all-affiliated-schools-directs-installation-at-key-points-15-day-footage-backup) · [SCC Online — CCTV cameras in schools](https://www.scconline.com/blog/?p=354152)
- [LiveLaw — DPDP Rules 2025 notified](https://www.livelaw.in/amp/top-stories/digital-personal-data-protection-rules-2025-notified-309928) · [Chambers — schools processing children's data](https://chambers.com/articles/schools-coaching-centres-platforms-processing-children-s-data-are-you-compliant) · [DSCI — children's data framework](https://www.dsci.in/article/content/indias-framework-processing-childrens-data-and-disability-related-information)
- [CBSE — CPD framework press release (17 Apr 2025)](https://cbse.gov.in/cbsenew/documents/PRESS_RELEASE_STEM_17042025.pdf)
- [CBSE — Affiliation Bye-Laws](https://www.cbse.gov.in/cbsenew/aff-bye-laws.html) · [CBSE SARAS — FAQ on Mandatory Public Disclosure](https://saras.cbse.gov.in/saras/attach/CHAPTER_11_FREQUENTLY_ASKED_QUESTIONS_GENERAL.pdf)
- [SERA voice assistant for academia ERP](https://dev.to/academiaerp/sera-empowering-academia-erp-with-a-powerful-ai-based-voice-assistant-f13) · [Voice AI in Indian education, 2026](https://caller.digital/blog/voice-ai-education-edtech-india-counselling-fees-attendance-2026)

*Regulatory notes reflect public sources as of December 2026. Confirm current circulars and the gazette text before relying on them.*
