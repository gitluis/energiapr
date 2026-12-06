---
name: new-issue
description: File one issue in gitluis/energiapr from the conversation, written with the headings of the issue form it matches (Bug, Feature or Task), with labels and related issues, left unassigned unless the session's person is taking it. Typing it, or a contributor asking for it, is the go to file that one issue.
argument-hint: "[bug | feature | task] [what the issue is about]"
---

# File an issue

A contributor asked for `/new-issue $ARGUMENTS`. That is the go to file **one** issue (`CLAUDE.md` §0). It doesn't approve a milestone, a pull request or any other issue. If no contributor asked, and you only noticed something while working, don't run this: propose the issue instead (`CLAUDE.md` §0, Go and approval).

- Follow `CONTRIBUTING.md` §2 (Issues). If this skill and `CONTRIBUTING.md` disagree, stop and ask @gitluis.
- Keep `CLAUDE.md` §7: nothing from a real bill, and nothing that identifies a person.

## 1. Work out what the issue is

From the arguments and the conversation:

- **One goal.** If it holds more than one, propose a split (one issue each, with titles) and ask before filing any of them.
- **Which form:** Bug (something in the app is wrong), Feature (something new, or an improvement) or Task (docs, tests, workflow, data, a cleanup). An argument `bug`, `feature` or `task` decides it.
- **Already filed?** Search open and closed issues for the same goal. If one exists, link it and stop.
- **Title** (`CONTRIBUTING.md` §2): the problem or the goal, in plain words and sentence case, no period, about 60 characters at most. A bug's title is the symptom. No type prefix, no version, no issue number.

## 2. Write the body

Use the matching form in `.github/ISSUE_TEMPLATE/`: every field's `label` as a `###` heading, in the form's order, with the answer under it. An optional field with nothing to say reads `_No response_`, exactly as GitHub writes it. Don't add headings the form doesn't have.

- **Bug:** What's wrong · Where you saw it · Steps to reproduce · What goes wrong · What should happen · Conditions (who's affected) · Screenshots · Related issues · Privacy
- **Feature:** What and why · What the user would see · Done when · Out of scope · Related issues · Privacy
- **Task:** What and why · Done when · Related issues · Privacy

Notes:

- **Where you saw it:** the version in Settings → About (`master`'s version in `CLAUDE.md`), or the pull request number when it was seen on a draft.
- **Steps to reproduce:** numbered, one action each, from a known start (a private window and which example bills are loaded).
- **Done when:** one to three bullets that can be checked.
- **Related issues:** one per line, `Blocked by #N`, `Blocks #N` or `Related to #N`, or "None". Check open issues and pull requests for any that touch the same code or goal.
- **Privacy:** the form's checkbox, ticked: `- [X] <the checkbox's text from the form>`. Tick it only after checking the whole body: no figures, dates or months from a real bill, and no name, address, account, meter or phone number. If the issue can't be written without them, stop and ask.
- **Screenshots** can't be attached from a session: write `_No response_`, or describe them and say they are in the session.
- End the body with `Session: <link>` (`CLAUDE.md` §0). A later session that edits the issue adds its link as `Sessions:` with one bullet per session, oldest first, unless it's already listed.

## 3. Labels, assignee, milestone

- **Exactly one type label** (`CONTRIBUTING.md` §2, Labels): `bug` for the Bug form; `new-feature` or `enhancement` for Feature; `task`, `test`, `docs`, `workflow` or `data` for Task.
- **A page label** when the issue is about one page; none for shared or core code. `design` or `accessibility` when they fit.
- **Priority:** `high`, `medium` or `low`, required on a bug and judged by the effect on the user. Allowed on other issues only when the contributor asked for one or it clearly matters.
- **Assignee:** none. The issue stays unassigned until someone picks it up (`CONTRIBUTING.md` §2), unless the session's person says they're taking it now; then assign them (`CLAUDE.md` §0, Skills).
- **Needs @gitluis's decision:** when something in the issue is his call, add a comment mentioning @gitluis that says what needs deciding.
- **Milestone:** don't assign one. If an open milestone fits, name it in the report and ask.

**Stop and ask** before filing when the type, the priority or a dependency isn't clear. Say what you'd pick and why.

## 4. File it

1. Create the issue with the title, body and labels.
2. For each `Blocked by #N`, also add #N as a GitHub issue dependency ("blocked by"): `POST /repos/{owner}/{repo}/issues/{new issue number}/dependencies/blocked_by` with `issue_id` set to #N's numeric `id` (from `GET /repos/{owner}/{repo}/issues/{N}`), not its number. If the API refuses it, say so in the report; the line in the body stays.
3. Re-read the filed issue: headings in the form's order, the privacy box ticked, the labels right.

## 5. Report back

1. The issue's number, title and link.
2. Labels, and the milestone that fits, if any.
3. Related issues and dependencies set.
4. Anything you assumed.

Don't open a branch or a pull request for it without a contributor's go.
