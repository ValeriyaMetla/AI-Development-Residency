# Week 5 Coding Challenge — Build a CI/CD Pipeline · Submission

## Links

1. **GitHub repository:** https://github.com/ValeriyaMetla/AI-Development-Residency
2. **Hosted Vercel application:** https://ai-development-residency-nine.vercel.app
3. **Database diagram:** [docs/reference/database-erd.md](../docs/reference/database-erd.md)
4. **Week 5 pull requests (merged to `main`):** #63 (build-reliability fix), #64 (Skill gate), #65 (BDD acceptance) — https://github.com/ValeriyaMetla/AI-Development-Residency/pulls?q=is%3Apr+is%3Amerged

## Documents

1. **Week 2 product specifications:** [Week 2 Coding Challenge — Product Specs](https://app.notion.com/p/3f9975c3b950805888fde43ddd2120c7)
2. **CI/CD evidence (run links + red/green proof):** [CI-EVIDENCE.md](CI-EVIDENCE.md)
3. **Manual test cases + results:** [manual-test-cases.md](manual-test-cases.md)
4. **BDD → test traceability:** [docs/reference/week-5-bdd-traceability.md](../docs/reference/week-5-bdd-traceability.md)
5. **Week 5 ADRs:** [ADR-0016 — CI safety gates](../docs/adr/0016-week-5-ci-safety-gates.md) · [ADR-0017 — self-host Roboto (build fix)](../docs/adr/0017-self-host-roboto-font.md)
6. **Lecture reference:** [docs/reference/week-5-qa-cicd.md](../docs/reference/week-5-qa-cicd.md)

---

# What I Did

For this homework, I have built a CI/CD pipeline where I set it up that I set it up in a way that I can push on any branch and then need PR to go into main. I set up several CI, including `workflows/ci.yml` , `arch-gate.yml` , and `skills-gate.yml`. Each of them serves it’s function with `workflows/ci.yml` being the main check scanning the code for any mistakes in consistency, type of data, harmful code patterns, and leaked passwords/API keys. Inside this CI, I also nested the BDD Acceptance criteria across three main features of the product: the co-pilot checking if AI use is appropriate for the task, setting up AI policy, and running tasks in accordance with the active policy. `arch-gate.yml` has three layers (data source, domain, and service) and it set up in a way that each layer can only communicate with the one below. For example, the service layer (front end) should never call he database directly. It is important for spotting vulnerabilities and attacks. Finally, `skills-gate.yml` is for checking Claude Skills: that the skills are working correctly and that the skills folder is synced with the library index. I have also conducted two manual tests which turned up a lot of insights on top of CI’s automatic testing. All the findings were recorded in the Kanban board and I worked through some of the tickets, while the rest is in the backlog till the next release. 

In addition to CI/CD set-up and safety testing, I worked on Release 1b to finish the MVP as the first version 1a was very slim, and needed some additions. I build Skills runner with the first real skill to write thank you letters, audit reporting, setup guide, and edited co-pilot interface. I also made some UX/UI changes (made Home and navigation changes based on the role, added How It Works section to the landing page). Before starting Week 5 homework, I also created `ci-cd-pipeline` skill based on the lecture’s material, where it covers how to design CI gate. I also updated boundaries in neighbouring skills so it’s routing correctly.


# What I Learned

I learned how to conduct quality assurance (QA) and set up CI pipeline on Github, including testing it, and making sure it’s trustworthy. I added each CI gate one at a time, and at the end tried to break one gate (the one for Claude Skills). After I built the pipeline, I started building MVP release 1b, and QA work helped me so much as automated CI checks on Github were catching issues I otherwise would miss as I was building features and tightening up security after PenTest in Week 6. Interestingly, the manual testing surfaced problems that CI checks didn’t catch such as UX/UI problems, architecture, and logic of the workflow. I have turned these insights into tickets on the Kanban board to work on for the next release. 

What I would do differently is to turn on all my `main` branch protection earlier as it is one of the most important ways to secure the product during active build. I also wish I would have picked the same Node across my computer, CI/Github, and Vercel. Due to depreciation of Node 20, I switched to Node 22 but not everything is aligned yet. Claude said it was fine, and we backlogged the full transition. At some point, I also had so many branches and worktrees with random names that Claude was creating that it was hard to navigae merges/pull requests. It took a clean-up, and adding instructions for Claude to name branches clearly per change and it made the history much easier to follow. For future teamwork, I have learned how to manage QA process, how to create and read ADRs, and also how to orchestrate parallel work across the Claude chats to complete the work efficiently and accuretly.

